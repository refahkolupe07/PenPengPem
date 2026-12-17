CREATE TABLE IF NOT EXISTS categories (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL,
  nama TEXT NOT NULL,
  itemized BOOLEAN NOT NULL DEFAULT FALSE,
  aktif BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_categories_user_nama_aktif
  ON categories (user_id, LOWER(nama))
  WHERE aktif = TRUE;

CREATE INDEX IF NOT EXISTS idx_categories_user
  ON categories (user_id, aktif);

CREATE TABLE IF NOT EXISTS transactions (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL,
  jenis TEXT NOT NULL CHECK (jenis IN ('masuk', 'keluar')),
  nama TEXT NOT NULL,
  nominal BIGINT NOT NULL CHECK (nominal > 0),
  waktu TIMESTAMPTZ NOT NULL,
  sumber TEXT,
  sumber_saldo TEXT NOT NULL DEFAULT 'dompet' CHECK (sumber_saldo IN ('dompet', 'rekening_bank')),
  kategori_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  items JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transactions_user_waktu
  ON transactions (user_id, waktu DESC, id DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_user_sumber
  ON transactions (user_id, sumber)
  WHERE sumber IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_transactions_user_kategori
  ON transactions (user_id, kategori_id);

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
