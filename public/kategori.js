"use strict";

(function () {
  let daftar = [];
  let sudahDimuat = false;
  let onChange = null;
  let el = null;

  function aman(nilai) {
    return String(nilai).replace(/[&<>"']/g, function (huruf) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[huruf];
    });
  }

  async function muat(force) {
    if (sudahDimuat && !force) return daftar;
    const data = await API.get("/api/categories");
    daftar = (data.items || []).filter(function (k) { return k.aktif !== false; });
    sudahDimuat = true;
    return daftar;
  }

  function isiSelect(select, selectedId, extra) {
    const terpilih = selectedId !== undefined && selectedId !== null ? String(selectedId) : select.value;
    select.innerHTML = "";

    const kosong = document.createElement("option");
    kosong.value = "";
    kosong.textContent = "Pilih kategori";
    select.appendChild(kosong);

    function tambah(k, arsip) {
      const opt = document.createElement("option");
      opt.value = String(k.id);
      opt.textContent = k.nama + (arsip ? " (diarsipkan)" : "");
      opt.dataset.itemized = k.itemized ? "1" : "0";
      opt.dataset.nama = k.nama;
      select.appendChild(opt);
    }

    daftar.forEach(function (k) { tambah(k, false); });
    if (extra && extra.id && !daftar.some(function (k) { return k.id === extra.id; })) {
      tambah(extra, true);
    }

    if (terpilih && Array.from(select.options).some(function (o) { return o.value === terpilih; })) {
      select.value = terpilih;
    } else {
      select.value = "";
    }
  }

  function infoTerpilih(select) {
    const opt = select.options[select.selectedIndex];
    if (!opt || !opt.value) return null;
    return {
      id: Number(opt.value),
      nama: opt.dataset.nama || opt.textContent,
      itemized: opt.dataset.itemized === "1"
    };
  }

  function buatEditor(listEl, totalEl, btnTambah) {
    function barisBaru(item) {
      const row = document.createElement("div");
      row.className = "item-baris";
      row.innerHTML =
        '<input type="text" class="item-nama-input" maxlength="60" placeholder="Nama item" aria-label="Nama item">' +
        '<input type="number" class="item-harga-input" min="1" step="1" inputmode="numeric" placeholder="Harga" aria-label="Harga item">' +
        '<button type="button" class="btn-hapus-item" aria-label="Hapus item" title="Hapus item">&times;</button>';
      if (item) {
        row.querySelector(".item-nama-input").value = item.nama || "";
        row.querySelector(".item-harga-input").value = item.harga !== undefined && item.harga !== null ? item.harga : "";
      }
      return row;
    }

    function hitung() {
      let total = 0;
      listEl.querySelectorAll(".item-baris").forEach(function (row) {
        const harga = Number(row.querySelector(".item-harga-input").value);
        if (Number.isInteger(harga) && harga > 0) total += harga;
      });
      if (totalEl) totalEl.textContent = "Rp" + total.toLocaleString("id-ID");
      return total;
    }

    listEl.addEventListener("input", hitung);
    listEl.addEventListener("click", function (e) {
      const btn = e.target.closest(".btn-hapus-item");
      if (!btn) return;
      const row = btn.closest(".item-baris");
      if (listEl.querySelectorAll(".item-baris").length <= 1) {
        row.querySelectorAll("input").forEach(function (input) { input.value = ""; });
      } else {
        row.remove();
      }
      hitung();
    });
    listEl.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && e.target.matches(".item-nama-input, .item-harga-input")) {
        e.preventDefault();
        btnTambah.click();
      }
    });
    btnTambah.addEventListener("click", function () {
      const row = barisBaru();
      listEl.appendChild(row);
      row.querySelector(".item-nama-input").focus();
    });

    return {
      reset: function (items) {
        listEl.innerHTML = "";
        const data = Array.isArray(items) && items.length ? items : [{ nama: "", harga: "" }];
        data.forEach(function (item) { listEl.appendChild(barisBaru(item)); });
        hitung();
      },
      ambil: function () {
        const items = [];
        let error = null;
        let total = 0;

        listEl.querySelectorAll(".item-baris").forEach(function (row) {
          const nama = row.querySelector(".item-nama-input").value.trim();
          const hargaRaw = row.querySelector(".item-harga-input").value.trim();
          if (!nama && !hargaRaw) return;
          if (!nama) {
            if (!error) error = "Nama item wajib diisi.";
            return;
          }
          const harga = Number(hargaRaw);
          if (!Number.isInteger(harga) || harga <= 0) {
            if (!error) error = "Harga item harus bilangan bulat lebih dari 0.";
            return;
          }
          total += harga;
          items.push({ nama: nama, harga: harga });
        });

        if (!error && items.length === 0) error = "Tambahkan minimal satu item.";
        if (!error && items.length > 50) error = "Maksimal 50 item per transaksi.";
        if (error) return { error: error };
        return { items: items, total: total };
      },
      hitung: hitung
    };
  }

  function tampilError(pesan) {
    el.error.textContent = pesan;
    el.error.hidden = false;
  }

  function sembunyiError() {
    if (el) el.error.hidden = true;
  }

  function renderKelola() {
    el.list.innerHTML = "";
    if (!daftar.length) {
      const li = document.createElement("li");
      li.className = "muted";
      li.textContent = "Belum ada kategori.";
      el.list.appendChild(li);
      return;
    }

    daftar.forEach(function (k) {
      const li = document.createElement("li");
      li.className = "kategori-item";
      li.innerHTML =
        '<input type="text" class="kategori-nama-edit" maxlength="30" value="' + aman(k.nama) + '" aria-label="Nama kategori">' +
        '<label class="kategori-cek"><input type="checkbox" class="kategori-itemized-edit"' + (k.itemized ? " checked" : "") + '> <span>Item</span></label>' +
        '<div class="kategori-aksi">' +
          '<button type="button" class="btn-mini kategori-simpan">Simpan</button>' +
          '<button type="button" class="btn-hapus kategori-hapus">Hapus</button>' +
        '</div>';

      const inputNama = li.querySelector(".kategori-nama-edit");
      li.querySelector(".kategori-simpan").addEventListener("click", function () {
        simpanKategori(li, k);
      });
      inputNama.addEventListener("keydown", function (e) {
        if (e.key === "Enter") {
          e.preventDefault();
          simpanKategori(li, k);
        }
      });
      li.querySelector(".kategori-hapus").addEventListener("click", function () {
        hapusKategori(k);
      });
      el.list.appendChild(li);
    });
  }

  async function segarkan() {
    await muat(true);
    renderKelola();
    if (typeof onChange === "function") onChange(daftar);
  }

  async function simpanKategori(li, kategori) {
    const nama = li.querySelector(".kategori-nama-edit").value.trim();
    const itemized = li.querySelector(".kategori-itemized-edit").checked;
    if (!nama) {
      tampilError("Nama kategori wajib diisi.");
      return;
    }
    try {
      await API.patch("/api/categories/" + kategori.id, { nama: nama, itemized: itemized });
      await segarkan();
      sembunyiError();
    } catch (err) {
      tampilError(err.message || "Gagal menyimpan kategori.");
    }
  }

  async function hapusKategori(kategori) {
    const yakin = window.confirm('Arsipkan kategori "' + kategori.nama + '"? Riwayat transaksi lama tetap tersimpan.');
    if (!yakin) return;
    try {
      await API.del("/api/categories/" + kategori.id);
      await segarkan();
      sembunyiError();
    } catch (err) {
      tampilError(err.message || "Gagal menghapus kategori.");
    }
  }

  function tutupKelola() {
    if (!el) return;
    el.modal.classList.remove("open");
    if (!document.querySelector(".modal.open")) {
      document.body.classList.remove("modal-open");
    }
    onChange = null;
  }

  function pastikanModal() {
    if (el) return;
    const modal = document.createElement("div");
    modal.className = "modal modal-kelola";
    modal.id = "modal-kategori";
    modal.innerHTML =
      '<div class="modal-box modal-box-kategori" role="dialog" aria-modal="true" aria-labelledby="judul-kategori">' +
        '<h3 id="judul-kategori">Kelola kategori</h3>' +
        '<p class="muted kategori-info">Kategori dengan rincian item memungkinkan pencatatan nama dan harga per item.</p>' +
        '<form id="form-kategori-baru" class="kategori-baru">' +
          '<div class="field">' +
            '<label for="kategori-nama-baru">Kategori baru</label>' +
            '<input id="kategori-nama-baru" type="text" maxlength="30" placeholder="Contoh: Hiburan" required>' +
          '</div>' +
          '<label class="kategori-cek"><input type="checkbox" id="kategori-itemized-baru"> <span>Pakai rincian item</span></label>' +
          '<button type="submit" class="btn">Tambah</button>' +
        '</form>' +
        '<p class="form-error" id="error-kategori" hidden></p>' +
        '<ul class="kategori-kelola" id="kategori-kelola"></ul>' +
        '<div class="modal-actions">' +
          '<button type="button" class="btn-batal" id="btn-tutup-kategori">Tutup</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(modal);

    el = {
      modal: modal,
      form: modal.querySelector("#form-kategori-baru"),
      inputBaru: modal.querySelector("#kategori-nama-baru"),
      itemizedBaru: modal.querySelector("#kategori-itemized-baru"),
      error: modal.querySelector("#error-kategori"),
      list: modal.querySelector("#kategori-kelola")
    };

    el.form.addEventListener("submit", async function (e) {
      e.preventDefault();
      const nama = el.inputBaru.value.trim();
      if (!nama) {
        tampilError("Nama kategori wajib diisi.");
        return;
      }
      try {
        await API.post("/api/categories", { nama: nama, itemized: el.itemizedBaru.checked });
        el.form.reset();
        await segarkan();
        sembunyiError();
        el.inputBaru.focus();
      } catch (err) {
        tampilError(err.message || "Gagal menambah kategori.");
      }
    });
    modal.querySelector("#btn-tutup-kategori").addEventListener("click", tutupKelola);
    modal.addEventListener("click", function (e) {
      if (e.target === modal) tutupKelola();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && el && el.modal.classList.contains("open")) {
        e.stopImmediatePropagation();
        tutupKelola();
      }
    }, true);
  }

  function bukaKelola(callback) {
    pastikanModal();
    onChange = typeof callback === "function" ? callback : null;
    sembunyiError();
    renderKelola();
    el.modal.classList.add("open");
    document.body.classList.add("modal-open");
  }

  window.Kategori = {
    muat: muat,
    daftar: function () { return daftar.slice(); },
    isiSelect: isiSelect,
    infoTerpilih: infoTerpilih,
    bukaKelola: bukaKelola,
    buatEditor: buatEditor
  };
})();
