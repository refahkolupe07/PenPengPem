"use strict";

const crypto = require("node:crypto");
const { hash, verify } = require("@node-rs/argon2");
const { WORDS } = require("./words");

const SESSION_COOKIE = "cu_session";
const DEVICE_COOKIE = "cu_device";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const DEVICE_TTL_MS = 180 * 24 * 60 * 60 * 1000;

const ARGON_OPTIONS = {
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1
};

function hashSecret(secret) {
  return hash(String(secret), ARGON_OPTIONS);
}

function verifySecret(hashValue, secret) {
  return verify(hashValue, String(secret)).catch(() => false);
}

function randomToken() {
  return crypto.randomBytes(32).toString("base64url");
}

function sha256(value) {
  return crypto.createHash("sha256").update(String(value)).digest("hex");
}

function generateRecoveryKey(wordCount = 10) {
  const words = [];
  for (let i = 0; i < wordCount; i++) {
    words.push(WORDS[crypto.randomInt(0, WORDS.length)]);
  }
  return words.join(" ");
}

function normalizeRecoveryKey(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function parseCookies(req) {
  const header = req.headers.cookie || "";
  const result = {};
  header.split(";").forEach((part) => {
    const index = part.indexOf("=");
    if (index < 0) return;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (!name) return;
    try {
      result[name] = decodeURIComponent(value);
    } catch (err) {
      result[name] = value;
    }
  });
  return result;
}

function isSecureCookie() {
  return process.env.NODE_ENV === "production" || process.env.COOKIE_SECURE === "1";
}

function cookieHeader(name, value, maxAgeMs) {
  const parts = [
    name + "=" + value,
    "Max-Age=" + Math.floor(maxAgeMs / 1000),
    "Path=/",
    "HttpOnly",
    "SameSite=Lax"
  ];
  if (isSecureCookie()) parts.push("Secure");
  return parts.join("; ");
}

function setAuthCookies(res, sessionToken, deviceToken) {
  if (sessionToken) res.append("Set-Cookie", cookieHeader(SESSION_COOKIE, sessionToken, SESSION_TTL_MS));
  if (deviceToken) res.append("Set-Cookie", cookieHeader(DEVICE_COOKIE, deviceToken, DEVICE_TTL_MS));
}

function clearSessionCookie(res) {
  res.append("Set-Cookie", cookieHeader(SESSION_COOKIE, "", 0));
}

function clearDeviceCookie(res) {
  res.append("Set-Cookie", cookieHeader(DEVICE_COOKIE, "", 0));
}

function clearAuthCookies(res) {
  clearSessionCookie(res);
  clearDeviceCookie(res);
}

function safeUser(row) {
  if (!row) return null;
  return {
    id: row.user_id || row.id,
    username: row.username,
    displayName: row.display_name,
    pinLength: row.pin_length,
    createdAt: row.created_at
  };
}

module.exports = {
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
  safeUser,
  isSecureCookie
};
