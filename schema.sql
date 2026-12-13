CREATE TABLE IF NOT EXISTS transactions (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL,
  jenis TEXT NOT NULL CHECK (jenis IN ('masuk', 'keluar')),
  nama TEXT NOT NULL,
  nominal BIGINT NOT NULL CHECK (nominal > 0),
  waktu TIMESTAMPTZ NOT NULL,
  sumber TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transactions_user_waktu
  ON transactions (user_id, waktu DESC, id DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_user_sumber
  ON transactions (user_id, sumber)
  WHERE sumber IS NOT NULL;

CREATE TABLE IF NOT EXISTS recurring (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL,
  jenis TEXT NOT NULL CHECK (jenis IN ('masuk', 'keluar')),
  nama TEXT NOT NULL,
  nominal BIGINT NOT NULL CHECK (nominal > 0),
  frekuensi TEXT NOT NULL CHECK (frekuensi IN ('harian', 'mingguan', 'bulanan', 'tahunan')),
  mulai TEXT NOT NULL,
  aktif BOOLEAN NOT NULL DEFAULT TRUE,
  terakhir_dibuat TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_recurring_user
  ON recurring (user_id);
