"""Clean raw payloads into processed CSVs.

Usage:
    python clean_data.py
"""

from __future__ import annotations

import json
import logging

from backend.data.clean_data import clean_all


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    metadata = clean_all()
    print(json.dumps(metadata, indent=2))
    print("Next: python feature_engineering.py")


if __name__ == "__main__":
    main()
