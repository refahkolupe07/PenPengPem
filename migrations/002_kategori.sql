-- Migration: kategori pengeluaran yang bisa dikelola user + rincian item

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

ALTER TABLE transactions
ADD COLUMN IF NOT EXISTS kategori_id INTEGER REFERENCES categories(id) ON DELETE SET NULL;

ALTER TABLE transactions
ADD COLUMN IF NOT EXISTS items JSONB;

CREATE INDEX IF NOT EXISTS idx_transactions_user_kategori
  ON transactions (user_id, kategori_id);
