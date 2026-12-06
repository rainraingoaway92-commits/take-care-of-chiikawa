"""SQLAlchemy ORM models for player accounts, pets and minigame scores."""

from datetime import datetime

from sqlalchemy import (
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from .database import Base


class Player(Base):
    __tablename__ = "players"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(32), nullable=False, unique=True, index=True)
    password_hash = Column(String(255), nullable=False)
    token_hash = Column(String(64), nullable=True, unique=True, index=True)
    token_expires_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    save = relationship("PetSave", back_populates="player", uselist=False, cascade="all, delete-orphan")
    high_scores = relationship(
        "HighScore", back_populates="player", cascade="all, delete-orphan"
    )


class PetSave(Base):
    """All persistent pet/profile information for one player (1:1 with Player)."""

    __tablename__ = "pet_saves"

    id = Column(Integer, primary_key=True)
    player_id = Column(Integer, ForeignKey("players.id"), nullable=False, unique=True)
    pet_name = Column(String(24), nullable=False, default="Chiikawa")
    character = Column(String(24), nullable=True)
    level = Column(Integer, nullable=False, default=1)
    xp = Column(Integer, nullable=False, default=0)
    coins = Column(Integer, nullable=False, default=120)
    fullness = Column(Integer, nullable=False, default=72)
    happiness = Column(Integer, nullable=False, default=75)
    cleanliness = Column(Integer, nullable=False, default=78)
    energy = Column(Integer, nullable=False, default=80)
    best_star = Column(Integer, nullable=False, default=0)  # Sky Jump
    best_balloon = Column(Integer, nullable=False, default=0)  # Sky Hop
    best_cloud = Column(Integer, nullable=False, default=0)  # Cloud Pass
    best_food = Column(Integer, nullable=False, default=0)  # Food Drop
    feed_count = Column(Integer, nullable=False, default=0)
    play_count = Column(Integer, nullable=False, default=0)
    last_daily = Column(String(16), nullable=True)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    player = relationship("Player", back_populates="save")


class HighScore(Base):
    """One row per player+game — always stores the player's best score."""

    __tablename__ = "high_scores"
    __table_args__ = (UniqueConstraint("player_id", "game_id", name="uq_player_game"),)

    id = Column(Integer, primary_key=True)
    player_id = Column(Integer, ForeignKey("players.id"), nullable=False, index=True)
    game_id = Column(String(32), nullable=False)  # skyjump, skyhop, cloudpass, fooddrop
    score = Column(Integer, nullable=False, default=0)
    achieved_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    player = relationship("Player", back_populates="high_scores")


Index("ix_high_scores_score", HighScore.game_id, HighScore.score.desc())
