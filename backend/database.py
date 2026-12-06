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
    _add_missing_columns()


def _add_missing_columns():
    """Add newly introduced pet_saves columns to a database created by an older version."""
    from sqlalchemy import inspect

    inspector = inspect(engine)
    if "pet_saves" not in inspector.get_table_names():
        return
    existing = {column["name"] for column in inspector.get_columns("pet_saves")}
    additions = {
        "best_cloud": "INT NOT NULL DEFAULT 0",
        "best_food": "INT NOT NULL DEFAULT 0",
    }
    with engine.begin() as conn:
        for name, ddl in additions.items():
            if name not in existing:
                conn.execute(text(f"ALTER TABLE pet_saves ADD COLUMN {name} {ddl}"))
