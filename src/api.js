import { Hono } from "hono";
import { getAuth } from "@clerk/hono";
import { getDb } from "./db.js";

export const apiRouter = new Hono();
const TZ = "Asia/Jakarta";
const MAX_NOMINAL = 1_000_000_000_000;

function fail(c, status, message, code) {
  return c.json({ error: message, code: code || "ERROR" }, status);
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
    nominal: Number(row.nominal),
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
    nominal: Number(row.nominal),
    frekuensi: row.frekuensi,
    mulai: row.mulai,
    aktif: Boolean(row.aktif),
    terakhirDibuat: row.terakhir_dibuat,
    berikutnya: nextDate(row)
  };
}

async function runRecurring(sql, userId) {
  const today = todayJakarta();
  const schedules = await sql`
    SELECT * FROM recurring
    WHERE user_id = ${userId} AND aktif = TRUE AND mulai <= ${today}
  `;

  let created = 0;

  for (const schedule of schedules) {
    let berikut = schedule.terakhir_dibuat
      ? addPeriod(schedule.terakhir_dibuat, schedule.frekuensi, schedule.mulai)
      : schedule.mulai;
    let changed = false;
    let guard = 0;

    while (berikut && berikut <= today && guard < 5000) {
      const sumber = "berulang:" + schedule.id + ":" + berikut;
      const inserted = await sql`
        INSERT INTO transactions (user_id, jenis, nama, nominal, waktu, sumber, created_at)
        VALUES (${userId}, ${schedule.jenis}, ${schedule.nama}, ${schedule.nominal}, ${waktuCatat(berikut)}, ${sumber}, ${new Date().toISOString()})
        ON CONFLICT (user_id, sumber) WHERE sumber IS NOT NULL DO NOTHING
        RETURNING id
      `;
      if (inserted.length > 0) created += 1;
      schedule.terakhir_dibuat = berikut;
      changed = true;
      berikut = addPeriod(berikut, schedule.frekuensi, schedule.mulai);
      guard += 1;
    }

    if (changed) {
      await sql`
        UPDATE recurring SET terakhir_dibuat = ${schedule.terakhir_dibuat} WHERE id = ${schedule.id}
      `;
    }
  }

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

// Middleware pengecekan login Clerk
apiRouter.use("*", async (c, next) => {
  const auth = getAuth(c);
  if (!auth?.userId) {
    return fail(c, 401, "Sesi tidak valid. Silakan masuk kembali.", "UNAUTHORIZED");
  }
  c.set("userId", auth.userId);
  await next();
});

apiRouter.get("/transactions", async (c) => {
  const userId = c.get("userId");
  const sql = getDb(c.env);
  const created = await runRecurring(sql, userId);
  const rows = await sql`
    SELECT * FROM transactions WHERE user_id = ${userId} ORDER BY waktu DESC, id DESC
  `;
  return c.json({ items: rows.map(transactionJson), created });
});

apiRouter.post("/transactions", async (c) => {
  const userId = c.get("userId");
  const sql = getDb(c.env);
  const body = await c.req.json().catch(() => ({}));
  const parsed = transactionInput(body, false);
  if (parsed.error) return fail(c, 400, parsed.error, "INVALID_TRANSACTION");

  const data = parsed.data;
  const [row] = await sql`
    INSERT INTO transactions (user_id, jenis, nama, nominal, waktu, sumber, created_at)
    VALUES (${userId}, ${data.jenis}, ${data.nama}, ${data.nominal}, ${data.waktu}, NULL, ${new Date().toISOString()})
    RETURNING *
  `;
  return c.json({ item: transactionJson(row) }, 201);
});

apiRouter.patch("/transactions/:id", async (c) => {
  const userId = c.get("userId");
  const sql = getDb(c.env);
  const id = Number(c.req.param("id"));
  if (!Number.isInteger(id)) return fail(c, 400, "Transaksi tidak valid.", "INVALID_ID");

  const [row] = await sql`
    SELECT * FROM transactions WHERE id = ${id} AND user_id = ${userId}
  `;
  if (!row) return fail(c, 404, "Transaksi tidak ditemukan.", "NOT_FOUND");

  const body = await c.req.json().catch(() => ({}));
  const parsed = transactionInput(body, true);
  if (parsed.error) return fail(c, 400, parsed.error, "INVALID_TRANSACTION");

  const next = {
    jenis: parsed.data.jenis !== undefined ? parsed.data.jenis : row.jenis,
    nama: parsed.data.nama !== undefined ? parsed.data.nama : row.nama,
    nominal: parsed.data.nominal !== undefined ? parsed.data.nominal : row.nominal,
    waktu: parsed.data.waktu !== undefined ? parsed.data.waktu : row.waktu
  };

  const [updated] = await sql`
    UPDATE transactions SET jenis = ${next.jenis}, nama = ${next.nama}, nominal = ${next.nominal}, waktu = ${next.waktu}
    WHERE id = ${id} AND user_id = ${userId}
    RETURNING *
  `;
  return c.json({ item: transactionJson(updated) });
});

apiRouter.delete("/transactions/:id", async (c) => {
  const userId = c.get("userId");
  const sql = getDb(c.env);
  const id = Number(c.req.param("id"));
  if (!Number.isInteger(id)) return fail(c, 400, "Transaksi tidak valid.", "INVALID_ID");

  const deleted = await sql`
    DELETE FROM transactions WHERE id = ${id} AND user_id = ${userId} RETURNING id
  `;
  if (deleted.length === 0) return fail(c, 404, "Transaksi tidak ditemukan.", "NOT_FOUND");
  return c.json({ ok: true });
});

apiRouter.get("/recurring", async (c) => {
  const userId = c.get("userId");
  const sql = getDb(c.env);
  const created = await runRecurring(sql, userId);
  const rows = await sql`
    SELECT * FROM recurring WHERE user_id = ${userId} ORDER BY LOWER(nama) ASC
  `;
  return c.json({ items: rows.map(recurringJson), created });
});

apiRouter.post("/recurring", async (c) => {
  const userId = c.get("userId");
  const sql = getDb(c.env);
  const body = await c.req.json().catch(() => ({}));
  const parsed = recurringInput(body);
  if (parsed.error) return fail(c, 400, parsed.error, "INVALID_RECURRING");

  const data = parsed.data;
  const [row] = await sql`
    INSERT INTO recurring
      (user_id, jenis, nama, nominal, frekuensi, mulai, aktif, terakhir_dibuat, created_at)
    VALUES (${userId}, ${data.jenis}, ${data.nama}, ${data.nominal}, ${data.frekuensi}, ${data.mulai}, TRUE, NULL, ${new Date().toISOString()})
    RETURNING *
  `;

  const created = await runRecurring(sql, userId);
  const [freshRow] = await sql`SELECT * FROM recurring WHERE id = ${row.id}`;
  return c.json({ item: recurringJson(freshRow), created }, 201);
});

apiRouter.patch("/recurring/:id", async (c) => {
  const userId = c.get("userId");
  const sql = getDb(c.env);
  const id = Number(c.req.param("id"));
  if (!Number.isInteger(id)) return fail(c, 400, "Jadwal tidak valid.", "INVALID_ID");

  const [row] = await sql`
    SELECT * FROM recurring WHERE id = ${id} AND user_id = ${userId}
  `;
  if (!row) return fail(c, 404, "Jadwal tidak ditemukan.", "NOT_FOUND");

  const body = await c.req.json().catch(() => ({}));
  const data = {
    jenis: body.jenis !== undefined ? body.jenis : row.jenis,
    nama: body.nama !== undefined ? cleanText(body.nama, 50) : row.nama,
    nominal: body.nominal !== undefined ? Number(body.nominal) : row.nominal,
    frekuensi: body.frekuensi !== undefined ? body.frekuensi : row.frekuensi,
    mulai: body.mulai !== undefined ? body.mulai : row.mulai,
    aktif: body.aktif !== undefined ? Boolean(body.aktif) : Boolean(row.aktif)
  };

  if (!validJenis(data.jenis)) return fail(c, 400, "Jenis transaksi tidak valid.", "INVALID_RECURRING");
  if (!data.nama) return fail(c, 400, "Nama jadwal wajib diisi.", "INVALID_RECURRING");
  if (!validNominal(data.nominal)) return fail(c, 400, "Nominal tidak valid.", "INVALID_RECURRING");
  if (!["harian", "mingguan", "bulanan", "tahunan"].includes(data.frekuensi)) {
    return fail(c, 400, "Frekuensi tidak valid.", "INVALID_RECURRING");
  }
  if (!parseDateOnly(data.mulai)) return fail(c, 400, "Tanggal mulai tidak valid.", "INVALID_RECURRING");

  const changedSchedule = data.mulai !== row.mulai || data.frekuensi !== row.frekuensi;
  let terakhir = changedSchedule ? null : row.terakhir_dibuat;

  if (!row.aktif && data.aktif) {
    const today = todayJakarta();
    const next = terakhir ? addPeriod(terakhir, data.frekuensi, data.mulai) : data.mulai;
    if (next && next <= today) terakhir = today;
  }

  const [updated] = await sql`
    UPDATE recurring
    SET jenis = ${data.jenis}, nama = ${data.nama}, nominal = ${data.nominal}, frekuensi = ${data.frekuensi}, mulai = ${data.mulai}, aktif = ${data.aktif}, terakhir_dibuat = ${terakhir}
    WHERE id = ${id} AND user_id = ${userId}
    RETURNING *
  `;

  const created = await runRecurring(sql, userId);
  const [freshUpdated] = await sql`SELECT * FROM recurring WHERE id = ${id}`;
  return c.json({ item: recurringJson(freshUpdated), created });
});

apiRouter.delete("/recurring/:id", async (c) => {
  const userId = c.get("userId");
  const sql = getDb(c.env);
  const id = Number(c.req.param("id"));
  if (!Number.isInteger(id)) return fail(c, 400, "Jadwal tidak valid.", "INVALID_ID");

  const deleted = await sql`
    DELETE FROM recurring WHERE id = ${id} AND user_id = ${userId} RETURNING id
  `;
  if (deleted.length === 0) return fail(c, 404, "Jadwal tidak ditemukan.", "NOT_FOUND");
  return c.json({ ok: true });
});

apiRouter.post("/recurring/:id/log-now", async (c) => {
  const userId = c.get("userId");
  const sql = getDb(c.env);
  const id = Number(c.req.param("id"));
  if (!Number.isInteger(id)) return fail(c, 400, "Jadwal tidak valid.", "INVALID_ID");

  const [schedule] = await sql`
    SELECT * FROM recurring WHERE id = ${id} AND user_id = ${userId}
  `;
  if (!schedule) return fail(c, 404, "Jadwal tidak ditemukan.", "NOT_FOUND");

  const today = todayJakarta();
  const sumber = "berulang:" + schedule.id + ":" + today;
  const exists = await sql`
    SELECT id FROM transactions WHERE user_id = ${userId} AND sumber = ${sumber}
  `;

  if (exists.length > 0) return c.json({ created: false });

  await sql`
    INSERT INTO transactions (user_id, jenis, nama, nominal, waktu, sumber, created_at)
    VALUES (${userId}, ${schedule.jenis}, ${schedule.nama}, ${schedule.nominal}, ${new Date().toISOString()}, ${sumber}, ${new Date().toISOString()})
  `;

  return c.json({ created: true });
});