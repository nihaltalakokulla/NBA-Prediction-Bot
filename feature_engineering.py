"""Build leakage-safe pregame features.

Usage:
    python feature_engineering.py
"""

from __future__ import annotations

import json
import logging

from backend.data.feature_engineering import run_feature_engineering


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    metadata = run_feature_engineering()
    print(json.dumps({
        "rows": metadata["rows"],
        "feature_columns": len(metadata["feature_columns"]),
        "splits": metadata["splits"],
        "generated_at": metadata["generated_at"],
    }, indent=2))
    print("Next: python train_model.py")


if __name__ == "__main__":
    main()
