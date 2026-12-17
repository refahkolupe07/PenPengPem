"use strict";

let transaksi = [];
let filterAkun = null;

const list = document.getElementById("list");
const modal = document.getElementById("modal");
const modalEdit = document.getElementById("modal-edit");
const formEdit = document.getElementById("form-edit");
const cari = document.getElementById("cari");
const errorList = document.getElementById("error-list");
const btnKonfirmasi = document.getElementById("btn-konfirmasi");
const btnTutupEdit = document.getElementById("btn-tutup-edit");
const errorFormEdit = document.getElementById("error-form-edit");
const selectJenisEdit = document.getElementById("edit-jenis");
const fieldKategoriEdit = document.getElementById("edit-field-kategori");
const selectKategoriEdit = document.getElementById("edit-kategori");
const btnKelolaKategoriEdit = document.getElementById("edit-btn-kelola-kategori");
const inputNamaEdit = document.getElementById("edit-nama");
const namaHintEdit = document.getElementById("edit-nama-hint");
const fieldNominalEdit = document.getElementById("edit-field-nominal");
const inputNominalEdit = document.getElementById("edit-nominal");
const fieldItemsEdit = document.getElementById("edit-field-items");
const editorItemsEdit = Kategori.buatEditor(
  document.getElementById("edit-items-list"),
  document.getElementById("edit-items-total"),
  document.getElementById("edit-btn-tambah-item")
);
const rupiah = (angka) => "Rp" + Number(angka).toLocaleString("id-ID");
let idHapus = null;
let idEdit = null;
let kategoriEditExtra = null;
let periode = "harian";
let kataCari = "";

function aman(nilai) {
  return String(nilai).replace(/[&<>"']/g, function (huruf) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[huruf];
  });
}

function labelAkun(akun) {
  return akun === "rekening_bank" ? "Rekening bank" : "Dompet";
}

function labelKategori(t) {
  return t.kategori && t.kategori.nama ? t.kategori.nama : "Tanpa kategori";
}

function tampilkanError(pesan) {
  if (!errorList) return;
  errorList.textContent = pesan;
  errorList.hidden = false;
}

function sembunyikanError() {
  if (errorList) errorList.hidden = true;
}

function tampilkanErrorEdit(pesan) {
  errorFormEdit.textContent = pesan;
  errorFormEdit.hidden = false;
}

function sembunyikanErrorEdit() {
  errorFormEdit.hidden = true;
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
    if (filterAkun && t.sumber_saldo !== filterAkun) return;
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
  const sumber = t.sumber_saldo || "dompet";
  const akunBadge = '<span class="badge badge-akun" style="background:' + (sumber === "rekening_bank" ? "#e8f0fe" : "#f7f7f7") + ';color:' + (sumber === "rekening_bank" ? "#1a73e8" : "#6a6a6a") + ';border-color:' + (sumber === "rekening_bank" ? "#d2e3fc" : "#dddddd") + '">' + aman(labelAkun(sumber)) + '</span>';
  const kategoriBadge = t.jenis === "keluar"
    ? ' <span class="badge badge-kategori">' + aman(labelKategori(t)) + '</span>'
    : '';
  let rincian = "";
  if (Array.isArray(t.items) && t.items.length) {
    rincian = '<ul class="item-rincian">' + t.items.map(function (it) {
      return '<li><span class="item-rincian-nama">' + aman(it.nama) + '</span>' +
        '<span class="item-rincian-harga">' + rupiah(it.harga) + '</span></li>';
    }).join("") + '</ul>';
  }
  li.innerHTML =
    '<div class="item-kiri">' +
      '<p class="item-nama">' + aman(t.nama) +
        (t.sumber && String(t.sumber).indexOf("berulang:") === 0
          ? ' <span class="badge">Berulang</span>'
          : '') +
        ' ' + akunBadge + kategoriBadge +
      '</p>' +
      '<p class="item-jenis">' + (t.jenis === "masuk" ? "Pemasukan" : "Pengeluaran") + '</p>' +
      '<p class="item-waktu">' + aman(formatWaktu(t.waktu)) + '</p>' +
      rincian +
    '</div>' +
    '<div class="item-kanan">' +
      '<span class="item-nominal ' + (t.jenis === "masuk" ? "masuk" : "keluar") + '">' +
        (t.jenis === "masuk" ? "+ " : "- ") + rupiah(t.nominal) +
      '</span>' +
      '<button class="btn-mini" data-aksi="ubah" data-id="' + Number(t.id) + '">Ubah</button>' +
      '<button class="btn-hapus" data-id="' + Number(t.id) + '">Hapus</button>' +
    '</div>';
  return li;
}

function cocokCari(t, kata) {
  const bagian = [t.nama, t.kategori && t.kategori.nama];
  if (Array.isArray(t.items)) {
    t.items.forEach(function (it) { bagian.push(it.nama); });
  }
  return bagian.filter(Boolean).join(" ").toLowerCase().includes(kata);
}

function renderList() {
  list.innerHTML = "";

  if (transaksi.length === 0) {
    list.innerHTML = '<li class="muted">Belum ada transaksi.</li>';
    return;
  }

  let hasil = transaksi.filter((t) => cocokCari(t, kataCari));

  if (filterAkun) {
    hasil = hasil.filter(t => t.sumber_saldo === filterAkun);
  }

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
  const btnHapus = e.target.closest(".btn-hapus");
  if (btnHapus) {
    idHapus = Number(btnHapus.dataset.id);
    modal.classList.add("open");
    document.body.classList.add("modal-open");
    return;
  }
  const btnUbah = e.target.closest('[data-aksi="ubah"]');
  if (btnUbah) {
    idEdit = Number(btnUbah.dataset.id);
    bukaEdit(idEdit);
  }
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

function tutupEdit() {
  idEdit = null;
  kategoriEditExtra = null;
  modalEdit.classList.remove("open");
  if (!document.querySelector(".modal.open")) {
    document.body.classList.remove("modal-open");
  }
  formEdit.reset();
  editorItemsEdit.reset();
  sembunyikanErrorEdit();
}

btnTutupEdit.addEventListener("click", tutupEdit);

modalEdit.addEventListener("click", function (e) {
  if (e.target === modalEdit) tutupEdit();
});

document.addEventListener("keydown", function (e) {
  if (e.key === "Escape") {
    tutupModal();
    tutupEdit();
  }
});

function duaDigit(angka) {
  return String(angka).padStart(2, "0");
}

function perbaruiFormEditKategori() {
  const keluar = selectJenisEdit.value === "keluar";
  fieldKategoriEdit.hidden = !keluar;
  selectKategoriEdit.disabled = !keluar;
  selectKategoriEdit.required = keluar;

  const kategori = keluar ? Kategori.infoTerpilih(selectKategoriEdit) : null;
  const itemized = Boolean(kategori && kategori.itemized);

  fieldNominalEdit.hidden = itemized;
  inputNominalEdit.disabled = itemized;
  inputNominalEdit.required = !itemized;

  fieldItemsEdit.hidden = !itemized;
  inputNamaEdit.required = !keluar;
  namaHintEdit.hidden = !keluar;
  inputNamaEdit.placeholder = keluar ? "Opsional (contoh: Makan siang)" : "Contoh: Makan siang";

  if (itemized && !document.querySelector("#edit-items-list .item-baris")) {
    editorItemsEdit.reset();
  }
}

function bukaEdit(id) {
  const item = transaksi.find(t => t.id === id);
  if (!item) return;

  const waktu = new Date(item.waktu);
  const tanggal = waktu.getFullYear() + "-" + duaDigit(waktu.getMonth() + 1) + "-" + duaDigit(waktu.getDate());
  const jam = duaDigit(waktu.getHours()) + ":" + duaDigit(waktu.getMinutes());

  kategoriEditExtra = item.kategori || null;
  document.getElementById("edit-id").value = item.id;
  selectJenisEdit.value = item.jenis;
  inputNamaEdit.value = item.nama;
  inputNominalEdit.value = item.nominal;
  document.getElementById("edit-tanggal").value = tanggal;
  document.getElementById("edit-jam").value = jam;
  document.getElementById("edit-sumber-saldo").value = item.sumber_saldo || "dompet";
  Kategori.isiSelect(selectKategoriEdit, item.kategori ? item.kategori.id : "", kategoriEditExtra);
  editorItemsEdit.reset(item.items || null);
  perbaruiFormEditKategori();

  modalEdit.classList.add("open");
  document.body.classList.add("modal-open");
  inputNamaEdit.focus();
}

selectJenisEdit.addEventListener("change", perbaruiFormEditKategori);
selectKategoriEdit.addEventListener("change", perbaruiFormEditKategori);
btnKelolaKategoriEdit.addEventListener("click", function () {
  Kategori.bukaKelola(function () {
    const terpilih = selectKategoriEdit.value;
    const extra = kategoriEditExtra && String(kategoriEditExtra.id) === String(terpilih) ? kategoriEditExtra : null;
    Kategori.isiSelect(selectKategoriEdit, terpilih, extra);
    perbaruiFormEditKategori();
  });
});

formEdit.addEventListener("input", sembunyikanErrorEdit);

formEdit.addEventListener("submit", async function (e) {
  e.preventDefault();

  const id = Number(document.getElementById("edit-id").value);
  const tanggal = document.getElementById("edit-tanggal").value;
  const jam = document.getElementById("edit-jam").value;

  if (!tanggal || !jam) {
    tampilkanErrorEdit("Tanggal dan jam wajib diisi.");
    return;
  }

  const waktu = new Date(tanggal + "T" + jam);
  if (isNaN(waktu.getTime())) {
    tampilkanErrorEdit("Tanggal atau jam tidak valid.");
    return;
  }

  if (waktu > new Date()) {
    tampilkanErrorEdit("Tanggal dan jam tidak boleh di masa depan.");
    return;
  }

  const jenis = selectJenisEdit.value;
  let kategori = null;
  if (jenis === "keluar") {
    kategori = Kategori.infoTerpilih(selectKategoriEdit);
    if (!kategori) {
      tampilkanErrorEdit("Pilih kategori terlebih dahulu.");
      return;
    }
  }

  const itemized = Boolean(kategori && kategori.itemized);
  let nama = inputNamaEdit.value.trim();
  let nominal;
  let items = null;

  if (itemized) {
    const hasilItems = editorItemsEdit.ambil();
    if (hasilItems.error) {
      tampilkanErrorEdit(hasilItems.error);
      return;
    }
    items = hasilItems.items;
    nominal = hasilItems.total;
  } else {
    nominal = Number(inputNominalEdit.value);
    if (!Number.isInteger(nominal) || nominal <= 0) {
      tampilkanErrorEdit("Nominal harus bilangan bulat lebih dari 0.");
      return;
    }
  }

  if (!nama) {
    if (kategori) nama = kategori.nama;
    else {
      tampilkanErrorEdit("Nama transaksi wajib diisi.");
      return;
    }
  }

  const submitBtn = formEdit.querySelector('button[type="submit"]');
  submitBtn.disabled = true;
  try {
    const data = await API.patch("/api/transactions/" + id, {
      jenis: jenis,
      nama: nama,
      nominal: nominal,
      waktu: waktu.toISOString(),
      sumber_saldo: document.getElementById("edit-sumber-saldo").value,
      kategori_id: kategori ? kategori.id : null,
      items: items
    });
    const idx = transaksi.findIndex(t => t.id === id);
    if (idx !== -1) transaksi[idx] = data.item;
    tutupEdit();
    render();
  } catch (err) {
    tampilkanErrorEdit(err.message || "Gagal menyimpan perubahan.");
  } finally {
    submitBtn.disabled = false;
  }
});

async function muat() {
  try {
    const params = new URLSearchParams(window.location.search);
    filterAkun = params.get("akun");
    if (filterAkun && filterAkun !== "dompet" && filterAkun !== "rekening_bank") {
      filterAkun = null;
    }
    if (filterAkun) {
      document.title = "Transaksi — " + labelAkun(filterAkun) + " — CatatUang";
      document.getElementById("filter-akun-label").textContent = labelAkun(filterAkun);
      document.getElementById("filter-akun").hidden = false;
    } else {
      document.getElementById("filter-akun").hidden = true;
    }

    const hasil = await Promise.all([
      API.get("/api/transactions"),
      Kategori.muat(true)
    ]);
    const data = hasil[0];
    transaksi = data.items;
    render();
    sembunyikanError();
  } catch (err) {
    tampilkanError(err.message || "Gagal memuat transaksi.");
  }
}

render();
muat();