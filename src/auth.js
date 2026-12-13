"use strict";

const express = require("express");
const { db } = require("./db");
const {
  SESSION_COOKIE,
  DEVICE_COOKIE,
  SESSION_TTL_MS,
  DEVICE_TTL_MS,
  hashSecret,
  verifySecret,
  randomToken,
  sha256,
  generateRecoveryKey,
  normalizeRecoveryKey,
  parseCookies,
  setAuthCookies,
  clearSessionCookie,
  clearDeviceCookie,
  clearAuthCookies,
  safeUser
} = require("./security");

const router = express.Router();

const LOGIN_LOCK_MS = 15 * 60 * 1000;
const PIN_LOCK_MS = 15 * 60 * 1000;
const MAX_LOGIN_FAILURES = 5;
const MAX_PIN_FAILURES = 5;

const rateBuckets = new Map();
const rateCleanup = setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of rateBuckets) {
    if (bucket.reset <= now) rateBuckets.delete(key);
  }
}, 60 * 1000);
rateCleanup.unref();

function rateLimit(name, max, windowMs) {
  return function (req, res, next) {
    const key = name + ":" + (req.ip || "unknown");
    const now = Date.now();
    let bucket = rateBuckets.get(key);
    if (!bucket || bucket.reset <= now) {
      bucket = { count: 0, reset: now + windowMs };
      rateBuckets.set(key, bucket);
    }
    bucket.count += 1;
    if (bucket.count > max) {
      const seconds = Math.max(1, Math.ceil((bucket.reset - now) / 1000));
      res.set("Retry-After", String(seconds));
      return res.status(429).json({
        error: "Terlalu banyak percobaan. Coba lagi nanti.",
        code: "RATE_LIMITED"
      });
    }
    next();
  };
}

function fail(res, status, message, code) {
  return res.status(status).json({ error: message, code: code || "ERROR" });
}

function nowIso() {
  return new Date().toISOString();
}

function futureIso(ms) {
  return new Date(Date.now() + ms).toISOString();
}

function isFuture(value) {
  return value && Date.parse(value) > Date.now();
}

function cleanText(value, max) {
  return String(value == null ? "" : value)
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, max);
}

function validUsername(value) {
  return /^[A-Za-z0-9._-]{3,20}$/.test(value);
}

function validPin(value) {
  return /^\d{4,6}$/.test(value);
}

function getSession(req) {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (!token) return null;

  const row = db.prepare(`
    SELECT s.id AS session_id, s.device_id, s.expires_at AS session_expires_at,
           u.id AS user_id, u.username, u.display_name, u.pin_length, u.created_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ?
  `).get(sha256(token));

  if (!row) return null;
  if (Date.parse(row.session_expires_at) <= Date.now()) {
    db.prepare("DELETE FROM sessions WHERE id = ?").run(row.session_id);
    return null;
  }
  return row;
}

function getDevice(req) {
  const token = parseCookies(req)[DEVICE_COOKIE];
  if (!token) return null;

  const row = db.prepare(`
    SELECT d.id AS device_id, d.user_id, d.label, d.created_at AS device_created_at,
           d.last_used_at, d.expires_at AS device_expires_at, d.failed_pin,
           d.pin_locked_until, u.username, u.display_name, u.pin_length
    FROM devices d
    JOIN users u ON u.id = d.user_id
    WHERE d.token_hash = ?
  `).get(sha256(token));

  if (!row) return null;
  if (Date.parse(row.device_expires_at) <= Date.now()) {
    db.prepare("DELETE FROM devices WHERE id = ?").run(row.device_id);
    return null;
  }
  return row;
}

function createSession(userId, deviceId, req) {
  const token = randomToken();
  const now = nowIso();
  db.prepare(`
    INSERT INTO sessions (user_id, device_id, token_hash, created_at, expires_at, last_seen_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(userId, deviceId || null, sha256(token), now, futureIso(SESSION_TTL_MS), now);
  db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(now);
  return token;
}

function deviceLabel(userAgent) {
  const ua = String(userAgent || "");
  let browser = "Browser";
  if (/Edg\//.test(ua)) browser = "Edge";
  else if (/OPR\//.test(ua)) browser = "Opera";
  else if (/Chrome\//.test(ua)) browser = "Chrome";
  else if (/Firefox\//.test(ua)) browser = "Firefox";
  else if (/Safari\//.test(ua)) browser = "Safari";

  let os = "";
  if (/Android/.test(ua)) os = "Android";
  else if (/iPhone|iPad|iPod/.test(ua)) os = "iOS";
  else if (/Windows/.test(ua)) os = "Windows";
  else if (/Mac OS X/.test(ua)) os = "macOS";
  else if (/Linux/.test(ua)) os = "Linux";

  return os ? browser + " · " + os : browser;
}

function issueDevice(userId, req, res) {
  const token = parseCookies(req)[DEVICE_COOKIE];
  const label = cleanText(deviceLabel(req.get("user-agent")), 120);
  const now = nowIso();
  const expires = futureIso(DEVICE_TTL_MS);

  if (token) {
    const existing = db.prepare(`
      SELECT id FROM devices
      WHERE token_hash = ? AND user_id = ? AND expires_at > ?
    `).get(sha256(token), userId, now);
    if (existing) {
      const fresh = randomToken();
      db.prepare(`
        UPDATE devices
        SET token_hash = ?, label = ?, last_used_at = ?, expires_at = ?, failed_pin = 0, pin_locked_until = NULL
        WHERE id = ?
      `).run(sha256(fresh), label, now, expires, existing.id);
      return { id: existing.id, token: fresh };
    }
  }

  const fresh = randomToken();
  const result = db.prepare(`
    INSERT INTO devices (user_id, token_hash, label, created_at, last_used_at, expires_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(userId, sha256(fresh), label, now, now, expires);
  return { id: Number(result.lastInsertRowid), token: fresh };
}

function requireAuth(req, res, next) {
  const session = getSession(req);
  if (!session) {
    return fail(res, 401, "Sesi berakhir. Silakan masuk kembali.", "AUTH_REQUIRED");
  }
  req.auth = {
    sessionId: session.session_id,
    deviceId: session.device_id,
    user: safeUser(session)
  };
  next();
}

function pageGuard(req, res, next) {
  if (getSession(req)) return next();
  if (getDevice(req)) return res.redirect("/unlock.html");
  return res.redirect("/login.html");
}

function guestGuard(req, res, next) {
  if (getSession(req)) return res.redirect("/index.html");
  return next();
}

function unlockGuard(req, res, next) {
  if (getSession(req)) return res.redirect("/index.html");
  if (getDevice(req)) return next();
  return res.redirect("/login.html");
}

router.post("/register", rateLimit("register", 20, 60 * 60 * 1000), async function (req, res, next) {
  try {
    const username = cleanText(req.body && req.body.username, 20).toLowerCase();
    const displayName = cleanText(req.body && req.body.displayName, 50);
    const password = String((req.body && req.body.password) || "");
    const pin = String((req.body && req.body.pin) || "");

    if (!validUsername(username)) {
      return fail(res, 400, "Username 3–20 karakter, hanya huruf, angka, titik, garis bawah, atau tanda hubung.", "INVALID_USERNAME");
    }
    if (displayName.length < 1) {
      return fail(res, 400, "Nama tampilan wajib diisi.", "INVALID_DISPLAY_NAME");
    }
    if (password.length < 8 || password.length > 128) {
      return fail(res, 400, "Password harus 8–128 karakter.", "INVALID_PASSWORD");
    }
    if (!validPin(pin)) {
      return fail(res, 400, "PIN harus 4–6 digit angka.", "INVALID_PIN");
    }

    const exists = db.prepare("SELECT id FROM users WHERE username = ?").get(username);
    if (exists) {
      return fail(res, 409, "Username sudah dipakai.", "USERNAME_TAKEN");
    }

    const recoveryKey = generateRecoveryKey(10);
    const [passwordHash, pinHash, recoveryHash] = await Promise.all([
      hashSecret(password),
      hashSecret(pin),
      hashSecret(normalizeRecoveryKey(recoveryKey))
    ]);

    const now = nowIso();
    let result;
    try {
      result = db.prepare(`
        INSERT INTO users (
          username, display_name, password_hash, pin_hash, pin_length,
          recovery_hash, recovery_generated_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        username, displayName, passwordHash, pinHash, pin.length,
        recoveryHash, now, now, now
      );
    } catch (err) {
      if (String(err.message || "").toUpperCase().includes("UNIQUE")) {
        return fail(res, 409, "Username sudah dipakai.", "USERNAME_TAKEN");
      }
      throw err;
    }

    const userId = Number(result.lastInsertRowid);
    const device = issueDevice(userId, req, res);
    const sessionToken = createSession(userId, device.id, req);
    setAuthCookies(res, sessionToken, device.token);

    return res.status(201).json({
      user: {
        id: userId,
        username,
        displayName,
        pinLength: pin.length,
        createdAt: now
      },
      recoveryKey
    });
  } catch (err) {
    next(err);
  }
});

router.post("/login", rateLimit("login", 30, 15 * 60 * 1000), async function (req, res, next) {
  try {
    const username = cleanText(req.body && req.body.username, 20).toLowerCase();
    const password = String((req.body && req.body.password) || "");

    if (!username || !password) {
      return fail(res, 400, "Username dan password wajib diisi.", "INVALID_INPUT");
    }

    const user = db.prepare("SELECT * FROM users WHERE username = ?").get(username);
    if (!user) {
      return fail(res, 401, "Username atau password salah.", "INVALID_CREDENTIALS");
    }

    if (isFuture(user.login_locked_until)) {
      return fail(res, 429, "Terlalu banyak percobaan. Coba lagi beberapa menit lagi.", "LOGIN_LOCKED");
    }

    let failedLogin = user.failed_login;
    if (user.login_locked_until && !isFuture(user.login_locked_until)) {
      failedLogin = 0;
    }

    const valid = await verifySecret(user.password_hash, password);
    if (!valid) {
      failedLogin += 1;
      let lockUntil = null;
      if (failedLogin >= MAX_LOGIN_FAILURES) {
        lockUntil = futureIso(LOGIN_LOCK_MS);
        failedLogin = 0;
      }
      db.prepare(`
        UPDATE users SET failed_login = ?, login_locked_until = ?, updated_at = ? WHERE id = ?
      `).run(failedLogin, lockUntil, nowIso(), user.id);
      return fail(res, 401, "Username atau password salah.", "INVALID_CREDENTIALS");
    }

    db.prepare(`
      UPDATE users SET failed_login = 0, login_locked_until = NULL, updated_at = ? WHERE id = ?
    `).run(nowIso(), user.id);

    const device = issueDevice(user.id, req, res);
    const sessionToken = createSession(user.id, device.id, req);
    setAuthCookies(res, sessionToken, device.token);

    return res.json({ user: safeUser(user) });
  } catch (err) {
    next(err);
  }
});

router.get("/device-info", rateLimit("device-info", 120, 15 * 60 * 1000), function (req, res) {
  const device = getDevice(req);
  if (!device) {
    return fail(res, 401, "Perangkat tidak dikenali.", "DEVICE_UNKNOWN");
  }
  return res.json({
    displayName: device.display_name,
    username: device.username,
    pinLength: device.pin_length,
    label: device.label,
    lockedUntil: isFuture(device.pin_locked_until) ? device.pin_locked_until : null
  });
});

router.post("/unlock", rateLimit("unlock", 40, 15 * 60 * 1000), async function (req, res, next) {
  try {
    const device = getDevice(req);
    if (!device) {
      clearAuthCookies(res);
      return fail(res, 401, "Perangkat tidak dikenali. Silakan masuk dengan password.", "DEVICE_UNKNOWN");
    }

    if (isFuture(device.pin_locked_until)) {
      return fail(res, 423, "PIN terkunci sementara. Masuk dengan password.", "PIN_LOCKED");
    }

    const pin = String((req.body && req.body.pin) || "");
    if (!validPin(pin)) {
      return fail(res, 400, "PIN harus 4–6 digit angka.", "INVALID_PIN");
    }

    let failedPin = device.failed_pin;
    if (device.pin_locked_until && !isFuture(device.pin_locked_until)) failedPin = 0;

    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(device.user_id);
    if (!user) {
      clearAuthCookies(res);
      return fail(res, 401, "Akun tidak ditemukan.", "DEVICE_UNKNOWN");
    }

    const valid = await verifySecret(user.pin_hash, pin);
    if (!valid) {
      failedPin += 1;
      let lockUntil = null;
      if (failedPin >= MAX_PIN_FAILURES) {
        lockUntil = futureIso(PIN_LOCK_MS);
        failedPin = 0;
      }
      db.prepare(`
        UPDATE devices SET failed_pin = ?, pin_locked_until = ?, last_used_at = ? WHERE id = ?
      `).run(failedPin, lockUntil, nowIso(), device.device_id);

      if (lockUntil) {
        return fail(res, 423, "PIN salah 5 kali. Gunakan password atau coba lagi 15 menit lagi.", "PIN_LOCKED");
      }
      return res.status(401).json({
        error: "PIN salah. Sisa " + (MAX_PIN_FAILURES - failedPin) + " percobaan.",
        code: "INVALID_PIN",
        remaining: MAX_PIN_FAILURES - failedPin
      });
    }

    db.prepare(`
      UPDATE devices SET failed_pin = 0, pin_locked_until = NULL WHERE id = ?
    `).run(device.device_id);

    const freshDevice = issueDevice(user.id, req, res);
    const sessionToken = createSession(user.id, freshDevice.id, req);
    setAuthCookies(res, sessionToken, freshDevice.token);

    return res.json({ user: safeUser(user) });
  } catch (err) {
    next(err);
  }
});

router.post("/recover", rateLimit("recover", 10, 15 * 60 * 1000), async function (req, res, next) {
  try {
    const username = cleanText(req.body && req.body.username, 20).toLowerCase();
    const recoveryKey = normalizeRecoveryKey(req.body && req.body.recoveryKey);
    const newPassword = String((req.body && req.body.newPassword) || "");

    if (!username || !recoveryKey || !newPassword) {
      return fail(res, 400, "Lengkapi semua isian.", "INVALID_INPUT");
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      return fail(res, 400, "Password baru harus 8–128 karakter.", "INVALID_PASSWORD");
    }

    const user = db.prepare("SELECT * FROM users WHERE username = ?").get(username);
    if (!user) {
      return fail(res, 401, "Username atau kode pemulihan salah.", "INVALID_RECOVERY");
    }

    const valid = await verifySecret(user.recovery_hash, recoveryKey);
    if (!valid) {
      return fail(res, 401, "Username atau kode pemulihan salah.", "INVALID_RECOVERY");
    }

    const newKey = generateRecoveryKey(10);
    const [passwordHash, recoveryHash] = await Promise.all([
      hashSecret(newPassword),
      hashSecret(normalizeRecoveryKey(newKey))
    ]);

    db.prepare(`
      UPDATE users
      SET password_hash = ?, recovery_hash = ?, recovery_generated_at = ?,
          failed_login = 0, login_locked_until = NULL, updated_at = ?
      WHERE id = ?
    `).run(passwordHash, recoveryHash, nowIso(), nowIso(), user.id);

    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(user.id);
    db.prepare("DELETE FROM devices WHERE user_id = ?").run(user.id);
    clearAuthCookies(res);

    return res.json({
      ok: true,
      recoveryKey: newKey
    });
  } catch (err) {
    next(err);
  }
});

router.get("/me", requireAuth, function (req, res) {
  db.prepare("UPDATE sessions SET last_seen_at = ? WHERE id = ?").run(nowIso(), req.auth.sessionId);
  let device = null;
  if (req.auth.deviceId) {
    device = db.prepare(`
      SELECT label, created_at, last_used_at, expires_at
      FROM devices WHERE id = ? AND user_id = ?
    `).get(req.auth.deviceId, req.auth.user.id);
  }
  res.json({
    user: req.auth.user,
    device: device ? {
      label: device.label,
      createdAt: device.created_at,
      lastUsedAt: device.last_used_at,
      expiresAt: device.expires_at
    } : null
  });
});

router.patch("/profile", requireAuth, function (req, res) {
  const displayName = cleanText(req.body && req.body.displayName, 50);
  if (!displayName) {
    return fail(res, 400, "Nama tampilan wajib diisi.", "INVALID_DISPLAY_NAME");
  }
  db.prepare("UPDATE users SET display_name = ?, updated_at = ? WHERE id = ?")
    .run(displayName, nowIso(), req.auth.user.id);
  res.json({
    user: Object.assign({}, req.auth.user, { displayName })
  });
});

router.post("/change-password", requireAuth, async function (req, res, next) {
  try {
    const currentPassword = String((req.body && req.body.currentPassword) || "");
    const newPassword = String((req.body && req.body.newPassword) || "");

    if (!currentPassword || newPassword.length < 8 || newPassword.length > 128) {
      return fail(res, 400, "Password baru harus 8–128 karakter.", "INVALID_PASSWORD");
    }

    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(req.auth.user.id);
    const valid = await verifySecret(user.password_hash, currentPassword);
    if (!valid) {
      return fail(res, 401, "Password saat ini salah.", "INVALID_CREDENTIALS");
    }

    const passwordHash = await hashSecret(newPassword);
    db.prepare("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?")
      .run(passwordHash, nowIso(), user.id);

    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(user.id);
    const sessionToken = createSession(user.id, req.auth.deviceId, req);
    setAuthCookies(res, sessionToken, null);

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post("/change-pin", requireAuth, async function (req, res, next) {
  try {
    const password = String((req.body && req.body.password) || "");
    const newPin = String((req.body && req.body.newPin) || "");

    if (!validPin(newPin)) {
      return fail(res, 400, "PIN baru harus 4–6 digit angka.", "INVALID_PIN");
    }

    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(req.auth.user.id);
    const valid = await verifySecret(user.password_hash, password);
    if (!valid) {
      return fail(res, 401, "Password salah.", "INVALID_CREDENTIALS");
    }

    const pinHash = await hashSecret(newPin);
    db.prepare(`
      UPDATE users SET pin_hash = ?, pin_length = ?, updated_at = ? WHERE id = ?
    `).run(pinHash, newPin.length, nowIso(), user.id);

    if (req.auth.deviceId) {
      db.prepare(`
        UPDATE devices SET failed_pin = 0, pin_locked_until = NULL WHERE id = ?
      `).run(req.auth.deviceId);
    }

    res.json({ ok: true, pinLength: newPin.length });
  } catch (err) {
    next(err);
  }
});

router.post("/regenerate-recovery", requireAuth, async function (req, res, next) {
  try {
    const password = String((req.body && req.body.password) || "");
    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(req.auth.user.id);
    const valid = await verifySecret(user.password_hash, password);
    if (!valid) {
      return fail(res, 401, "Password salah.", "INVALID_CREDENTIALS");
    }

    const recoveryKey = generateRecoveryKey(10);
    const recoveryHash = await hashSecret(normalizeRecoveryKey(recoveryKey));
    db.prepare(`
      UPDATE users SET recovery_hash = ?, recovery_generated_at = ?, updated_at = ? WHERE id = ?
    `).run(recoveryHash, nowIso(), nowIso(), user.id);

    res.json({ ok: true, recoveryKey });
  } catch (err) {
    next(err);
  }
});

router.get("/devices", requireAuth, function (req, res) {
  const tokens = parseCookies(req);
  const currentHash = tokens[DEVICE_COOKIE] ? sha256(tokens[DEVICE_COOKIE]) : null;
  const rows = db.prepare(`
    SELECT id, token_hash, label, created_at, last_used_at, expires_at
    FROM devices WHERE user_id = ? ORDER BY last_used_at DESC
  `).all(req.auth.user.id);

  res.json({
    items: rows.map((row) => ({
      id: row.id,
      label: row.label,
      createdAt: row.created_at,
      lastUsedAt: row.last_used_at,
      expiresAt: row.expires_at,
      current: currentHash === row.token_hash
    }))
  });
});

router.delete("/devices/:id", requireAuth, function (req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    return fail(res, 400, "Perangkat tidak valid.", "INVALID_DEVICE");
  }

  const device = db.prepare("SELECT * FROM devices WHERE id = ? AND user_id = ?")
    .get(id, req.auth.user.id);
  if (!device) {
    return fail(res, 404, "Perangkat tidak ditemukan.", "NOT_FOUND");
  }

  db.prepare("DELETE FROM devices WHERE id = ?").run(id);
  if (req.auth.deviceId === id) {
    clearDeviceCookie(res);
    clearSessionCookie(res);
  }
  res.json({ ok: true });
});

router.post("/forget-device", rateLimit("forget-device", 20, 15 * 60 * 1000), function (req, res) {
  const session = getSession(req);
  const device = getDevice(req);
  const deviceId = device ? device.device_id : (session ? session.device_id : null);

  if (!deviceId) {
    clearAuthCookies(res);
    return fail(res, 401, "Perangkat tidak dikenali.", "DEVICE_UNKNOWN");
  }

  db.prepare("DELETE FROM devices WHERE id = ?").run(deviceId);
  clearAuthCookies(res);
  res.json({ ok: true });
});

router.post("/logout", function (req, res) {
  const session = getSession(req);
  if (session) {
    db.prepare("DELETE FROM sessions WHERE id = ?").run(session.session_id);
  }
  clearSessionCookie(res);
  res.json({ ok: true });
});

router.post("/logout-all", requireAuth, function (req, res) {
  db.prepare("DELETE FROM sessions WHERE user_id = ?").run(req.auth.user.id);
  db.prepare("DELETE FROM devices WHERE user_id = ?").run(req.auth.user.id);
  clearAuthCookies(res);
  res.json({ ok: true });
});

module.exports = {
  authRouter: router,
  requireAuth,
  pageGuard,
  guestGuard,
  unlockGuard,
  getSession,
  getDevice
};
