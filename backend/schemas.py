"""Pydantic request models for the public API."""

from __future__ import annotations

from typing import Annotated

from pydantic import BaseModel, Field, model_validator


class PredictRequest(BaseModel):
    home_team_id: Annotated[int | str, Field(description="ESPN team id, abbreviation, or name")]
    away_team_id: Annotated[int | str, Field(description="ESPN team id, abbreviation, or name")]

    @model_validator(mode="after")
    def teams_must_differ(self) -> "PredictRequest":
        if str(self.home_team_id).strip().lower() == str(self.away_team_id).strip().lower():
            raise ValueError("Home and away teams must be different")
        return self


class HealthResponse(BaseModel):
    status: str
    model_ready: bool
    data_as_of: str | None = None
    version: str | None = None
