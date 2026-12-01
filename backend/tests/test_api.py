"""API contract tests against an isolated copy of the SQLite database."""

from __future__ import annotations

import pytest


def test_health_reports_ready_model(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["model_ready"] is True
    assert payload["version"]


def test_teams_endpoint_returns_all_thirty(client):
    response = client.get("/api/teams")
    assert response.status_code == 200
    payload = response.json()
    assert len(payload["teams"]) == 30
    abbreviations = {team["abbreviation"] for team in payload["teams"]}
    assert {"BOS", "NY", "LAL", "GS", "OKC"} <= abbreviations
    assert all(team["stats"] is not None for team in payload["teams"])


def test_team_detail_has_games_and_history(client):
    response = client.get("/api/teams/2")
    assert response.status_code == 200
    payload = response.json()
    assert payload["team"]["display_name"] == "Boston Celtics"
    assert payload["recent_games"]
    assert payload["season_history"]
    assert payload["team"]["stats"]["off_rating"] is not None


def test_dashboard_payload_is_complete(client):
    response = client.get("/api/dashboard")
    assert response.status_code == 200
    payload = response.json()
    assert payload["season"] == 2027
    assert len(payload["teams"]) == 30
    assert payload["model"]["headline"]["games"] > 0
    assert payload["data"]["latest_game_date"]
    assert payload["prediction_accuracy"]["resolved"] >= 0


def test_predict_and_persist(client):
    response = client.post(
        "/api/predict",
        json={"home_team_id": 2, "away_team_id": 18},
    )
    assert response.status_code == 200, response.text
    prediction = response.json()
    home = prediction["home_win_probability"]
    away = prediction["away_win_probability"]
    assert 0 < home < 1 and 0 < away < 1
    assert home + away == pytest.approx(1.0, abs=1e-6)
    assert prediction["predicted_winner"]["id"] in {2, 18}
    assert prediction["prediction_id"]
    assert prediction["source"] == "live"
    assert prediction["disclaimer"]
    assert prediction["data_as_of"]

    history = client.get("/api/predictions", params={"team_id": 2, "limit": 50})
    assert history.status_code == 200
    items = history.json()["predictions"]
    assert any(item["id"] == prediction["prediction_id"] for item in items)


def test_same_team_prediction_is_rejected(client):
    response = client.post(
        "/api/predict",
        json={"home_team_id": 2, "away_team_id": 2},
    )
    assert response.status_code == 422


def test_model_performance_has_held_out_metrics(client):
    response = client.get("/api/model/performance")
    assert response.status_code == 200
    payload = response.json()
    assert payload["headline"]["games"] > 0
    assert 0.5 < payload["headline"]["accuracy"] <= 1.0
    assert len(payload["candidates"]) == 4
    assert len(payload["calibration"]) > 0
    assert payload["training"]["validation_season"] == 2026
    assert payload["training"]["test_season"] == 2027
    test_row = next(row for row in payload["by_season"] if row["sample"] == "test")
    assert test_row["season"] == 2027


def test_prediction_history_filters_and_summary(client):
    response = client.get("/api/predictions", params={"limit": 5, "source": "backtest"})
    assert response.status_code == 200
    payload = response.json()
    assert payload["total"] > 0
    assert all(item["source"] == "backtest" for item in payload["predictions"])
    assert len(payload["predictions"]) <= 5

    summary = client.get("/api/predictions/summary")
    assert summary.status_code == 200
    stats = summary.json()
    assert stats["resolved"] > 0
    assert 0 <= stats["correct"] <= stats["resolved"]
    assert 0 < stats["accuracy"] <= 1
