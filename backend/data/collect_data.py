"""Collect and cache NBA schedules, results, teams, and advanced team ratings.

Primary source: ESPN's public site API (no key, no scraping of rendered pages).
Secondary source: Basketball Reference advanced team table (one page per season),
fetched politely and cached. Raw payloads are kept so cleaning is reproducible.
"""

from __future__ import annotations

import argparse
import json
import logging
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from threading import Lock

from backend.config import COLLECT_SEASONS, RAW_DIR, ensure_dirs
from backend.data.sources import (
    SourceError,
    fetch_schedule,
    fetch_teams,
    fetch_text,
    read_json,
    utc_now_iso,
    write_json,
)
from backend.config import BREF_SEASON_URL

log = logging.getLogger(__name__)
_manifest_lock = Lock()


def _load_manifest() -> dict:
    path = RAW_DIR / "manifest.json"
    if path.exists():
        try:
            return read_json(path)
        except (json.JSONDecodeError, OSError):
            pass
    return {"sources": {}, "files": {}, "created_at": utc_now_iso()}


def _save_manifest(manifest: dict) -> None:
    manifest["updated_at"] = utc_now_iso()
    write_json(RAW_DIR / "manifest.json", manifest)


def _record(manifest: dict, key: str, payload: dict) -> None:
    with _manifest_lock:
        manifest["files"][key] = payload
        _save_manifest(manifest)


def _age_hours(path: Path) -> float:
    if not path.exists():
        return float("inf")
    modified = datetime.fromtimestamp(path.stat().st_mtime, tz=timezone.utc)
    return (datetime.now(timezone.utc) - modified).total_seconds() / 3600


def collect_teams(*, refresh: bool = False) -> Path:
    path = RAW_DIR / "teams.json"
    manifest = _load_manifest()
    if path.exists() and not refresh:
        log.info("Teams cache hit: %s", path.name)
        return path
    payload = fetch_teams()
    write_json(path, payload)
    _record(manifest, "teams", {"source": "ESPN teams API", "fetched_at": utc_now_iso()})
    log.info("Collected %s teams", len(payload["sports"][0]["leagues"][0]["teams"]))
    return path


def collect_schedules(
    seasons: tuple[int, ...] = COLLECT_SEASONS,
    *,
    refresh: bool = False,
    workers: int = 6,
    cache_hours: float = 6.0,
) -> list[Path]:
    """Fetch every team's season schedule. 30 requests per season, deduped later."""
    ensure_dirs()
    teams_payload = read_json(collect_teams())
    team_ids = [
        str(item["team"]["id"])
        for item in teams_payload["sports"][0]["leagues"][0]["teams"]
    ]
    manifest = _load_manifest()
    outputs: list[Path] = []
    jobs: list[tuple[str, int, Path]] = []
    current_year = datetime.now(timezone.utc).year

    for season in seasons:
        folder = RAW_DIR / "schedules" / f"season_{season}"
        folder.mkdir(parents=True, exist_ok=True)
        for team_id in team_ids:
            path = folder / f"team_{team_id}.json"
            is_current = season >= current_year
            stale = _age_hours(path) > cache_hours
            if path.exists() and not refresh and not (is_current and stale):
                outputs.append(path)
                continue
            # A completed past season is immutable; never re-download it.
            if path.exists() and not refresh and not is_current:
                outputs.append(path)
                continue
            jobs.append((team_id, season, path))

    if not jobs:
        log.info("All %s schedule files are cached", len(outputs))
        return sorted(outputs)

    log.info("Fetching %s schedule files (%s cached)", len(jobs), len(outputs))
    failures: list[str] = []

    def _job(team_id: str, season: int, path: Path) -> tuple[Path, int]:
        payload = fetch_schedule(team_id, season)
        # Write to a temp file first so an interrupted run never leaves corrupt JSON.
        temp = path.with_suffix(".tmp")
        write_json(temp, payload)
        temp.replace(path)
        return path, len(payload.get("events", []))

    with ThreadPoolExecutor(max_workers=workers) as pool:
        futures = {pool.submit(_job, *job): job for job in jobs}
        for future in as_completed(futures):
            job = futures[future]
            try:
                path, count = future.result()
                outputs.append(path)
                _record(manifest, f"schedules/{path.parent.name}/{path.name}", {
                    "source": "ESPN team schedule API",
                    "season": job[1],
                    "team_id": job[0],
                    "events": count,
                    "fetched_at": utc_now_iso(),
                })
            except Exception as exc:  # noqa: BLE001
                failures.append(f"{job[1]}/team {job[0]}: {exc}")
                log.error("Schedule fetch failed for season %s team %s: %s",
                          job[1], job[0], exc)
    if failures:
        raise SourceError(f"{len(failures)} schedule downloads failed: {failures[:5]}")
    log.info("Collected %s schedule files", len(outputs))
    return sorted(outputs)


def collect_bref_ratings(
    seasons: tuple[int, ...] = COLLECT_SEASONS,
    *,
    refresh: bool = False,
    delay_seconds: float = 1.2,
) -> list[Path]:
    """Fetch one advanced-stats page per season. Cached; current season refreshed."""
    ensure_dirs()
    folder = RAW_DIR / "bref"
    folder.mkdir(parents=True, exist_ok=True)
    manifest = _load_manifest()
    outputs: list[Path] = []
    current_year = datetime.now(timezone.utc).year
    for season in seasons:
        path = folder / f"NBA_{season}.html"
        needed = not path.exists() or refresh
        if season >= current_year and _age_hours(path) > 6:
            needed = True
        if not needed:
            outputs.append(path)
            continue
        try:
            html = fetch_text(BREF_SEASON_URL.format(season=season))
            temp = path.with_suffix(".tmp")
            temp.write_text(html, encoding="utf-8")
            temp.replace(path)
            _record(manifest, f"bref/NBA_{season}.html", {
                "source": "Basketball Reference league advanced stats",
                "season": season,
                "fetched_at": utc_now_iso(),
            })
            outputs.append(path)
            log.info("Collected Basketball Reference %s advanced team table", season)
            time.sleep(delay_seconds)
        except Exception as exc:  # noqa: BLE001
            log.error("Basketball Reference season %s failed: %s", season, exc)
            if path.exists():
                outputs.append(path)
    log.info("Basketball Reference cache ready: %s pages", len(outputs))
    return outputs


def collect_all(
    seasons: tuple[int, ...] = COLLECT_SEASONS,
    *,
    refresh: bool = False,
    workers: int = 6,
) -> dict:
    ensure_dirs()
    started = time.time()
    collect_teams(refresh=refresh)
    collect_schedules(seasons, refresh=refresh, workers=workers)
    collect_bref_ratings(seasons, refresh=refresh)
    manifest = _load_manifest()
    manifest["last_full_collection"] = utc_now_iso()
    manifest["seasons"] = list(seasons)
    manifest["notes"] = [
        "ESPN schedule data covers regular-season games only.",
        "Basketball Reference pages are cached and fetched at a polite rate.",
        "Box-score player availability is not collected; it is not used by the model.",
    ]
    _save_manifest(manifest)
    log.info("Collection finished in %.1fs", time.time() - started)
    return manifest


def main() -> None:
    parser = argparse.ArgumentParser(description="Collect NBA data into data/raw")
    parser.add_argument("--refresh", action="store_true", help="Re-download cached files")
    parser.add_argument("--seasons", type=str, default="", help="Comma-separated season years")
    parser.add_argument("--workers", type=int, default=6)
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    seasons = COLLECT_SEASONS
    if args.seasons:
        seasons = tuple(int(s.strip()) for s in args.seasons.split(",") if s.strip())
    collect_all(seasons, refresh=args.refresh, workers=args.workers)


if __name__ == "__main__":
    main()
