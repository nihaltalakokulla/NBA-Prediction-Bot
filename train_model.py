"""Train, calibrate, and save the matchup prediction model.

Training is skipped automatically when the processed feature fingerprint has not
changed. Use --force to retrain anyway.

Usage:
    python train_model.py
    python train_model.py --force
"""

from __future__ import annotations

import argparse
import json
import logging

from backend.models.train import train


def main() -> None:
    parser = argparse.ArgumentParser(description="Train and evaluate the NBA model")
    parser.add_argument("--force", action="store_true", help="Retrain even if data is unchanged")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    result = train(force=args.force)
    print(json.dumps({
        "model_version": result.get("model_version"),
        "best_model": result.get("best_model"),
        "headline": result.get("headline"),
    }, indent=2))


if __name__ == "__main__":
    main()
