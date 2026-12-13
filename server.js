"use strict";

const path = require("node:path");
const express = require("express");
const { authRouter, pageGuard, guestGuard, unlockGuard } = require("./src/auth");
const { apiRouter } = require("./src/api");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, "public");

if (process.env.TRUST_PROXY) app.set("trust proxy", 1);
app.disable("x-powered-by");

app.use(function (req, res, next) {
  res.set("X-Content-Type-Options", "nosniff");
  res.set("X-Frame-Options", "DENY");
  res.set("Referrer-Policy", "no-referrer");
  res.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.set("Content-Security-Policy", [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'"
  ].join("; "));
  if (process.env.NODE_ENV === "production") {
    res.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  next();
});

app.use(express.json({ limit: "16kb" }));

app.use("/api", function (req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const origin = req.get("origin");
  if (!origin) return next();

  const allowed = new Set([req.protocol + "://" + req.get("host")]);
  if (process.env.APP_ORIGIN) allowed.add(process.env.APP_ORIGIN.replace(/\/$/, ""));
  if (!allowed.has(origin)) {
    return res.status(403).json({ error: "Permintaan ditolak.", code: "BAD_ORIGIN" });
  }
  next();
});

app.use("/api/auth", authRouter);
app.use("/api", apiRouter);
app.use("/api", function (req, res) {
  res.status(404).json({ error: "Endpoint tidak ditemukan.", code: "NOT_FOUND" });
});

function sendPage(file) {
  return function (req, res) {
    res.set("Cache-Control", "no-store");
    res.sendFile(path.join(PUBLIC_DIR, file));
  };
}

app.get("/login.html", guestGuard, sendPage("login.html"));
app.get("/register.html", guestGuard, sendPage("register.html"));
app.get("/reset.html", guestGuard, sendPage("reset.html"));
app.get("/unlock.html", unlockGuard, sendPage("unlock.html"));

app.get("/akun.html", pageGuard, sendPage("akun.html"));
app.get("/index.html", pageGuard, sendPage("index.html"));
app.get("/transaksi.html", pageGuard, sendPage("transaksi.html"));
app.get("/berulang.html", pageGuard, sendPage("berulang.html"));
app.get("/laporan.html", pageGuard, sendPage("laporan.html"));
app.get("/", pageGuard, sendPage("index.html"));

app.use(express.static(PUBLIC_DIR, {
  index: false,
  extensions: false,
  maxAge: process.env.NODE_ENV === "production" ? "1h" : 0
}));

app.use(function (req, res) {
  if (req.path.startsWith("/api/")) {
    return res.status(404).json({ error: "Endpoint tidak ditemukan.", code: "NOT_FOUND" });
  }
  res.status(404).type("text/plain").send("Halaman tidak ditemukan.");
});

app.use(function (err, req, res, next) {
  console.error(err);
  if (res.headersSent) return next(err);
  if (req.path.startsWith("/api/")) {
    return res.status(500).json({ error: "Terjadi kesalahan pada server.", code: "SERVER_ERROR" });
  }
  res.status(500).type("text/plain").send("Terjadi kesalahan pada server.");
});

let server = null;
function start(port) {
  if (server) return server;
  server = app.listen(port === undefined ? PORT : port, function () {
    const address = server.address();
    console.log("CatatUang berjalan di http://localhost:" + address.port);
  });
  return server;
}

if (require.main === module) {
  start();
}

module.exports = { app, start };
