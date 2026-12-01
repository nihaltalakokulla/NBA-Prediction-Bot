"""Data integrity and leakage guards for the processed feature set."""

from __future__ import annotations

import pandas as pd

from backend.config import CURRENT_SEASON, TEST_SEASON, TRAIN_END_SEASON, VALIDATION_SEASON
from backend.data.feature_engineering import FEATURE_COLUMNS


def test_teams_and_games_are_complete(processed_dir):
    teams = pd.read_csv(processed_dir / "teams.csv")
    games = pd.read_csv(processed_dir / "games.csv")

    assert len(teams) == 30
    assert teams["team_id"].is_unique
    assert games["game_id"].is_unique, "Duplicate games should be collapsed during cleaning"
    assert len(games) > 10_000
    assert set(games["season"].unique()) >= set(range(2017, CURRENT_SEASON + 1))

    completed = games[games["completed"]]
    assert completed["home_score"].notna().all()
    assert completed["away_score"].notna().all()
    assert ((completed["home_score"] >= 0) & (completed["away_score"] >= 0)).all()
    upcoming = games[~games["completed"]]
    assert upcoming["home_score"].isna().all()
    assert upcoming["away_score"].isna().all()


def test_advanced_ratings_cover_every_team(processed_dir):
    ratings = pd.read_csv(processed_dir / "team_ratings.csv")
    assert not ratings.empty
    assert set(ratings["season"].unique()) >= set(range(2017, CURRENT_SEASON + 1))
    for season in ratings["season"].unique():
        season_rows = ratings[ratings["season"] == season]
        assert season_rows["team_id"].nunique() == 30, f"Season {season} ratings are incomplete"
        assert season_rows["off_rating"].between(80, 140).all()
        assert season_rows["def_rating"].between(80, 140).all()


def test_features_have_no_postgame_targets():
    forbidden = {
        "home_score",
        "away_score",
        "home_win",
        "winner_id",
        "margin",
        "total_points",
    }
    assert not (set(FEATURE_COLUMNS) & forbidden)
    assert len(FEATURE_COLUMNS) == len(set(FEATURE_COLUMNS)), "Feature names must be unique"
    assert "elo_diff" in FEATURE_COLUMNS
    assert "home_b2b" in FEATURE_COLUMNS


def test_chronological_splits_never_overlap(processed_dir):
    features = pd.read_csv(processed_dir / "features.csv")
    assert not features.empty
    assert set(features["split"].unique()) == {"train", "validation", "test"}

    train_seasons = set(features.loc[features["split"] == "train", "season"].unique())
    validation_seasons = set(features.loc[features["split"] == "validation", "season"].unique())
    test_seasons = set(features.loc[features["split"] == "test", "season"].unique())

    assert max(train_seasons) == TRAIN_END_SEASON
    assert validation_seasons == {VALIDATION_SEASON}
    assert test_seasons == {TEST_SEASON}
    assert not (train_seasons & validation_seasons)
    assert not (train_seasons & test_seasons)
    assert not (validation_seasons & test_seasons)


def test_pregame_state_is_non_negative(processed_dir):
    features = pd.read_csv(processed_dir / "features.csv")
    for column in ("home_rest_days", "away_rest_days", "home_games_played", "away_games_played"):
        assert (features[column] >= 0).all(), f"{column} should never be negative"
    assert features[FEATURE_COLUMNS].notna().all().all(), "Model features must be complete"
    assert features["home_win"].isin([0, 1]).all()


def test_team_seasons_have_all_thirty_teams(processed_dir):
    team_seasons = pd.read_csv(processed_dir / "team_seasons.csv")
    current = team_seasons[team_seasons["season"] == CURRENT_SEASON]
    assert current["team_id"].nunique() == 30
    assert (current["wins"] + current["losses"] <= 82).all()
