"""Model contract tests: probabilities, winner coherence, and matchup sensitivity."""

from __future__ import annotations

import pytest

from backend.models.predictor import predict_game

BOSTON = 2
NEW_YORK = 18


@pytest.fixture(scope="module")
def first():
    return predict_game(BOSTON, NEW_YORK)


def test_probabilities_are_valid_and_sum_to_one(first):
    home = first["home_win_probability"]
    away = first["away_win_probability"]
    assert 0 < home < 1
    assert 0 < away < 1
    assert home + away == pytest.approx(1.0, abs=1e-6)


def test_predicted_winner_matches_higher_probability(first):
    if first["home_win_probability"] >= first["away_win_probability"]:
        assert first["predicted_winner"]["id"] == first["home_team"]["id"]
    else:
        assert first["predicted_winner"]["id"] == first["away_team"]["id"]
    assert first["predicted_home_score"] > 0
    assert first["predicted_away_score"] > 0
    assert first["predicted_home_score"] != first["predicted_away_score"]


def test_projected_score_agrees_with_pick(first):
    home_favored = first["home_win_probability"] >= 0.5
    if home_favored:
        assert first["predicted_home_score"] > first["predicted_away_score"]
    else:
        assert first["predicted_away_score"] > first["predicted_home_score"]


def test_result_contains_factors_comparison_and_form(first):
    assert len(first["factors"]) >= 3
    assert all(factor["favors"] in {"home", "away"} for factor in first["factors"])
    assert len(first["comparison"]) >= 6
    assert len(first["recent_form"]["home"]["results"]) <= 10
    assert first["confidence"]["level"] in {"High", "Medium", "Low"}
    assert first["disclaimer"]
    assert first["model"]["algorithm"]


def test_swapping_home_court_changes_the_prediction(first):
    swapped = predict_game(NEW_YORK, BOSTON)
    # Home court and rest states make the matchup asymmetric.
    assert swapped["home_win_probability"] != pytest.approx(first["home_win_probability"])
    assert swapped["home_team"]["id"] == NEW_YORK
    assert swapped["away_team"]["id"] == BOSTON
    assert swapped["home_win_probability"] + swapped["away_win_probability"] == pytest.approx(
        1.0, abs=1e-6
    )


def test_changing_opponent_changes_the_prediction(first):
    golden_state = 9
    other = predict_game(BOSTON, golden_state)
    assert other["away_team"]["id"] == golden_state
    assert other["home_win_probability"] != pytest.approx(first["home_win_probability"])


def test_unknown_team_is_rejected():
    with pytest.raises((ValueError, KeyError, LookupError)):
        predict_game(999999, BOSTON)
