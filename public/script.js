"use strict";

let transaksi = [];

const form = document.getElementById("form");
const inputTanggal = document.getElementById("tanggal");
const inputJam = document.getElementById("jam-transaksi");
const errorForm = document.getElementById("error-form");
const tombolSimpan = form.querySelector('button[type="submit"]');
const modalForm = document.getElementById("modal-form");
const btnTambah = document.getElementById("btn-tambah");
const btnTutupForm = document.getElementById("btn-tutup-form");
const rupiah = (angka) => "Rp" + Number(angka).toLocaleString("id-ID");

function duaDigit(angka) {
  return String(angka).padStart(2, "0");
}

function tanggalLokal(tanggal) {
  return tanggal.getFullYear() + "-" +
    duaDigit(tanggal.getMonth() + 1) + "-" +
    duaDigit(tanggal.getDate());
}

function jamLokal(tanggal) {
  return duaDigit(tanggal.getHours()) + ":" + duaDigit(tanggal.getMinutes());
}

function isiWaktuSekarang() {
  const sekarang = new Date();
  inputTanggal.value = tanggalLokal(sekarang);
  inputJam.value = jamLokal(sekarang);
  inputTanggal.max = tanggalLokal(sekarang);
}

function tampilkanError(pesan) {
  errorForm.textContent = pesan;
  errorForm.hidden = false;
}

function sembunyikanError() {
  errorForm.hidden = true;
}

function bukaForm() {
  modalForm.classList.add("open");
  document.body.classList.add("modal-open");
  sembunyikanError();
  if (!window.matchMedia("(pointer: coarse)").matches) {
    document.getElementById("nama").focus();
  }
}

function tutupForm() {
  modalForm.classList.remove("open");
  document.body.classList.remove("modal-open");
  if (document.activeElement && document.activeElement.blur) {
    document.activeElement.blur();
  }
}

btnTambah.addEventListener("click", bukaForm);
btnTutupForm.addEventListener("click", tutupForm);

modalForm.addEventListener("click", function (e) {
  if (e.target === modalForm) tutupForm();
});

document.addEventListener("keydown", function (e) {
  if (e.key === "Escape" && modalForm.classList.contains("open")) tutupForm();
});

function render() {
  let masuk = 0;
  let keluar = 0;
  let masukHariIni = 0;
  let keluarHariIni = 0;
  const hariIni = new Date().toDateString();

  transaksi.forEach((t) => {
    if (t.jenis === "masuk") masuk += Number(t.nominal);
    else keluar += Number(t.nominal);

    if (new Date(t.waktu).toDateString() !== hariIni) return;
    if (t.jenis === "masuk") masukHariIni += Number(t.nominal);
    else keluarHariIni += Number(t.nominal);
  });

  document.getElementById("total-masuk").textContent = rupiah(masuk);
  document.getElementById("total-keluar").textContent = rupiah(keluar);
  document.getElementById("total-saldo").textContent = rupiah(masuk - keluar);
  document.getElementById("ringkas-masuk").textContent = rupiah(masukHariIni);
  document.getElementById("ringkas-keluar").textContent = rupiah(keluarHariIni);
}

async function muatTransaksi() {
  try {
    const data = await API.get("/api/transactions");
    transaksi = data.items;
    render();
  } catch (err) {
    tampilkanError(err.message || "Gagal memuat transaksi.");
  }
}

form.addEventListener("input", sembunyikanError);

form.addEventListener("submit", async function (e) {
  e.preventDefault();

  const tanggal = inputTanggal.value;
  const jam = inputJam.value;

  if (!tanggal || !jam) {
    tampilkanError("Tanggal dan jam wajib diisi.");
    return;
  }

  const waktu = new Date(tanggal + "T" + jam);
  if (isNaN(waktu.getTime())) {
    tampilkanError("Tanggal atau jam tidak valid.");
    return;
  }

  if (waktu > new Date()) {
    tampilkanError("Tanggal dan jam tidak boleh di masa depan.");
    return;
  }

  const nominal = Number(document.getElementById("nominal").value);
  if (!Number.isInteger(nominal) || nominal <= 0) {
    tampilkanError("Nominal harus bilangan bulat lebih dari 0.");
    return;
  }

  tombolSimpan.disabled = true;
  try {
    const data = await API.post("/api/transactions", {
      jenis: document.getElementById("jenis").value,
      nama: document.getElementById("nama").value,
      nominal,
      waktu: waktu.toISOString()
    });
    transaksi.unshift(data.item);
    form.reset();
    isiWaktuSekarang();
    sembunyikanError();
    render();
    tutupForm();
  } catch (err) {
    tampilkanError(err.message || "Gagal menyimpan transaksi.");
  } finally {
    tombolSimpan.disabled = false;
  }
});

isiWaktuSekarang();

let hariAktif = new Date().toDateString();
let tanggalDefault = inputTanggal.value;

function jam() {
  const sekarang = new Date();
  const tanggal = sekarang.toLocaleDateString("id-ID", {
    weekday: "long", day: "numeric", month: "long", year: "numeric"
  });
  const waktu = sekarang.toLocaleTimeString("id-ID");
  document.getElementById("clock").textContent = tanggal + " · " + waktu;

  if (sekarang.toDateString() !== hariAktif) {
    if (inputTanggal.value === tanggalDefault) {
      inputTanggal.value = tanggalLokal(sekarang);
      inputJam.value = jamLokal(sekarang);
    }
    tanggalDefault = tanggalLokal(sekarang);
    inputTanggal.max = tanggalDefault;
    hariAktif = sekarang.toDateString();
    render();
  }
}
jam();
setInterval(jam, 1000);

render();
muatTransaksi();
