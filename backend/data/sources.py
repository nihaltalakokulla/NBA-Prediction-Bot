"""HTTP source adapters with retries, polite delays, and local cache metadata."""

from __future__ import annotations

import json
import logging
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import requests

from backend.config import ESPN_SCHEDULE_URL, ESPN_TEAMS_URL, HTTP_HEADERS

log = logging.getLogger(__name__)


class SourceError(RuntimeError):
    """Raised when an upstream data source cannot be read."""


def _session() -> requests.Session:
    session = requests.Session()
    session.headers.update(HTTP_HEADERS)
    return session


def fetch_json(url: str, *, params: dict[str, Any] | None = None,
               retries: int = 4, timeout: int = 30) -> dict[str, Any]:
    last_error: Exception | None = None
    for attempt in range(retries):
        try:
            response = _session().get(url, params=params, timeout=timeout)
            response.raise_for_status()
            return response.json()
        except Exception as exc:  # noqa: BLE001 - retried and re-raised below
            last_error = exc
            wait = 1.5 * (2 ** attempt)
            log.warning("Request failed (%s/%s): %s; retrying in %.1fs",
                        attempt + 1, retries, exc, wait)
            time.sleep(wait)
    raise SourceError(f"Could not fetch {url}: {last_error}")


def fetch_text(url: str, *, retries: int = 4, timeout: int = 45) -> str:
    last_error: Exception | None = None
    for attempt in range(retries):
        try:
            response = _session().get(url, timeout=timeout)
            response.raise_for_status()
            response.encoding = response.apparent_encoding or "utf-8"
            return response.text
        except Exception as exc:  # noqa: BLE001
            last_error = exc
            wait = 2.0 * (2 ** attempt)
            log.warning("Request failed (%s/%s): %s; retrying in %.1fs",
                        attempt + 1, retries, exc, wait)
            time.sleep(wait)
    raise SourceError(f"Could not fetch {url}: {last_error}")


def read_json(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")


def fetch_teams() -> dict[str, Any]:
    return fetch_json(ESPN_TEAMS_URL)


def fetch_schedule(team_id: str, season: int) -> dict[str, Any]:
    return fetch_json(ESPN_SCHEDULE_URL.format(team_id=team_id), params={"season": season})


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()
