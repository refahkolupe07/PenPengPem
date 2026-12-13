"use strict";

let transaksi = [];

const list = document.getElementById("list");
const modal = document.getElementById("modal");
const cari = document.getElementById("cari");
const errorList = document.getElementById("error-list");
const btnKonfirmasi = document.getElementById("btn-konfirmasi");
const rupiah = (angka) => "Rp" + Number(angka).toLocaleString("id-ID");
let idHapus = null;
let periode = "harian";
let kataCari = "";

function aman(nilai) {
  return String(nilai).replace(/[&<>"']/g, function (huruf) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[huruf];
  });
}

function tampilkanError(pesan) {
  if (!errorList) return;
  errorList.textContent = pesan;
  errorList.hidden = false;
}

function sembunyikanError() {
  if (errorList) errorList.hidden = true;
}

function rentang() {
  const sekarang = new Date();
  const mulai = new Date(sekarang);
  mulai.setHours(0, 0, 0, 0);

  if (periode === "mingguan") {
    const selisih = (sekarang.getDay() + 6) % 7;
    mulai.setDate(mulai.getDate() - selisih);
  }

  if (periode === "bulanan") {
    mulai.setDate(1);
  }

  return { mulai: mulai, selesai: sekarang };
}

function pembagiRata() {
  const sekarang = new Date();
  if (periode === "mingguan") {
    return ((sekarang.getDay() + 6) % 7) + 1;
  }
  if (periode === "bulanan") {
    return Math.ceil(sekarang.getDate() / 7);
  }
  return 1;
}

function renderRingkasan() {
  const batas = rentang();
  let masuk = 0;
  let keluar = 0;

  transaksi.forEach((t) => {
    const waktu = new Date(t.waktu);
    if (waktu < batas.mulai || waktu > batas.selesai) return;
    if (t.jenis === "masuk") masuk += Number(t.nominal);
    else keluar += Number(t.nominal);
  });

  document.getElementById("ringkas-masuk").textContent = rupiah(masuk);
  document.getElementById("ringkas-keluar").textContent = rupiah(keluar);

  const rata = document.getElementById("rata");
  if (periode === "harian") {
    rata.hidden = true;
    return;
  }

  const bagi = pembagiRata();
  const satuan = periode === "mingguan" ? "hari" : "minggu";
  rata.hidden = false;
  document.getElementById("rata-label-masuk").textContent = "Rata-rata pemasukan/" + satuan;
  document.getElementById("rata-label-keluar").textContent = "Rata-rata pengeluaran/" + satuan;
  document.getElementById("rata-masuk").textContent = rupiah(Math.round(masuk / bagi));
  document.getElementById("rata-keluar").textContent = rupiah(Math.round(keluar / bagi));
}

function formatWaktu(waktu) {
  const tanggal = new Date(waktu).toLocaleDateString("id-ID", {
    day: "numeric", month: "long", year: "numeric"
  });
  const jam = new Date(waktu).toLocaleTimeString("id-ID", {
    hour: "2-digit", minute: "2-digit"
  });
  return tanggal + ", " + jam;
}

function infoHari(waktu) {
  const tanggal = new Date(waktu);
  const kunci = tanggal.getFullYear() + "-" +
    String(tanggal.getMonth() + 1).padStart(2, "0") + "-" +
    String(tanggal.getDate()).padStart(2, "0");
  const label = tanggal.toLocaleDateString("id-ID", {
    weekday: "long", day: "numeric", month: "long", year: "numeric"
  });
  return { kunci: kunci, label: label };
}

function infoMinggu(waktu) {
  const tanggal = new Date(waktu);
  const nomor = Math.ceil(tanggal.getDate() / 7);
  const akhirBulan = new Date(tanggal.getFullYear(), tanggal.getMonth() + 1, 0).getDate();
  const awal = (nomor - 1) * 7 + 1;
  const akhir = Math.min(nomor * 7, akhirBulan);
  const bulan = tanggal.toLocaleDateString("id-ID", { month: "short", year: "numeric" });
  return {
    kunci: tanggal.getFullYear() + "-" + String(tanggal.getMonth() + 1).padStart(2, "0") + "-w" + nomor,
    label: "Minggu " + nomor + " · " + awal + "–" + akhir + " " + bulan
  };
}

function kelompokkan(daftar) {
  if (periode === "harian") {
    return [{ label: null, items: daftar }];
  }

  const grup = new Map();
  daftar.forEach((t) => {
    const info = periode === "mingguan" ? infoHari(t.waktu) : infoMinggu(t.waktu);
    if (!grup.has(info.kunci)) {
      grup.set(info.kunci, { label: info.label, items: [], masuk: 0, keluar: 0 });
    }
    const g = grup.get(info.kunci);
    g.items.push(t);
    if (t.jenis === "masuk") g.masuk += Number(t.nominal);
    else g.keluar += Number(t.nominal);
  });
  return Array.from(grup.values());
}

function buatItem(t) {
  const li = document.createElement("li");
  li.className = "item";
  li.innerHTML =
    '<div>' +
      '<p class="item-nama">' + aman(t.nama) +
        (t.sumber && String(t.sumber).indexOf("berulang:") === 0
          ? ' <span class="badge">Berulang</span>'
          : '') +
      '</p>' +
      '<p class="item-jenis">' + (t.jenis === "masuk" ? "Pemasukan" : "Pengeluaran") + '</p>' +
      '<p class="item-waktu">' + aman(formatWaktu(t.waktu)) + '</p>' +
    '</div>' +
    '<div class="item-kanan">' +
      '<span class="item-nominal ' + (t.jenis === "masuk" ? "masuk" : "keluar") + '">' +
        (t.jenis === "masuk" ? "+ " : "- ") + rupiah(t.nominal) +
      '</span>' +
      '<button class="btn-hapus" data-id="' + Number(t.id) + '">Hapus</button>' +
    '</div>';
  return li;
}

function renderList() {
  list.innerHTML = "";

  if (transaksi.length === 0) {
    list.innerHTML = '<li class="muted">Belum ada transaksi.</li>';
    return;
  }

  const hasil = transaksi.filter((t) =>
    String(t.nama).toLowerCase().includes(kataCari)
  );

  if (hasil.length === 0) {
    list.innerHTML = '<li class="muted">Transaksi tidak ditemukan.</li>';
    return;
  }

  const urut = hasil.slice().sort((a, b) => new Date(b.waktu) - new Date(a.waktu));

  kelompokkan(urut).forEach((grup) => {
    if (grup.label) {
      const head = document.createElement("li");
      head.className = "grup-head";
      head.innerHTML =
        '<p class="grup-judul">' + aman(grup.label) + '</p>' +
        '<p class="grup-subtotal">Masuk ' + rupiah(grup.masuk) +
          ' · Keluar ' + rupiah(grup.keluar) + '</p>';
      list.appendChild(head);
    }
    grup.items.forEach((t) => list.appendChild(buatItem(t)));
  });
}

function render() {
  renderRingkasan();
  renderList();
}

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", function () {
    periode = tab.dataset.periode;
    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    render();
  });
});

cari.addEventListener("input", function () {
  kataCari = cari.value.trim().toLowerCase();
  renderList();
});

list.addEventListener("click", function (e) {
  if (!e.target.classList.contains("btn-hapus")) return;
  idHapus = Number(e.target.dataset.id);
  modal.classList.add("open");
  document.body.classList.add("modal-open");
});

function tutupModal() {
  idHapus = null;
  modal.classList.remove("open");
  document.body.classList.remove("modal-open");
  btnKonfirmasi.disabled = false;
}

document.getElementById("btn-batal").addEventListener("click", tutupModal);

btnKonfirmasi.addEventListener("click", async function () {
  if (!idHapus) return;
  btnKonfirmasi.disabled = true;
  try {
    await API.del("/api/transactions/" + idHapus);
    transaksi = transaksi.filter((t) => t.id !== idHapus);
    tutupModal();
    render();
    sembunyikanError();
  } catch (err) {
    tampilkanError(err.message || "Gagal menghapus transaksi.");
    tutupModal();
  }
});

modal.addEventListener("click", function (e) {
  if (e.target === modal) tutupModal();
});

document.addEventListener("keydown", function (e) {
  if (e.key === "Escape") tutupModal();
});

async function muat() {
  try {
    const data = await API.get("/api/transactions");
    transaksi = data.items;
    render();
  } catch (err) {
    tampilkanError(err.message || "Gagal memuat transaksi.");
  }
}

render();
muat();
