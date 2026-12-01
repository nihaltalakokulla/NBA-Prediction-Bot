"""Clean raw source payloads into canonical teams, games, and ratings tables."""

from __future__ import annotations

import argparse
import json
import logging
import re
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

import pandas as pd
from bs4 import BeautifulSoup, Comment

from backend.config import (
    CONFERENCE_BY_ABBR,
    PROCESSED_DIR,
    RAW_DIR,
    ensure_dirs,
)
from backend.data.sources import read_json, utc_now_iso, write_json

log = logging.getLogger(__name__)
EASTERN = ZoneInfo("America/New_York")

# Basketball Reference has used several abbreviations over the years.
BR_ALIASES = {
    "BRK": "BKN", "BKN": "BKN", "CHO": "CHA", "CHA": "CHA",
    "GSW": "GS", "GS": "GS", "NOP": "NO", "NO": "NO",
    "NYK": "NY", "NY": "NY", "PHO": "PHX", "PHX": "PHX",
    "SAS": "SA", "SA": "SA", "UTA": "UTAH", "UTAH": "UTAH",
    "WAS": "WSH", "WSH": "WSH",
}


def load_teams() -> pd.DataFrame:
    payload = read_json(RAW_DIR / "teams.json")
    rows = []
    for item in payload["sports"][0]["leagues"][0]["teams"]:
        team = item["team"]
        abbr = team["abbreviation"]
        rows.append({
            "team_id": int(team["id"]),
            "abbreviation": abbr,
            "display_name": team.get("displayName") or team["name"],
            "short_name": team.get("shortDisplayName") or team.get("name"),
            "location": team.get("location", ""),
            "name": team.get("name", ""),
            "slug": team.get("slug", ""),
            "color": f"#{team.get('color', '555555')}",
            "alternate_color": f"#{team.get('alternateColor', '999999')}",
            "conference": CONFERENCE_BY_ABBR.get(abbr, "Unknown"),
        })
    teams = pd.DataFrame(rows).sort_values("display_name").reset_index(drop=True)
    if len(teams) != 30:
        raise ValueError(f"Expected 30 teams from ESPN, received {len(teams)}")
    if teams["conference"].eq("Unknown").any():
        raise ValueError("Unmapped conference abbreviation in team metadata")
    return teams


def _parse_utc(value: str) -> datetime:
    return datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(timezone.utc)


def parse_schedule_file(path: Path, season: int, team_lookup: dict[int, str]) -> list[dict]:
    payload = read_json(path)
    rows: list[dict] = []
    for event in payload.get("events", []):
        competitions = event.get("competitions") or []
        if not competitions:
            continue
        comp = competitions[0]
        season_type = str((event.get("seasonType") or {}).get("id", "2"))
        if season_type != "2":
            continue
        competitors = comp.get("competitors", [])
        if len(competitors) != 2:
            continue
        home = next((c for c in competitors if c.get("homeAway") == "home"), None)
        away = next((c for c in competitors if c.get("homeAway") == "away"), None)
        if not home or not away:
            continue
        try:
            home_id = int(home["team"]["id"])
            away_id = int(away["team"]["id"])
        except (KeyError, TypeError, ValueError):
            continue
        if home_id not in team_lookup or away_id not in team_lookup:
            continue
        status_type = (comp.get("status") or {}).get("type") or {}
        status = status_type.get("name") or "STATUS_UNKNOWN"
        completed = bool(status_type.get("completed")) and status == "STATUS_FINAL"
        home_score = away_score = home_win = None
        if completed:
            try:
                home_score = int(round(float(home["score"]["value"])))
                away_score = int(round(float(away["score"]["value"])))
            except (KeyError, TypeError, ValueError, AttributeError):
                completed = False
            if completed and home_score != away_score:
                home_win = int(home_score > away_score)
        dt_utc = _parse_utc(event["date"])
        rows.append({
            "game_id": str(event["id"]),
            "date_utc": dt_utc.isoformat(),
            "game_date": dt_utc.astimezone(EASTERN).date().isoformat(),
            "season": season,
            "season_type": "regular",
            "status": status,
            "completed": completed,
            "home_team_id": home_id,
            "away_team_id": away_id,
            "home_score": home_score,
            "away_score": away_score,
            "home_win": home_win,
            "neutral_site": bool(comp.get("neutralSite", False)),
            "venue": ((comp.get("venue") or {}).get("fullName") or ""),
            "source": "ESPN",
        })
    return rows


def load_games(teams: pd.DataFrame) -> pd.DataFrame:
    lookup = dict(zip(teams["team_id"], teams["abbreviation"]))
    rows: list[dict] = []
    schedule_root = RAW_DIR / "schedules"
    files = sorted(schedule_root.glob("season_*/team_*.json"))
    if not files:
        raise FileNotFoundError("No raw schedules found. Run collect_data.py first.")
    for path in files:
        match = re.search(r"season_(\d{4})", str(path))
        if not match:
            continue
        rows.extend(parse_schedule_file(path, int(match.group(1)), lookup))

    games = pd.DataFrame(rows)
    if games.empty:
        raise ValueError("No games parsed from raw schedules")
    # The same game appears in both teams' schedules. Keep one copy.
    duplicate_ids = games["game_id"][games["game_id"].duplicated()].unique()
    for game_id in duplicate_ids:
        variants = games[games["game_id"] == game_id]
        if variants[["home_team_id", "away_team_id", "game_date"]].drop_duplicates().shape[0] > 1:
            raise ValueError(f"Conflicting duplicate game metadata for {game_id}")
    games = (games.sort_values(["date_utc", "game_id"])
                  .drop_duplicates("game_id", keep="first")
                  .reset_index(drop=True))
    # Postponed games are excluded: their rescheduled replacement has a new event id.
    games = games[games["status"] != "STATUS_POSTPONED"].copy()
    games["home_win"] = pd.to_numeric(games["home_win"], errors="coerce")
    games["home_score"] = pd.to_numeric(games["home_score"], errors="coerce")
    games["away_score"] = pd.to_numeric(games["away_score"], errors="coerce")
    games["completed"] = games["completed"].astype(bool)
    games["season"] = games["season"].astype(int)
    games["game_date"] = pd.to_datetime(games["game_date"])
    return games


def _unwrap_commented_tables(html: str) -> str:
    soup = BeautifulSoup(html, "lxml")
    for comment in soup.find_all(string=lambda text: isinstance(text, Comment)):
        if "advanced-team" in comment:
            replacement = BeautifulSoup(comment, "lxml")
            comment.replace_with(replacement)
    return str(soup)


def parse_bref_ratings(path: Path, season: int, team_lookup: dict[str, int]) -> list[dict]:
    html = _unwrap_commented_tables(path.read_text(encoding="utf-8"))
    soup = BeautifulSoup(html, "lxml")
    table = soup.find("table", id="advanced-team")
    if table is None:
        log.warning("No advanced-team table in %s", path.name)
        return []
    rows = []
    for tr in table.select("tbody tr"):
        team_cell = (
            tr.find("th", {"data-stat": "team_name"})
            or tr.find("td", {"data-stat": "team_name"})
            or tr.find(["th", "td"], {"data-stat": "team"})
        )
        if team_cell is None:
            continue
        link = team_cell.find("a")
        href = link.get("href", "") if link else ""
        match = re.search(r"/teams/([A-Z]{2,4})/", href)
        if not match:
            continue
        br_abbr = match.group(1)
        espn_abbr = BR_ALIASES.get(br_abbr, br_abbr)
        team_id = team_lookup.get(espn_abbr)

        def number(stat: str) -> float | None:
            cell = tr.find(["td", "th"], {"data-stat": stat})
            if cell is None:
                return None
            raw = cell.get_text(strip=True)
            try:
                return float(raw)
            except ValueError:
                return None

        if team_id is None:
            continue
        rows.append({
            "season": season,
            "team_id": team_id,
            "br_abbreviation": br_abbr,
            "off_rating": number("off_rtg"),
            "def_rating": number("def_rtg"),
            "net_rating": number("net_rtg"),
            "pace": number("pace"),
            "srs": number("srs"),
            "br_wins": number("wins"),
            "br_losses": number("losses"),
        })
    return rows


def load_ratings(teams: pd.DataFrame) -> pd.DataFrame:
    lookup = dict(zip(teams["abbreviation"], teams["team_id"]))
    rows: list[dict] = []
    for path in sorted((RAW_DIR / "bref").glob("NBA_*.html")):
        season = int(path.stem.split("_")[1])
        rows.extend(parse_bref_ratings(path, season, lookup))
    if not rows:
        raise ValueError("No Basketball Reference ratings parsed")
    ratings = pd.DataFrame(rows)
    ratings = ratings.drop_duplicates(["season", "team_id"]).reset_index(drop=True)
    # Ratings must be complete enough for display and prior-season features.
    ratings[["off_rating", "def_rating", "net_rating", "pace"]] = (
        ratings[["off_rating", "def_rating", "net_rating", "pace"]].apply(
            pd.to_numeric, errors="coerce"
        )
    )
    return ratings


def clean_all() -> dict:
    ensure_dirs()
    log.info("Loading team metadata")
    teams = load_teams()
    log.info("Parsing schedules and results")
    games = load_games(teams)
    log.info("Parsing Basketball Reference advanced ratings")
    ratings = load_ratings(teams)

    new_columns = ["home_team", "away_team"]
    games["home_team"] = games["home_team_id"].map(
        dict(zip(teams["team_id"], teams["abbreviation"]))
    )
    games["away_team"] = games["away_team_id"].map(
        dict(zip(teams["team_id"], teams["abbreviation"]))
    )
    games = games[["game_id", "date_utc", "game_date", "season", "season_type", "status",
                   "completed", "home_team_id", "away_team_id", "home_team", "away_team",
                   "home_score", "away_score", "home_win", "neutral_site", "venue", "source"]]

    teams.to_csv(PROCESSED_DIR / "teams.csv", index=False)
    games.to_csv(PROCESSED_DIR / "games.csv", index=False)
    ratings.to_csv(PROCESSED_DIR / "team_ratings.csv", index=False)

    completed = games[games["completed"]].copy()
    metadata = {
        "generated_at": utc_now_iso(),
        "teams": int(len(teams)),
        "games_total": int(len(games)),
        "games_completed": int(len(completed)),
        "upcoming_games": int((~games["completed"]).sum()),
        "seasons": sorted(int(s) for s in games["season"].unique()),
        "latest_game_date": str(completed["game_date"].max().date()) if len(completed) else None,
        "next_game_date": str(games.loc[~games["completed"], "game_date"].min().date())
        if (~games["completed"]).any() else None,
        "sources": {
            "games": "ESPN public site API (regular season)",
            "ratings": "Basketball Reference advanced team table",
        },
        "limitations": [
            "Player-level availability, injuries, and lineups are not modeled.",
            "Preseason and postseason games are excluded from ratings and training.",
            "Ratings for the active season reflect games completed at collection time.",
        ],
    }
    write_json(PROCESSED_DIR / "data_manifest.json", metadata)
    log.info("Wrote %s completed games across %s seasons", len(completed), len(metadata["seasons"]))
    return metadata


def main() -> None:
    parser = argparse.ArgumentParser(description="Clean raw NBA data into processed CSVs")
    parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    print(json.dumps(clean_all(), indent=2))


if __name__ == "__main__":
    main()
