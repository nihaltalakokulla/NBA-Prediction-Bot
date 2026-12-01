"""Central configuration and filesystem paths for Courtside Lab."""

from __future__ import annotations

import os
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT_DIR / "data"
RAW_DIR = DATA_DIR / "raw"
PROCESSED_DIR = DATA_DIR / "processed"
ARTIFACT_DIR = ROOT_DIR / "models" / "artifacts"
FRONTEND_DIST = ROOT_DIR / "frontend" / "dist"
DB_PATH = Path(os.environ.get("NBA_DB_PATH", DATA_DIR / "nba.db"))

# ESPN season labels are the calendar year in which the season ends.
# 2027 == the 2026-27 season. 2017 is collected only as warm-up data.
COLLECT_SEASONS: tuple[int, ...] = tuple(range(2017, 2028))
TRAIN_SEASONS: tuple[int, ...] = tuple(range(2018, 2028))
CURRENT_SEASON = 2027
TRAIN_END_SEASON = 2025
VALIDATION_SEASON = 2026
TEST_SEASON = 2027

HTTP_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/126.0 Safari/537.36"
    ),
    "Accept": "application/json, text/html;q=0.9, */*;q=0.8",
}

ESPN_TEAMS_URL = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams"
ESPN_SCHEDULE_URL = (
    "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/{team_id}/schedule"
)
BREF_SEASON_URL = "https://www.basketball-reference.com/leagues/NBA_{season}.html"

LEAGUE_AVERAGE_POSSESSIONS = 99.0
HOME_COURT_ELO = 100.0
ELO_K = 20.0

CONFERENCE_BY_ABBR = {
    **{abbr: "East" for abbr in (
        "ATL", "BOS", "BKN", "CHA", "CHI", "CLE", "DET", "IND", "MIA", "MIL",
        "NY", "ORL", "PHI", "TOR", "WSH",
    )},
    **{abbr: "West" for abbr in (
        "DAL", "DEN", "GS", "HOU", "LAC", "LAL", "MEM", "MIN", "NO", "OKC",
        "PHX", "POR", "SAC", "SA", "UTAH",
    )},
}

# Basketball Reference abbreviations that differ from ESPN's.
BR_TO_ESPN_ABBR = {"BKN": "BKN", "CHA": "CHA", "GS": "GS", "NO": "NO", "NY": "NY",
                   "SA": "SA", "UTAH": "UTAH", "WSH": "WSH"}


def ensure_dirs() -> None:
    for directory in (
        DATA_DIR, RAW_DIR, PROCESSED_DIR, ARTIFACT_DIR,
        RAW_DIR / "schedules", RAW_DIR / "bref",
    ):
        directory.mkdir(parents=True, exist_ok=True)
