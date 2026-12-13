"use strict";

const WORDS = [
  "air", "akar", "alam", "alat", "ambil", "anak", "angin", "angsa", "api", "awan",
  "ayam", "badan", "baju", "bambu", "batu", "bawah", "bebek", "bintang", "bulan", "bunga",
  "bumi", "burung", "cabai", "cahaya", "cangkir", "cermin", "cinta", "cuaca", "dapur", "daun",
  "darat", "dermaga", "dingin", "dunia", "elang", "emas", "embun", "fajar", "gajah", "gambar",
  "garam", "gula", "gunting", "gunung", "harimau", "hijau", "hitam", "hujan", "hutan", "ikan",
  "indah", "jagung", "jalan", "jambu", "jendela", "kaca", "kakak", "kamar", "kapal", "karya",
  "kayu", "kecil", "kelinci", "kembang", "kereta", "kertas", "kota", "kucing", "kuda", "kunci",
  "kuning", "kupu", "lada", "ladang", "lampu", "langit", "laut", "lembut", "lilin", "limau",
  "lomba", "lonceng", "madu", "malam", "mangga", "manusia", "mata", "mawar", "meja", "mentari",
  "merah", "mobil", "muda", "nada", "nanas", "nasi", "nyanyi", "obat", "obor", "ombak",
  "orang", "padi", "pagi", "panas", "pantai", "pasar", "pelangi", "pintu", "pisang", "putih",
  "putri", "rambut", "ranting", "rawa", "rumah", "ruang", "sabun", "sahabat", "salju", "sapu",
  "sawah", "sekolah", "semangat", "semut", "senja", "sungai", "surat", "tali", "taman", "tangan",
  "tanah", "tawa", "teh", "telur", "teman", "tembok", "terang", "tikar", "timur", "topi",
  "tua", "ubi", "udara", "ular", "ungu", "wajah", "waktu", "wangi", "warung", "warna",
  "akasia", "bawang", "cendana", "delima", "ekor", "flanel", "gelas", "halaman", "intan", "jaring"
];

if (new Set(WORDS).size !== WORDS.length) {
  throw new Error("Daftar kata pemulihan berisi duplikat.");
}

module.exports = { WORDS };
