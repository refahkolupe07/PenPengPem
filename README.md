# CatatUang

Aplikasi pencatatan keuangan pribadi dengan autentikasi kustom tanpa email dan tanpa Google Login.

## Menjalankan

Butuh Node.js 24 atau lebih baru (memakai `node:sqlite` bawaan).

```bash
npm install
npm start
```

Buka `http://localhost:3000`.

Untuk pengembangan:

```bash
npm run dev
```

Uji otomatis:

```bash
npm test
```

## Alur autentikasi

1. **Daftar** dengan username unik, nama tampilan, password, dan PIN 4–6 digit.
2. Setelah daftar, aplikasi menampilkan **kunci pemulihan 10 kata**. Kunci ini hanya tampil sekali dan tidak bisa dilihat lagi.
3. **Login** di perangkat baru memakai username + password. Server mengikat perangkat lewat cookie perangkat.
4. Kunjungan berikutnya cukup memasukkan **PIN**. PIN salah 5 kali akan terkunci sementara dan pengguna harus memakai password.
5. **Lupa password**: buka halaman Pulihkan akun, masukkan username + kunci pemulihan. Kunci lama langsung hangus, kunci baru dibuat, dan semua sesi/perangkat lama dicabut.
6. **Ubah nama tampilan, password, PIN, atau buat kunci pemulihan baru** di halaman Akun.

Username adalah identitas login. Nama tampilan hanya untuk dashboard dan profil. Tidak ada email.

## Keamanan

- Password, PIN, dan kunci pemulihan di-hash dengan **Argon2id** (`@node-rs/argon2`).
- Session token dan token perangkat berupa byte acak; database hanya menyimpan **SHA-256 hash** dari token tersebut.
- Cookie sesi memakai `HttpOnly`, `SameSite=Lax`, dan `Secure` saat produksi.
- Tidak ada kredensial yang disimpan di `localStorage`.
- Login, PIN, dan pemulihan dibatasi laju; akun dikunci sementara setelah 5 kegagalan login.
- Semua API data memakai `user_id` dari sesi, sehingga pengguna tidak bisa membaca data pengguna lain.
- Request mutasi memeriksa header `Origin`; dilengkapi security header dan CSP.
- Output transaksi di-escape untuk mencegah XSS.

## Database

SQLite dibuat otomatis di `data/catatuan.db`.

Tabel utama:

- `users` — akun, hash password/PIN/kunci pemulihan, status lock.
- `sessions` — hash token sesi dan masa berlaku.
- `devices` — perangkat yang mengenal akun untuk akses PIN.
- `transactions` — transaksi milik tiap pengguna.
- `recurring` — jadwal transaksi berulang milik tiap pengguna.

Backup cukup menyalin file `data/catatuan.db` saat server berhenti (atau gunakan backup SQLite).

## Konfigurasi produksi

Jalankan di belakang HTTPS/reverse proxy, lalu set:

```bash
NODE_ENV=production
COOKIE_SECURE=1
TRUST_PROXY=1
APP_ORIGIN=https://domain-anda.com
PORT=3000
DB_PATH=/path/ke/catatuan.db
```

`NODE_ENV=production` dan `COOKIE_SECURE=1` membuat cookie hanya dikirim lewat HTTPS. `APP_ORIGIN` menambahkan origin resmi untuk pemeriksaan CSRF.

## Struktur

```text
server.js          Server Express, routing halaman, security header, CSRF
src/db.js          Skema SQLite dan koneksi
src/security.js    Argon2, token, cookie, kunci pemulihan
src/auth.js        Register, login, PIN, pemulihan, profil, perangkat
src/api.js         API transaksi dan jadwal berulang
src/words.js       Wordlist kunci pemulihan
public/            Halaman dan JavaScript browser
test/              Uji integrasi autentikasi
```
