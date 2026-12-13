"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

const isVercel = process.env.VERCEL === "1";
const defaultDbPath = isVercel
  ? path.join("/tmp", "data", "catatuan.db")
  : path.join(__dirname, "..", "data", "catatuan.db");
const dbPath = process.env.DB_PATH || defaultDbPath;

if (dbPath !== ":memory:") {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
}

const db = new DatabaseSync(dbPath);
db.exec("PRAGMA foreign_keys = ON");
db.exec("PRAGMA busy_timeout = 5000");
if (dbPath !== ":memory:") db.exec("PRAGMA journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    pin_hash TEXT NOT NULL,
    pin_length INTEGER NOT NULL,
    recovery_hash TEXT NOT NULL,
    recovery_generated_at TEXT NOT NULL,
    failed_login INTEGER NOT NULL DEFAULT 0,
    login_locked_until TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS devices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    label TEXT NOT NULL,
    created_at TEXT NOT NULL,
    last_used_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    failed_pin INTEGER NOT NULL DEFAULT 0,
    pin_locked_until TEXT
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    device_id INTEGER REFERENCES devices(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    jenis TEXT NOT NULL CHECK (jenis IN ('masuk', 'keluar')),
    nama TEXT NOT NULL,
    nominal INTEGER NOT NULL CHECK (nominal > 0),
    waktu TEXT NOT NULL,
    sumber TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS recurring (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    jenis TEXT NOT NULL CHECK (jenis IN ('masuk', 'keluar')),
    nama TEXT NOT NULL,
    nominal INTEGER NOT NULL CHECK (nominal > 0),
    frekuensi TEXT NOT NULL CHECK (frekuensi IN ('harian', 'mingguan', 'bulanan', 'tahunan')),
    mulai TEXT NOT NULL,
    aktif INTEGER NOT NULL DEFAULT 1,
    terakhir_dibuat TEXT,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
  CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);
  CREATE INDEX IF NOT EXISTS idx_devices_user ON devices(user_id);
  CREATE INDEX IF NOT EXISTS idx_transactions_user_waktu ON transactions(user_id, waktu DESC);
  CREATE INDEX IF NOT EXISTS idx_recurring_user ON recurring(user_id);
  CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_source
    ON transactions(user_id, sumber) WHERE sumber IS NOT NULL;
`);

module.exports = { db, dbPath };
