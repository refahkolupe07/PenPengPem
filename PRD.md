# Product Requirements Document
## Web Pencatatan Keuangan Pribadi

**Versi:** 1.0 (draf)
**Tanggal:** 12 Desember 2026
**Status:** Living document, bisa diperbarui selama pengembangan

---

## 1. Problem Statement

Banyak orang tidak tahu ke mana uangnya pergi. Catatan pengeluaran dan pemasukan tersebar di ingatan, struk, aplikasi catatan, atau riwayat transaksi bank dan e-wallet. Akibatnya:

- Pengeluaran kecil sering terlupa.
- Sulit mengetahui sisa uang yang sebenarnya.
- Tidak ada gambaran rata-rata pengeluaran per minggu atau per bulan, sehingga sulit membuat rencana.

**Solusi:** web pencatatan keuangan pribadi yang sederhana. Pengguna login dengan akun, mencatat sendiri nama transaksi dan deskripsi singkat, lalu sistem menghitung total serta rata-rata mingguan dan bulanan secara otomatis.

**Data pendukung:** *TBD.* Masalah di atas masih berupa asumsi. Validasi dengan wawancara atau survei singkat ke calon pengguna.

---

## 2. Goals

| ID | Tujuan | Metrik Keberhasilan |
|----|--------|---------------------|
| G1 | Mencatat transaksi dengan cepat | 1 transaksi tercatat dalam waktu kurang dari 15 detik |
| G2 | Perhitungan akurat | Total dan rata-rata 100% cocok dengan hitungan manual |
| G3 | Ringkasan selalu terbaru | Angka berubah maksimal 1 detik setelah transaksi disimpan, tanpa muat ulang halaman |
| G4 | Pencatatan jadi kebiasaan | Pengguna mencatat minimal 5 hari per minggu pada bulan pertama |

---

## 3. Target Users / Personas

| Persona | Deskripsi |
|---------|-----------|
| **Karyawan** | Usia 22-40 tahun, gaji bulanan. Butuh tahu sisa uang dan rata-rata pengeluaran agar gaji cukup sampai akhir bulan. |
| **Mahasiswa** | Usia 18-24 tahun, uang saku mingguan atau bulanan. Butuh pencatatan cepat lewat HP. |
| **Freelancer** | Usia 20-45 tahun, pemasukan tidak tetap. Butuh tahu rata-rata pemasukan dan pengeluaran per bulan. |

---

## 4. User Stories

| ID | Prioritas | User Story |
|----|-----------|------------|
| US-1 | P1 | Sebagai pengguna, saya ingin mendaftar dan login dengan akun supaya data keuangan saya hanya bisa dilihat saya. |
| US-2 | P1 | Sebagai pengguna, saya ingin mencatat nama pengeluaran atau pemasukan beserta nominalnya supaya semua transaksi terekam. |
| US-3 | P1 | Sebagai pengguna, saya ingin menambahkan deskripsi singkat supaya ingat konteks transaksinya. |
| US-4 | P1 | Sebagai pengguna, saya ingin tanggal dan jam terisi otomatis supaya tidak perlu mengetiknya. |
| US-5 | P1 | Sebagai pengguna, saya ingin melihat total pemasukan, pengeluaran, dan saldo supaya tahu kondisi keuangan saya. |
| US-6 | P1 | Sebagai pengguna, saya ingin melihat rata-rata per minggu dan per bulan supaya bisa mengatur anggaran. |
| US-7 | P1 | Sebagai pengguna, saya ingin mengubah dan menghapus transaksi supaya bisa memperbaiki salah catat. |
| US-8 | P2 | Sebagai pengguna, saya ingin memfilter riwayat berdasarkan tanggal atau bulan supaya mudah mencari transaksi lama. |
| US-9 | P2 | Sebagai pengguna, saya ingin mengunduh data saya supaya punya cadangan. |

---

## 5. Functional Requirements

Prioritas: **P1** wajib rilis, **P2** penting, **P3** tambahan.

### 5.1 Akun

| ID | Kebutuhan | Prioritas |
|----|-----------|-----------|
| FR-1 | Registrasi tanpa email dengan username unik (3–20 karakter, tanpa spasi), nama tampilan, password minimal 8 karakter, dan PIN 4–6 digit. Username tidak boleh ganda. | P1 |
| FR-2 | Login dan logout. Pesan gagal login tidak menyebut apakah username atau password yang salah. | P1 |
| FR-3 | Setelah registrasi, tampilkan kunci pemulihan 10 kata sekali pakai. Reset password memakai username dan kunci pemulihan; kunci lama langsung hangus dan diganti kunci baru. | P1 |
| FR-4 | Halaman data keuangan hanya bisa diakses setelah login. Perangkat yang sudah dikenali cukup dibuka dengan PIN. | P1 |
| FR-21 | Username adalah identitas login; nama tampilan hanya dipakai pada dashboard dan profil dan tidak bisa dipakai untuk login. | P1 |
| FR-22 | Sesi disimpan sebagai token server yang di-hash dan cookie `HttpOnly`; kredensial tidak boleh disimpan plaintext di browser. | P1 |
| FR-23 | PIN salah 5 kali mengunci akses PIN sementara dan mewajibkan password. | P1 |

### 5.2 Pencatatan Transaksi

| ID | Kebutuhan | Prioritas |
|----|-----------|-----------|
| FR-5 | Tambah transaksi dengan isian: jenis (pemasukan/pengeluaran), nama, nominal, deskripsi, tanggal dan jam. | P1 |
| FR-6 | Validasi: nama wajib (maks. 50 karakter), nominal wajib dan lebih dari 0, deskripsi opsional (maks. 150 karakter). | P1 |
| FR-7 | Tanggal dan jam otomatis terisi waktu saat ini, tetapi bisa diubah untuk mencatat transaksi yang terlewat. Tanggal di masa depan ditolak. | P1 |
| FR-8 | Ubah dan hapus transaksi. Hapus harus meminta konfirmasi. | P1 |
| FR-9 | Riwayat transaksi diurutkan dari yang terbaru dan dikelompokkan per tanggal. | P1 |
| FR-10 | Filter riwayat berdasarkan bulan, rentang tanggal, dan jenis. | P2 |
| FR-11 | Pencarian berdasarkan nama atau deskripsi. | P2 |
| FR-20 | Jika penyimpanan gagal (misalnya koneksi terputus), tampilkan pesan error dan isian formulir tidak hilang. | P1 |

### 5.3 Ringkasan dan Perhitungan

| ID | Kebutuhan | Prioritas |
|----|-----------|-----------|
| FR-12 | Tampilkan total pemasukan, total pengeluaran, dan saldo (pemasukan dikurangi pengeluaran). | P1 |
| FR-13 | Tampilkan total minggu berjalan dan bulan berjalan. | P1 |
| FR-14 | Tampilkan rata-rata pemasukan dan pengeluaran per minggu. | P1 |
| FR-15 | Tampilkan rata-rata pemasukan dan pengeluaran per bulan. | P1 |
| FR-16 | Tampilkan hari, tanggal, bulan, tahun, dan jam yang berjalan secara realtime di dashboard. | P1 |
| FR-17 | Semua total dan rata-rata diperbarui otomatis setelah transaksi ditambah, diubah, atau dihapus. | P1 |
| FR-18 | Grafik pemasukan dan pengeluaran per minggu dan per bulan. | P2 |
| FR-19 | Ekspor transaksi ke CSV. | P2 |

### 5.4 Aturan Perhitungan

- **Minggu** dimulai Senin dan berakhir Minggu.
- **Bulan** mengikuti bulan kalender.
- **Rata-rata per minggu** = total dari minggu yang sudah selesai ÷ jumlah minggu yang sudah selesai.
- **Rata-rata per bulan** = total dari bulan yang sudah selesai ÷ jumlah bulan yang sudah selesai.
- Periode dihitung sejak transaksi pertama. Minggu atau bulan pertama dihitung penuh.
- Periode tanpa transaksi tetap dihitung sebagai 0.
- Periode yang masih berjalan tidak masuk rata-rata, hanya ditampilkan sebagai total berjalan.
- Jika belum ada periode yang selesai, tampilkan "Belum cukup data".

**Contoh mingguan:** pengeluaran 3 minggu yang sudah selesai adalah Rp300.000, Rp0, dan Rp450.000.
Rata-rata = Rp750.000 ÷ 3 = **Rp250.000 per minggu**.

**Contoh bulanan:** pengeluaran Oktober Rp2.400.000 dan November Rp3.000.000, Desember masih berjalan.
Rata-rata = Rp5.400.000 ÷ 2 = **Rp2.700.000 per bulan**.

---

## 6. Non-Functional Requirements

| ID | Kebutuhan | Prioritas |
|----|-----------|-----------|
| NFR-1 | Performa: halaman utama tampil kurang dari 2 detik dan simpan transaksi kurang dari 500 ms pada koneksi 10 Mbps. | P1 |
| NFR-2 | Keamanan: password, PIN, dan kunci pemulihan disimpan dengan hash Argon2id; session token di-hash di database dan dikirim lewat cookie `HttpOnly` + `SameSite=Lax`; semua koneksi produksi memakai HTTPS. | P1 |
| NFR-3 | Privasi: pengguna hanya bisa membaca dan mengubah datanya sendiri, divalidasi di server. | P1 |
| NFR-4 | Proteksi login: akun ditahan sementara setelah 5 kali gagal berturut-turut. | P1 |
| NFR-5 | Akurasi: nominal disimpan sebagai bilangan bulat Rupiah, bukan desimal mengambang. | P1 |
| NFR-6 | Waktu: tanggal dan jam mengikuti zona waktu pengguna (default WIB, Asia/Jakarta). | P1 |
| NFR-7 | Responsif: nyaman dipakai di HP (lebar mulai 360 px) dan desktop. | P1 |
| NFR-8 | Cadangan database otomatis setiap hari. | P2 |
| NFR-9 | Aksesibilitas: memenuhi WCAG 2.1 AA. Pemasukan dan pengeluaran tidak dibedakan hanya lewat warna. | P2 |

---

## 7. Scope (In/Out)

### In Scope v1.0

- Registrasi username tanpa email, login, logout, dan reset password dengan kunci pemulihan
- PIN 4–6 digit untuk membuka aplikasi di perangkat yang sudah dikenali
- Tambah, ubah, dan hapus pemasukan/pengeluaran dengan nama dan deskripsi singkat
- Tanggal dan jam realtime
- Total, saldo, serta rata-rata mingguan dan bulanan
- Riwayat transaksi, filter, dan pencarian
- Grafik sederhana dan ekspor CSV
- Tampilan web responsif dengan mata uang Rupiah

### Out of Scope v1.0

- Sinkronisasi otomatis dengan bank atau e-wallet
- Kategori dan anggaran (budget)
- Login dengan Google, media sosial, atau email
- Pemulihan akun lewat email
- Aplikasi mobile native
- Akun bersama atau keluarga
- Multi mata uang
- Pengingat dan notifikasi
- Mode offline