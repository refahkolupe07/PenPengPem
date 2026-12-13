import { Hono } from "hono";
import { clerkMiddleware, getAuth } from "@clerk/hono";
import { apiRouter } from "./api.js";

const app = new Hono();

// 1. Security Headers (pengganti middleware header di server.js lama)
app.use("*", async (c, next) => {
  await next();
  c.header("X-Content-Type-Options", "nosniff");
  c.header("X-Frame-Options", "DENY");
  c.header("Referrer-Policy", "no-referrer");
  c.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
});

// 2. Pasang Clerk Auth Middleware di semua route
app.use("*", clerkMiddleware());

// 3. Daftarkan semua endpoint API (/api/transactions, /api/recurring)
app.route("/api", apiRouter);

// 4. Fallback 404 khusus endpoint /api/*
app.all("/api/*", (c) => {
  return c.json({ error: "Endpoint tidak ditemukan.", code: "NOT_FOUND" }, 404);
});

// 5. Proteksi halaman HTML utama & sajikan file statis dari folder public/
const protectedPages = new Set([
  "/",
  "/index.html",
  "/akun.html",
  "/transaksi.html",
  "/berulang.html",
  "/laporan.html"
]);

app.get("*", async (c) => {
  const url = new URL(c.req.url);
  const path = url.pathname;
  const auth = getAuth(c);

  // Jika belum login dan mengakses halaman dashboard, arahkan ke login.html
  if (protectedPages.has(path) && !auth?.userId) {
    return c.redirect("/login.html");
  }

  // Jika sudah login dan membuka halaman login/register, arahkan ke index.html
  if ((path === "/login.html" || path === "/register.html") && auth?.userId) {
    return c.redirect("/index.html");
  }

  // Sajikan file statis dari binding ASSETS (folder public/)
  return c.env.ASSETS.fetch(c.req.raw);
});

export default app;