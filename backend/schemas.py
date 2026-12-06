"""Pydantic request/response schemas for the REST API."""

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class AuthRequest(BaseModel):
    username: str = Field(min_length=3, max_length=32)
    password: str = Field(min_length=4, max_length=72)


class HighScoreOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    game_id: str
    score: int
    achieved_at: datetime


class PetProfileOut(BaseModel):
    pet_name: str
    character: Optional[str] = None
    level: int
    xp: int
    coins: int
    fullness: int
    happiness: int
    cleanliness: int
    energy: int
    best_star: int
    best_balloon: int
    best_cloud: int = 0
    best_food: int = 0
    feed_count: int
    play_count: int
    last_daily: Optional[str] = None
    updated_at: datetime


class PlayerOut(BaseModel):
    id: int
    username: str
    created_at: datetime
    profile: PetProfileOut
    high_scores: list[HighScoreOut]


class NeighborPetOut(BaseModel):
    """Public pet info shown when visiting another player."""

    player_id: int
    username: str
    pet_name: str
    character: Optional[str] = None
    level: int
    fullness: int
    happiness: int
    cleanliness: int
    energy: int
    updated_at: datetime


class AuthResponse(BaseModel):
    token: str
    player: PlayerOut


class SaveIn(BaseModel):
    """Fields the frontend is allowed to persist."""

    pet_name: str = Field(default="Chiikawa", max_length=24)
    character: Optional[str] = Field(default=None, max_length=24)
    level: int = Field(default=1, ge=1)
    xp: int = Field(default=0, ge=0)
    coins: int = Field(default=120, ge=0)
    fullness: int = Field(default=72, ge=0, le=100)
    happiness: int = Field(default=75, ge=0, le=100)
    cleanliness: int = Field(default=78, ge=0, le=100)
    energy: int = Field(default=80, ge=0, le=100)
    best_star: int = Field(default=0, ge=0)
    best_balloon: int = Field(default=0, ge=0)
    best_cloud: int = Field(default=0, ge=0)
    best_food: int = Field(default=0, ge=0)
    feed_count: int = Field(default=0, ge=0)
    play_count: int = Field(default=0, ge=0)
    last_daily: Optional[str] = Field(default=None, max_length=16)


class HighScoreIn(BaseModel):
    game_id: str = Field(min_length=1, max_length=32)
    score: int = Field(ge=0)
