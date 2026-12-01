"""SQLAlchemy schema for teams, games, season stats, and prediction history."""

from __future__ import annotations

from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class Team(Base):
    __tablename__ = "teams"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    abbreviation: Mapped[str] = mapped_column(String(5), index=True)
    display_name: Mapped[str] = mapped_column(String(80))
    short_name: Mapped[str] = mapped_column(String(40))
    location: Mapped[str] = mapped_column(String(50))
    name: Mapped[str] = mapped_column(String(50))
    slug: Mapped[str] = mapped_column(String(60))
    conference: Mapped[str] = mapped_column(String(10), index=True)
    color: Mapped[str] = mapped_column(String(9))
    alternate_color: Mapped[str] = mapped_column(String(9))


class Game(Base):
    __tablename__ = "games"

    id: Mapped[str] = mapped_column(String(30), primary_key=True)
    date_utc: Mapped[str] = mapped_column(String(40), index=True)
    game_date: Mapped[date] = mapped_column(Date, index=True)
    season: Mapped[int] = mapped_column(Integer, index=True)
    season_type: Mapped[str] = mapped_column(String(20), default="regular")
    status: Mapped[str] = mapped_column(String(30))
    completed: Mapped[bool] = mapped_column(Boolean, index=True)
    home_team_id: Mapped[int] = mapped_column(ForeignKey("teams.id"), index=True)
    away_team_id: Mapped[int] = mapped_column(ForeignKey("teams.id"), index=True)
    home_score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    away_score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    home_win: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    neutral_site: Mapped[bool] = mapped_column(Boolean, default=False)
    venue: Mapped[str] = mapped_column(String(120), default="")
    source: Mapped[str] = mapped_column(String(30), default="ESPN")


class TeamSeasonStat(Base):
    __tablename__ = "team_season_stats"

    team_id: Mapped[int] = mapped_column(ForeignKey("teams.id"), primary_key=True)
    season: Mapped[int] = mapped_column(Integer, primary_key=True)
    games: Mapped[int] = mapped_column(Integer)
    wins: Mapped[int] = mapped_column(Integer)
    losses: Mapped[int] = mapped_column(Integer)
    win_pct: Mapped[float] = mapped_column(Float)
    points_per_game: Mapped[float] = mapped_column(Float)
    opp_points_per_game: Mapped[float] = mapped_column(Float)
    point_diff: Mapped[float] = mapped_column(Float)
    home_wins: Mapped[int] = mapped_column(Integer)
    home_losses: Mapped[int] = mapped_column(Integer)
    away_wins: Mapped[int] = mapped_column(Integer)
    away_losses: Mapped[int] = mapped_column(Integer)
    last10_wins: Mapped[int] = mapped_column(Integer)
    last10_losses: Mapped[int] = mapped_column(Integer)
    last10_win_pct: Mapped[float] = mapped_column(Float)
    streak: Mapped[str] = mapped_column(String(8))
    recent_results: Mapped[str] = mapped_column(String(10), default="")
    off_rating: Mapped[float | None] = mapped_column(Float, nullable=True)
    def_rating: Mapped[float | None] = mapped_column(Float, nullable=True)
    net_rating: Mapped[float | None] = mapped_column(Float, nullable=True)
    pace: Mapped[float | None] = mapped_column(Float, nullable=True)
    srs: Mapped[float | None] = mapped_column(Float, nullable=True)
    conference_rank: Mapped[int | None] = mapped_column(Integer, nullable=True)
    league_rank: Mapped[int | None] = mapped_column(Integer, nullable=True)
    rating_source: Mapped[str] = mapped_column(String(40), default="Basketball Reference")
    updated_at: Mapped[str] = mapped_column(String(40))


class Prediction(Base):
    __tablename__ = "predictions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    season: Mapped[int] = mapped_column(Integer, index=True)
    game_id: Mapped[str | None] = mapped_column(ForeignKey("games.id"), nullable=True, index=True)
    home_team_id: Mapped[int] = mapped_column(ForeignKey("teams.id"), index=True)
    away_team_id: Mapped[int] = mapped_column(ForeignKey("teams.id"), index=True)
    home_win_probability: Mapped[float] = mapped_column(Float)
    away_win_probability: Mapped[float] = mapped_column(Float)
    predicted_winner_id: Mapped[int] = mapped_column(Integer)
    predicted_home_score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    predicted_away_score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    confidence_level: Mapped[str] = mapped_column(String(10))
    confidence_score: Mapped[float] = mapped_column(Float)
    model_version: Mapped[str] = mapped_column(String(60))
    source: Mapped[str] = mapped_column(String(20), default="live", index=True)
    factors_json: Mapped[str] = mapped_column(Text, default="[]")
    reference_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    data_as_of: Mapped[date | None] = mapped_column(Date, nullable=True)
    actual_home_score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    actual_away_score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    actual_winner_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    correct: Mapped[bool | None] = mapped_column(Boolean, nullable=True)

    __table_args__ = (
        Index("ix_predictions_matchup", "home_team_id", "away_team_id"),
    )


class Meta(Base):
    __tablename__ = "meta"

    key: Mapped[str] = mapped_column(String(60), primary_key=True)
    value: Mapped[str] = mapped_column(Text)
