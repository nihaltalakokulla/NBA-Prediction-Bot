"""Reusable live prediction API around the trained, calibrated model."""

from __future__ import annotations

import json
import logging
import threading
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

import joblib
import numpy as np
import pandas as pd

from backend.config import ARTIFACT_DIR, CURRENT_SEASON, PROCESSED_DIR
from backend.data.feature_engineering import FEATURE_COLUMNS, FEATURE_LABELS, make_matchup_features
from backend.data.sources import utc_now_iso

log = logging.getLogger(__name__)
EASTERN = ZoneInfo("America/New_York")
ARTIFACT_PATH = ARTIFACT_DIR / "latest" / "model.joblib"
METRICS_PATH = ARTIFACT_DIR / "latest" / "metrics.json"


class ModelNotReadyError(RuntimeError):
    """No trained artifact is available."""


class UnknownTeamError(ValueError):
    """The requested team does not exist."""


class PredictionInputError(ValueError):
    """The matchup input is invalid."""


class ModelBundle:
    """Thread-safe lazy loader for model artifacts and reference data."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._artifact: dict | None = None
        self._metrics: dict | None = None
        self._artifact_mtime: float = 0.0
        self._teams: pd.DataFrame | None = None
        self._teams_mtime: float = 0.0
        self._season_stats: pd.DataFrame | None = None
        self._state: dict | None = None
        self._state_mtime: float = 0.0

    def artifact(self) -> dict:
        with self._lock:
            if not ARTIFACT_PATH.exists():
                raise ModelNotReadyError(
                    "No trained model found. Run `python train_model.py` before predicting."
                )
            mtime = ARTIFACT_PATH.stat().st_mtime
            if self._artifact is None or mtime != self._artifact_mtime:
                self._artifact = joblib.load(ARTIFACT_PATH)
                self._artifact_mtime = mtime
                log.info("Loaded model %s", self._artifact.get("version"))
            return self._artifact

    def metrics(self) -> dict:
        if not METRICS_PATH.exists():
            raise ModelNotReadyError("Model metrics are missing; retrain the model.")
        if self._metrics is None:
            self._metrics = json.loads(METRICS_PATH.read_text(encoding="utf-8"))
        return self._metrics

    def teams(self) -> pd.DataFrame:
        with self._lock:
            path = PROCESSED_DIR / "teams.csv"
            if not path.exists():
                raise ModelNotReadyError("Team metadata is missing. Run the data pipeline.")
            mtime = path.stat().st_mtime
            if self._teams is None or mtime != self._teams_mtime:
                self._teams = pd.read_csv(path)
                self._teams_mtime = mtime
            return self._teams

    def season_stats(self) -> pd.DataFrame:
        if self._season_stats is None:
            path = PROCESSED_DIR / "team_seasons.csv"
            if not path.exists():
                raise ModelNotReadyError("Team season stats are missing. Run feature engineering.")
            self._season_stats = pd.read_csv(path)
        return self._season_stats

    def team_state(self) -> dict:
        with self._lock:
            path = PROCESSED_DIR / "team_state.json"
            if not path.exists():
                raise ModelNotReadyError("Team state is missing. Run feature engineering.")
            mtime = path.stat().st_mtime
            if self._state is None or mtime != self._state_mtime:
                self._state = json.loads(path.read_text(encoding="utf-8"))
                self._state_mtime = mtime
            return self._state


BUNDLE = ModelBundle()


def _team_payload(row: Any) -> dict:
    return {
        "id": int(row.team_id),
        "abbreviation": row.abbreviation,
        "display_name": row.display_name,
        "short_name": getattr(row, "short_name", row.display_name),
        "location": getattr(row, "location", ""),
        "conference": row.conference,
        "color": row.color,
        "alternate_color": row.alternate_color,
        "slug": row.slug,
    }


def find_team(identifier: str | int) -> tuple[dict, dict]:
    teams = BUNDLE.teams()
    query = str(identifier).strip().lower()
    for row in teams.itertuples():
        if query in {
            str(row.team_id), row.abbreviation.lower(), row.display_name.lower(),
            row.slug.lower(), row.short_name.lower(), row.location.lower(),
        }:
            state = BUNDLE.team_state()["teams"].get(str(int(row.team_id)))
            if state is None:
                raise UnknownTeamError(f"No current state available for {row.display_name}")
            return _team_payload(row), state
    raise UnknownTeamError(f"Unknown NBA team: {identifier}")


def _rest_state(state: dict, reference_date: date) -> dict:
    updated = dict(state)
    last_game = state.get("last_game_date")
    if last_game:
        days = (reference_date - date.fromisoformat(last_game)).days
        rest = min(7, max(1, days))
    else:
        rest = 7
    updated["rest_days"] = rest
    updated["b2b"] = int(rest <= 1)
    return updated


def _sigmoid(value: float) -> float:
    return 1.0 / (1.0 + np.exp(-value))


def _calibration_context(probability: float) -> dict:
    metrics = BUNDLE.metrics()
    table = metrics.get("calibration", [])
    chosen = None
    for row in table:
        if row["bin_low"] <= probability < row["bin_high"]:
            chosen = row
            break
    if chosen is None and table:
        chosen = min(table, key=lambda row: abs(row["bin_center"] - probability))
    if chosen is None:
        return {"available": False, "sample_size": 0}
    return {
        "available": True,
        "bin_low": chosen["bin_low"],
        "bin_high": chosen["bin_high"],
        "observed_rate": chosen["observed"],
        "sample_size": chosen["count"],
        "predicted_rate": chosen["predicted"],
    }


def _confidence(probability: float) -> dict:
    margin = abs(probability - 0.5)
    context = _calibration_context(probability)
    level = "High" if margin >= 0.18 else ("Medium" if margin >= 0.08 else "Low")
    metrics = BUNDLE.metrics()
    calibration_error = metrics.get("headline", {}).get("calibration_error", 0.0)
    if calibration_error > 0.08 and level == "High":
        level = "Medium"
    if context.get("sample_size", 0) < 15 and level == "High":
        level = "Medium"
    score = round(min(95.0, 50.0 + margin * 100.0), 1)
    if context.get("available"):
        observed = context["observed_rate"]
        note = (
            f"In held-out 2026-27 games, predictions in the "
            f"{int(context['bin_low'] * 100)}–{int(context['bin_high'] * 100)}% band "
            f"were correct {observed * 100:.0f}% of the time (n={context['sample_size']})."
        )
    else:
        note = "Calibration sample is not available for this probability band."
    return {
        "level": level,
        "score": score,
        "basis": (
            f"Probability margin ({margin * 100:.0f} points from a coin flip) plus "
            f"held-out calibration error of {calibration_error * 100:.1f}%."
        ),
        "calibration": context,
        "note": note,
    }


FACTOR_GROUPS = [
    ("team_strength", "Team strength", ("elo",)),
    ("recent_form", "Recent form", ("win_pct_10", "season_win_pct")),
    ("scoring", "Scoring & margin", ("point_diff_10", "ppg_10", "opp_ppg_10")),
    ("rest", "Rest & schedule", ("rest_days", "b2b", "games_played")),
    ("prior_offense", "Prior-season offense", ("prior_ortg",)),
    ("prior_defense", "Prior-season defense", ("prior_drtg",)),
    ("pace", "Playing style", ("prior_pace",)),
]


def _build_factors(home_pre: dict, away_pre: dict, explainer: dict, home: dict, away: dict) -> list[dict]:
    home_values = make_matchup_features(home_pre, away_pre)
    coefficients = dict(zip(explainer["feature_columns"], explainer["coefficients"]))
    means = dict(zip(explainer["feature_columns"], explainer["mean"]))
    scales = dict(zip(explainer["feature_columns"], explainer["scale"]))
    factors: list[dict] = []

    for key, label, bases in FACTOR_GROUPS:
        contribution = 0.0
        for base in bases:
            for feature in FEATURE_COLUMNS:
                if feature == "elo_diff" and base == "elo":
                    pass
                feature_base = feature
                if feature.endswith("_diff"):
                    feature_base = feature[:-5]
                elif feature.startswith("home_"):
                    feature_base = feature[5:]
                elif feature.startswith("away_"):
                    feature_base = feature[5:]
                if feature_base != base:
                    continue
                z = (float(home_values[feature]) - means[feature]) / (scales[feature] or 1.0)
                contribution += coefficients[feature] * z
        if abs(contribution) < 0.015:
            continue
        edge = (_sigmoid(contribution) - 0.5) * 100
        details = {
            "team_strength": (
                f"Elo: {home['abbreviation']} {home_pre['elo']:.0f} · "
                f"{away['abbreviation']} {away_pre['elo']:.0f}"
            ),
            "recent_form": (
                f"Last 10: {home['abbreviation']} {int(home_pre['win_pct_10'] * 10)}-"
                f"{10 - int(home_pre['win_pct_10'] * 10)} · {away['abbreviation']} "
                f"{int(away_pre['win_pct_10'] * 10)}-{10 - int(away_pre['win_pct_10'] * 10)}"
            ),
            "scoring": (
                f"Last-10 point differential: {home['abbreviation']} "
                f"{home_pre['point_diff_10']:+.1f} · {away['abbreviation']} "
                f"{away_pre['point_diff_10']:+.1f}"
            ),
            "rest": (
                f"{home['abbreviation']} {home_pre['rest_days']} day(s) rest"
                f"{' (back-to-back)' if home_pre['b2b'] else ''} · "
                f"{away['abbreviation']} {away_pre['rest_days']} day(s) rest"
                f"{' (back-to-back)' if away_pre['b2b'] else ''}"
            ),
            "prior_offense": (
                f"Prior-season ORtg: {home['abbreviation']} {home_pre['prior_ortg']:.1f} · "
                f"{away['abbreviation']} {away_pre['prior_ortg']:.1f}"
            ),
            "prior_defense": (
                f"Prior-season DRtg: {home['abbreviation']} {home_pre['prior_drtg']:.1f} · "
                f"{away['abbreviation']} {away_pre['prior_drtg']:.1f} (lower is better)"
            ),
            "pace": (
                f"Prior-season pace: {home['abbreviation']} {home_pre['prior_pace']:.1f} · "
                f"{away['abbreviation']} {away_pre['prior_pace']:.1f}"
            ),
        }
        factors.append({
            "key": key,
            "label": label,
            "detail": details[key],
            "contribution": round(float(contribution), 4),
            "edge": round(float(edge), 1),
            "favors": "home" if contribution > 0 else "away",
            "team": home["abbreviation"] if contribution > 0 else away["abbreviation"],
            "impact": round(float(abs(edge)), 1),
        })

    intercept = float(explainer.get("intercept", 0.0))
    if intercept > 0.01:
        edge = (_sigmoid(intercept) - 0.5) * 100
        factors.append({
            "key": "home_court",
            "label": "Home-court advantage",
            "detail": f"{home['display_name']} are playing at home.",
            "contribution": round(intercept, 4),
            "edge": round(float(edge), 1),
            "favors": "home",
            "team": home["abbreviation"],
            "impact": round(float(edge), 1),
        })
    return sorted(factors, key=lambda item: item["impact"], reverse=True)[:6]


def _comparison(home: dict, away: dict, home_state: dict, away_state: dict) -> list[dict]:
    stats = BUNDLE.season_stats()
    current = stats[stats["season"] == CURRENT_SEASON].set_index("team_id")

    def value(team_id: int, column: str, fallback: Any = None) -> Any:
        if team_id not in current.index:
            return fallback
        raw = current.loc[team_id, column]
        if pd.isna(raw):
            return fallback
        return raw

    rows = [
        ("Record", "wins", "record", True, "int"),
        ("Win %", "win_pct", "pct", True, "pct"),
        ("Points / game", "points_per_game", "decimal", True, "dec1"),
        ("Points allowed", "opp_points_per_game", "decimal", False, "dec1"),
        ("Offensive rating", "off_rating", "decimal", True, "dec1"),
        ("Defensive rating", "def_rating", "decimal", False, "dec1"),
        ("Net rating", "net_rating", "decimal", True, "signed"),
        ("Pace", "pace", "decimal", True, "dec1"),
        ("Last 10", "last10_win_pct", "last10", True, "pct"),
    ]
    comparison = []
    for label, column, kind, higher_better, fmt in rows:
        home_value = value(home["id"], column)
        away_value = value(away["id"], column)
        if column == "wins":
            home_display = f"{int(value(home['id'], 'wins', 0))}-{int(value(home['id'], 'losses', 0))}"
            away_display = f"{int(value(away['id'], 'wins', 0))}-{int(value(away['id'], 'losses', 0))}"
        elif column == "last10_win_pct":
            hw = int(value(home["id"], "last10_wins", 0) or 0)
            hl = int(value(home["id"], "last10_losses", 0) or 0)
            aw = int(value(away["id"], "last10_wins", 0) or 0)
            al = int(value(away["id"], "last10_losses", 0) or 0)
            home_display, away_display = f"{hw}-{hl}", f"{aw}-{al}"
        elif fmt == "pct":
            home_display = f"{(home_value or 0) * 100:.1f}%"
            away_display = f"{(away_value or 0) * 100:.1f}%"
        elif fmt == "signed":
            home_display = f"{(home_value or 0):+.1f}"
            away_display = f"{(away_value or 0):+.1f}"
        elif fmt == "dec1":
            home_display = f"{(home_value or 0):.1f}"
            away_display = f"{(away_value or 0):.1f}"
        else:
            home_display = str(home_value)
            away_display = str(away_value)
        if home_value is None or away_value is None or pd.isna(home_value) or pd.isna(away_value):
            favors = None
        elif higher_better:
            favors = "home" if home_value > away_value else ("away" if away_value > home_value else None)
        else:
            favors = "home" if home_value < away_value else ("away" if away_value < home_value else None)
        comparison.append({
            "label": label,
            "home_value": home_display,
            "away_value": away_display,
            "favors": favors,
        })
    return comparison


def _predicted_scores(artifact: dict, feature_vector: pd.DataFrame, probability: float) -> tuple[int, int]:
    score_models = artifact["score_models"]
    margin = float(score_models["margin_model"].predict(feature_vector)[0])
    total = float(score_models["total_model"].predict(feature_vector)[0])
    total = float(np.clip(total, 185, 285))
    margin = float(np.clip(margin, -30, 30))
    if probability >= 0.5 and margin < 1:
        margin = 1.0
    if probability < 0.5 and margin > -1:
        margin = -1.0
    home_score = int(round((total + margin) / 2))
    away_score = int(round((total - margin) / 2))
    if home_score == away_score:
        if probability >= 0.5:
            home_score += 1
        else:
            away_score += 1
    return home_score, away_score


def predict_game(
    home_team: str | int,
    away_team: str | int,
    *,
    reference_date: date | None = None,
    upcoming_game_id: str | None = None,
    upcoming_game_date: str | None = None,
) -> dict:
    """Predict a matchup using only pregame information.

    `home_team` and `away_team` accept an ESPN team id, abbreviation, slug, or name.
    The home/away designation is part of the model input; swapping teams changes
    the feature vector, the probability, and the predicted score.
    """
    artifact = BUNDLE.artifact()
    home, home_state = find_team(home_team)
    away, away_state = find_team(away_team)
    if home["id"] == away["id"]:
        raise PredictionInputError("Choose two different teams")

    state_payload = BUNDLE.team_state()
    if upcoming_game_date:
        reference = date.fromisoformat(upcoming_game_date[:10])
    else:
        reference = reference_date or datetime.now(EASTERN).date()

    home_pre = _rest_state(home_state, reference)
    away_pre = _rest_state(away_state, reference)
    feature_values = make_matchup_features(home_pre, away_pre)
    feature_vector = pd.DataFrame([feature_values], columns=FEATURE_COLUMNS)

    raw_probability = float(artifact["model"].predict_proba(feature_vector)[0, 1])
    probability = float(np.clip(artifact["calibrator"].predict([raw_probability])[0], 0.01, 0.99))
    away_probability = 1.0 - probability
    predicted_winner = home if probability >= 0.5 else away
    home_score, away_score = _predicted_scores(artifact, feature_vector, probability)
    if probability >= 0.5 and home_score < away_score:
        home_score, away_score = away_score, home_score
    if probability < 0.5 and away_score < home_score:
        home_score, away_score = away_score, home_score

    warnings: list[str] = []
    if home_pre["games_played"] < 3 or away_pre["games_played"] < 3:
        warnings.append(
            "One or both teams have fewer than three games this season; "
            "recent form carries more uncertainty."
        )
    if home_pre["games_played"] == 0 or away_pre["games_played"] == 0:
        warnings.append(
            "At least one team has not played this season. Prior-season baselines are used."
        )
    if state_payload.get("latest_game_date") and reference > date.fromisoformat(state_payload["latest_game_date"]):
        gap = (reference - date.fromisoformat(state_payload["latest_game_date"])).days
        if gap > 14:
            warnings.append(f"League data is {gap} days old; run the update pipeline before relying on this prediction.")
    if not upcoming_game_id:
        warnings.append("This is a hypothetical matchup; it is not tied to a scheduled game.")

    metrics = BUNDLE.metrics()
    headline = metrics.get("headline", {})
    factors = _build_factors(home_pre, away_pre, artifact["explainer"], home, away)
    confidence = _confidence(probability)

    home_recent = [bool(x) for x in home_state.get("recent_results", [])]
    away_recent = [bool(x) for x in away_state.get("recent_results", [])]
    return {
        "home_team": home,
        "away_team": away,
        "home_win_probability": round(probability, 4),
        "away_win_probability": round(away_probability, 4),
        "predicted_winner": predicted_winner,
        "predicted_home_score": home_score,
        "predicted_away_score": away_score,
        "confidence": confidence,
        "factors": factors,
        "comparison": _comparison(home, away, home_pre, away_pre),
        "recent_form": {
            "home": {
                "results": home_recent,
                "streak": home_state.get("streak", "-"),
                "last_10": f"{sum(home_recent)}-{len(home_recent) - sum(home_recent)}",
            },
            "away": {
                "results": away_recent,
                "streak": away_state.get("streak", "-"),
                "last_10": f"{sum(away_recent)}-{len(away_recent) - sum(away_recent)}",
            },
        },
        "model": {
            "version": artifact["version"],
            "algorithm": artifact["best_model"],
            "test_accuracy": headline.get("accuracy"),
            "test_log_loss": headline.get("log_loss"),
            "test_brier": headline.get("brier"),
            "test_games": headline.get("games"),
            "test_season": headline.get("test_season"),
        },
        "prediction_timestamp": utc_now_iso(),
        "data_as_of": state_payload.get("latest_game_date"),
        "reference_date": reference.isoformat(),
        "upcoming_game_id": upcoming_game_id,
        "upcoming_game_date": upcoming_game_date,
        "warnings": warnings,
        "disclaimer": (
            "Model probability is an estimate from historical data, not a guarantee. "
            "Injuries, lineup changes, and trades are not modeled."
        ),
    }
