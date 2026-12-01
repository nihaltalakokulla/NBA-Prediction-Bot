"""FastAPI routes for the analytics dashboard and prediction pipeline."""

from __future__ import annotations

import json
import uuid
from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from backend.config import CURRENT_SEASON
from backend.database.db import get_db
from backend.database.models import Prediction
from backend.models.predictor import (
    ARTIFACT_PATH,
    ModelNotReadyError,
    PredictionInputError,
    UnknownTeamError,
    predict_game,
)
from backend.schemas import HealthResponse, PredictRequest
from backend.services import queries

router = APIRouter(prefix="/api")


@router.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    metrics = queries.load_metrics()
    freshness = queries.data_freshness()
    return HealthResponse(
        status="ok",
        model_ready=ARTIFACT_PATH.exists(),
        data_as_of=freshness.get("latest_game_date"),
        version=metrics.get("model_version"),
    )


@router.get("/meta")
def meta(session: Session = Depends(get_db)) -> dict:
    season = queries.current_season(session)
    return {
        "season": season,
        "season_label": f"{season - 1}-{str(season)[-2:]}",
        "team_count": 30,
        "data": queries.data_freshness(),
        "model": {
            "version": queries.load_metrics().get("model_version"),
            "best_model": queries.load_metrics().get("best_model"),
        },
    }


@router.get("/teams")
def teams(
    season: int | None = Query(default=None, ge=2000, le=2100),
    session: Session = Depends(get_db),
) -> dict:
    return queries.list_teams(session, season)


@router.get("/teams/{team_id}")
def team_detail(
    team_id: int,
    season: int | None = Query(default=None, ge=2000, le=2100),
    session: Session = Depends(get_db),
) -> dict:
    payload = queries.get_team(session, team_id, season)
    if payload is None:
        raise HTTPException(status_code=404, detail="Team not found")
    return payload


@router.get("/stats")
def league_statistics(
    season: int | None = Query(default=None, ge=2000, le=2100),
    session: Session = Depends(get_db),
) -> dict:
    return queries.league_stats(session, season)


@router.get("/dashboard")
def dashboard(session: Session = Depends(get_db)) -> dict:
    return queries.dashboard(session)


@router.get("/games/recent")
def games_recent(
    limit: int = Query(default=10, ge=1, le=50),
    season: int | None = Query(default=None, ge=2000, le=2100),
    team_id: int | None = None,
    session: Session = Depends(get_db),
) -> dict:
    return {"games": queries.recent_games(session, limit, season, team_id)}


@router.get("/games/upcoming")
def games_upcoming(
    limit: int = Query(default=10, ge=1, le=50),
    team_id: int | None = None,
    session: Session = Depends(get_db),
) -> dict:
    return {"games": queries.upcoming_games(session, limit, team_id)}


@router.post("/predict")
def create_prediction(request: PredictRequest, session: Session = Depends(get_db)) -> dict:
    try:
        result = predict_game(request.home_team_id, request.away_team_id)
    except UnknownTeamError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except PredictionInputError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ModelNotReadyError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    home_id = result["home_team"]["id"]
    away_id = result["away_team"]["id"]
    upcoming = queries.next_game_for_matchup(session, home_id, away_id)
    if upcoming:
        result["upcoming_game_id"] = upcoming.id
        result["upcoming_game_date"] = upcoming.game_date.isoformat()
        result["warnings"] = [
            warning for warning in result["warnings"] if "hypothetical" not in warning
        ]

    now = datetime.now(timezone.utc)
    prediction_id = str(uuid.uuid4())
    season = upcoming.season if upcoming else queries.current_season(session)
    record = Prediction(
        id=prediction_id,
        created_at=now,
        season=int(season or CURRENT_SEASON),
        game_id=upcoming.id if upcoming else None,
        home_team_id=home_id,
        away_team_id=away_id,
        home_win_probability=result["home_win_probability"],
        away_win_probability=result["away_win_probability"],
        predicted_winner_id=result["predicted_winner"]["id"],
        predicted_home_score=result["predicted_home_score"],
        predicted_away_score=result["predicted_away_score"],
        confidence_level=result["confidence"]["level"],
        confidence_score=result["confidence"]["score"],
        model_version=result["model"]["version"],
        source="live",
        factors_json=json.dumps(result["factors"]),
        reference_date=date.fromisoformat(result["reference_date"]),
        data_as_of=date.fromisoformat(result["data_as_of"]) if result.get("data_as_of") else None,
    )
    session.add(record)
    session.commit()

    result["prediction_id"] = prediction_id
    result["created_at"] = now.isoformat()
    result["source"] = "live"
    return result


@router.get("/predictions")
def predictions(
    team_id: int | None = None,
    season: int | None = Query(default=None, ge=2000, le=2100),
    correct: bool | None = None,
    source: str | None = Query(default=None, pattern="^(live|backtest)$"),
    limit: int = Query(default=25, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    session: Session = Depends(get_db),
) -> dict:
    return queries.list_predictions(
        session, team_id=team_id, season=season, correct=correct,
        source=source, limit=limit, offset=offset,
    )


@router.get("/predictions/summary")
def prediction_summary(session: Session = Depends(get_db)) -> dict:
    return queries.prediction_accuracy(session)


@router.get("/model/performance")
def model_performance() -> dict:
    metrics = queries.load_metrics()
    if not metrics:
        raise HTTPException(status_code=503, detail="Model metrics not available. Train the model first.")
    return {
        **metrics,
        "data": queries.data_freshness(),
        "probability_policy": (
            "Probabilities come from the calibrated best model. They are not guaranteed outcomes. "
            "The 2026-27 test season was never used to fit the deployed model."
        ),
    }
