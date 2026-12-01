"""Incremental data refresh: collect, clean, rebuild features, train if needed, sync DB.

This is the routine update command. It refreshes only the active season from the
network, rebuilds the processed tables, lets the trainer skip retraining when the
feature fingerprint is unchanged, and syncs SQLite (including resolving pending
predictions whose games have since been played).

Usage:
    python update_data.py
    python update_data.py --skip-collect
    python update_data.py --force-train
    python update_data.py --no-train
"""

from __future__ import annotations

import argparse
import json
import logging
import time
from datetime import datetime, timezone

from backend.config import CURRENT_SEASON
from backend.data.clean_data import clean_all
from backend.data.collect_data import collect_bref_ratings, collect_schedules, collect_teams
from backend.data.feature_engineering import run_feature_engineering
from backend.database.sync import bootstrap_database
from backend.models.train import train

log = logging.getLogger(__name__)


def main() -> None:
    parser = argparse.ArgumentParser(description="Incrementally update Courtside Lab data")
    parser.add_argument("--skip-collect", action="store_true", help="Use only cached raw data")
    parser.add_argument("--force-train", action="store_true", help="Retrain even if unchanged")
    parser.add_argument("--no-train", action="store_true", help="Rebuild data but do not train")
    parser.add_argument("--workers", type=int, default=6)
    args = parser.parse_args()

    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    started = time.time()
    collection_error: str | None = None

    if not args.skip_collect:
        try:
            log.info("Refreshing the active season (%s)", CURRENT_SEASON)
            collect_teams(refresh=True)
            collect_schedules((CURRENT_SEASON,), refresh=True, workers=args.workers)
            collect_bref_ratings((CURRENT_SEASON,), refresh=True)
        except Exception as exc:  # noqa: BLE001
            # A source outage should not destroy a working local build: fall back
            # to the cached payloads and report the problem explicitly.
            collection_error = str(exc)
            log.error("Live refresh failed; continuing with cached data: %s", exc)

    metadata = clean_all()
    feature_metadata = run_feature_engineering()

    model_summary = None
    if not args.no_train:
        model_result = train(force=args.force_train)
        model_summary = {
            "version": model_result.get("model_version"),
            "best_model": model_result.get("best_model"),
            "accuracy": model_result.get("headline", {}).get("accuracy"),
            "log_loss": model_result.get("headline", {}).get("log_loss"),
            "trained_at": model_result.get("trained_at"),
        }

    bootstrap_database(seed_history=True)

    summary = {
        "updated_at": datetime.now(timezone.utc).isoformat(),
        "current_season": CURRENT_SEASON,
        "live_refresh": not args.skip_collect,
        "collection_error": collection_error,
        "games_total": metadata.get("games_total"),
        "games_completed": metadata.get("games_completed"),
        "upcoming_games": metadata.get("upcoming_games"),
        "latest_game_date": metadata.get("latest_game_date"),
        "feature_rows": feature_metadata.get("rows"),
        "split_counts": feature_metadata.get("splits"),
        "model": model_summary,
        "elapsed_seconds": round(time.time() - started, 1),
    }
    print(json.dumps(summary, indent=2))
    if collection_error:
        print("\nWARNING: live collection failed. Cached data was used; see the error above.")
    print("\nRestart the API to pick up a newly trained model if it changed.")


if __name__ == "__main__":
    main()
