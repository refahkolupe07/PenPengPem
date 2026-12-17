-- Migration: Tambah kolom sumber_saldo ke tabel transactions
-- Default 'dompet' untuk data lama agar tidak error

ALTER TABLE transactions
ADD COLUMN IF NOT EXISTS sumber_saldo TEXT NOT NULL DEFAULT 'dompet'
CHECK (sumber_saldo IN ('dompet', 'rekening_bank'));

-- Index untuk query saldo per akun
CREATE INDEX IF NOT EXISTS idx_transactions_user_sumber_saldo
ON transactions (user_id, sumber_saldo);