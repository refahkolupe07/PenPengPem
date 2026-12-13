"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { once } = require("node:events");

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "catatuan-test-"));
process.env.DB_PATH = path.join(tmpDir, "test.db");
process.env.NODE_ENV = "test";

const { app } = require("../server");
const { db } = require("../src/db");

let server;
let base = "";

function createClient() {
  const cookies = {};

  async function request(urlPath, options) {
    const opts = options || {};
    const headers = { Origin: base };
    if (opts.body !== undefined) headers["Content-Type"] = "application/json";
    const cookieHeader = Object.entries(cookies)
      .map(([name, value]) => name + "=" + value)
      .join("; ");
    if (cookieHeader) headers.Cookie = cookieHeader;

    const response = await fetch(base + urlPath, {
      method: opts.method || "GET",
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      redirect: "manual"
    });

    for (const setCookie of response.headers.getSetCookie()) {
      const parts = setCookie.split(";");
      const pair = parts[0];
      const index = pair.indexOf("=");
      const name = pair.slice(0, index);
      const value = pair.slice(index + 1);
      if (!value || /max-age=0/i.test(setCookie)) delete cookies[name];
      else cookies[name] = value;
    }

    const text = await response.text();
    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch (err) {
        data = text;
      }
    }
    return { status: response.status, data, headers: response.headers, cookies };
  }

  return {
    cookies,
    request: request,
    get: (p) => request(p),
    post: (p, body) => request(p, { method: "POST", body: body === undefined ? {} : body }),
    patch: (p, body) => request(p, { method: "PATCH", body }),
    del: (p) => request(p, { method: "DELETE" })
  };
}

async function register(client, username, displayName, password, pin) {
  return client.post("/api/auth/register", {
    username,
    displayName,
    password,
    pin
  });
}

test.before(async () => {
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  base = "http://127.0.0.1:" + server.address().port;
});

test.after(() => {
  server.close();
  db.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test("registrasi menyimpan hanya hash dan mengembalikan kunci sekali", async () => {
  const client = createClient();
  const response = await register(client, "andi_88", "Andi Pratama", "rahasia123", "1234");

  assert.equal(response.status, 201);
  assert.equal(response.data.user.username, "andi_88");
  assert.equal(response.data.user.displayName, "Andi Pratama");
  assert.equal(response.data.recoveryKey.split(" ").length, 10);
  assert.ok(client.cookies.cu_session);
  assert.ok(client.cookies.cu_device);

  const setCookie = response.headers.getSetCookie().join("\n");
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Lax/i);

  const row = db.prepare("SELECT * FROM users WHERE username = ?").get("andi_88");
  assert.notEqual(row.password_hash, "rahasia123");
  assert.match(row.password_hash, /^\$argon2id\$/);
  assert.notEqual(row.pin_hash, "1234");
  assert.match(row.pin_hash, /^\$argon2id\$/);
  assert.match(row.recovery_hash, /^\$argon2id\$/);
  assert.equal(row.pin_length, 4);

  const session = db.prepare("SELECT * FROM sessions WHERE user_id = ?").get(row.id);
  assert.notEqual(session.token_hash, client.cookies.cu_session);
  assert.match(session.token_hash, /^[a-f0-9]{64}$/);

  const me = await client.get("/api/auth/me");
  assert.equal(me.status, 200);
  assert.equal(me.data.user.displayName, "Andi Pratama");
  assert.equal(me.data.user.username, "andi_88");
});

test("username harus unik dan halaman dashboard dilindungi", async () => {
  const client = createClient();
  const duplicate = await register(client, "andi_88", "Andi Lain", "rahasia123", "1234");
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.data.code, "USERNAME_TAKEN");

  const anonymous = createClient();
  const page = await anonymous.get("/index.html");
  assert.equal(page.status, 302);
  assert.equal(page.headers.get("location"), "/login.html");

  const laporan = await anonymous.get("/laporan.html");
  assert.equal(laporan.status, 302);
  assert.equal(laporan.headers.get("location"), "/login.html");
});

test("login password dan isolasi data antar pengguna", async () => {
  const a = createClient();
  await register(a, "budi", "Budi Santoso", "password123", "5678");

  const b = createClient();
  await register(b, "citra", "Citra Dewi", "password456", "4321");

  const trx = await a.post("/api/transactions", {
    jenis: "keluar",
    nama: "Makan siang",
    nominal: 35000,
    waktu: new Date().toISOString()
  });
  assert.equal(trx.status, 201);

  const listA = await a.get("/api/transactions");
  const listB = await b.get("/api/transactions");
  assert.equal(listA.data.items.length, 1);
  assert.equal(listB.data.items.length, 0);

  const login = createClient();
  const wrong = await login.post("/api/auth/login", { username: "budi", password: "salahbanget" });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.data.code, "INVALID_CREDENTIALS");

  const benar = await login.post("/api/auth/login", { username: "budi", password: "password123" });
  assert.equal(benar.status, 200);
  assert.ok(login.cookies.cu_device);
  assert.equal(benar.data.user.displayName, "Budi Santoso");
});

test("PIN hanya bekerja dengan cookie perangkat dan terkunci setelah 5 salah", async () => {
  const pemilik = createClient();
  const reg = await register(pemilik, "dina", "Dina Lestari", "password789", "123456");
  assert.equal(reg.status, 201);

  const perangkat = createClient();
  perangkat.cookies.cu_device = pemilik.cookies.cu_device;

  const info = await perangkat.get("/api/auth/device-info");
  assert.equal(info.status, 200);
  assert.equal(info.data.displayName, "Dina Lestari");
  assert.equal(info.data.pinLength, 6);

  const salah = await perangkat.post("/api/auth/unlock", { pin: "000000" });
  assert.equal(salah.status, 401);
  assert.equal(salah.data.remaining, 4);

  const benar = await perangkat.post("/api/auth/unlock", { pin: "123456" });
  assert.equal(benar.status, 200);
  assert.ok(perangkat.cookies.cu_session);

  const tanpaPerangkat = createClient();
  const ditolak = await tanpaPerangkat.post("/api/auth/unlock", { pin: "123456" });
  assert.equal(ditolak.status, 401);
  assert.equal(ditolak.data.code, "DEVICE_UNKNOWN");

  const kedua = createClient();
  const reg2 = await register(kedua, "eka", "Eka Saputra", "password000", "1111");
  assert.equal(reg2.status, 201);
  const device2 = createClient();
  device2.cookies.cu_device = kedua.cookies.cu_device;

  for (let i = 0; i < 4; i++) {
    const gagal = await device2.post("/api/auth/unlock", { pin: "9999" });
    assert.equal(gagal.status, 401);
  }
  const kelima = await device2.post("/api/auth/unlock", { pin: "9999" });
  assert.equal(kelima.status, 423);
  assert.equal(kelima.data.code, "PIN_LOCKED");

  const terkunci = await device2.post("/api/auth/unlock", { pin: "1111" });
  assert.equal(terkunci.status, 423);
  assert.equal(terkunci.data.code, "PIN_LOCKED");

  const paksaLogin = await device2.post("/api/auth/login", { username: "eka", password: "password000" });
  assert.equal(paksaLogin.status, 200);
});

test("kunci pemulihan sekali pakai, merotasi kunci, dan mencabut sesi", async () => {
  const client = createClient();
  const reg = await register(client, "fajar", "Fajar Nugroho", "passwordabc", "2468");
  assert.equal(reg.status, 201);
  const keyLama = reg.data.recoveryKey;

  const salah = await createClient().post("/api/auth/recover", {
    username: "fajar",
    recoveryKey: "kata salah yang tidak cocok",
    newPassword: "passwordbaru1"
  });
  assert.equal(salah.status, 401);

  const pemulihan = createClient();
  const sukses = await pemulihan.post("/api/auth/recover", {
    username: "fajar",
    recoveryKey: keyLama,
    newPassword: "passwordbaru1"
  });
  assert.equal(sukses.status, 200);
  assert.notEqual(sukses.data.recoveryKey, keyLama);
  assert.equal(sukses.data.recoveryKey.split(" ").length, 10);

  const sesiLama = await client.get("/api/auth/me");
  assert.equal(sesiLama.status, 401);
  assert.equal(sesiLama.data.code, "AUTH_REQUIRED");

  const ulang = await createClient().post("/api/auth/recover", {
    username: "fajar",
    recoveryKey: keyLama,
    newPassword: "passwordlagi2"
  });
  assert.equal(ulang.status, 401);

  const loginBaru = await createClient().post("/api/auth/login", {
    username: "fajar",
    password: "passwordbaru1"
  });
  assert.equal(loginBaru.status, 200);

  const keyBaru = await createClient().post("/api/auth/recover", {
    username: "fajar",
    recoveryKey: sukses.data.recoveryKey,
    newPassword: "passwordlagi2"
  });
  assert.equal(keyBaru.status, 200);
});

test("perubahan kredensial memakai hash baru dan mengganti PIN", async () => {
  const client = createClient();
  await register(client, "gita", "Gita Permata", "passwordlama", "1357");

  const password = await client.post("/api/auth/change-password", {
    currentPassword: "passwordlama",
    newPassword: "passwordbaru9"
  });
  assert.equal(password.status, 200);

  const pin = await client.post("/api/auth/change-pin", {
    password: "passwordbaru9",
    newPin: "8642"
  });
  assert.equal(pin.status, 200);
  assert.equal(pin.data.pinLength, 4);

  const row = db.prepare("SELECT password_hash, pin_hash FROM users WHERE username = ?").get("gita");
  assert.match(row.password_hash, /^\$argon2id\$/);
  assert.match(row.pin_hash, /^\$argon2id\$/);

  const loginLama = await createClient().post("/api/auth/login", {
    username: "gita",
    password: "passwordlama"
  });
  assert.equal(loginLama.status, 401);

  const loginBaru = await createClient().post("/api/auth/login", {
    username: "gita",
    password: "passwordbaru9"
  });
  assert.equal(loginBaru.status, 200);
});

test("jadwal berulang membuat transaksi dan tidak menduplikasi", async () => {
  const client = createClient();
  await register(client, "hadi", "Hadi Wijaya", "passwordxyz", "9999");

  const hariIni = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit"
  }).format(new Date());

  const dibuat = await client.post("/api/recurring", {
    jenis: "keluar",
    nama: "Bayar kos",
    nominal: 1500000,
    frekuensi: "bulanan",
    mulai: hariIni
  });
  assert.equal(dibuat.status, 201);
  assert.equal(dibuat.data.created, 1);

  const list = await client.get("/api/recurring");
  assert.equal(list.data.items.length, 1);
  assert.equal(list.data.created, 0);

  const trx = await client.get("/api/transactions");
  assert.equal(trx.data.items.length, 1);
  assert.match(trx.data.items[0].sumber, /^berulang:/);

  const logNow = await client.post("/api/recurring/" + dibuat.data.item.id + "/log-now", {});
  assert.equal(logNow.status, 200);
  assert.equal(logNow.data.created, false);
});
