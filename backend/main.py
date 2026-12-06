"""FastAPI backend for Take Care of Chiikawa!

Features:
- Player accounts (register/login/logout) with token auth
- Pet profile + full game save persisted in MySQL via SQLAlchemy
- Per-player minigame high scores (best score per game)

Run:
  uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000
from inside the take-care-of-chiikawa folder.
"""

from __future__ import annotations

import hashlib
import hmac
import os
import secrets
from datetime import datetime, timedelta
from pathlib import Path
from typing import Optional

from fastapi import Depends, FastAPI, Header, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy.orm import Session

from . import config, models, schemas
from .database import get_db, init_db

app = FastAPI(title="Take Care of Chiikawa! API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

init_db()

# Supported minigame ids for high-score submission and leaderboards.
GAME_IDS = {"skyjump", "skyhop", "cloudpass", "fooddrop"}

# --- auth helpers (stdlib only; no extra dependency needed) ---

_PW_ITERATIONS = 120_000


def _hash_password(password: str, salt: Optional[bytes] = None) -> str:
    salt = salt or secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, _PW_ITERATIONS)
    return f"pbkdf2${_PW_ITERATIONS}${salt.hex()}${dk.hex()}"


def _verify_password(password: str, stored: str) -> bool:
    try:
        scheme, iters, salt_hex, hash_hex = stored.split("$", 3)
        if scheme != "pbkdf2":
            return False
        dk = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), bytes.fromhex(salt_hex), int(iters)
        )
        return hmac.compare_digest(dk.hex(), hash_hex)
    except Exception:
        return False


def _new_token() -> str:
    return secrets.token_urlsafe(48)


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _ensure_save(player: models.Player, db: Session) -> models.PetSave:
    if player.save is None:
        save = models.PetSave(player_id=player.id)
        db.add(save)
        db.commit()
        db.refresh(player)
    return player.save


def _player_out(player: models.Player, db: Session) -> schemas.PlayerOut:
    save = _ensure_save(player, db)
    highs = (
        db.query(models.HighScore)
        .filter(models.HighScore.player_id == player.id)
        .order_by(models.HighScore.game_id.asc())
        .all()
    )
    return schemas.PlayerOut(
        id=player.id,
        username=player.username,
        created_at=player.created_at,
        profile=schemas.PetProfileOut(
            pet_name=save.pet_name,
            character=save.character,
            level=save.level,
            xp=save.xp,
            coins=save.coins,
            fullness=save.fullness,
            happiness=save.happiness,
            cleanliness=save.cleanliness,
            energy=save.energy,
            best_star=save.best_star,
            best_balloon=save.best_balloon,
            best_cloud=save.best_cloud,
            best_food=save.best_food,
            feed_count=save.feed_count,
            play_count=save.play_count,
            last_daily=save.last_daily,
            updated_at=save.updated_at,
        ),
        high_scores=[schemas.HighScoreOut.model_validate(h) for h in highs],
    )


def current_player(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
) -> models.Player:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing token")
    token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing token")
    player = (
        db.query(models.Player)
        .filter(models.Player.token_hash == _token_hash(token))
        .first()
    )
    if not player or not player.token_expires_at or player.token_expires_at < datetime.utcnow():
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired session")
    return player


# --- routes ---


@app.get("/api/health")
def health():
    return {"ok": True}


@app.post("/api/auth/register", response_model=schemas.AuthResponse)
def register(payload: schemas.AuthRequest, db: Session = Depends(get_db)):
    username = payload.username.strip()
    if not username:
        raise HTTPException(status_code=400, detail="Username is required")
    exists = db.query(models.Player).filter(models.Player.username == username).first()
    if exists:
        raise HTTPException(status_code=409, detail="Username already taken")
    token = _new_token()
    player = models.Player(
        username=username,
        password_hash=_hash_password(payload.password),
        token_hash=_token_hash(token),
        token_expires_at=datetime.utcnow() + timedelta(days=config.SESSION_DAYS),
    )
    db.add(player)
    db.flush()
    db.add(models.PetSave(player_id=player.id))
    db.commit()
    db.refresh(player)
    return schemas.AuthResponse(token=token, player=_player_out(player, db))


@app.post("/api/auth/login", response_model=schemas.AuthResponse)
def login(payload: schemas.AuthRequest, db: Session = Depends(get_db)):
    username = payload.username.strip()
    player = db.query(models.Player).filter(models.Player.username == username).first()
    if not player or not _verify_password(payload.password, player.password_hash):
        raise HTTPException(status_code=401, detail="Invalid username or password")
    token = _new_token()
    player.token_hash = _token_hash(token)
    player.token_expires_at = datetime.utcnow() + timedelta(days=config.SESSION_DAYS)
    db.commit()
    db.refresh(player)
    return schemas.AuthResponse(token=token, player=_player_out(player, db))


@app.post("/api/auth/logout")
def logout(player: models.Player = Depends(current_player), db: Session = Depends(get_db)):
    player.token_hash = None
    player.token_expires_at = None
    db.commit()
    return {"ok": True}


@app.get("/api/me", response_model=schemas.PlayerOut)
def me(player: models.Player = Depends(current_player), db: Session = Depends(get_db)):
    return _player_out(player, db)


@app.put("/api/save", response_model=schemas.PlayerOut)
def save(payload: schemas.SaveIn, player: models.Player = Depends(current_player), db: Session = Depends(get_db)):
    row = _ensure_save(player, db)
    row.pet_name = (payload.pet_name or "Chiikawa").strip()[:24] or "Chiikawa"
    row.character = payload.character
    row.level = payload.level
    row.xp = payload.xp
    row.coins = payload.coins
    row.fullness = payload.fullness
    row.happiness = payload.happiness
    row.cleanliness = payload.cleanliness
    row.energy = payload.energy
    row.best_star = payload.best_star
    row.best_balloon = payload.best_balloon
    row.best_cloud = payload.best_cloud
    row.best_food = payload.best_food
    row.feed_count = payload.feed_count
    row.play_count = payload.play_count
    row.last_daily = payload.last_daily
    row.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(player)
    return _player_out(player, db)


@app.delete("/api/save")
def delete_save(player: models.Player = Depends(current_player), db: Session = Depends(get_db)):
    """Used when the player resets the game in Settings."""
    if player.save is not None:
        db.delete(player.save)
    for row in db.query(models.HighScore).filter(models.HighScore.player_id == player.id).all():
        db.delete(row)
    db.commit()
    return {"ok": True}


@app.post("/api/highscores", response_model=schemas.HighScoreOut)
def submit_highscore(
    payload: schemas.HighScoreIn,
    player: models.Player = Depends(current_player),
    db: Session = Depends(get_db),
):
    game_id = payload.game_id.strip().lower()
    if game_id not in GAME_IDS:
        raise HTTPException(status_code=400, detail="Unknown game_id")
    row = (
        db.query(models.HighScore)
        .filter(models.HighScore.player_id == player.id, models.HighScore.game_id == game_id)
        .first()
    )
    if row is None:
        row = models.HighScore(player_id=player.id, game_id=game_id, score=payload.score)
        db.add(row)
    elif payload.score > row.score:
        row.score = payload.score
        row.achieved_at = datetime.utcnow()
    db.commit()
    db.refresh(row)
    return schemas.HighScoreOut.model_validate(row)


@app.get("/api/highscores", response_model=list[schemas.HighScoreOut])
def my_highscores(player: models.Player = Depends(current_player), db: Session = Depends(get_db)):
    rows = (
        db.query(models.HighScore)
        .filter(models.HighScore.player_id == player.id)
        .order_by(models.HighScore.game_id.asc())
        .all()
    )
    return [schemas.HighScoreOut.model_validate(r) for r in rows]


@app.get("/api/pets", response_model=list[schemas.NeighborPetOut])
def neighbor_pets(
    limit: int = 24,
    player: models.Player = Depends(current_player),
    db: Session = Depends(get_db),
):
    """Other players' pets, newest first, for the Activity > Visit feature."""
    rows = (
        db.query(models.PetSave, models.Player.username)
        .join(models.Player, models.PetSave.player_id == models.Player.id)
        .filter(
            models.PetSave.player_id != player.id,
            models.PetSave.character.isnot(None),
        )
        .order_by(models.PetSave.updated_at.desc())
        .limit(min(max(limit, 1), 50))
        .all()
    )
    return [
        schemas.NeighborPetOut(
            player_id=save.player_id,
            username=username,
            pet_name=save.pet_name,
            character=save.character,
            level=save.level,
            fullness=save.fullness,
            happiness=save.happiness,
            cleanliness=save.cleanliness,
            energy=save.energy,
            updated_at=save.updated_at,
        )
        for save, username in rows
    ]


@app.get("/api/leaderboard")
def leaderboard(game_id: str, limit: int = 10, db: Session = Depends(get_db)):
    """Global best scores for one minigame (useful for the Games sheet)."""
    game_id = game_id.strip().lower()
    if game_id not in GAME_IDS:
        raise HTTPException(status_code=400, detail="Unknown game_id")
    rows = (
        db.query(models.HighScore, models.Player.username)
        .join(models.Player, models.HighScore.player_id == models.Player.id)
        .filter(models.HighScore.game_id == game_id)
        .order_by(models.HighScore.score.desc(), models.HighScore.achieved_at.asc())
        .limit(min(max(limit, 1), 20))
        .all()
    )
    return [
        {"rank": i + 1, "username": username, "score": score.score}
        for i, (score, username) in enumerate(rows)
    ]


# Serve the frontend when run from the project folder (convenient for local use).
_FRONTEND = Path(__file__).resolve().parents[1]
if (_FRONTEND / "index.html").exists():
    app.mount("/", StaticFiles(directory=str(_FRONTEND), html=True), name="frontend")
