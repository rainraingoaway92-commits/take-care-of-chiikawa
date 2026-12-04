"""SQLAlchemy engine/session setup and automatic database creation."""

import re

from sqlalchemy import create_engine, text
from sqlalchemy.engine import URL
from sqlalchemy.orm import declarative_base, sessionmaker

from . import config

if not re.fullmatch(r"[A-Za-z0-9_]+", config.DB_NAME):
    raise RuntimeError("CHIIKAWA_DB_NAME may only contain letters, digits and underscores")

_base_url = URL.create(
    "mysql+pymysql",
    username=config.DB_USER,
    password=config.DB_PASSWORD,
    host=config.DB_HOST,
    port=config.DB_PORT,
)

# Connect without a database first so a fresh MySQL install just works.
_bootstrap = create_engine(_base_url, pool_pre_ping=True)
with _bootstrap.connect() as _conn:
    _conn.execute(
        text(
            f"CREATE DATABASE IF NOT EXISTS `{config.DB_NAME}` "
            "CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
        )
    )
    _conn.commit()

engine = create_engine(_base_url.set(database=config.DB_NAME), pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    """Create tables if they do not exist yet (no migrations needed here)."""
    from . import models  # noqa: F401  (registers the tables)

    Base.metadata.create_all(bind=engine)
