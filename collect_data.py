"""Collect (and cache) NBA schedules, results, teams, and advanced ratings.

Usage:
    python collect_data.py
    python collect_data.py --refresh
    python collect_data.py --seasons 2026,2027 --workers 4
"""

from __future__ import annotations

import argparse
import logging

from backend.config import COLLECT_SEASONS
from backend.data.collect_data import collect_all


def main() -> None:
    parser = argparse.ArgumentParser(description="Fetch raw NBA data into data/raw")
    parser.add_argument("--refresh", action="store_true", help="Re-download cached files")
    parser.add_argument(
        "--seasons",
        default="",
        help="Comma-separated seasons as ending calendar years (e.g. 2026,2027)",
    )
    parser.add_argument("--workers", type=int, default=6, help="Parallel schedule downloads")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

    seasons = COLLECT_SEASONS
    if args.seasons:
        seasons = tuple(int(value.strip()) for value in args.seasons.split(",") if value.strip())

    manifest = collect_all(seasons, refresh=args.refresh, workers=args.workers)
    print("Collection complete.")
    print(f"Seasons: {', '.join(str(season) for season in seasons)}")
    print(f"Files tracked: {len(manifest.get('files', {}))}")
    print("Next: python clean_data.py")


if __name__ == "__main__":
    main()
