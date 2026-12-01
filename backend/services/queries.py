"""Read-side queries and API serializers."""

from __future__ import annotations

import json
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from backend.config import CURRENT_SEASON, PROCESSED_DIR
from backend.database.models import Game, Prediction, Team, TeamSeasonStat

MODEL_METRICS_PATH = Path(__file__).resolve().parents[2] / "models" / "artifacts" / "latest" / "metrics.json"


def _iso(value: Any) -> Any:
    if isinstance(value, (date, datetime)):
        return value.isoformat()
    return value


def current_season(session: Session) -> int:
    latest = session.scalar(
        select(func.max(TeamSeasonStat.season)).where(TeamSeasonStat.games > 0)
    )
    return int(latest or CURRENT_SEASON)


def stats_dict(stat: TeamSeasonStat | None) -> dict | None:
    if stat is None:
        return None
    return {
        "season": stat.season,
        "games": stat.games,
        "wins": stat.wins,
        "losses": stat.losses,
        "win_pct": round(stat.win_pct, 4),
        "points_per_game": round(stat.points_per_game, 2),
        "opp_points_per_game": round(stat.opp_points_per_game, 2),
        "point_diff": round(stat.point_diff, 2),
        "home_record": f"{stat.home_wins}-{stat.home_losses}",
        "away_record": f"{stat.away_wins}-{stat.away_losses}",
        "last10_record": f"{stat.last10_wins}-{stat.last10_losses}",
        "last10_win_pct": round(stat.last10_win_pct, 4),
        "streak": stat.streak,
        "recent_results": list(stat.recent_results or ""),
        "off_rating": round(stat.off_rating, 1) if stat.off_rating is not None else None,
        "def_rating": round(stat.def_rating, 1) if stat.def_rating is not None else None,
        "net_rating": round(stat.net_rating, 1) if stat.net_rating is not None else None,
        "pace": round(stat.pace, 1) if stat.pace is not None else None,
        "srs": round(stat.srs, 2) if stat.srs is not None else None,
        "conference_rank": stat.conference_rank,
        "league_rank": stat.league_rank,
        "rating_source": stat.rating_source,
        "updated_at": stat.updated_at,
    }


def team_dict(team: Team, stat: TeamSeasonStat | None = None) -> dict:
    return {
        "id": team.id,
        "abbreviation": team.abbreviation,
        "display_name": team.display_name,
        "short_name": team.short_name,
        "location": team.location,
        "name": team.name,
        "slug": team.slug,
        "conference": team.conference,
        "color": team.color,
        "alternate_color": team.alternate_color,
        "stats": stats_dict(stat),
    }


def _team_map(session: Session) -> dict[int, Team]:
    return {team.id: team for team in session.scalars(select(Team)).all()}


def game_dict(game: Game, teams: dict[int, Team]) -> dict:
    home = teams.get(game.home_team_id)
    away = teams.get(game.away_team_id)
    winner_id = None
    if game.completed and game.home_score is not None and game.away_score is not None:
        winner_id = game.home_team_id if game.home_win else game.away_team_id
    return {
        "id": game.id,
        "date": game.game_date.isoformat(),
        "date_utc": game.date_utc,
        "season": game.season,
        "status": game.status,
        "completed": game.completed,
        "home_team": team_brief(home),
        "away_team": team_brief(away),
        "home_score": game.home_score,
        "away_score": game.away_score,
        "winner_id": winner_id,
        "neutral_site": game.neutral_site,
        "venue": game.venue,
    }


def team_brief(team: Team | None) -> dict | None:
    if team is None:
        return None
    return {
        "id": team.id,
        "abbreviation": team.abbreviation,
        "display_name": team.display_name,
        "short_name": team.short_name,
        "conference": team.conference,
        "color": team.color,
        "alternate_color": team.alternate_color,
        "slug": team.slug,
    }


def list_teams(session: Session, season: int | None = None) -> dict:
    season = season or current_season(session)
    stats = {
        stat.team_id: stat for stat in session.scalars(
            select(TeamSeasonStat).where(TeamSeasonStat.season == season)
        ).all()
    }
    teams = session.scalars(select(Team)).all()
    payload = [team_dict(team, stats.get(team.id)) for team in teams]
    payload.sort(key=lambda item: (
        item["conference"],
        -(item["stats"]["win_pct"] if item["stats"] else 0),
        item["display_name"],
    ))
    return {
        "season": season,
        "season_label": f"{season - 1}-{str(season)[-2:]}",
        "teams": payload,
    }


def get_team(session: Session, team_id: int, season: int | None = None) -> dict | None:
    season = season or current_season(session)
    team = session.get(Team, team_id)
    if team is None:
        return None
    stat = session.get(TeamSeasonStat, (team_id, season))
    teams = _team_map(session)
    recent = session.scalars(
        select(Game).where(
            and_(
                Game.completed.is_(True),
                or_(Game.home_team_id == team_id, Game.away_team_id == team_id),
            )
        ).order_by(Game.game_date.desc(), Game.date_utc.desc()).limit(10)
    ).all()
    upcoming = session.scalars(
        select(Game).where(
            and_(
                Game.completed.is_(False),
                Game.game_date >= date.today(),
                or_(Game.home_team_id == team_id, Game.away_team_id == team_id),
            )
        ).order_by(Game.game_date.asc(), Game.date_utc.asc()).limit(5)
    ).all()
    history = session.scalars(
        select(TeamSeasonStat).where(TeamSeasonStat.team_id == team_id)
        .order_by(TeamSeasonStat.season.desc()).limit(5)
    ).all()
    return {
        "team": team_dict(team, stat),
        "season": season,
        "recent_games": [game_dict(game, teams) for game in recent],
        "upcoming_games": [game_dict(game, teams) for game in upcoming],
        "season_history": [
            {
                "season": row.season,
                "season_label": f"{row.season - 1}-{str(row.season)[-2:]}",
                "wins": row.wins,
                "losses": row.losses,
                "win_pct": round(row.win_pct, 4),
                "net_rating": round(row.net_rating, 1) if row.net_rating is not None else None,
            }
            for row in reversed(history)
        ],
    }


def recent_games(session: Session, limit: int = 10, season: int | None = None,
                 team_id: int | None = None) -> list[dict]:
    query = select(Game).where(Game.completed.is_(True))
    if season:
        query = query.where(Game.season == season)
    if team_id:
        query = query.where(or_(Game.home_team_id == team_id, Game.away_team_id == team_id))
    games = session.scalars(
        query.order_by(Game.game_date.desc(), Game.date_utc.desc()).limit(limit)
    ).all()
    teams = _team_map(session)
    return [game_dict(game, teams) for game in games]


def upcoming_games(session: Session, limit: int = 10, team_id: int | None = None) -> list[dict]:
    query = select(Game).where(
        and_(Game.completed.is_(False), Game.game_date >= date.today())
    )
    if team_id:
        query = query.where(or_(Game.home_team_id == team_id, Game.away_team_id == team_id))
    games = session.scalars(
        query.order_by(Game.game_date.asc(), Game.date_utc.asc()).limit(limit)
    ).all()
    teams = _team_map(session)
    return [game_dict(game, teams) for game in games]


def next_game_for_matchup(session: Session, home_id: int, away_id: int) -> Game | None:
    return session.scalars(
        select(Game).where(
            and_(
                Game.home_team_id == home_id,
                Game.away_team_id == away_id,
                Game.completed.is_(False),
                Game.game_date >= date.today(),
            )
        ).order_by(Game.game_date.asc(), Game.date_utc.asc()).limit(1)
    ).first()


def load_metrics() -> dict:
    if not MODEL_METRICS_PATH.exists():
        return {}
    return json.loads(MODEL_METRICS_PATH.read_text(encoding="utf-8"))


def data_freshness() -> dict:
    path = PROCESSED_DIR / "data_manifest.json"
    manifest = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    return {
        "latest_game_date": manifest.get("latest_game_date"),
        "next_game_date": manifest.get("next_game_date"),
        "generated_at": manifest.get("generated_at"),
        "games_completed": manifest.get("games_completed"),
        "sources": manifest.get("sources", {}),
        "limitations": manifest.get("limitations", []),
    }


def league_stats(session: Session, season: int | None = None) -> dict:
    season = season or current_season(session)
    rows = session.scalars(
        select(TeamSeasonStat).where(TeamSeasonStat.season == season)
    ).all()
    teams = _team_map(session)
    if not rows:
        return {"season": season, "averages": {}, "leaders": []}
    averages = {
        "points_per_game": round(sum(row.points_per_game for row in rows) / len(rows), 2),
        "opp_points_per_game": round(sum(row.opp_points_per_game for row in rows) / len(rows), 2),
        "off_rating": round(sum(row.off_rating or 0 for row in rows) / len(rows), 2),
        "def_rating": round(sum(row.def_rating or 0 for row in rows) / len(rows), 2),
        "pace": round(sum(row.pace or 0 for row in rows) / len(rows), 2),
        "home_win_pct": round(
            sum(row.home_wins for row in rows)
            / max(1, sum(row.home_wins + row.home_losses for row in rows)), 4
        ),
    }
    ranked = sorted(rows, key=lambda row: row.net_rating or -999, reverse=True)
    leaders = [
        {
            **team_brief(teams.get(row.team_id)),
            "net_rating": round(row.net_rating or 0, 1),
            "off_rating": round(row.off_rating or 0, 1),
            "def_rating": round(row.def_rating or 0, 1),
            "win_pct": round(row.win_pct, 4),
            "record": f"{row.wins}-{row.losses}",
        }
        for row in ranked[:5]
    ]
    return {
        "season": season,
        "season_label": f"{season - 1}-{str(season)[-2:]}",
        "averages": averages,
        "leaders": leaders,
    }


def _prediction_dict(prediction: Prediction, teams: dict[int, Team], games: dict[str, Game]) -> dict:
    game = games.get(prediction.game_id or "")
    home = teams.get(prediction.home_team_id)
    away = teams.get(prediction.away_team_id)
    winner = teams.get(prediction.predicted_winner_id)
    actual_winner = teams.get(prediction.actual_winner_id) if prediction.actual_winner_id else None
    created = prediction.created_at
    if created and created.tzinfo is None:
        created = created.replace(tzinfo=timezone.utc)
    return {
        "id": prediction.id,
        "created_at": created.isoformat() if created else None,
        "season": prediction.season,
        "game_date": game.game_date.isoformat() if game else (
            prediction.reference_date.isoformat() if prediction.reference_date else None
        ),
        "game_id": prediction.game_id,
        "home_team": team_brief(home),
        "away_team": team_brief(away),
        "home_win_probability": round(prediction.home_win_probability, 4),
        "away_win_probability": round(prediction.away_win_probability, 4),
        "predicted_winner": team_brief(winner),
        "predicted_home_score": prediction.predicted_home_score,
        "predicted_away_score": prediction.predicted_away_score,
        "confidence_level": prediction.confidence_level,
        "confidence_score": prediction.confidence_score,
        "actual_home_score": prediction.actual_home_score,
        "actual_away_score": prediction.actual_away_score,
        "actual_winner": team_brief(actual_winner),
        "correct": prediction.correct,
        "model_version": prediction.model_version,
        "source": prediction.source,
        "resolved": prediction.correct is not None,
    }


def _prediction_games(session: Session, predictions: list[Prediction]) -> dict[str, Game]:
    game_ids = [prediction.game_id for prediction in predictions if prediction.game_id]
    if not game_ids:
        return {}
    return {
        game.id: game for game in session.scalars(select(Game).where(Game.id.in_(game_ids))).all()
    }


def list_predictions(
    session: Session,
    *,
    team_id: int | None = None,
    season: int | None = None,
    correct: bool | None = None,
    source: str | None = None,
    limit: int = 25,
    offset: int = 0,
) -> dict:
    filters = []
    if team_id:
        filters.append(or_(
            Prediction.home_team_id == team_id,
            Prediction.away_team_id == team_id,
        ))
    if season:
        filters.append(Prediction.season == season)
    if correct is not None:
        filters.append(Prediction.correct.is_(correct))
    if source:
        filters.append(Prediction.source == source)
    count_query = select(func.count()).select_from(Prediction)
    query = select(Prediction)
    if filters:
        count_query = count_query.where(*filters)
        query = query.where(*filters)
    total = int(session.scalar(count_query) or 0)
    rows = session.scalars(
        query.order_by(Prediction.created_at.desc()).offset(offset).limit(limit)
    ).all()
    teams = _team_map(session)
    games = _prediction_games(session, rows)
    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "predictions": [_prediction_dict(row, teams, games) for row in rows],
    }


def recent_predictions(session: Session, limit: int = 5) -> list[dict]:
    rows = session.scalars(
        select(Prediction).order_by(Prediction.created_at.desc()).limit(limit)
    ).all()
    teams = _team_map(session)
    games = _prediction_games(session, rows)
    return [_prediction_dict(row, teams, games) for row in rows]


def prediction_accuracy(session: Session) -> dict:
    resolved = session.scalar(
        select(func.count()).select_from(Prediction).where(Prediction.correct.is_not(None))
    ) or 0
    correct = session.scalar(
        select(func.count()).select_from(Prediction).where(Prediction.correct.is_(True))
    ) or 0
    live = session.scalar(
        select(func.count()).select_from(Prediction).where(Prediction.source == "live")
    ) or 0
    return {
        "resolved": int(resolved),
        "correct": int(correct),
        "accuracy": round(correct / resolved, 4) if resolved else None,
        "live_predictions": int(live),
    }


def dashboard(session: Session) -> dict:
    season = current_season(session)
    teams_payload = list_teams(session, season)["teams"]
    ranked = [team for team in teams_payload if team["stats"]]
    ranked.sort(key=lambda team: team["stats"]["net_rating"] or -999, reverse=True)
    metrics = load_metrics()
    return {
        "season": season,
        "season_label": f"{season - 1}-{str(season)[-2:]}",
        "generated_at": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
        "teams": teams_payload,
        "recent_games": recent_games(session, limit=8),
        "upcoming_games": upcoming_games(session, limit=6),
        "power_rankings": [
            {
                **team,
                "stats": team["stats"],
            }
            for team in ranked[:10]
        ],
        "league": league_stats(session, season),
        "model": {
            "version": metrics.get("model_version"),
            "best_model": metrics.get("best_model"),
            "headline": metrics.get("headline", {}),
            "trained_at": metrics.get("trained_at"),
            "score_model": metrics.get("score_model", {}),
        },
        "prediction_accuracy": prediction_accuracy(session),
        "recent_predictions": recent_predictions(session, limit=5),
        "data": data_freshness(),
    }
