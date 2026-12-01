"""Build leakage-safe, pregame features for every completed NBA game.

Design rule: a row may only contain information known before tip-off. Team form
and Elo are snapshotted *before* the current game is applied. Season ratings are
only used from the *previous* season. Current-season ratings are never inputs.
"""

from __future__ import annotations

import argparse
import json
import logging
from collections import deque
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

import pandas as pd

from backend.config import (
    CURRENT_SEASON,
    ELO_K,
    HOME_COURT_ELO,
    PROCESSED_DIR,
    TEST_SEASON,
    TRAIN_END_SEASON,
    VALIDATION_SEASON,
    ensure_dirs,
)
from backend.data.sources import utc_now_iso, write_json

log = logging.getLogger(__name__)

ROLLING_WINDOW = 10
DEFAULT_REST_DAYS = 7
LEAGUE_PPG = 110.0
DEFAULT_ORTG = 113.0
DEFAULT_DRTG = 113.0
DEFAULT_PACE = 99.0

FEATURE_COLUMNS: list[str] = [
    "home_elo", "away_elo", "elo_diff",
    "home_win_pct_10", "away_win_pct_10", "win_pct_10_diff",
    "home_point_diff_10", "away_point_diff_10", "point_diff_10_diff",
    "home_ppg_10", "away_ppg_10", "ppg_10_diff",
    "home_opp_ppg_10", "away_opp_ppg_10", "opp_ppg_10_diff",
    "home_season_win_pct", "away_season_win_pct", "season_win_pct_diff",
    "home_rest_days", "away_rest_days", "rest_days_diff",
    "home_b2b", "away_b2b", "b2b_diff",
    "home_games_played", "away_games_played", "games_played_diff",
    "home_prior_ortg", "away_prior_ortg", "prior_ortg_diff",
    "home_prior_drtg", "away_prior_drtg", "prior_drtg_diff",
    "home_prior_pace", "away_prior_pace", "prior_pace_diff",
]

FEATURE_LABELS = {
    "elo": "Team strength (Elo)",
    "win_pct_10": "Recent win rate",
    "point_diff_10": "Recent point differential",
    "ppg_10": "Recent scoring",
    "opp_ppg_10": "Recent points allowed",
    "season_win_pct": "Season win rate",
    "rest_days": "Rest & schedule",
    "b2b": "Back-to-back status",
    "games_played": "Sample size",
    "prior_ortg": "Prior-season offense",
    "prior_drtg": "Prior-season defense",
    "prior_pace": "Prior-season pace",
}


def _safe_div(numerator: float, denominator: float, default: float = 0.0) -> float:
    return numerator / denominator if denominator else default


def _season_label(season: int) -> str:
    return f"{season - 1}-{str(season)[-2:]}"


def compute_team_seasons(
    games: pd.DataFrame, teams: pd.DataFrame, ratings: pd.DataFrame
) -> pd.DataFrame:
    """Aggregate completed games into team-season records and merge advanced ratings."""
    completed = games[games["completed"]].copy()
    completed["home_win"] = completed["home_win"].astype(int)
    rows: list[dict] = []
    for season, season_games in completed.groupby("season"):
        for team in teams.itertuples():
            team_games = season_games[
                (season_games["home_team_id"] == team.team_id)
                | (season_games["away_team_id"] == team.team_id)
            ].sort_values("date_utc")
            if team_games.empty:
                continue
            records = []
            for game in team_games.itertuples():
                is_home = game.home_team_id == team.team_id
                scored = game.home_score if is_home else game.away_score
                allowed = game.away_score if is_home else game.home_score
                won = bool(game.home_win) if is_home else not bool(game.home_win)
                records.append((won, scored, allowed, is_home))
            wins = sum(1 for r in records if r[0])
            losses = len(records) - wins
            last10 = records[-10:]
            last10_wins = sum(1 for r in last10 if r[0])
            streak = 0
            for won, *_ in reversed(records):
                if not streak:
                    streak = 1 if won else -1
                elif won and streak > 0:
                    streak += 1
                elif not won and streak < 0:
                    streak -= 1
                else:
                    break
            home_records = [r for r in records if r[3]]
            away_records = [r for r in records if not r[3]]
            rows.append({
                "team_id": team.team_id,
                "season": season,
                "games": len(records),
                "wins": wins,
                "losses": losses,
                "win_pct": _safe_div(wins, len(records)),
                "points_per_game": _safe_div(sum(r[1] for r in records), len(records)),
                "opp_points_per_game": _safe_div(sum(r[2] for r in records), len(records)),
                "point_diff": _safe_div(sum(r[1] - r[2] for r in records), len(records)),
                "home_wins": sum(1 for r in home_records if r[0]),
                "home_losses": len(home_records) - sum(1 for r in home_records if r[0]),
                "away_wins": sum(1 for r in away_records if r[0]),
                "away_losses": len(away_records) - sum(1 for r in away_records if r[0]),
                "last10_wins": last10_wins,
                "last10_losses": len(last10) - last10_wins,
                "last10_win_pct": _safe_div(last10_wins, len(last10)),
                "streak": f"W{streak}" if streak > 0 else (f"L{abs(streak)}" if streak < 0 else "-"),
                "recent_results": "".join("W" if r[0] else "L" for r in last10),
            })
    stats = pd.DataFrame(rows)
    stats = stats.merge(ratings, on=["season", "team_id"], how="left")
    stats = stats.merge(
        teams[["team_id", "abbreviation", "display_name", "conference"]],
        on="team_id", how="left",
    )
    for season_games in stats.groupby("season"):
        season_index = stats["season"] == season_games[0]
        stats.loc[season_index, "league_rank"] = (
            stats.loc[season_index, "win_pct"].rank(method="min", ascending=False).astype(int)
        )
    stats["conference_rank"] = (
        stats.sort_values(["season", "conference", "win_pct", "point_diff"],
                          ascending=[True, True, False, False])
        .groupby(["season", "conference"])["win_pct"]
        .rank(method="first", ascending=False)
        .astype(int)
    )
    stats["season_label"] = stats["season"].map(_season_label)
    stats["rating_source"] = "Basketball Reference"
    stats["updated_at"] = utc_now_iso()
    return stats.sort_values(["season", "conference", "conference_rank"]).reset_index(drop=True)


def _initial_team_state() -> dict[str, Any]:
    return {
        "elo": 1500.0,
        "season": None,
        "results": deque(maxlen=ROLLING_WINDOW),
        "season_wins": 0,
        "season_losses": 0,
        "last_game_date": None,
    }


def _pregame_state(
    state: dict[str, Any],
    team_id: int,
    season: int,
    game_date: date,
    season_stats: dict[tuple[int, int], dict],
    rating_lookup: dict[tuple[int, int], dict],
    league_defaults: dict[int, dict],
) -> dict[str, Any]:
    prior = season_stats.get((team_id, season - 1), {})
    results = list(state["results"])
    if results:
        win_pct = sum(1 for r in results if r["win"]) / len(results)
        ppg = sum(r["scored"] for r in results) / len(results)
        opp_ppg = sum(r["allowed"] for r in results) / len(results)
        point_diff = sum(r["scored"] - r["allowed"] for r in results) / len(results)
    else:
        win_pct = prior.get("win_pct", 0.5)
        ppg = prior.get("points_per_game", LEAGUE_PPG)
        opp_ppg = prior.get("opp_points_per_game", LEAGUE_PPG)
        point_diff = prior.get("point_diff", 0.0)

    if state["season_wins"] + state["season_losses"] > 0:
        season_win_pct = state["season_wins"] / (state["season_wins"] + state["season_losses"])
    else:
        season_win_pct = prior.get("win_pct", 0.5)

    if state["last_game_date"] is None:
        rest_days = DEFAULT_REST_DAYS
    else:
        rest_days = max(1, (game_date - state["last_game_date"]).days)
        rest_days = min(rest_days, DEFAULT_REST_DAYS)

    prior_rating = rating_lookup.get((season - 1, team_id), {})
    defaults = league_defaults.get(season - 1, {})
    return {
        "team_id": team_id,
        "elo": round(float(state["elo"]), 2),
        "win_pct_10": round(float(win_pct), 4),
        "point_diff_10": round(float(point_diff), 2),
        "ppg_10": round(float(ppg), 2),
        "opp_ppg_10": round(float(opp_ppg), 2),
        "season_win_pct": round(float(season_win_pct), 4),
        "rest_days": int(rest_days),
        "b2b": int(rest_days <= 1),
        "games_played": int(state["season_wins"] + state["season_losses"]),
        "prior_ortg": float(prior_rating.get("off_rating") or defaults.get("off_rating", DEFAULT_ORTG)),
        "prior_drtg": float(prior_rating.get("def_rating") or defaults.get("def_rating", DEFAULT_DRTG)),
        "prior_pace": float(prior_rating.get("pace") or defaults.get("pace", DEFAULT_PACE)),
    }


def make_matchup_features(home: dict[str, Any], away: dict[str, Any]) -> dict[str, float]:
    """Create the exact feature vector used by training and live prediction."""
    values: dict[str, float] = {}
    for key in (
        "elo", "win_pct_10", "point_diff_10", "ppg_10", "opp_ppg_10",
        "season_win_pct", "rest_days", "b2b", "games_played",
        "prior_ortg", "prior_drtg", "prior_pace",
    ):
        home_value = float(home[key])
        away_value = float(away[key])
        values[f"home_{key}"] = home_value
        values[f"away_{key}"] = away_value
        values[f"{key}_diff"] = home_value - away_value
    return {column: values[column] for column in FEATURE_COLUMNS}


def _update_elo(home_elo: float, away_elo: float, home_won: bool, margin: int) -> tuple[float, float]:
    expected_home = 1.0 / (1.0 + 10 ** ((away_elo - (home_elo + HOME_COURT_ELO)) / 400.0))
    margin_multiplier = 1.0 + 0.5 * min(abs(margin), 20) / 20.0
    delta = ELO_K * margin_multiplier * ((1.0 if home_won else 0.0) - expected_home)
    return home_elo + delta, away_elo - delta


def build_features(games: pd.DataFrame, teams: pd.DataFrame, ratings: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame, dict]:
    season_stats_df = compute_team_seasons(games, teams, ratings)
    season_stats = {
        (int(row["team_id"]), int(row["season"])): row
        for _, row in season_stats_df.iterrows()
    }
    rating_lookup = {
        (int(row["season"]), int(row["team_id"])): row
        for _, row in ratings.iterrows()
    }
    league_defaults = {}
    for season, group in ratings.groupby("season"):
        league_defaults[int(season)] = {
            "off_rating": float(group["off_rating"].mean()),
            "def_rating": float(group["def_rating"].mean()),
            "pace": float(group["pace"].mean()),
        }

    completed = games[games["completed"]].copy()
    completed["game_date"] = pd.to_datetime(completed["game_date"]).dt.date
    completed = completed.sort_values(["date_utc", "game_id"]).reset_index(drop=True)
    states: dict[int, dict[str, Any]] = {
        int(team_id): _initial_team_state() for team_id in teams["team_id"]
    }
    team_names = dict(zip(teams["team_id"], teams["abbreviation"]))
    rows: list[dict] = []

    for game in completed.itertuples():
        home_id, away_id, season, game_date = (
            int(game.home_team_id), int(game.away_team_id), int(game.season), game.game_date
        )
        home_state, away_state = states[home_id], states[away_id]
        for state in (home_state, away_state):
            if state["season"] != season:
                if state["season"] is not None:
                    state["elo"] = 1500.0 + 0.75 * (state["elo"] - 1500.0)
                state["season"] = season
                state["results"].clear()
                state["season_wins"] = 0
                state["season_losses"] = 0

        home_pre = _pregame_state(home_state, home_id, season, game_date,
                                  season_stats, rating_lookup, league_defaults)
        away_pre = _pregame_state(away_state, away_id, season, game_date,
                                  season_stats, rating_lookup, league_defaults)
        features = make_matchup_features(home_pre, away_pre)
        row = {
            "game_id": game.game_id,
            "date": pd.Timestamp(game_date).date().isoformat(),
            "season": season,
            "home_team_id": home_id,
            "away_team_id": away_id,
            "home_team": team_names[home_id],
            "away_team": team_names[away_id],
            "home_score": int(game.home_score),
            "away_score": int(game.away_score),
            "home_win": int(game.home_win),
            **features,
        }
        rows.append(row)

        home_won = bool(game.home_win)
        margin = int(game.home_score - game.away_score)
        new_home_elo, new_away_elo = _update_elo(
            home_state["elo"], away_state["elo"], home_won, margin
        )
        home_state["elo"], away_state["elo"] = new_home_elo, new_away_elo
        home_state["last_game_date"] = away_state["last_game_date"] = game_date
        home_state["results"].append({
            "win": home_won, "scored": int(game.home_score),
            "allowed": int(game.away_score),
        })
        away_state["results"].append({
            "win": not home_won, "scored": int(game.away_score),
            "allowed": int(game.home_score),
        })
        if home_won:
            home_state["season_wins"] += 1
            away_state["season_losses"] += 1
        else:
            away_state["season_wins"] += 1
            home_state["season_losses"] += 1

    features_df = pd.DataFrame(rows)
    features_df["split"] = features_df["season"].map(
        lambda season: "train" if season <= TRAIN_END_SEASON
        else ("validation" if season == VALIDATION_SEASON else "test")
    )
    features_df = features_df[features_df["season"] >= 2018].reset_index(drop=True)

    # Snapshot each team's state after the latest completed game for live predictions.
    latest_completed = completed.iloc[-1] if len(completed) else None
    team_state_rows = []
    for team in teams.itertuples():
        state = states[int(team.team_id)]
        season = int(state["season"] or CURRENT_SEASON)
        pre = _pregame_state(
            state, int(team.team_id), season,
            date.today(), season_stats, rating_lookup, league_defaults,
        )
        # _pregame_state caps rest at 7; live prediction recalculates from the
        # actual upcoming date, so expose the raw last-game date as well.
        prior = season_stats.get((int(team.team_id), season - 1), {})
        team_state_rows.append({
            **pre,
            "season": season,
            "abbreviation": team.abbreviation,
            "display_name": team.display_name,
            "last_game_date": state["last_game_date"].isoformat() if state["last_game_date"] else None,
            "streak": season_stats.get((int(team.team_id), season), {}).get("streak", "-"),
            "wins": state["season_wins"],
            "losses": state["season_losses"],
            "recent_results": [r["win"] for r in state["results"]],
            "prior_season": season - 1,
            "prior_win_pct": float(prior.get("win_pct", 0.5)),
        })
    team_state = pd.DataFrame(team_state_rows).sort_values("abbreviation")

    if latest_completed is not None:
        latest_date = latest_completed["game_date"]
    else:
        latest_date = None
    state_payload = {
        "generated_at": utc_now_iso(),
        "current_season": CURRENT_SEASON,
        "season_label": _season_label(CURRENT_SEASON),
        "latest_game_date": latest_date.isoformat() if latest_date else None,
        "feature_columns": FEATURE_COLUMNS,
        "teams": {
            int(row["team_id"]): {
                key: (value if not isinstance(value, (pd.Timestamp,)) else value.isoformat())
                for key, value in row.items() if key != "team_id"
            }
            for _, row in team_state.iterrows()
        },
    }
    return features_df, season_stats_df, state_payload


def run_feature_engineering() -> dict:
    ensure_dirs()
    teams = pd.read_csv(PROCESSED_DIR / "teams.csv")
    games = pd.read_csv(PROCESSED_DIR / "games.csv")
    ratings = pd.read_csv(PROCESSED_DIR / "team_ratings.csv")
    games["game_date"] = pd.to_datetime(games["game_date"]).dt.date

    features, team_seasons, state_payload = build_features(games, teams, ratings)
    features.to_csv(PROCESSED_DIR / "features.csv", index=False)
    team_seasons.to_csv(PROCESSED_DIR / "team_seasons.csv", index=False)
    write_json(PROCESSED_DIR / "team_state.json", state_payload)

    metadata = {
        "generated_at": utc_now_iso(),
        "rows": int(len(features)),
        "feature_columns": FEATURE_COLUMNS,
        "by_season": {
            str(int(season)): int(count)
            for season, count in features["season"].value_counts().sort_index().items()
        },
        "splits": {
            split: int(count) for split, count in features["split"].value_counts().items()
        },
        "leakage_policy": (
            "Features are snapshotted before tip-off. Rolling windows, Elo, rest, and "
            "season-to-date records exclude the current game. Only prior-season team "
            "ratings are used as model inputs."
        ),
        "source_notes": [
            "Team availability/injuries are not included.",
            "Current-season advanced ratings are used for display only, never as model features.",
        ],
    }
    write_json(PROCESSED_DIR / "feature_manifest.json", metadata)
    log.info("Built %s feature rows with %s columns", len(features), len(FEATURE_COLUMNS))
    return metadata


def main() -> None:
    parser = argparse.ArgumentParser(description="Build pregame features")
    parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    print(json.dumps(run_feature_engineering(), indent=2))


if __name__ == "__main__":
    main()
