"""Train, calibrate, evaluate, and persist the NBA matchup models.

Chronological protocol:
  train      2018-19 .. 2024-25
  validation 2025-26
  test       2026-27 (games completed at collection time)

The deployed model is fitted on train, calibrated on validation, and never sees
the test season. Backtest predictions from the test season seed prediction history.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import logging
import math
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from lightgbm import LGBMClassifier
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.isotonic import IsotonicRegression
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.metrics import (
    accuracy_score,
    brier_score_loss,
    f1_score,
    log_loss,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from xgboost import XGBClassifier

from backend.config import ARTIFACT_DIR, PROCESSED_DIR, TEST_SEASON, TRAIN_END_SEASON, VALIDATION_SEASON
from backend.data.feature_engineering import FEATURE_COLUMNS, FEATURE_LABELS
from backend.data.sources import utc_now_iso, write_json

log = logging.getLogger(__name__)
RANDOM_STATE = 42
ARTIFACT_VERSION = "v1"
LABEL_NAMES = {2018: "2017-18", 2019: "2018-19", 2020: "2019-20", 2021: "2020-21",
               2022: "2021-22", 2023: "2022-23", 2024: "2023-24", 2025: "2024-25",
               2026: "2025-26", 2027: "2026-27"}


def _clip_probabilities(probabilities: np.ndarray) -> np.ndarray:
    return np.clip(np.asarray(probabilities, dtype=float), 0.001, 0.999)


def _metric_block(y_true: np.ndarray, probabilities: np.ndarray) -> dict[str, float | int]:
    probabilities = _clip_probabilities(probabilities)
    predictions = (probabilities >= 0.5).astype(int)
    block: dict[str, float | int] = {
        "accuracy": round(float(accuracy_score(y_true, predictions)), 4),
        "precision": round(float(precision_score(y_true, predictions, zero_division=0)), 4),
        "recall": round(float(recall_score(y_true, predictions, zero_division=0)), 4),
        "f1": round(float(f1_score(y_true, predictions, zero_division=0)), 4),
        "log_loss": round(float(log_loss(y_true, probabilities, labels=[0, 1])), 4),
        "brier": round(float(brier_score_loss(y_true, probabilities)), 4),
        "roc_auc": round(float(roc_auc_score(y_true, probabilities)), 4),
        "games": int(len(y_true)),
    }
    return block


def _calibration_table(y_true: np.ndarray, probabilities: np.ndarray, bins: int = 10) -> list[dict]:
    edges = np.linspace(0.0, 1.0, bins + 1)
    index = np.digitize(probabilities, edges[1:-1], right=False)
    rows = []
    for bucket in range(bins):
        mask = index == bucket
        if not mask.any():
            continue
        rows.append({
            "bin_low": round(float(edges[bucket]), 2),
            "bin_high": round(float(edges[bucket + 1]), 2),
            "bin_center": round(float((edges[bucket] + edges[bucket + 1]) / 2), 2),
            "predicted": round(float(probabilities[mask].mean()), 4),
            "observed": round(float(y_true[mask].mean()), 4),
            "count": int(mask.sum()),
        })
    return rows


def _expected_calibration_error(table: list[dict], total: int) -> float:
    if not total:
        return 0.0
    return round(sum(abs(row["observed"] - row["predicted"]) * row["count"] for row in table) / total, 4)


def _friendly_name(feature: str) -> str:
    prefix = ""
    base = feature
    if feature.endswith("_diff"):
        prefix = "Δ "
        base = feature[:-5]
    elif feature.startswith("home_"):
        prefix = "Home "
        base = feature[5:]
    elif feature.startswith("away_"):
        prefix = "Away "
        base = feature[5:]
    return f"{prefix}{FEATURE_LABELS.get(base, base.replace('_', ' ').title())}"


def _feature_importance(model: Any) -> list[dict]:
    estimator = model.named_steps["clf"] if isinstance(model, Pipeline) else model
    if hasattr(estimator, "feature_importances_"):
        values = np.asarray(estimator.feature_importances_, dtype=float)
    elif hasattr(estimator, "coef_"):
        values = np.abs(np.asarray(estimator.coef_[0], dtype=float))
    else:
        return []
    values = values / values.sum() if values.sum() else values
    rows = [
        {
            "feature": feature,
            "label": _friendly_name(feature),
            "importance": round(float(value), 5),
        }
        for feature, value in zip(FEATURE_COLUMNS, values)
    ]
    return sorted(rows, key=lambda row: row["importance"], reverse=True)


def _build_candidates() -> dict[str, Any]:
    return {
        "Logistic Regression": Pipeline([
            ("scaler", StandardScaler()),
            ("clf", LogisticRegression(C=0.35, max_iter=3000, solver="lbfgs",
                                       random_state=RANDOM_STATE)),
        ]),
        "Random Forest": RandomForestClassifier(
            n_estimators=500, min_samples_leaf=25, max_features="sqrt",
            n_jobs=-1, random_state=RANDOM_STATE,
        ),
        "XGBoost": XGBClassifier(
            n_estimators=450, learning_rate=0.025, max_depth=4, subsample=0.8,
            colsample_bytree=0.8, reg_lambda=2.0, min_child_weight=8,
            eval_metric="logloss", n_jobs=-1, random_state=RANDOM_STATE,
            verbosity=0,
        ),
        "LightGBM": LGBMClassifier(
            n_estimators=500, learning_rate=0.025, num_leaves=24,
            min_child_samples=35, subsample=0.85, colsample_bytree=0.8,
            reg_lambda=2.0, random_state=RANDOM_STATE, verbose=-1, n_jobs=-1,
        ),
    }


def _fit_isotonic(probabilities: np.ndarray, y_true: np.ndarray) -> IsotonicRegression:
    calibrator = IsotonicRegression(out_of_bounds="clip", y_min=0.001, y_max=0.999)
    calibrator.fit(_clip_probabilities(probabilities), y_true)
    return calibrator


def _score_models(train: pd.DataFrame, test: pd.DataFrame) -> tuple[dict, dict]:
    margin_pipeline = Pipeline([
        ("scaler", StandardScaler()),
        ("reg", Ridge(alpha=8.0, random_state=RANDOM_STATE)),
    ])
    total_pipeline = Pipeline([
        ("scaler", StandardScaler()),
        ("reg", Ridge(alpha=8.0, random_state=RANDOM_STATE)),
    ])
    train_margin = train["home_score"] - train["away_score"]
    train_total = train["home_score"] + train["away_score"]
    margin_pipeline.fit(train[FEATURE_COLUMNS], train_margin)
    total_pipeline.fit(train[FEATURE_COLUMNS], train_total)

    predicted_margin = margin_pipeline.predict(test[FEATURE_COLUMNS])
    predicted_total = np.clip(total_pipeline.predict(test[FEATURE_COLUMNS]), 185, 285)
    predicted_margin = np.clip(predicted_margin, -30, 30)
    predicted_home = np.round((predicted_total + predicted_margin) / 2).astype(int)
    predicted_away = np.round((predicted_total - predicted_margin) / 2).astype(int)

    def mae(actual: np.ndarray, predicted: np.ndarray) -> float:
        return round(float(np.mean(np.abs(actual - predicted))), 3)

    metrics = {
        "home_score_mae": mae(test["home_score"].to_numpy(), predicted_home),
        "away_score_mae": mae(test["away_score"].to_numpy(), predicted_away),
        "margin_mae": mae((test["home_score"] - test["away_score"]).to_numpy(), predicted_margin),
        "total_mae": mae((test["home_score"] + test["away_score"]).to_numpy(), predicted_total),
        "test_games": int(len(test)),
    }
    return {
        "margin_model": margin_pipeline,
        "total_model": total_pipeline,
        "metrics": metrics,
    }, metrics


def _factor_explainer(train: pd.DataFrame) -> dict:
    """A standardized linear model used only to rank directional factors.

    The production probability always comes from the selected, calibrated model.
    Contributions from this surrogate are descriptive, not a probability split.
    """
    scaler = StandardScaler().fit(train[FEATURE_COLUMNS])
    transformed = scaler.transform(train[FEATURE_COLUMNS])
    explainer = LogisticRegression(C=0.35, max_iter=3000, solver="lbfgs",
                                   random_state=RANDOM_STATE)
    explainer.fit(transformed, train["home_win"])
    return {
        "feature_columns": FEATURE_COLUMNS,
        "coefficients": [round(float(value), 6) for value in explainer.coef_[0]],
        "intercept": round(float(explainer.intercept_[0]), 6),
        "mean": [round(float(value), 6) for value in scaler.mean_],
        "scale": [round(float(value), 6) for value in scaler.scale_],
    }


def _data_fingerprint(features: pd.DataFrame) -> str:
    stable = features.sort_values("game_id").reset_index(drop=True)
    hashed = pd.util.hash_pandas_object(stable, index=False).to_numpy()
    return hashlib.sha256(hashed.tobytes()).hexdigest()


def train(force: bool = False) -> dict:
    started = time.time()
    features = pd.read_csv(PROCESSED_DIR / "features.csv")
    for column in FEATURE_COLUMNS + ["home_win", "home_score", "away_score"]:
        features[column] = pd.to_numeric(features[column], errors="coerce")
    features = features.dropna(subset=FEATURE_COLUMNS + ["home_win"]).copy()
    features["home_win"] = features["home_win"].astype(int)

    fingerprint = _data_fingerprint(features)
    metadata_path = ARTIFACT_DIR / "latest" / "metadata.json"
    if metadata_path.exists() and not force:
        try:
            previous = json.loads(metadata_path.read_text(encoding="utf-8"))
            if previous.get("data_fingerprint") == fingerprint:
                log.info("Training data unchanged; reusing model %s", previous.get("model_version"))
                return previous
        except (OSError, json.JSONDecodeError):
            pass

    train_df = features[features["split"] == "train"].copy()
    validation_df = features[features["split"] == "validation"].copy()
    test_df = features[features["split"] == "test"].copy()
    if len(train_df) < 1000 or len(validation_df) < 100:
        raise ValueError("Insufficient chronological data for training/validation")
    if len(test_df) < 30:
        raise ValueError("Insufficient held-out test games for evaluation")

    X_train, y_train = train_df[FEATURE_COLUMNS], train_df["home_win"].to_numpy()
    X_val, y_val = validation_df[FEATURE_COLUMNS], validation_df["home_win"].to_numpy()
    X_test, y_test = test_df[FEATURE_COLUMNS], test_df["home_win"].to_numpy()

    candidates: list[dict] = []
    best_name, best_model, best_calibrator = None, None, None
    best_val_logloss = math.inf
    for name, model in _build_candidates().items():
        log.info("Fitting %s", name)
        model.fit(X_train, y_train)
        raw_val = _clip_probabilities(model.predict_proba(X_val)[:, 1])
        raw_test = _clip_probabilities(model.predict_proba(X_test)[:, 1])
        val_metrics = _metric_block(y_val, raw_val)
        calibrator = _fit_isotonic(raw_val, y_val)
        calibrated_val = _clip_probabilities(calibrator.predict(raw_val))
        calibrated_test = _clip_probabilities(calibrator.predict(raw_test))
        test_metrics = _metric_block(y_test, calibrated_test)
        candidates.append({
            "name": name,
            "validation": val_metrics,
            "calibrated_validation": _metric_block(y_val, calibrated_val),
            "test": test_metrics,
            "raw_test": _metric_block(y_test, raw_test),
            "calibration_method": "isotonic",
        })
        log.info("%s val logloss %.4f | test accuracy %.3f | test logloss %.4f",
                 name, val_metrics["log_loss"], test_metrics["accuracy"], test_metrics["log_loss"])
        if val_metrics["log_loss"] < best_val_logloss:
            best_val_logloss = val_metrics["log_loss"]
            best_name, best_model, best_calibrator = name, model, calibrator

    assert best_name and best_model and best_calibrator
    raw_test = _clip_probabilities(best_model.predict_proba(X_test)[:, 1])
    calibrated_test = _clip_probabilities(best_calibrator.predict(raw_test))
    headline = _metric_block(y_test, calibrated_test)
    calibration_table = _calibration_table(y_test, calibrated_test)
    headline["calibration_error"] = _expected_calibration_error(calibration_table, len(y_test))
    headline["test_season"] = LABEL_NAMES.get(TEST_SEASON, str(TEST_SEASON))

    # Per-season diagnostics: 2026 and 2027 are out of sample for this fit.
    raw_all = _clip_probabilities(best_model.predict_proba(features[FEATURE_COLUMNS])[:, 1])
    calibrated_all = _clip_probabilities(best_calibrator.predict(raw_all))
    by_season = []
    for season in sorted(features["season"].unique()):
        mask = features["season"] == season
        block = _metric_block(features.loc[mask, "home_win"].to_numpy(), calibrated_all[mask])
        block.update({
            "season": int(season),
            "season_label": LABEL_NAMES.get(int(season), str(season)),
            "sample": ("in_sample" if season <= TRAIN_END_SEASON
                       else ("validation" if season == VALIDATION_SEASON else "test")),
        })
        by_season.append(block)

    score_bundle, score_metrics = _score_models(train_df, test_df)
    explainer = _factor_explainer(train_df)
    importance = _feature_importance(best_model)
    version = f"courtside-{ARTIFACT_VERSION}-{datetime.now(timezone.utc):%Y%m%d}-{fingerprint[:8]}"

    metrics = {
        "model_version": version,
        "trained_at": utc_now_iso(),
        "best_model": best_name,
        "selection_rule": "Lowest uncalibrated validation log loss",
        "headline": headline,
        "candidates": candidates,
        "calibration": calibration_table,
        "by_season": by_season,
        "feature_importance": importance,
        "score_model": score_metrics,
        "training": {
            "train_games": int(len(train_df)),
            "validation_games": int(len(validation_df)),
            "test_games": int(len(test_df)),
            "train_seasons": sorted(int(s) for s in train_df["season"].unique()),
            "validation_season": VALIDATION_SEASON,
            "test_season": TEST_SEASON,
            "train_date_range": [str(train_df["date"].min()), str(train_df["date"].max())],
            "test_date_range": [str(test_df["date"].min()), str(test_df["date"].max())],
            "feature_count": len(FEATURE_COLUMNS),
            "home_win_rate_test": round(float(y_test.mean()), 4),
        },
        "models_compared": [candidate["name"] for candidate in candidates],
        "artifacts": {
            "probability_model": "model.joblib",
            "calibration": "isotonic regression (validation season)",
        },
        "notes": [
            "Probabilities are estimates, not guarantees.",
            "The deployed model never trains on the 2026-27 test season.",
            "Feature explanations are directional signals from a surrogate linear model.",
            "Player injuries, trades, and lineup news are not modeled.",
            "Scores are independent regression estimates adjusted for winner coherence.",
        ],
        "generated_in_seconds": round(time.time() - started, 2),
    }

    artifact = {
        "version": version,
        "feature_columns": FEATURE_COLUMNS,
        "model": best_model,
        "calibrator": best_calibrator,
        "score_models": score_bundle,
        "explainer": explainer,
        "headline": headline,
        "score_metrics": score_metrics,
        "best_model": best_name,
        "trained_at": metrics["trained_at"],
        "data_fingerprint": fingerprint,
    }

    latest = ARTIFACT_DIR / "latest"
    latest.mkdir(parents=True, exist_ok=True)
    joblib.dump(artifact, latest / "model.joblib", compress=3)
    write_json(latest / "metrics.json", metrics)
    write_json(latest / "metadata.json", {
        "model_version": version,
        "best_model": best_name,
        "trained_at": metrics["trained_at"],
        "data_fingerprint": fingerprint,
        "feature_columns": FEATURE_COLUMNS,
        "train_games": metrics["training"]["train_games"],
        "validation_games": metrics["training"]["validation_games"],
        "test_games": metrics["training"]["test_games"],
        "test_season": TEST_SEASON,
        "headline": headline,
    })

    # Backtest history: real predictions with known results, clearly labelled.
    history_rows = []
    for idx, row in test_df.iterrows():
        position = test_df.index.get_loc(idx)
        probability = float(calibrated_test[position])
        margin = float(score_bundle["margin_model"].predict(
            pd.DataFrame([row[FEATURE_COLUMNS].astype(float)])
        )[0])
        total = float(np.clip(score_bundle["total_model"].predict(
            pd.DataFrame([row[FEATURE_COLUMNS].astype(float)])
        )[0], 185, 285))
        margin = float(np.clip(margin, -30, 30))
        if probability >= 0.5 and margin < 1:
            margin = 1.0
        if probability < 0.5 and margin > -1:
            margin = -1.0
        home_score = int(round((total + margin) / 2))
        away_score = int(round((total - margin) / 2))
        winner = row["home_team"] if probability >= 0.5 else row["away_team"]
        correct = int((probability >= 0.5) == bool(row["home_win"]))
        game_dt = datetime.fromisoformat(f"{row['date']}T17:00:00+00:00")
        history_rows.append({
            "prediction_id": f"backtest-{row['game_id']}",
            "created_at": (game_dt - timedelta(hours=3)).isoformat(),
            "game_id": row["game_id"],
            "game_date": row["date"],
            "season": int(row["season"]),
            "home_team_id": int(row["home_team_id"]),
            "away_team_id": int(row["away_team_id"]),
            "home_team": row["home_team"],
            "away_team": row["away_team"],
            "home_win_probability": round(probability, 4),
            "away_win_probability": round(1 - probability, 4),
            "predicted_winner": winner,
            "predicted_winner_home": int(probability >= 0.5),
            "predicted_home_score": home_score,
            "predicted_away_score": away_score,
            "actual_home_score": int(row["home_score"]),
            "actual_away_score": int(row["away_score"]),
            "correct": correct,
            "model_version": version,
            "source": "backtest",
        })
    pd.DataFrame(history_rows).to_csv(PROCESSED_DIR / "backtest_predictions.csv", index=False)

    log.info("Saved %s (%s). Test accuracy %.3f, log loss %.4f, Brier %.4f",
             version, best_name, headline["accuracy"], headline["log_loss"], headline["brier"])
    return metrics


def main() -> None:
    parser = argparse.ArgumentParser(description="Train and evaluate NBA prediction models")
    parser.add_argument("--force", action="store_true", help="Retrain even if data is unchanged")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    result = train(force=args.force)
    print(json.dumps({
        "model_version": result["model_version"],
        "best_model": result["best_model"],
        "headline": result["headline"],
    }, indent=2))


if __name__ == "__main__":
    main()
