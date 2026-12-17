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
const inputSumberSaldo = document.getElementById("sumber-saldo");
const selectJenis = document.getElementById("jenis");
const fieldKategori = document.getElementById("field-kategori");
const inputKategori = document.getElementById("kategori");
const btnKelolaKategori = document.getElementById("btn-kelola-kategori");
const inputNama = document.getElementById("nama");
const namaHint = document.getElementById("nama-hint");
const fieldNominal = document.getElementById("field-nominal");
const inputNominal = document.getElementById("nominal");
const fieldItems = document.getElementById("field-items");
const editorItems = Kategori.buatEditor(
  document.getElementById("items-list"),
  document.getElementById("items-total"),
  document.getElementById("btn-tambah-item")
);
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
  inputSumberSaldo.value = "dompet";
}

function tampilkanError(pesan) {
  errorForm.textContent = pesan;
  errorForm.hidden = false;
}

function sembunyikanError() {
  errorForm.hidden = true;
}

function perbaruiFormKategori() {
  const keluar = selectJenis.value === "keluar";
  fieldKategori.hidden = !keluar;
  inputKategori.disabled = !keluar;
  inputKategori.required = keluar;

  const kategori = keluar ? Kategori.infoTerpilih(inputKategori) : null;
  const itemized = Boolean(kategori && kategori.itemized);

  fieldNominal.hidden = itemized;
  inputNominal.disabled = itemized;
  inputNominal.required = !itemized;

  fieldItems.hidden = !itemized;
  inputNama.required = !keluar;
  namaHint.hidden = !keluar;
  inputNama.placeholder = keluar ? "Opsional (contoh: Makan siang)" : "Contoh: Makan siang";

  if (itemized && !document.querySelector("#items-list .item-baris")) {
    editorItems.reset();
  }
}

async function muatKategoriForm() {
  try {
    await Kategori.muat();
    const terpilih = inputKategori.value;
    Kategori.isiSelect(inputKategori, terpilih);
    perbaruiFormKategori();
  } catch (err) {
    tampilkanError(err.message || "Gagal memuat kategori.");
  }
}

function resetFormTransaksi() {
  form.reset();
  isiWaktuSekarang();
  Kategori.isiSelect(inputKategori, "");
  editorItems.reset();
  perbaruiFormKategori();
  sembunyikanError();
}

function bukaForm() {
  modalForm.classList.add("open");
  document.body.classList.add("modal-open");
  sembunyikanError();
  muatKategoriForm();
  if (!window.matchMedia("(pointer: coarse)").matches) {
    inputNama.focus();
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

selectJenis.addEventListener("change", perbaruiFormKategori);
inputKategori.addEventListener("change", perbaruiFormKategori);

btnKelolaKategori.addEventListener("click", function () {
  Kategori.bukaKelola(function () {
    const terpilih = inputKategori.value;
    Kategori.isiSelect(inputKategori, terpilih);
    perbaruiFormKategori();
  });
});

modalForm.addEventListener("click", function (e) {
  if (e.target === modalForm) tutupForm();
});

document.addEventListener("keydown", function (e) {
  if (e.key === "Escape" && modalForm.classList.contains("open")) tutupForm();
});

function formatRingkas(angka) {
  const n = Math.abs(Number(angka));
  const ribu = n / 1000;
  return ribu.toLocaleString("id-ID", { maximumFractionDigits: 3 }) + "k";
}

function formatTanggalDDMMYY(tanggal) {
  const d = new Date(tanggal);
  return duaDigit(d.getDate()) + "/" + duaDigit(d.getMonth() + 1) + "/" + String(d.getFullYear()).slice(2);
}

function renderChartHalfCircle(svgEl, masuk, keluar) {
  const total = masuk + keluar;
  const arc = "M 10 48 A 40 40 0 0 1 90 48";
  if (total === 0) {
    svgEl.innerHTML =
      '<path d="' + arc + '" fill="none" stroke="#ebebeb" stroke-width="10" stroke-linecap="round"/>';
    return;
  }
  const pctMasuk = (masuk / total) * 100;
  const pctKeluar = (keluar / total) * 100;
  let html =
    '<path d="' + arc + '" fill="none" stroke="#ebebeb" stroke-width="10" stroke-linecap="round"/>';
  if (masuk > 0) {
    html += '<path d="' + arc + '" fill="none" stroke="#146c43" stroke-width="10" pathLength="100" stroke-dasharray="' + pctMasuk + ' 100" stroke-linecap="' + (keluar > 0 ? "butt" : "round") + '"/>';
  }
  if (keluar > 0) {
    html += '<path d="' + arc + '" fill="none" stroke="#c13515" stroke-width="10" pathLength="100" stroke-dasharray="' + pctKeluar + ' 100" stroke-dashoffset="' + (-pctMasuk) + '" stroke-linecap="' + (masuk > 0 ? "butt" : "round") + '"/>';
  }
  svgEl.innerHTML = html;
}

function renderRingkasan() {
  const now = new Date();
  const bulanIni = now.getMonth();
  const tahunIni = now.getFullYear();
  const bulanLalu = bulanIni === 0 ? 11 : bulanIni - 1;
  const tahunLalu = bulanIni === 0 ? tahunIni - 1 : tahunIni;

  const labelBulan = (bulan, tahun) =>
    new Date(tahun, bulan, 1).toLocaleDateString("id-ID", { month: "long", year: "numeric" });

  document.getElementById("ringkasan-period-ini").textContent = labelBulan(bulanIni, tahunIni);
  document.getElementById("ringkasan-period-lalu").textContent = labelBulan(bulanLalu, tahunLalu);

  let masukIni = 0, keluarIni = 0;
  let masukLalu = 0, keluarLalu = 0;

  transaksi.forEach(t => {
    const tgl = new Date(t.waktu);
    const nominal = Number(t.nominal);
    if (tgl.getFullYear() === tahunIni && tgl.getMonth() === bulanIni) {
      if (t.jenis === "masuk") masukIni += nominal;
      else keluarIni += nominal;
    } else if (tgl.getFullYear() === tahunLalu && tgl.getMonth() === bulanLalu) {
      if (t.jenis === "masuk") masukLalu += nominal;
      else keluarLalu += nominal;
    }
  });

  const totalIni = masukIni - keluarIni;
  const totalLalu = masukLalu - keluarLalu;

  renderChartHalfCircle(document.getElementById("ringkasan-chart-ini"), masukIni, keluarIni);
  renderChartHalfCircle(document.getElementById("ringkasan-chart-lalu"), masukLalu, keluarLalu);

  const setDetail = (prefix, masuk, keluar, total) => {
    document.getElementById("ringkasan-masuk-" + prefix).textContent = formatRingkas(masuk);
    document.getElementById("ringkasan-keluar-" + prefix).textContent = "-" + formatRingkas(keluar);
    const totalEl = document.getElementById("ringkasan-total-" + prefix);
    totalEl.textContent = (total < 0 ? "-" : "") + formatRingkas(total);
    totalEl.className = "ringkasan-value " + (total < 0 ? "negatif" : "positif");
  };

  setDetail("ini", masukIni, keluarIni, totalIni);
  setDetail("lalu", masukLalu, keluarLalu, totalLalu);
}

function renderRekening() {
  const akun = { dompet: { masuk: 0, keluar: 0, terakhir: null }, rekening_bank: { masuk: 0, keluar: 0, terakhir: null } };

  transaksi.forEach(t => {
    const sumber = t.sumber_saldo || "dompet";
    const nominal = Number(t.nominal);
    const waktu = new Date(t.waktu);
    if (!akun[sumber]) return;
    if (t.jenis === "masuk") akun[sumber].masuk += nominal;
    else akun[sumber].keluar += nominal;
    if (!akun[sumber].terakhir || waktu > akun[sumber].terakhir) {
      akun[sumber].terakhir = waktu;
    }
  });

  Object.keys(akun).forEach(key => {
    const a = akun[key];
    const saldo = a.masuk - a.keluar;
    const saldoEl = document.getElementById("rekening-saldo-" + key);
    const terakhirEl = document.getElementById("rekening-terakhir-" + key);
    const tampilSaldo = (saldo < 0 ? "-" : "") + "Rp " + Math.abs(saldo).toLocaleString("id-ID");

    saldoEl.textContent = tampilSaldo;
    saldoEl.className = "rekening-saldo" + (saldo >= 0 ? " positif" : " negatif");

    if (a.terakhir) {
      terakhirEl.textContent = "Terakhir digunakan: " + formatTanggalDDMMYY(a.terakhir);
    } else {
      terakhirEl.textContent = "Belum ada transaksi";
    }

    const tombol = document.querySelector('.rekening-item[data-akun="' + key + '"]');
    if (tombol) {
      tombol.setAttribute("aria-label", (key === "dompet" ? "Dompet" : "Rekening bank") + ", saldo " + tampilSaldo);
    }
  });
}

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

  renderRingkasan();
  renderRekening();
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

  const jenis = selectJenis.value;
  let kategori = null;
  if (jenis === "keluar") {
    kategori = Kategori.infoTerpilih(inputKategori);
    if (!kategori) {
      tampilkanError("Pilih kategori terlebih dahulu.");
      return;
    }
  }

  const itemized = Boolean(kategori && kategori.itemized);
  let nama = inputNama.value.trim();
  let nominal;
  let items = null;

  if (itemized) {
    const hasilItems = editorItems.ambil();
    if (hasilItems.error) {
      tampilkanError(hasilItems.error);
      return;
    }
    items = hasilItems.items;
    nominal = hasilItems.total;
  } else {
    nominal = Number(inputNominal.value);
    if (!Number.isInteger(nominal) || nominal <= 0) {
      tampilkanError("Nominal harus bilangan bulat lebih dari 0.");
      return;
    }
  }

  if (!nama) {
    if (kategori) nama = kategori.nama;
    else {
      tampilkanError("Nama transaksi wajib diisi.");
      return;
    }
  }

  tombolSimpan.disabled = true;
  try {
    const data = await API.post("/api/transactions", {
      jenis: jenis,
      nama: nama,
      nominal: nominal,
      waktu: waktu.toISOString(),
      sumber_saldo: inputSumberSaldo.value,
      kategori_id: kategori ? kategori.id : null,
      items: items
    });
    transaksi.unshift(data.item);
    resetFormTransaksi();
    render();
    tutupForm();
  } catch (err) {
    tampilkanError(err.message || "Gagal menyimpan transaksi.");
  } finally {
    tombolSimpan.disabled = false;
  }
});

isiWaktuSekarang();
editorItems.reset();
perbaruiFormKategori();
muatKategoriForm();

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

document.querySelectorAll(".rekening-item").forEach(btn => {
  btn.addEventListener("click", function () {
    const akun = this.dataset.akun;
    window.location.href = "transaksi.html?akun=" + encodeURIComponent(akun);
  });
});

render();
muatTransaksi();