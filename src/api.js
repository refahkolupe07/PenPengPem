"use strict";

const express = require("express");
const { db } = require("./db");
const { requireAuth } = require("./auth");

const router = express.Router();
const TZ = "Asia/Jakarta";
const MAX_NOMINAL = 1_000_000_000_000;

function fail(res, status, message, code) {
  return res.status(status).json({ error: message, code: code || "ERROR" });
}

function cleanText(value, max) {
  return String(value == null ? "" : value)
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, max);
}

function validJenis(value) {
  return value === "masuk" || value === "keluar";
}

function validNominal(value) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 && number <= MAX_NOMINAL;
}

function transactionInput(body, partial) {
  const data = {};

  if (!partial || body.jenis !== undefined) {
    if (!validJenis(body.jenis)) return { error: "Jenis transaksi tidak valid." };
    data.jenis = body.jenis;
  }
  if (!partial || body.nama !== undefined) {
    const nama = cleanText(body.nama, 50);
    if (!nama) return { error: "Nama transaksi wajib diisi." };
    data.nama = nama;
  }
  if (!partial || body.nominal !== undefined) {
    if (!validNominal(body.nominal)) return { error: "Nominal harus bilangan bulat lebih dari 0." };
    data.nominal = Number(body.nominal);
  }
  if (!partial || body.waktu !== undefined) {
    const waktu = new Date(body.waktu);
    if (Number.isNaN(waktu.getTime())) return { error: "Tanggal dan jam tidak valid." };
    if (waktu.getTime() > Date.now() + 5 * 60 * 1000) {
      return { error: "Tanggal dan jam tidak boleh di masa depan." };
    }
    data.waktu = waktu.toISOString();
  }
  return { data };
}

function transactionJson(row) {
  return {
    id: row.id,
    jenis: row.jenis,
    nama: row.nama,
    nominal: row.nominal,
    waktu: row.waktu,
    sumber: row.sumber || null
  };
}

function todayJakarta() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());
  const values = {};
  parts.forEach((part) => {
    if (part.type !== "literal") values[part.type] = part.value;
  });
  return values.year + "-" + values.month + "-" + values.day;
}

function parseDateOnly(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) return null;
  const [year, month, day] = value.split("-").map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  return date;
}

function formatDateOnly(date) {
  return date.getUTCFullYear() + "-" +
    String(date.getUTCMonth() + 1).padStart(2, "0") + "-" +
    String(date.getUTCDate()).padStart(2, "0");
}

function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

function addPeriod(dateText, frequency, startText) {
  const date = parseDateOnly(dateText);
  const start = parseDateOnly(startText);
  if (!date || !start) return null;

  if (frequency === "harian") {
    date.setUTCDate(date.getUTCDate() + 1);
  } else if (frequency === "mingguan") {
    date.setUTCDate(date.getUTCDate() + 7);
  } else if (frequency === "bulanan") {
    const day = start.getUTCDate();
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + 1);
    date.setUTCDate(Math.min(day, daysInMonth(date.getUTCFullYear(), date.getUTCMonth())));
  } else {
    const month = start.getUTCMonth();
    const day = start.getUTCDate();
    date.setUTCDate(1);
    date.setUTCFullYear(date.getUTCFullYear() + 1);
    date.setUTCMonth(month);
    date.setUTCDate(Math.min(day, daysInMonth(date.getUTCFullYear(), month)));
  }

  return formatDateOnly(date);
}

function nextDate(row) {
  if (!row.terakhir_dibuat) return row.mulai;
  return addPeriod(row.terakhir_dibuat, row.frekuensi, row.mulai);
}

function waktuCatat(tanggal) {
  if (tanggal === todayJakarta()) return new Date().toISOString();
  return new Date(tanggal + "T08:00:00+07:00").toISOString();
}

function recurringJson(row) {
  return {
    id: row.id,
    jenis: row.jenis,
    nama: row.nama,
    nominal: row.nominal,
    frekuensi: row.frekuensi,
    mulai: row.mulai,
    aktif: Boolean(row.aktif),
    terakhirDibuat: row.terakhir_dibuat,
    berikutnya: nextDate(row)
  };
}

function runRecurring(userId) {
  const today = todayJakarta();
  const schedules = db.prepare(`
    SELECT * FROM recurring
    WHERE user_id = ? AND aktif = 1 AND mulai <= ?
  `).all(userId, today);

  const insert = db.prepare(`
    INSERT OR IGNORE INTO transactions
      (user_id, jenis, nama, nominal, waktu, sumber, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const update = db.prepare("UPDATE recurring SET terakhir_dibuat = ? WHERE id = ?");
  let created = 0;

  schedules.forEach((schedule) => {
    let berikut = schedule.terakhir_dibuat
      ? addPeriod(schedule.terakhir_dibuat, schedule.frekuensi, schedule.mulai)
      : schedule.mulai;
    let changed = false;
    let guard = 0;

    while (berikut && berikut <= today && guard < 5000) {
      const sumber = "berulang:" + schedule.id + ":" + berikut;
      const result = insert.run(
        userId,
        schedule.jenis,
        schedule.nama,
        schedule.nominal,
        waktuCatat(berikut),
        sumber,
        new Date().toISOString()
      );
      if (result.changes > 0) created += 1;
      schedule.terakhir_dibuat = berikut;
      changed = true;
      berikut = addPeriod(berikut, schedule.frekuensi, schedule.mulai);
      guard += 1;
    }

    if (changed) update.run(schedule.terakhir_dibuat, schedule.id);
  });

  return created;
}

function recurringInput(body) {
  const jenis = body.jenis;
  const nama = cleanText(body.nama, 50);
  const nominal = Number(body.nominal);
  const frekuensi = body.frekuensi;
  const mulai = body.mulai;

  if (!validJenis(jenis)) return { error: "Jenis transaksi tidak valid." };
  if (!nama) return { error: "Nama jadwal wajib diisi." };
  if (!validNominal(nominal)) return { error: "Nominal harus bilangan bulat lebih dari 0." };
  if (!["harian", "mingguan", "bulanan", "tahunan"].includes(frekuensi)) {
    return { error: "Frekuensi tidak valid." };
  }
  if (!parseDateOnly(mulai)) return { error: "Tanggal mulai tidak valid." };

  return { data: { jenis, nama, nominal, frekuensi, mulai } };
}

router.use(requireAuth);

router.get("/transactions", function (req, res) {
  const created = runRecurring(req.auth.user.id);
  const rows = db.prepare(`
    SELECT * FROM transactions WHERE user_id = ? ORDER BY waktu DESC, id DESC
  `).all(req.auth.user.id);
  res.json({ items: rows.map(transactionJson), created });
});

router.post("/transactions", function (req, res) {
  const parsed = transactionInput(req.body || {}, false);
  if (parsed.error) return fail(res, 400, parsed.error, "INVALID_TRANSACTION");

  const data = parsed.data;
  const result = db.prepare(`
    INSERT INTO transactions (user_id, jenis, nama, nominal, waktu, sumber, created_at)
    VALUES (?, ?, ?, ?, ?, NULL, ?)
  `).run(
    req.auth.user.id, data.jenis, data.nama, data.nominal, data.waktu, new Date().toISOString()
  );

  const row = db.prepare("SELECT * FROM transactions WHERE id = ?")
    .get(Number(result.lastInsertRowid));
  res.status(201).json({ item: transactionJson(row) });
});

router.patch("/transactions/:id", function (req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return fail(res, 400, "Transaksi tidak valid.", "INVALID_ID");

  const row = db.prepare("SELECT * FROM transactions WHERE id = ? AND user_id = ?")
    .get(id, req.auth.user.id);
  if (!row) return fail(res, 404, "Transaksi tidak ditemukan.", "NOT_FOUND");

  const parsed = transactionInput(req.body || {}, true);
  if (parsed.error) return fail(res, 400, parsed.error, "INVALID_TRANSACTION");

  const next = {
    jenis: parsed.data.jenis !== undefined ? parsed.data.jenis : row.jenis,
    nama: parsed.data.nama !== undefined ? parsed.data.nama : row.nama,
    nominal: parsed.data.nominal !== undefined ? parsed.data.nominal : row.nominal,
    waktu: parsed.data.waktu !== undefined ? parsed.data.waktu : row.waktu
  };

  db.prepare(`
    UPDATE transactions SET jenis = ?, nama = ?, nominal = ?, waktu = ?
    WHERE id = ? AND user_id = ?
  `).run(next.jenis, next.nama, next.nominal, next.waktu, id, req.auth.user.id);

  const updated = db.prepare("SELECT * FROM transactions WHERE id = ?").get(id);
  res.json({ item: transactionJson(updated) });
});

router.delete("/transactions/:id", function (req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return fail(res, 400, "Transaksi tidak valid.", "INVALID_ID");

  const result = db.prepare("DELETE FROM transactions WHERE id = ? AND user_id = ?")
    .run(id, req.auth.user.id);
  if (result.changes === 0) return fail(res, 404, "Transaksi tidak ditemukan.", "NOT_FOUND");
  res.json({ ok: true });
});

router.get("/recurring", function (req, res) {
  const created = runRecurring(req.auth.user.id);
  const rows = db.prepare(`
    SELECT * FROM recurring WHERE user_id = ? ORDER BY nama COLLATE NOCASE ASC
  `).all(req.auth.user.id);
  res.json({ items: rows.map(recurringJson), created });
});

router.post("/recurring", function (req, res) {
  const parsed = recurringInput(req.body || {});
  if (parsed.error) return fail(res, 400, parsed.error, "INVALID_RECURRING");

  const data = parsed.data;
  const result = db.prepare(`
    INSERT INTO recurring
      (user_id, jenis, nama, nominal, frekuensi, mulai, aktif, terakhir_dibuat, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 1, NULL, ?)
  `).run(
    req.auth.user.id, data.jenis, data.nama, data.nominal,
    data.frekuensi, data.mulai, new Date().toISOString()
  );

  const created = runRecurring(req.auth.user.id);
  const row = db.prepare("SELECT * FROM recurring WHERE id = ?")
    .get(Number(result.lastInsertRowid));
  res.status(201).json({ item: recurringJson(row), created });
});

router.patch("/recurring/:id", function (req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return fail(res, 400, "Jadwal tidak valid.", "INVALID_ID");

  const row = db.prepare("SELECT * FROM recurring WHERE id = ? AND user_id = ?")
    .get(id, req.auth.user.id);
  if (!row) return fail(res, 404, "Jadwal tidak ditemukan.", "NOT_FOUND");

  const body = req.body || {};
  const data = {
    jenis: body.jenis !== undefined ? body.jenis : row.jenis,
    nama: body.nama !== undefined ? cleanText(body.nama, 50) : row.nama,
    nominal: body.nominal !== undefined ? Number(body.nominal) : row.nominal,
    frekuensi: body.frekuensi !== undefined ? body.frekuensi : row.frekuensi,
    mulai: body.mulai !== undefined ? body.mulai : row.mulai,
    aktif: body.aktif !== undefined ? (body.aktif ? 1 : 0) : row.aktif
  };

  if (!validJenis(data.jenis)) return fail(res, 400, "Jenis transaksi tidak valid.", "INVALID_RECURRING");
  if (!data.nama) return fail(res, 400, "Nama jadwal wajib diisi.", "INVALID_RECURRING");
  if (!validNominal(data.nominal)) return fail(res, 400, "Nominal tidak valid.", "INVALID_RECURRING");
  if (!["harian", "mingguan", "bulanan", "tahunan"].includes(data.frekuensi)) {
    return fail(res, 400, "Frekuensi tidak valid.", "INVALID_RECURRING");
  }
  if (!parseDateOnly(data.mulai)) return fail(res, 400, "Tanggal mulai tidak valid.", "INVALID_RECURRING");

  const changedSchedule = data.mulai !== row.mulai || data.frekuensi !== row.frekuensi;
  let terakhir = changedSchedule ? null : row.terakhir_dibuat;

  if (!row.aktif && data.aktif) {
    const today = todayJakarta();
    const next = terakhir ? addPeriod(terakhir, data.frekuensi, data.mulai) : data.mulai;
    if (next && next <= today) terakhir = today;
  }

  db.prepare(`
    UPDATE recurring
    SET jenis = ?, nama = ?, nominal = ?, frekuensi = ?, mulai = ?, aktif = ?, terakhir_dibuat = ?
    WHERE id = ? AND user_id = ?
  `).run(
    data.jenis, data.nama, data.nominal, data.frekuensi, data.mulai,
    data.aktif, terakhir, id, req.auth.user.id
  );

  const created = runRecurring(req.auth.user.id);
  const updated = db.prepare("SELECT * FROM recurring WHERE id = ?").get(id);
  res.json({ item: recurringJson(updated), created });
});

router.delete("/recurring/:id", function (req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return fail(res, 400, "Jadwal tidak valid.", "INVALID_ID");

  const result = db.prepare("DELETE FROM recurring WHERE id = ? AND user_id = ?")
    .run(id, req.auth.user.id);
  if (result.changes === 0) return fail(res, 404, "Jadwal tidak ditemukan.", "NOT_FOUND");
  res.json({ ok: true });
});

router.post("/recurring/:id/log-now", function (req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return fail(res, 400, "Jadwal tidak valid.", "INVALID_ID");

  const schedule = db.prepare("SELECT * FROM recurring WHERE id = ? AND user_id = ?")
    .get(id, req.auth.user.id);
  if (!schedule) return fail(res, 404, "Jadwal tidak ditemukan.", "NOT_FOUND");

  const today = todayJakarta();
  const sumber = "berulang:" + schedule.id + ":" + today;
  const exists = db.prepare(`
    SELECT id FROM transactions WHERE user_id = ? AND sumber = ?
  `).get(req.auth.user.id, sumber);

  if (exists) return res.json({ created: false });

  db.prepare(`
    INSERT INTO transactions (user_id, jenis, nama, nominal, waktu, sumber, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    req.auth.user.id, schedule.jenis, schedule.nama, schedule.nominal,
    new Date().toISOString(), sumber, new Date().toISOString()
  );

  res.json({ created: true });
});

module.exports = { apiRouter: router };
