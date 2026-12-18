import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DEFAULT_DB_PATH = path.resolve(process.cwd(), process.env.SQLITE_DB_PATH || 'data/weather_ai.db');
const DATA_DIR = path.dirname(DEFAULT_DB_PATH);

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const db = new DatabaseSync(DEFAULT_DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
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

  CREATE TABLE IF NOT EXISTS preferences (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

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
`);

// Seed initial default favorites only if table is completely empty on first boot
const favCountRow = db.prepare('SELECT COUNT(*) as cnt FROM favorites').get() as { cnt: number };
if (favCountRow.cnt === 0) {
  const insertFav = db.prepare(`
    INSERT OR IGNORE INTO favorites (id, name, latitude, longitude, country, country_code, admin1, timezone)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertFav.run('51.5085,-0.1257', 'London', 51.5085, -0.1257, 'United Kingdom', 'GB', 'Greater London', 'Europe/London');
  insertFav.run('35.6895,139.6917', 'Tokyo', 35.6895, 139.6917, 'Japan', 'JP', 'Tokyo', 'Asia/Tokyo');
}

export interface DbCityRecord {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  country?: string | null;
  countryCode?: string | null;
  admin1?: string | null;
  timezone?: string | null;
}

export function getFavorites(): DbCityRecord[] {
  const rows = db
    .prepare(
      `SELECT id, name, latitude, longitude, country, country_code as countryCode, admin1, timezone
       FROM favorites
       ORDER BY created_at DESC`
    )
    .all() as unknown as DbCityRecord[];
  return rows;
}

export function addFavorite(city: DbCityRecord): DbCityRecord[] {
  db.prepare(
    `INSERT INTO favorites (id, name, latitude, longitude, country, country_code, admin1, timezone, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       country = excluded.country,
       country_code = excluded.country_code,
       admin1 = excluded.admin1,
       timezone = excluded.timezone`
  ).run(
    city.id,
    city.name,
    city.latitude,
    city.longitude,
    city.country ?? null,
    city.countryCode ?? null,
    city.admin1 ?? null,
    city.timezone ?? null
  );
  return getFavorites();
}

export function deleteFavorite(id: string): DbCityRecord[] {
  db.prepare('DELETE FROM favorites WHERE id = ?').run(id);
  return getFavorites();
}

export function getSearchHistory(limit = 10): DbCityRecord[] {
  const safeLimit = Math.max(1, Math.min(25, Math.floor(limit)));
  const rows = db
    .prepare(
      `SELECT id, name, latitude, longitude, country, country_code as countryCode, admin1, timezone
       FROM search_history
       ORDER BY searched_at DESC
       LIMIT ?`
    )
    .all(safeLimit) as unknown as DbCityRecord[];
  return rows;
}

export function addSearchHistory(city: DbCityRecord): DbCityRecord[] {
  db.prepare(
    `INSERT INTO search_history (id, name, latitude, longitude, country, country_code, admin1, timezone, searched_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       country = excluded.country,
       country_code = excluded.country_code,
       admin1 = excluded.admin1,
       timezone = excluded.timezone,
       searched_at = datetime('now')`
  ).run(
    city.id,
    city.name,
    city.latitude,
    city.longitude,
    city.country ?? null,
    city.countryCode ?? null,
    city.admin1 ?? null,
    city.timezone ?? null
  );
  return getSearchHistory(10);
}

export function clearSearchHistory(): void {
  db.prepare('DELETE FROM search_history').run();
}

export function getPreferences(): Record<string, unknown> {
  const rows = db.prepare('SELECT key, value FROM preferences').all() as Array<{
    key: string;
    value: string;
  }>;
  const prefs: Record<string, unknown> = {};
  for (const row of rows) {
    try {
      prefs[row.key] = JSON.parse(row.value);
    } catch {
      prefs[row.key] = row.value;
    }
  }
  return prefs;
}

export function setPreference(key: string, value: unknown): Record<string, unknown> {
  db.prepare(
    `INSERT INTO preferences (key, value, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET
       value = excluded.value,
       updated_at = datetime('now')`
  ).run(key, JSON.stringify(value));
  return getPreferences();
}

export interface MlModelMetadataRow {
  location_key: string;
  location_name: string;
  best_model: string;
  trained_at: string;
  sample_count: number;
  train_count: number;
  test_count: number;
  metrics_json: string;
  model_path: string;
}

export function saveMlModelMetadata(meta: MlModelMetadataRow): void {
  db.prepare(
    `INSERT INTO ml_models (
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
       model_path = excluded.model_path`
  ).run(
    meta.location_key,
    meta.location_name,
    meta.best_model,
    meta.trained_at,
    meta.sample_count,
    meta.train_count,
    meta.test_count,
    meta.metrics_json,
    meta.model_path
  );
}

export function getMlModelMetadata(locationKey: string): MlModelMetadataRow | null {
  const row = db
    .prepare('SELECT * FROM ml_models WHERE location_key = ?')
    .get(locationKey) as MlModelMetadataRow | undefined;
  return row ?? null;
}

export function getAllMlModels(): MlModelMetadataRow[] {
  return db.prepare('SELECT * FROM ml_models ORDER BY trained_at DESC').all() as unknown as MlModelMetadataRow[];
}
