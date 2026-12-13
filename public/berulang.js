"use strict";

const rupiah = (angka) => "Rp" + Number(angka).toLocaleString("id-ID");
const NAMA_FREKUENSI = {
  harian: "Harian",
  mingguan: "Mingguan",
  bulanan: "Bulanan",
  tahunan: "Tahunan"
};

let jadwal = [];
let idHapus = null;
let timerInfo = null;

const form = document.getElementById("form");
const formUbah = document.getElementById("form-ubah");
const list = document.getElementById("list");
const modal = document.getElementById("modal");
const modalUbah = document.getElementById("modal-ubah");
const info = document.getElementById("info");
const btnKonfirmasi = document.getElementById("btn-konfirmasi");

function aman(teks) {
  return String(teks).replace(/[&<>"']/g, function (huruf) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[huruf];
  });
}

function tanggalLokal(tanggal) {
  return tanggal.getFullYear() + "-" +
    String(tanggal.getMonth() + 1).padStart(2, "0") + "-" +
    String(tanggal.getDate()).padStart(2, "0");
}

function parseTanggal(teks) {
  if (!teks || !/^\d{4}-\d{2}-\d{2}$/.test(teks)) return null;
  const bagian = teks.split("-").map(Number);
  return new Date(bagian[0], bagian[1] - 1, bagian[2]);
}

function formatTanggal(teks) {
  const tanggal = parseTanggal(teks);
  if (!tanggal) return "-";
  return tanggal.toLocaleDateString("id-ID", {
    day: "numeric", month: "long", year: "numeric"
  });
}

function tampilkanInfo(pesan) {
  info.textContent = pesan;
  info.hidden = false;
  clearTimeout(timerInfo);
  timerInfo = setTimeout(function () {
    info.hidden = true;
  }, 6000);
}

function render() {
  list.innerHTML = "";

  if (jadwal.length === 0) {
    list.innerHTML = '<li class="muted">Belum ada jadwal. Tambahkan jadwal pertama di atas.</li>';
    return;
  }

  jadwal.forEach(function (item) {
    const li = document.createElement("li");
    li.className = "item jadwal" + (item.aktif ? "" : " jadwal-nonaktif");
    li.innerHTML =
      '<div class="jadwal-info">' +
        '<p class="item-nama">' + aman(item.nama) +
          ' <span class="badge">' + (NAMA_FREKUENSI[item.frekuensi] || "Bulanan") + '</span>' +
          (item.aktif ? "" : ' <span class="badge badge-jeda">Dijeda</span>') +
        '</p>' +
        '<p class="item-jenis">' + (item.jenis === "masuk" ? "Pemasukan" : "Pengeluaran") +
          ' · ' + rupiah(item.nominal) + '</p>' +
        '<p class="item-waktu">' + (item.aktif ? "Berikutnya: " : "Dijeda · berikutnya: ") +
          aman(formatTanggal(item.berikutnya)) + '</p>' +
      '</div>' +
      '<div class="item-kanan jadwal-aksi">' +
        '<button type="button" class="btn-mini" data-aksi="catat" data-id="' + Number(item.id) + '">Catat sekarang</button>' +
        '<button type="button" class="btn-mini" data-aksi="jeda" data-id="' + Number(item.id) + '">' +
          (item.aktif ? "Jeda" : "Aktifkan") + '</button>' +
        '<button type="button" class="btn-mini" data-aksi="ubah" data-id="' + Number(item.id) + '">Ubah</button>' +
        '<button type="button" class="btn-hapus" data-aksi="hapus" data-id="' + Number(item.id) + '">Hapus</button>' +
      '</div>';
    list.appendChild(li);
  });
}

async function muat() {
  try {
    const data = await API.get("/api/recurring");
    jadwal = data.items;
    render();
    if (data.created > 0) {
      tampilkanInfo(data.created + " transaksi otomatis dicatat dari jadwal berulang.");
    }
  } catch (err) {
    list.innerHTML = '<li class="muted">' + aman(err.message || "Gagal memuat jadwal.") + '</li>';
  }
}

function resetForm() {
  form.reset();
  document.getElementById("jenis").value = "keluar";
  document.getElementById("frekuensi").value = "bulanan";
  document.getElementById("mulai").value = tanggalLokal(new Date());
}

function bukaUbah(item) {
  document.getElementById("ubah-id").value = item.id;
  document.getElementById("ubah-jenis").value = item.jenis;
  document.getElementById("ubah-nama").value = item.nama;
  document.getElementById("ubah-nominal").value = item.nominal;
  document.getElementById("ubah-frekuensi").value = item.frekuensi;
  document.getElementById("ubah-mulai").value = item.mulai;
  modalUbah.classList.add("open");
  document.body.classList.add("modal-open");
  document.getElementById("ubah-nama").focus();
}

function tutupUbah() {
  modalUbah.classList.remove("open");
  document.body.classList.remove("modal-open");
  document.getElementById("ubah-id").value = "";
}

form.addEventListener("submit", async function (e) {
  e.preventDefault();

  const data = {
    jenis: document.getElementById("jenis").value,
    nama: document.getElementById("nama").value.trim(),
    nominal: Number(document.getElementById("nominal").value),
    frekuensi: document.getElementById("frekuensi").value,
    mulai: document.getElementById("mulai").value
  };

  if (!data.nama || !(data.nominal > 0) || !data.mulai) return;

  const tombol = form.querySelector('button[type="submit"]');
  tombol.disabled = true;
  try {
    const hasil = await API.post("/api/recurring", data);
    resetForm();
    await muat();
    tampilkanInfo(hasil.created > 0
      ? "Jadwal disimpan. " + hasil.created + " transaksi otomatis dicatat."
      : "Jadwal disimpan.");
  } catch (err) {
    tampilkanInfo(err.message || "Gagal menyimpan jadwal.");
  } finally {
    tombol.disabled = false;
  }
});

formUbah.addEventListener("submit", async function (e) {
  e.preventDefault();

  const id = Number(document.getElementById("ubah-id").value);
  const data = {
    jenis: document.getElementById("ubah-jenis").value,
    nama: document.getElementById("ubah-nama").value.trim(),
    nominal: Number(document.getElementById("ubah-nominal").value),
    frekuensi: document.getElementById("ubah-frekuensi").value,
    mulai: document.getElementById("ubah-mulai").value
  };

  if (!id || !data.nama || !(data.nominal > 0) || !data.mulai) return;

  const tombol = document.getElementById("btn-simpan-ubah");
  tombol.disabled = true;
  try {
    const hasil = await API.patch("/api/recurring/" + id, data);
    tutupUbah();
    await muat();
    tampilkanInfo(hasil.created > 0
      ? "Jadwal diperbarui. " + hasil.created + " transaksi otomatis dicatat."
      : "Jadwal diperbarui.");
  } catch (err) {
    tampilkanInfo(err.message || "Gagal memperbarui jadwal.");
  } finally {
    tombol.disabled = false;
  }
});

list.addEventListener("click", async function (e) {
  const tombol = e.target.closest("button[data-aksi]");
  if (!tombol) return;

  const id = Number(tombol.dataset.id);
  const aksi = tombol.dataset.aksi;
  const item = jadwal.find(function (j) { return j.id === id; });
  if (!item) return;

  if (aksi === "hapus") {
    idHapus = id;
    modal.classList.add("open");
    document.body.classList.add("modal-open");
    return;
  }

  if (aksi === "ubah") {
    bukaUbah(item);
    return;
  }

  tombol.disabled = true;
  try {
    if (aksi === "jeda") {
      await API.patch("/api/recurring/" + id, { aktif: !item.aktif });
      await muat();
      tampilkanInfo(item.aktif ? "Jadwal dijeda." : "Jadwal diaktifkan.");
    } else if (aksi === "catat") {
      const hasil = await API.post("/api/recurring/" + id + "/log-now", {});
      await muat();
      tampilkanInfo(hasil.created ? "Transaksi dicatat." : "Transaksi hari ini sudah tercatat.");
    }
  } catch (err) {
    tampilkanInfo(err.message || "Gagal memproses jadwal.");
  } finally {
    tombol.disabled = false;
  }
});

function tutupModal() {
  idHapus = null;
  modal.classList.remove("open");
  document.body.classList.remove("modal-open");
  btnKonfirmasi.disabled = false;
}

document.getElementById("btn-batal").addEventListener("click", tutupModal);
document.getElementById("btn-batal-ubah").addEventListener("click", tutupUbah);

btnKonfirmasi.addEventListener("click", async function () {
  if (!idHapus) return;
  btnKonfirmasi.disabled = true;
  try {
    await API.del("/api/recurring/" + idHapus);
    tutupModal();
    await muat();
    tampilkanInfo("Jadwal dihapus.");
  } catch (err) {
    tampilkanInfo(err.message || "Gagal menghapus jadwal.");
    tutupModal();
  }
});

modal.addEventListener("click", function (e) {
  if (e.target === modal) tutupModal();
});

modalUbah.addEventListener("click", function (e) {
  if (e.target === modalUbah) tutupUbah();
});

document.addEventListener("keydown", function (e) {
  if (e.key === "Escape") {
    tutupModal();
    tutupUbah();
  }
});

resetForm();
muat();
