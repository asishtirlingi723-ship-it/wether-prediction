import json
import os
import sqlite3
from pathlib import Path
from typing import Any, Dict, List, Optional
from config import Config


def get_connection() -> sqlite3.Connection:
    db_path = Path(Config.SQLITE_DB_PATH)
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with get_connection() as conn:
        conn.execute("PRAGMA journal_mode = WAL;")
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS favorites (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                latitude REAL NOT NULL,
                longitude REAL NOT NULL,
                country TEXT,
                country_code TEXT,
                admin1 TEXT,
                timezone TEXT,
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS search_history (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                latitude REAL NOT NULL,
                longitude REAL NOT NULL,
                country TEXT,
                country_code TEXT,
                admin1 TEXT,
                timezone TEXT,
                searched_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS preferences (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL,
                updated_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS ml_models (
                location_key TEXT PRIMARY KEY,
                location_name TEXT NOT NULL,
                best_model TEXT NOT NULL,
                trained_at TEXT NOT NULL,
                sample_count INTEGER NOT NULL,
                train_count INTEGER NOT NULL,
                test_count INTEGER NOT NULL,
                metrics_json TEXT NOT NULL,
                model_path TEXT NOT NULL
            );
            """
        )
        conn.commit()


def get_favorites() -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT id, name, latitude, longitude, country, country_code AS countryCode, admin1, timezone
            FROM favorites ORDER BY created_at DESC
            """
        ).fetchall()
        return [dict(r) for r in rows]


def add_favorite(city: Dict[str, Any]) -> List[Dict[str, Any]]:
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO favorites (id, name, latitude, longitude, country, country_code, admin1, timezone, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
            ON CONFLICT(id) DO UPDATE SET
                name = excluded.name,
                country = excluded.country,
                country_code = excluded.country_code,
                admin1 = excluded.admin1,
                timezone = excluded.timezone
            """,
            (
                city["id"],
                city["name"],
                float(city["latitude"]),
                float(city["longitude"]),
                city.get("country"),
                city.get("countryCode"),
                city.get("admin1"),
                city.get("timezone"),
            ),
        )
        conn.commit()
    return get_favorites()


def delete_favorite(city_id: str) -> List[Dict[str, Any]]:
    with get_connection() as conn:
        conn.execute("DELETE FROM favorites WHERE id = ?", (city_id,))
        conn.commit()
    return get_favorites()


def get_search_history(limit: int = 10) -> List[Dict[str, Any]]:
    safe_limit = max(1, min(25, int(limit)))
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT id, name, latitude, longitude, country, country_code AS countryCode, admin1, timezone
            FROM search_history ORDER BY searched_at DESC LIMIT ?
            """,
            (safe_limit,),
        ).fetchall()
        return [dict(r) for r in rows]


def add_search_history(city: Dict[str, Any]) -> List[Dict[str, Any]]:
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO search_history (id, name, latitude, longitude, country, country_code, admin1, timezone, searched_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
            ON CONFLICT(id) DO UPDATE SET
                name = excluded.name,
                country = excluded.country,
                country_code = excluded.country_code,
                admin1 = excluded.admin1,
                timezone = excluded.timezone,
                searched_at = datetime('now')
            """,
            (
                city["id"],
                city["name"],
                float(city["latitude"]),
                float(city["longitude"]),
                city.get("country"),
                city.get("countryCode"),
                city.get("admin1"),
                city.get("timezone"),
            ),
        )
        conn.commit()
    return get_search_history()


def clear_search_history() -> None:
    with get_connection() as conn:
        conn.execute("DELETE FROM search_history")
        conn.commit()


def get_preferences() -> Dict[str, Any]:
    with get_connection() as conn:
        rows = conn.execute("SELECT key, value FROM preferences").fetchall()
        prefs: Dict[str, Any] = {}
        for row in rows:
            try:
                prefs[row["key"]] = json.loads(row["value"])
            except Exception:
                prefs[row["key"]] = row["value"]
        return prefs


def set_preference(key: str, value: Any) -> Dict[str, Any]:
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO preferences (key, value, updated_at)
            VALUES (?, ?, datetime('now'))
            ON CONFLICT(key) DO UPDATE SET
                value = excluded.value,
                updated_at = datetime('now')
            """,
            (key, json.dumps(value)),
        )
        conn.commit()
    return get_preferences()


def save_ml_model_metadata(
    location_key: str,
    location_name: str,
    best_model: str,
    trained_at: str,
    sample_count: int,
    train_count: int,
    test_count: int,
    metrics: Dict[str, Any],
    model_path: str,
) -> None:
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO ml_models (
                location_key, location_name, best_model, trained_at,
                sample_count, train_count, test_count, metrics_json, model_path
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(location_key) DO UPDATE SET
                location_name = excluded.location_name,
                best_model = excluded.best_model,
                trained_at = excluded.trained_at,
                sample_count = excluded.sample_count,
                train_count = excluded.train_count,
                test_count = excluded.test_count,
                metrics_json = excluded.metrics_json,
                model_path = excluded.model_path
            """,
            (
                location_key,
                location_name,
                best_model,
                trained_at,
                sample_count,
                train_count,
                test_count,
                json.dumps(metrics),
                model_path,
            ),
        )
        conn.commit()


def get_ml_model_metadata(location_key: str) -> Optional[Dict[str, Any]]:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM ml_models WHERE location_key = ?", (location_key,)
        ).fetchone()
        return dict(row) if row else None


def get_all_ml_models() -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute("SELECT * FROM ml_models ORDER BY trained_at DESC").fetchall()
        return [dict(r) for r in rows]
