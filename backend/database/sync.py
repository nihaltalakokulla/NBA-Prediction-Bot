"""Synchronize processed CSV/JSON data into SQLite."""

from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd
from sqlalchemy import delete, select
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session

from backend.config import PROCESSED_DIR
from backend.database.db import init_db, session_scope
from backend.database.models import Game, Meta, Prediction, Team, TeamSeasonStat

log = logging.getLogger(__name__)


def _meta_get(session: Session, key: str) -> str | None:
    row = session.get(Meta, key)
    return row.value if row else None


def _meta_set(session: Session, key: str, value: str) -> None:
    session.merge(Meta(key=key, value=value))


def _reference_fingerprint() -> str:
    parts = []
    for name in ("teams.csv", "games.csv", "team_seasons.csv"):
        path = PROCESSED_DIR / name
        if not path.exists():
            raise FileNotFoundError(f"Processed data file missing: {path}")
        stat = path.stat()
        parts.append(f"{name}:{stat.st_size}:{int(stat.st_mtime)}")
    return "|".join(parts)


def _upsert(session: Session, model, rows: list[dict], keys: list[str]) -> None:
    if not rows:
        return
    table = model.__table__
    for start in range(0, len(rows), 800):
        chunk = rows[start:start + 800]
        statement = sqlite_insert(table).values(chunk)
        update_columns = {
            column.name: getattr(statement.excluded, column.name)
            for column in table.columns if column.name not in keys
        }
        statement = statement.on_conflict_do_update(index_elements=keys, set_=update_columns)
        session.execute(statement)


def sync_reference_data(session: Session, *, force: bool = False) -> None:
    fingerprint = _reference_fingerprint()
    if not force and _meta_get(session, "reference_fingerprint") == fingerprint:
        _fill_prediction_results(session)
        return

    log.info("Syncing reference data into SQLite")
    teams = pd.read_csv(PROCESSED_DIR / "teams.csv")
    team_rows = []
    for row in teams.itertuples():
        team_rows.append({
            "id": int(row.team_id),
            "abbreviation": row.abbreviation,
            "display_name": row.display_name,
            "short_name": row.short_name,
            "location": row.location,
            "name": row.name,
            "slug": row.slug,
            "conference": row.conference,
            "color": row.color,
            "alternate_color": row.alternate_color,
        })
    _upsert(session, Team, team_rows, ["id"])

    games = pd.read_csv(PROCESSED_DIR / "games.csv", parse_dates=["game_date"])
    game_rows = []
    for row in games.itertuples():
        game_rows.append({
            "id": str(row.game_id),
            "date_utc": str(row.date_utc),
            "game_date": row.game_date.date(),
            "season": int(row.season),
            "season_type": row.season_type,
            "status": row.status,
            "completed": bool(row.completed),
            "home_team_id": int(row.home_team_id),
            "away_team_id": int(row.away_team_id),
            "home_score": int(row.home_score) if pd.notna(row.home_score) else None,
            "away_score": int(row.away_score) if pd.notna(row.away_score) else None,
            "home_win": bool(row.home_win) if pd.notna(row.home_win) else None,
            "neutral_site": bool(row.neutral_site),
            "venue": row.venue or "",
            "source": row.source,
        })
    _upsert(session, Game, game_rows, ["id"])

    session.execute(delete(TeamSeasonStat))
    stats = pd.read_csv(PROCESSED_DIR / "team_seasons.csv")
    stat_rows = []
    for row in stats.itertuples():
        stat_rows.append({
            "team_id": int(row.team_id),
            "season": int(row.season),
            "games": int(row.games),
            "wins": int(row.wins),
            "losses": int(row.losses),
            "win_pct": float(row.win_pct),
            "points_per_game": float(row.points_per_game),
            "opp_points_per_game": float(row.opp_points_per_game),
            "point_diff": float(row.point_diff),
            "home_wins": int(row.home_wins),
            "home_losses": int(row.home_losses),
            "away_wins": int(row.away_wins),
            "away_losses": int(row.away_losses),
            "last10_wins": int(row.last10_wins),
            "last10_losses": int(row.last10_losses),
            "last10_win_pct": float(row.last10_win_pct),
            "streak": row.streak,
            "recent_results": row.recent_results,
            "off_rating": float(row.off_rating) if pd.notna(row.off_rating) else None,
            "def_rating": float(row.def_rating) if pd.notna(row.def_rating) else None,
            "net_rating": float(row.net_rating) if pd.notna(row.net_rating) else None,
            "pace": float(row.pace) if pd.notna(row.pace) else None,
            "srs": float(row.srs) if pd.notna(row.srs) else None,
            "conference_rank": int(row.conference_rank) if pd.notna(row.conference_rank) else None,
            "league_rank": int(row.league_rank) if pd.notna(row.league_rank) else None,
            "rating_source": row.rating_source,
            "updated_at": row.updated_at,
        })
    _upsert(session, TeamSeasonStat, stat_rows, ["team_id", "season"])

    _meta_set(session, "reference_fingerprint", fingerprint)
    _meta_set(session, "last_synced_at", datetime.now(timezone.utc).replace(microsecond=0).isoformat())
    session.flush()
    _fill_prediction_results(session)
    log.info("Synced %s teams, %s games, %s season-stat rows",
             len(team_rows), len(game_rows), len(stat_rows))


def _fill_prediction_results(session: Session) -> None:
    predictions = session.scalars(
        select(Prediction).where(Prediction.game_id.is_not(None))
    ).all()
    if not predictions:
        return
    game_ids = [prediction.game_id for prediction in predictions]
    games = {
        game.id: game
        for game in session.scalars(select(Game).where(Game.id.in_(game_ids))).all()
    }
    for prediction in predictions:
        game = games.get(prediction.game_id or "")
        if not game or not game.completed or game.home_score is None or game.away_score is None:
            continue
        prediction.actual_home_score = game.home_score
        prediction.actual_away_score = game.away_score
        prediction.actual_winner_id = game.home_team_id if game.home_win else game.away_team_id
        prediction.correct = prediction.predicted_winner_id == prediction.actual_winner_id
    session.flush()


def seed_backtest_history(session: Session) -> int:
    existing = session.scalar(
        select(Prediction).where(Prediction.source == "backtest").limit(1)
    )
    if existing:
        return 0
    path = PROCESSED_DIR / "backtest_predictions.csv"
    if not path.exists():
        log.info("No backtest predictions to seed")
        return 0
    frame = pd.read_csv(path)
    rows = []
    for row in frame.itertuples():
        probability = float(row.home_win_probability)
        margin = abs(probability - 0.5)
        level = "High" if margin >= 0.18 else ("Medium" if margin >= 0.08 else "Low")
        created = datetime.fromisoformat(str(row.created_at)).astimezone(timezone.utc)
        rows.append({
            "id": str(row.prediction_id),
            "created_at": created,
            "season": int(row.season),
            "game_id": str(row.game_id),
            "home_team_id": int(row.home_team_id),
            "away_team_id": int(row.away_team_id),
            "home_win_probability": probability,
            "away_win_probability": float(row.away_win_probability),
            "predicted_winner_id": int(row.home_team_id if row.predicted_winner_home else row.away_team_id),
            "predicted_home_score": int(row.predicted_home_score),
            "predicted_away_score": int(row.predicted_away_score),
            "confidence_level": level,
            "confidence_score": round(min(95.0, 50 + margin * 100), 1),
            "model_version": row.model_version,
            "source": "backtest",
            "factors_json": "[]",
            "reference_date": pd.to_datetime(row.game_date).date(),
            "data_as_of": pd.to_datetime(row.game_date).date(),
            "actual_home_score": int(row.actual_home_score),
            "actual_away_score": int(row.actual_away_score),
            "actual_winner_id": int(row.home_team_id
                                    if int(row.actual_home_score) > int(row.actual_away_score)
                                    else row.away_team_id),
            "correct": bool(row.correct),
        })
    for start in range(0, len(rows), 500):
        session.execute(sqlite_insert(Prediction).values(rows[start:start + 500]).on_conflict_do_nothing())
    session.flush()
    log.info("Seeded %s backtest predictions", len(rows))
    return len(rows)


def bootstrap_database(*, seed_history: bool = True, force: bool = False) -> None:
    init_db()
    with session_scope() as session:
        sync_reference_data(session, force=force)
        if seed_history:
            seed_backtest_history(session)
