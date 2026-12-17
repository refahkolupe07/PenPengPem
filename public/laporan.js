"use strict";

let transaksi = [];
let periodeDonut = "bulan";
let bulanArus = 6;
let modeSempit = null;

const NS = "http://www.w3.org/2000/svg";
const PALET = ["#ff385c", "#222222", "#6a6a6a", "#ff8fa3", "#c1c1c1", "#929292"];
const rupiah = (angka) => "Rp" + Number(angka).toLocaleString("id-ID");

function labelKategori(t) {
  return t.kategori && t.kategori.nama ? t.kategori.nama : "Tanpa kategori";
}

const donutEl = document.getElementById("donut");
const legendDonut = document.getElementById("legend-donut");
const donutEmpty = document.getElementById("donut-empty");
const barEl = document.getElementById("bar-chart");
const barEmpty = document.getElementById("bar-empty");
const tabelArus = document.getElementById("table-arus");
const errorEl = document.getElementById("error");
const filterDonut = document.getElementById("filter-pengeluaran");
const tabsArus = document.getElementById("tabs-arus");
const inputBulan = document.getElementById("bulan-rekap");
const btnSalin = document.getElementById("btn-salin");
const btnCetak = document.getElementById("btn-cetak");
const btnCsv = document.getElementById("btn-csv");
const rekapPeriode = document.getElementById("rekap-periode");
const rekapMasuk = document.getElementById("rekap-masuk");
const rekapKeluar = document.getElementById("rekap-keluar");
const rekapSelisih = document.getElementById("rekap-selisih");
const rekapEmpty = document.getElementById("rekap-empty");
const rekapBody = document.getElementById("rekap-body");
const rekapStatus = document.getElementById("rekap-status");
const tableKategori = document.getElementById("table-kategori");
const tableRekap = document.getElementById("table-rekap");

let bulanRekap = kunciBulan(new Date());
let timerStatus = null;
let judulAsal = document.title;

function svgEl(tag, attrs) {
  const el = document.createElementNS(NS, tag);
  if (attrs) {
    Object.keys(attrs).forEach(function (key) {
      el.setAttribute(key, attrs[key]);
    });
  }
  return el;
}

function tampilkanError(pesan) {
  errorEl.textContent = pesan;
  errorEl.hidden = false;
}

function sembunyikanError() {
  errorEl.hidden = true;
}

function awalPeriode(periode) {
  const sekarang = new Date();
  if (periode === "bulan") return new Date(sekarang.getFullYear(), sekarang.getMonth(), 1);
  if (periode === "tiga") return new Date(sekarang.getFullYear(), sekarang.getMonth() - 2, 1);
  if (periode === "tahun") return new Date(sekarang.getFullYear(), 0, 1);
  return null;
}

function ringkasAngka(angka) {
  const nilai = Math.abs(Number(angka));
  if (nilai >= 1e9) return (nilai / 1e9).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " M";
  if (nilai >= 1e6) return (nilai / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " jt";
  if (nilai >= 1e3) return (nilai / 1e3).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " rb";
  return String(Math.round(nilai));
}

function persenBulat(nilai, total) {
  if (!total) return nilai.map(function () { return 0; });
  const mentah = nilai.map(function (n) { return (n / total) * 100; });
  const hasil = mentah.map(Math.floor);
  let sisa = 100 - hasil.reduce(function (a, b) { return a + b; }, 0);
  const urutan = mentah
    .map(function (n, i) { return { i: i, pecahan: n - Math.floor(n) }; })
    .sort(function (a, b) { return b.pecahan - a.pecahan; });
  for (let k = 0; k < urutan.length && sisa > 0; k++) {
    hasil[urutan[k].i] += 1;
    sisa -= 1;
  }
  return hasil;
}

function dataPengeluaran() {
  const awal = awalPeriode(periodeDonut);
  const grup = new Map();

  transaksi.forEach(function (t) {
    if (t.jenis !== "keluar") return;
    if (awal && new Date(t.waktu) < awal) return;
    const nama = labelKategori(t);
    grup.set(nama, (grup.get(nama) || 0) + Number(t.nominal));
  });

  const semua = Array.from(grup, function (entry) {
    return { nama: entry[0], nilai: entry[1] };
  }).sort(function (a, b) { return b.nilai - a.nilai; });

  if (semua.length > 6) {
    const teratas = semua.slice(0, 5);
    teratas.push({
      nama: "Kategori lainnya",
      nilai: semua.slice(5).reduce(function (jumlah, item) { return jumlah + item.nilai; }, 0)
    });
    return teratas;
  }
  return semua;
}

function renderDonut() {
  const data = dataPengeluaran();
  const total = data.reduce(function (jumlah, item) { return jumlah + item.nilai; }, 0);

  donutEl.innerHTML = "";
  legendDonut.innerHTML = "";

  if (!total) {
    donutEmpty.hidden = false;
    const kosong = svgEl("svg", { viewBox: "0 0 200 200", role: "img", "aria-label": "Belum ada data pengeluaran" });
    kosong.appendChild(svgEl("circle", {
      cx: 100, cy: 100, r: 70, fill: "none", stroke: "#f2f2f2", "stroke-width": 28
    }));
    const teks = svgEl("text", {
      x: 100, y: 105, "text-anchor": "middle", "font-size": 13, fill: "#6a6a6a"
    });
    teks.textContent = "Belum ada data";
    kosong.appendChild(teks);
    donutEl.appendChild(kosong);
    return;
  }

  donutEmpty.hidden = true;
  const persen = persenBulat(data.map(function (item) { return item.nilai; }), total);

  const svg = svgEl("svg", {
    viewBox: "0 0 200 200", role: "img", "aria-labelledby": "donut-title donut-desc"
  });
  const judul = svgEl("title", { id: "donut-title" });
  judul.textContent = "Persentase pengeluaran terbesar";
  const deskripsi = svgEl("desc", { id: "donut-desc" });
  deskripsi.textContent = data.map(function (item, i) {
    return item.nama + " " + persen[i] + " persen";
  }).join(", ");
  svg.appendChild(judul);
  svg.appendChild(deskripsi);

  svg.appendChild(svgEl("circle", {
    cx: 100, cy: 100, r: 70, fill: "none", stroke: "#f2f2f2", "stroke-width": 28
  }));

  const keliling = 2 * Math.PI * 70;
  const celah = data.length > 1 ? 2.5 : 0;
  let geser = 0;

  data.forEach(function (item, i) {
    const panjang = (item.nilai / total) * keliling;
    const potong = Math.max(panjang - celah, 0.5);
    const lingkaran = svgEl("circle", {
      cx: 100, cy: 100, r: 70, fill: "none",
      stroke: PALET[i % PALET.length],
      "stroke-width": 28,
      "stroke-dasharray": potong + " " + (keliling - potong),
      "stroke-dashoffset": -geser,
      transform: "rotate(-90 100 100)"
    });
    const tip = svgEl("title");
    tip.textContent = item.nama + ": " + rupiah(item.nilai) + " (" + persen[i] + "%)";
    lingkaran.appendChild(tip);
    svg.appendChild(lingkaran);
    geser += panjang;

    const li = document.createElement("li");
    li.className = "legend-item";
    const titik = document.createElement("span");
    titik.className = "legend-dot";
    titik.style.background = PALET[i % PALET.length];
    const teks = document.createElement("span");
    teks.className = "legend-text";
    teks.textContent = item.nama;
    const nilai = document.createElement("span");
    nilai.className = "legend-value";
    nilai.textContent = persen[i] + "% · " + rupiah(item.nilai);
    li.append(titik, teks, nilai);
    legendDonut.appendChild(li);
  });

  const labelTotal = svgEl("text", {
    x: 100, y: 94, "text-anchor": "middle", "font-size": 11, fill: "#6a6a6a"
  });
  labelTotal.textContent = "Total";
  const nilaiTotal = svgEl("text", {
    x: 100, y: 116, "text-anchor": "middle", "font-size": 17,
    "font-weight": 700, fill: "#222222"
  });
  nilaiTotal.textContent = "Rp" + ringkasAngka(total);
  svg.appendChild(labelTotal);
  svg.appendChild(nilaiTotal);

  donutEl.appendChild(svg);
}

function kunciBulan(tanggal) {
  return tanggal.getFullYear() + "-" + String(tanggal.getMonth() + 1).padStart(2, "0");
}

function bulanTerakhir(jumlah) {
  const sekarang = new Date();
  const daftar = [];
  for (let i = jumlah - 1; i >= 0; i--) {
    const tanggal = new Date(sekarang.getFullYear(), sekarang.getMonth() - i, 1);
    daftar.push({
      kunci: kunciBulan(tanggal),
      pendek: tanggal.toLocaleDateString("id-ID", { month: "short" }),
      penuh: tanggal.toLocaleDateString("id-ID", { month: "long", year: "numeric" })
    });
  }
  return daftar;
}

function langkahRapi(nilai) {
  if (!nilai || nilai <= 0) return 1;
  const pangkat = Math.pow(10, Math.floor(Math.log10(nilai)));
  const sisa = nilai / pangkat;
  let langkah;
  if (sisa <= 1) langkah = 1;
  else if (sisa <= 2) langkah = 2;
  else if (sisa <= 2.5) langkah = 2.5;
  else if (sisa <= 5) langkah = 5;
  else langkah = 10;
  return langkah * pangkat;
}

function renderBar() {
  const bulan = bulanTerakhir(bulanArus);
  const isi = new Map();
  bulan.forEach(function (b) { isi.set(b.kunci, { masuk: 0, keluar: 0 }); });

  transaksi.forEach(function (t) {
    const slot = isi.get(kunciBulan(new Date(t.waktu)));
    if (!slot) return;
    if (t.jenis === "masuk") slot.masuk += Number(t.nominal);
    else slot.keluar += Number(t.nominal);
  });

  const baris = bulan.map(function (b) {
    const nilai = isi.get(b.kunci);
    return { label: b.pendek, penuh: b.penuh, masuk: nilai.masuk, keluar: nilai.keluar };
  });

  const total = baris.reduce(function (jumlah, b) { return jumlah + b.masuk + b.keluar; }, 0);
  barEl.innerHTML = "";
  tabelArus.querySelector("tbody").innerHTML = "";

  if (!total) {
    barEmpty.hidden = false;
    barEl.hidden = true;
    return;
  }

  barEmpty.hidden = true;
  barEl.hidden = false;

  const maks = Math.max.apply(null, baris.map(function (b) { return Math.max(b.masuk, b.keluar); }));
  const langkah = langkahRapi(maks / 4);
  const atas = Math.max(Math.ceil(maks / langkah) * langkah, langkah);

  const sempit = barEl.clientWidth > 0 && barEl.clientWidth < 480;
  modeSempit = sempit;
  const W = sempit ? barEl.clientWidth : 640;
  const H = sempit ? 220 : 280;
  const kiri = sempit ? 46 : 52;
  const kanan = sempit ? 8 : 12;
  const atasGrafik = sempit ? 10 : 14;
  const bawah = sempit ? 32 : 34;
  const fontSize = sempit ? 9 : 10;
  const lebarPlot = W - kiri - kanan;
  const tinggiPlot = H - atasGrafik - bawah;

  const svg = svgEl("svg", {
    viewBox: "0 0 " + W + " " + H,
    role: "img",
    "aria-labelledby": "bar-title bar-desc"
  });
  const judul = svgEl("title", { id: "bar-title" });
  judul.textContent = "Perbandingan pemasukan dan pengeluaran bulanan";
  const deskripsi = svgEl("desc", { id: "bar-desc" });
  deskripsi.textContent = baris.map(function (b) {
    return b.penuh + ": pemasukan " + rupiah(b.masuk) + ", pengeluaran " + rupiah(b.keluar);
  }).join("; ");
  svg.appendChild(judul);
  svg.appendChild(deskripsi);

  for (let nilai = 0; nilai <= atas; nilai += langkah) {
    const y = atasGrafik + tinggiPlot - (nilai / atas) * tinggiPlot;
    svg.appendChild(svgEl("line", {
      x1: kiri, y1: y, x2: W - kanan, y2: y, stroke: "#ebebeb", "stroke-width": 1
    }));
    const label = svgEl("text", {
      x: kiri - 6, y: y + 3, "text-anchor": "end", "font-size": fontSize, fill: "#6a6a6a"
    });
    label.textContent = nilai === 0 ? "0" : ringkasAngka(nilai);
    svg.appendChild(label);
  }

  const lebarGrup = lebarPlot / baris.length;
  const lebarBar = Math.min(sempit ? 14 : 24, Math.max(4, lebarGrup * 0.26));
  const celah = sempit ? 2 : 3;
  const langkahLabel = sempit && baris.length > 6 ? 2 : 1;

  baris.forEach(function (b, i) {
    const tengah = kiri + lebarGrup * (i + 0.5);

    const tinggiMasuk = (b.masuk / atas) * tinggiPlot;
    const masuk = svgEl("rect", {
      x: tengah - lebarBar - celah / 2,
      y: atasGrafik + tinggiPlot - tinggiMasuk,
      width: lebarBar,
      height: Math.max(tinggiMasuk, 0),
      rx: 3,
      fill: "#222222"
    });
    const tipMasuk = svgEl("title");
    tipMasuk.textContent = b.penuh + " · Pemasukan " + rupiah(b.masuk);
    masuk.appendChild(tipMasuk);
    svg.appendChild(masuk);

    const tinggiKeluar = (b.keluar / atas) * tinggiPlot;
    const keluar = svgEl("rect", {
      x: tengah + celah / 2,
      y: atasGrafik + tinggiPlot - tinggiKeluar,
      width: lebarBar,
      height: Math.max(tinggiKeluar, 0),
      rx: 3,
      fill: "#c13515"
    });
    const tipKeluar = svgEl("title");
    tipKeluar.textContent = b.penuh + " · Pengeluaran " + rupiah(b.keluar);
    keluar.appendChild(tipKeluar);
    svg.appendChild(keluar);

    if ((baris.length - 1 - i) % langkahLabel === 0) {
      const label = svgEl("text", {
        x: tengah, y: H - 10, "text-anchor": "middle", "font-size": fontSize, fill: "#6a6a6a"
      });
      label.textContent = b.label;
      svg.appendChild(label);
    }

    const tr = document.createElement("tr");
    const selisih = b.masuk - b.keluar;
    tr.innerHTML =
      "<td>" + aman(b.penuh) + "</td>" +
      "<td>" + rupiah(b.masuk) + "</td>" +
      "<td>" + rupiah(b.keluar) + "</td>" +
      '<td class="' + (selisih < 0 ? "negatif" : "") + '">' +
        (selisih < 0 ? "−" : "") + rupiah(Math.abs(selisih)) +
      "</td>";
    tabelArus.querySelector("tbody").appendChild(tr);
  });

  barEl.appendChild(svg);
}

function aman(nilai) {
  return String(nilai).replace(/[&<>"']/g, function (huruf) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[huruf];
  });
}

function labelBulan(kunci) {
  const bagian = String(kunci).split("-");
  return new Date(Number(bagian[0]), Number(bagian[1]) - 1, 1)
    .toLocaleDateString("id-ID", { month: "long", year: "numeric" });
}

function formatTanggal(waktu, denganJam) {
  const tanggal = new Date(waktu);
  const hasil = tanggal.toLocaleDateString("id-ID", {
    day: "2-digit", month: "2-digit", year: "numeric"
  });
  if (!denganJam) return hasil;
  return hasil + ", " + tanggal.toLocaleTimeString("id-ID", {
    hour: "2-digit", minute: "2-digit"
  });
}

function dataRekap(bulan) {
  const daftar = transaksi
    .filter(function (t) { return kunciBulan(new Date(t.waktu)) === bulan; })
    .sort(function (a, b) { return new Date(b.waktu) - new Date(a.waktu); });

  let masuk = 0;
  let keluar = 0;
  const grup = new Map();

  daftar.forEach(function (t) {
    const nominal = Number(t.nominal);
    if (t.jenis === "masuk") {
      masuk += nominal;
      return;
    }
    keluar += nominal;
    const nama = labelKategori(t);
    grup.set(nama, (grup.get(nama) || 0) + nominal);
  });

  const kategori = Array.from(grup, function (entry) {
    return {
      nama: entry[0],
      nilai: entry[1],
      porsi: keluar ? Math.round((entry[1] / keluar) * 100) : 0
    };
  }).sort(function (a, b) { return b.nilai - a.nilai; });

  return { daftar, masuk, keluar, selisih: masuk - keluar, kategori };
}

function renderRekap() {
  const data = dataRekap(bulanRekap);
  const jumlah = data.daftar.length;
  const kosong = jumlah === 0;

  rekapPeriode.textContent = labelBulan(bulanRekap) + " · " +
    (kosong ? "belum ada transaksi" : jumlah + " transaksi");
  rekapMasuk.textContent = rupiah(data.masuk);
  rekapKeluar.textContent = rupiah(data.keluar);
  rekapSelisih.textContent = (data.selisih < 0 ? "−" : "") + rupiah(Math.abs(data.selisih));
  rekapSelisih.classList.toggle("negatif", data.selisih < 0);

  rekapEmpty.hidden = !kosong;
  rekapBody.hidden = kosong;

  const badanKategori = tableKategori.querySelector("tbody");
  badanKategori.innerHTML = "";

  if (data.kategori.length === 0) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 3;
    td.textContent = "Belum ada pengeluaran.";
    tr.appendChild(td);
    badanKategori.appendChild(tr);
  } else {
    data.kategori.forEach(function (item) {
      const tr = document.createElement("tr");
      tr.innerHTML =
        "<td>" + aman(item.nama) + "</td>" +
        "<td>" + rupiah(item.nilai) + "</td>" +
        "<td>" + item.porsi + "%</td>";
      badanKategori.appendChild(tr);
    });
  }

  const badanRekap = tableRekap.querySelector("tbody");
  badanRekap.innerHTML = "";

  data.daftar.forEach(function (t) {
    const keluar = t.jenis === "keluar";
    const tr = document.createElement("tr");
    tr.innerHTML =
      "<td>" + formatTanggal(t.waktu, true) + "</td>" +
      "<td>" + aman(t.nama) + "</td>" +
      "<td>" + aman(keluar ? labelKategori(t) : "—") + "</td>" +
      "<td>" + (keluar ? "Pengeluaran" : "Pemasukan") + "</td>" +
      '<td class="' + (keluar ? "negatif" : "") + '">' +
        (keluar ? "−" : "+") + rupiah(t.nominal) +
      "</td>";
    badanRekap.appendChild(tr);
  });
}

function teksRekap() {
  const data = dataRekap(bulanRekap);
  const baris = [
    "REKAP KEUANGAN BULANAN",
    "Periode\t" + labelBulan(bulanRekap),
    "Dibuat\t" + formatTanggal(new Date().toISOString(), true),
    "",
    "RINGKASAN",
    "Pemasukan\t" + rupiah(data.masuk),
    "Pengeluaran\t" + rupiah(data.keluar),
    "Selisih\t" + (data.selisih < 0 ? "−" : "") + rupiah(Math.abs(data.selisih)),
    "",
    "PENGELUARAN PER KATEGORI",
    "Kategori\tNominal\tPorsi"
  ];

  if (data.kategori.length === 0) {
    baris.push("Belum ada pengeluaran.\t\t");
  } else {
    data.kategori.forEach(function (item) {
      baris.push(item.nama + "\t" + rupiah(item.nilai) + "\t" + item.porsi + "%");
    });
  }

  baris.push("", "DAFTAR TRANSAKSI", "Tanggal\tNama\tKategori\tJenis\tNominal");

  if (data.daftar.length === 0) {
    baris.push("Belum ada transaksi.\t\t\t\t");
  } else {
    data.daftar.forEach(function (t) {
      baris.push(
        formatTanggal(t.waktu, true) + "\t" +
        t.nama + "\t" +
        (t.jenis === "keluar" ? labelKategori(t) : "-") + "\t" +
        (t.jenis === "keluar" ? "Pengeluaran" : "Pemasukan") + "\t" +
        rupiah(t.nominal)
      );
    });
  }

  return baris.join("\n");
}

function selCsv(nilai) {
  if (typeof nilai === "number" && Number.isFinite(nilai)) return String(nilai);
  return '"' + String(nilai == null ? "" : nilai).replace(/"/g, '""') + '"';
}

function csvRekap() {
  const data = dataRekap(bulanRekap);
  const baris = [
    ["Rekap Keuangan Bulanan CatatUang"],
    [],
    ["Periode", labelBulan(bulanRekap)],
    ["Dibuat", formatTanggal(new Date().toISOString(), true)],
    [],
    ["Ringkasan"],
    ["Pemasukan", data.masuk],
    ["Pengeluaran", data.keluar],
    ["Selisih", data.selisih],
    [],
    ["Pengeluaran per Kategori"],
    ["Kategori", "Nominal (Rp)", "Porsi (%)"]
  ];

  if (data.kategori.length === 0) {
    baris.push(["Belum ada pengeluaran.", "", ""]);
  } else {
    data.kategori.forEach(function (item) {
      baris.push([item.nama, item.nilai, item.porsi]);
    });
  }

  baris.push([], ["Daftar Transaksi"], ["Tanggal", "Nama", "Kategori", "Jenis", "Nominal (Rp)"]);

  if (data.daftar.length === 0) {
    baris.push(["Belum ada transaksi.", "", "", "", ""]);
  } else {
    data.daftar.forEach(function (t) {
      baris.push([
        formatTanggal(t.waktu, true),
        t.nama,
        t.jenis === "keluar" ? labelKategori(t) : "-",
        t.jenis === "keluar" ? "Pengeluaran" : "Pemasukan",
        Number(t.nominal)
      ]);
    });
  }

  return baris.map(function (kolom) {
    return kolom.map(selCsv).join(";");
  }).join("\r\n");
}

function tampilkanStatus(pesan, gagal) {
  clearTimeout(timerStatus);
  rekapStatus.textContent = pesan;
  rekapStatus.classList.toggle("gagal", Boolean(gagal));
  rekapStatus.hidden = false;
  timerStatus = setTimeout(function () {
    rekapStatus.hidden = true;
  }, 3500);
}

function salinManual(teks) {
  const area = document.createElement("textarea");
  area.value = teks;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.top = "-1000px";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  const berhasil = document.execCommand("copy");
  area.remove();
  if (!berhasil) throw new Error("Clipboard tidak tersedia.");
}

async function salinRekap() {
  const teks = teksRekap();
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(teks);
    } else {
      salinManual(teks);
    }
    tampilkanStatus("Rekap berhasil disalin. Tempel ke WhatsApp, Excel, atau dokumen.");
  } catch (err) {
    try {
      salinManual(teks);
      tampilkanStatus("Rekap berhasil disalin. Tempel ke WhatsApp, Excel, atau dokumen.");
    } catch (err2) {
      tampilkanStatus("Gagal menyalin. Coba lagi atau gunakan Unduh CSV.", true);
    }
  }
}

function unduhCsv() {
  const csv = "\uFEFF" + csvRekap();
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const tautan = document.createElement("a");
  tautan.href = url;
  tautan.download = "rekap-keuangan-" + bulanRekap + ".csv";
  document.body.appendChild(tautan);
  tautan.click();
  tautan.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  tampilkanStatus("File CSV berhasil diunduh.");
}

function cetakRekap() {
  judulAsal = document.title;
  document.title = "Rekap Keuangan " + labelBulan(bulanRekap);
  window.print();
}

window.addEventListener("afterprint", function () {
  document.title = judulAsal;
});

inputBulan.addEventListener("change", function () {
  if (!inputBulan.value) return;
  bulanRekap = inputBulan.value;
  sembunyikanError();
  renderRekap();
});

btnSalin.addEventListener("click", salinRekap);
btnCetak.addEventListener("click", cetakRekap);
btnCsv.addEventListener("click", unduhCsv);

function render() {
  renderDonut();
  renderBar();
  renderRekap();
}

filterDonut.addEventListener("change", function () {
  periodeDonut = filterDonut.value;
  renderDonut();
});

tabsArus.addEventListener("click", function (e) {
  const tab = e.target.closest(".tab");
  if (!tab) return;
  bulanArus = Number(tab.dataset.bulan);
  tabsArus.querySelectorAll(".tab").forEach(function (t) {
    t.classList.toggle("active", t === tab);
  });
  renderBar();
});

let timerResize = null;
window.addEventListener("resize", function () {
  clearTimeout(timerResize);
  timerResize = setTimeout(function () {
    if (modeSempit === null) return;
    const sempit = barEl.clientWidth > 0 && barEl.clientWidth < 480;
    if (sempit !== modeSempit) renderBar();
  }, 150);
});

async function muat() {
  try {
    const data = await API.get("/api/transactions");
    transaksi = data.items;
    sembunyikanError();
    render();
  } catch (err) {
    tampilkanError(err.message || "Gagal memuat laporan.");
  }
}

const bulanSekarang = kunciBulan(new Date());
bulanRekap = bulanSekarang;
inputBulan.value = bulanRekap;
inputBulan.max = bulanSekarang;

render();
muat();
