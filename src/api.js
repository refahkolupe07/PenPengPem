import { Hono } from "hono";
import { getAuth } from "@clerk/hono";
import { getDb } from "./db.js";

export const apiRouter = new Hono();
const TZ = "Asia/Jakarta";
const MAX_NOMINAL = 1_000_000_000_000;
const KATEGORI_DEFAULT = [
  { nama: "Makanan", itemized: false },
  { nama: "Minuman", itemized: false },
  { nama: "Belanja bulanan", itemized: true },
  { nama: "Pulsa", itemized: false },
  { nama: "Kost", itemized: false },
  { nama: "Listrik", itemized: false },
  { nama: "Air", itemized: false },
  { nama: "Langganan", itemized: false },
  { nama: "Barang", itemized: true },
  { nama: "Cemilan", itemized: false },
  { nama: "Lainnya", itemized: true }
];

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

function validSumberSaldo(value) {
  return value === "dompet" || value === "rekening_bank";
}

function cleanItems(value) {
  if (!Array.isArray(value)) return { error: "Daftar item tidak valid." };
  if (value.length < 1) return { error: "Tambahkan minimal satu item." };
  if (value.length > 50) return { error: "Maksimal 50 item per transaksi." };

  const items = [];
  let total = 0;

  for (const raw of value) {
    const nama = cleanText(raw && raw.nama, 60);
    const harga = Number(raw && raw.harga);
    if (!nama) return { error: "Nama item wajib diisi." };
    if (!validNominal(harga)) return { error: "Harga item harus bilangan bulat lebih dari 0." };
    total += harga;
    if (total > MAX_NOMINAL) return { error: "Total item terlalu besar." };
    items.push({ nama, harga });
  }

  return { items, total };
}

function transactionInput(body, partial) {
  const data = {};

  if (!partial || body.jenis !== undefined) {
    if (!validJenis(body.jenis)) return { error: "Jenis transaksi tidak valid." };
    data.jenis = body.jenis;
  }
  if (body.nama !== undefined) {
    data.nama = cleanText(body.nama, 50);
  }
  if (body.nominal !== undefined) {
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
  if (body.sumber_saldo !== undefined) {
    if (!validSumberSaldo(body.sumber_saldo)) return { error: "Sumber saldo tidak valid." };
    data.sumber_saldo = body.sumber_saldo;
  } else if (!partial) {
    data.sumber_saldo = "dompet";
  }
  return { data };
}

function kategoriJson(row) {
  return {
    id: row.id,
    nama: row.nama,
    itemized: Boolean(row.itemized)
  };
}

function transactionJson(row) {
  return {
    id: row.id,
    jenis: row.jenis,
    nama: row.nama,
    nominal: Number(row.nominal),
    waktu: row.waktu,
    sumber: row.sumber || null,
    sumber_saldo: row.sumber_saldo || 'dompet',
    kategori_id: row.kategori_id || null,
    kategori: row.kategori_id ? {
      id: row.kategori_id,
      nama: row.kategori_nama || "Tanpa kategori",
      itemized: Boolean(row.kategori_itemized)
    } : null,
    items: Array.isArray(row.items) ? row.items : null
  };
}

async function pastikanKategori(sql, userId) {
  const [hasil] = await sql`
    SELECT COUNT(*)::int AS jumlah FROM categories WHERE user_id = ${userId}
  `;
  if (hasil && hasil.jumlah > 0) return;

  for (const item of KATEGORI_DEFAULT) {
    await sql`
      INSERT INTO categories (user_id, nama, itemized)
      VALUES (${userId}, ${item.nama}, ${item.itemized})
      ON CONFLICT DO NOTHING
    `;
  }
}

async function ambilTransaksi(sql, userId, id) {
  const rows = await sql`
    SELECT t.*, c.nama AS kategori_nama, c.itemized AS kategori_itemized
    FROM transactions t
    LEFT JOIN categories c ON c.id = t.kategori_id
    WHERE t.id = ${id} AND t.user_id = ${userId}
  `;
  return rows[0] || null;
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

apiRouter.get("/categories", async (c) => {
  const userId = c.get("userId");
  const sql = getDb(c.env);
  await pastikanKategori(sql, userId);
  const rows = await sql`
    SELECT * FROM categories
    WHERE user_id = ${userId} AND aktif = TRUE
    ORDER BY id ASC
  `;
  return c.json({ items: rows.map(kategoriJson) });
});

apiRouter.post("/categories", async (c) => {
  const userId = c.get("userId");
  const sql = getDb(c.env);
  const body = await c.req.json().catch(() => ({}));
  const nama = cleanText(body.nama, 30);
  if (!nama) return fail(c, 400, "Nama kategori wajib diisi.", "INVALID_CATEGORY");

  const [dupe] = await sql`
    SELECT id FROM categories
    WHERE user_id = ${userId} AND aktif = TRUE AND LOWER(nama) = LOWER(${nama})
  `;
  if (dupe) return fail(c, 409, "Kategori dengan nama itu sudah ada.", "CATEGORY_EXISTS");

  const [row] = await sql`
    INSERT INTO categories (user_id, nama, itemized)
    VALUES (${userId}, ${nama}, ${Boolean(body.itemized)})
    RETURNING *
  `;
  return c.json({ item: kategoriJson(row) }, 201);
});

apiRouter.patch("/categories/:id", async (c) => {
  const userId = c.get("userId");
  const sql = getDb(c.env);
  const id = Number(c.req.param("id"));
  if (!Number.isInteger(id)) return fail(c, 400, "Kategori tidak valid.", "INVALID_ID");

  const [row] = await sql`
    SELECT * FROM categories WHERE id = ${id} AND user_id = ${userId} AND aktif = TRUE
  `;
  if (!row) return fail(c, 404, "Kategori tidak ditemukan.", "NOT_FOUND");

  const body = await c.req.json().catch(() => ({}));
  const nama = body.nama !== undefined ? cleanText(body.nama, 30) : row.nama;
  if (!nama) return fail(c, 400, "Nama kategori wajib diisi.", "INVALID_CATEGORY");
  const itemized = body.itemized !== undefined ? Boolean(body.itemized) : Boolean(row.itemized);

  const [dupe] = await sql`
    SELECT id FROM categories
    WHERE user_id = ${userId} AND aktif = TRUE AND LOWER(nama) = LOWER(${nama}) AND id <> ${id}
  `;
  if (dupe) return fail(c, 409, "Kategori dengan nama itu sudah ada.", "CATEGORY_EXISTS");

  const [updated] = await sql`
    UPDATE categories SET nama = ${nama}, itemized = ${itemized}
    WHERE id = ${id} AND user_id = ${userId}
    RETURNING *
  `;
  return c.json({ item: kategoriJson(updated) });
});

apiRouter.delete("/categories/:id", async (c) => {
  const userId = c.get("userId");
  const sql = getDb(c.env);
  const id = Number(c.req.param("id"));
  if (!Number.isInteger(id)) return fail(c, 400, "Kategori tidak valid.", "INVALID_ID");

  const archived = await sql`
    UPDATE categories SET aktif = FALSE
    WHERE id = ${id} AND user_id = ${userId} AND aktif = TRUE
    RETURNING id
  `;
  if (archived.length === 0) return fail(c, 404, "Kategori tidak ditemukan.", "NOT_FOUND");
  return c.json({ ok: true });
});

apiRouter.get("/transactions", async (c) => {
  const userId = c.get("userId");
  const sql = getDb(c.env);
  const created = await runRecurring(sql, userId);
  const rows = await sql`
    SELECT t.*, c.nama AS kategori_nama, c.itemized AS kategori_itemized
    FROM transactions t
    LEFT JOIN categories c ON c.id = t.kategori_id
    WHERE t.user_id = ${userId}
    ORDER BY t.waktu DESC, t.id DESC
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
  let kategori = null;
  if (data.jenis === "keluar") {
    const kategoriId = Number(body.kategori_id);
    if (!Number.isInteger(kategoriId) || kategoriId <= 0) {
      return fail(c, 400, "Kategori wajib dipilih.", "INVALID_TRANSACTION");
    }
    const rows = await sql`
      SELECT * FROM categories
      WHERE id = ${kategoriId} AND user_id = ${userId} AND aktif = TRUE
    `;
    kategori = rows[0];
    if (!kategori) return fail(c, 400, "Kategori tidak ditemukan.", "INVALID_TRANSACTION");
  }

  let nama;
  let nominal;
  let items = null;
  if (kategori && kategori.itemized) {
    const parsedItems = cleanItems(body.items);
    if (parsedItems.error) return fail(c, 400, parsedItems.error, "INVALID_TRANSACTION");
    items = parsedItems.items;
    nominal = parsedItems.total;
    nama = data.nama || kategori.nama;
  } else {
    nama = data.nama;
    if (!nama) {
      if (data.jenis === "keluar" && kategori) nama = kategori.nama;
      else return fail(c, 400, "Nama transaksi wajib diisi.", "INVALID_TRANSACTION");
    }
    if (data.nominal === undefined) {
      return fail(c, 400, "Nominal harus bilangan bulat lebih dari 0.", "INVALID_TRANSACTION");
    }
    nominal = data.nominal;
  }

  const sumberSaldo = data.sumber_saldo || 'dompet';
  const [inserted] = await sql`
    INSERT INTO transactions
      (user_id, jenis, nama, nominal, waktu, sumber, sumber_saldo, kategori_id, items, created_at)
    VALUES
      (${userId}, ${data.jenis}, ${nama}, ${nominal}, ${data.waktu}, NULL, ${sumberSaldo}, ${kategori ? kategori.id : null}, ${items ? JSON.stringify(items) : null}::jsonb, ${new Date().toISOString()})
    RETURNING id
  `;
  const row = await ambilTransaksi(sql, userId, inserted.id);
  return c.json({ item: transactionJson(row) }, 201);
});

apiRouter.patch("/transactions/:id", async (c) => {
  const userId = c.get("userId");
  const sql = getDb(c.env);
  const id = Number(c.req.param("id"));
  if (!Number.isInteger(id)) return fail(c, 400, "Transaksi tidak valid.", "INVALID_ID");

  const row = await ambilTransaksi(sql, userId, id);
  if (!row) return fail(c, 404, "Transaksi tidak ditemukan.", "NOT_FOUND");

  const body = await c.req.json().catch(() => ({}));
  const parsed = transactionInput(body, true);
  if (parsed.error) return fail(c, 400, parsed.error, "INVALID_TRANSACTION");

  const data = parsed.data;
  const jenis = data.jenis !== undefined ? data.jenis : row.jenis;
  const waktu = data.waktu !== undefined ? data.waktu : row.waktu;
  const sumberSaldo = data.sumber_saldo !== undefined ? data.sumber_saldo : row.sumber_saldo;

  let kategoriId = row.kategori_id || null;
  let kategoriNama = row.kategori_nama || null;
  let kategoriItemized = Boolean(row.kategori_itemized);
  let kategori = null;

  if (jenis === "masuk") {
    kategoriId = null;
    kategoriNama = null;
    kategoriItemized = false;
  } else {
    const adaKategori = body.kategori_id !== undefined && body.kategori_id !== null && body.kategori_id !== "";
    if (adaKategori) {
      const kid = Number(body.kategori_id);
      if (!Number.isInteger(kid) || kid <= 0) return fail(c, 400, "Kategori tidak valid.", "INVALID_TRANSACTION");
      if (kid !== row.kategori_id) {
        const rows = await sql`
          SELECT * FROM categories WHERE id = ${kid} AND user_id = ${userId} AND aktif = TRUE
        `;
        kategori = rows[0];
        if (!kategori) return fail(c, 400, "Kategori tidak ditemukan.", "INVALID_TRANSACTION");
      } else {
        const rows = await sql`
          SELECT * FROM categories WHERE id = ${kid} AND user_id = ${userId}
        `;
        kategori = rows[0];
        if (!kategori) return fail(c, 400, "Kategori tidak ditemukan.", "INVALID_TRANSACTION");
      }
    } else {
      if (!row.kategori_id) return fail(c, 400, "Kategori wajib dipilih.", "INVALID_TRANSACTION");
      const rows = await sql`
        SELECT * FROM categories WHERE id = ${row.kategori_id} AND user_id = ${userId}
      `;
      kategori = rows[0];
      if (!kategori) return fail(c, 400, "Kategori tidak ditemukan.", "INVALID_TRANSACTION");
    }
    kategoriId = kategori.id;
    kategoriNama = kategori.nama;
    kategoriItemized = Boolean(kategori.itemized);
  }

  let nama = data.nama !== undefined ? data.nama : row.nama;
  let nominal;
  let items = null;

  if (jenis === "keluar" && kategoriItemized) {
    const rawItems = body.items !== undefined ? body.items : row.items;
    const parsedItems = cleanItems(rawItems);
    if (parsedItems.error) return fail(c, 400, parsedItems.error, "INVALID_TRANSACTION");
    items = parsedItems.items;
    nominal = parsedItems.total;
    if (!nama) nama = kategoriNama;
  } else {
    if (!nama) {
      if (jenis === "keluar" && kategoriNama) nama = kategoriNama;
      else return fail(c, 400, "Nama transaksi wajib diisi.", "INVALID_TRANSACTION");
    }
    nominal = data.nominal !== undefined ? data.nominal : Number(row.nominal);
  }

  await sql`
    UPDATE transactions
    SET jenis = ${jenis}, nama = ${nama}, nominal = ${nominal}, waktu = ${waktu},
        sumber_saldo = ${sumberSaldo}, kategori_id = ${kategoriId},
        items = ${items ? JSON.stringify(items) : null}::jsonb
    WHERE id = ${id} AND user_id = ${userId}
  `;
  const updated = await ambilTransaksi(sql, userId, id);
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