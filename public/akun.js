"use strict";

(function () {
  const profileForm = document.getElementById("profile-form");
  const passwordForm = document.getElementById("password-form");
  const pinForm = document.getElementById("pin-form");
  const recoveryForm = document.getElementById("recovery-form");
  const deviceList = document.getElementById("device-list");
  const logoutAll = document.getElementById("logout-all");
  let currentPinLength = null;

  function aman(teks) {
    return String(teks).replace(/[&<>"']/g, function (huruf) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[huruf];
    });
  }

  function formatWaktu(iso) {
    if (!iso) return "-";
    const tanggal = new Date(iso);
    if (Number.isNaN(tanggal.getTime())) return "-";
    return tanggal.toLocaleString("id-ID", {
      day: "numeric", month: "short", year: "numeric",
      hour: "2-digit", minute: "2-digit"
    });
  }

  function pesan(awalan, tipe, teks) {
    const errorEl = document.getElementById(awalan + "-error");
    const infoEl = document.getElementById(awalan + "-info");
    if (errorEl) errorEl.hidden = true;
    if (infoEl) infoEl.hidden = true;
    const target = tipe === "error" ? errorEl : infoEl;
    if (!target) return;
    target.textContent = teks;
    target.hidden = false;
  }

  function bersihkanPesan(awalan) {
    const errorEl = document.getElementById(awalan + "-error");
    const infoEl = document.getElementById(awalan + "-info");
    if (errorEl) errorEl.hidden = true;
    if (infoEl) infoEl.hidden = true;
  }

  function perbaruiIdentitas(user) {
    document.getElementById("account-name").textContent = user.displayName;
    document.getElementById("account-username").textContent = user.username;
    document.getElementById("account-avatar").textContent = user.displayName.charAt(0).toUpperCase();
    document.getElementById("display-name").value = user.displayName;
    document.getElementById("nav-name").textContent = user.displayName;
    document.getElementById("nav-avatar").textContent = user.displayName.charAt(0).toUpperCase();

    if (user.pinLength) {
      currentPinLength = user.pinLength;
      document.getElementById("pin-description").textContent =
        "PIN saat ini " + user.pinLength + " digit. PIN dipakai untuk membuka aplikasi di perangkat ini.";
    }
  }

  async function muatProfil() {
    try {
      const data = await API.get("/api/auth/me");
      perbaruiIdentitas(data.user);
    } catch (err) {
      pesan("profile", "error", err.message);
    }
  }

  function renderPerangkat(items) {
    deviceList.innerHTML = "";
    if (!items.length) {
      deviceList.innerHTML = '<li class="muted">Belum ada perangkat.</li>';
      return;
    }

    items.forEach(function (device) {
      const li = document.createElement("li");
      li.className = "account-device";
      li.innerHTML =
        '<div class="account-device-info">' +
          '<p class="item-nama">' + aman(device.label) +
            (device.current ? ' <span class="badge badge-aktif">Perangkat ini</span>' : '') +
          '</p>' +
          '<p class="item-waktu">Terakhir dipakai: ' + aman(formatWaktu(device.lastUsedAt)) + '</p>' +
        '</div>' +
        '<button type="button" class="btn-mini btn-hapus" data-device-id="' + Number(device.id) +
          '" data-current="' + (device.current ? "1" : "0") + '">Lupakan</button>';
      deviceList.appendChild(li);
    });
  }

  async function muatPerangkat() {
    try {
      const data = await API.get("/api/auth/devices");
      renderPerangkat(data.items);
    } catch (err) {
      deviceList.innerHTML = '<li class="muted">' + aman(err.message) + '</li>';
    }
  }

  profileForm.addEventListener("submit", async function (e) {
    e.preventDefault();
    bersihkanPesan("profile");
    const displayName = document.getElementById("display-name").value.trim();
    if (!displayName) {
      pesan("profile", "error", "Nama tampilan wajib diisi.");
      return;
    }

    const button = document.getElementById("profile-submit");
    AuthUI.setBusy(button, true, "Menyimpan...");
    try {
      const data = await API.patch("/api/auth/profile", { displayName });
      perbaruiIdentitas(data.user);
      pesan("profile", "info", "Nama tampilan diperbarui.");
    } catch (err) {
      pesan("profile", "error", err.message);
    } finally {
      AuthUI.setBusy(button, false);
    }
  });

  passwordForm.addEventListener("submit", async function (e) {
    e.preventDefault();
    bersihkanPesan("password");

    const currentPassword = document.getElementById("current-password").value;
    const newPassword = document.getElementById("new-password").value;
    const confirm = document.getElementById("confirm-password").value;

    if (newPassword.length < 8) {
      pesan("password", "error", "Password baru minimal 8 karakter.");
      return;
    }
    if (newPassword !== confirm) {
      pesan("password", "error", "Konfirmasi password tidak sama.");
      return;
    }

    const button = document.getElementById("password-submit");
    AuthUI.setBusy(button, true, "Mengganti...");
    try {
      await API.post("/api/auth/change-password", { currentPassword, newPassword });
      passwordForm.reset();
      pesan("password", "info", "Password diganti. Sesi di perangkat lain sudah dikeluarkan.");
    } catch (err) {
      pesan("password", "error", err.message);
    } finally {
      AuthUI.setBusy(button, false);
    }
  });

  pinForm.addEventListener("submit", async function (e) {
    e.preventDefault();
    bersihkanPesan("pin");

    const password = document.getElementById("pin-password").value;
    const newPin = document.getElementById("new-pin").value;
    const confirm = document.getElementById("confirm-pin").value;

    if (!/^\d{4,6}$/.test(newPin)) {
      pesan("pin", "error", "PIN baru harus 4–6 digit angka.");
      return;
    }
    if (newPin !== confirm) {
      pesan("pin", "error", "Konfirmasi PIN tidak sama.");
      return;
    }

    const button = document.getElementById("pin-submit");
    AuthUI.setBusy(button, true, "Mengganti...");
    try {
      const data = await API.post("/api/auth/change-pin", { password, newPin });
      pinForm.reset();
      currentPinLength = data.pinLength;
      document.getElementById("pin-description").textContent =
        "PIN saat ini " + data.pinLength + " digit. PIN dipakai untuk membuka aplikasi di perangkat ini.";
      pesan("pin", "info", "PIN berhasil diganti.");
    } catch (err) {
      pesan("pin", "error", err.message);
    } finally {
      AuthUI.setBusy(button, false);
    }
  });

  recoveryForm.addEventListener("submit", async function (e) {
    e.preventDefault();
    bersihkanPesan("recovery");

    const password = document.getElementById("recovery-password").value;
    if (!password) {
      pesan("recovery", "error", "Password wajib diisi.");
      return;
    }

    const button = document.getElementById("recovery-submit");
    AuthUI.setBusy(button, true, "Membuat...");
    try {
      const data = await API.post("/api/auth/regenerate-recovery", { password });
      recoveryForm.reset();
      AuthUI.showRecoveryKey(data.recoveryKey, "/akun.html");
      pesan("recovery", "info", "Kunci pemulihan baru dibuat. Kunci lama sudah hangus.");
    } catch (err) {
      pesan("recovery", "error", err.message);
    } finally {
      AuthUI.setBusy(button, false);
    }
  });

  deviceList.addEventListener("click", async function (e) {
    const button = e.target.closest("[data-device-id]");
    if (!button) return;

    if (!window.confirm("Lupakan perangkat ini? Perangkat harus login ulang dengan password.")) {
      return;
    }

    button.disabled = true;
    const isCurrent = button.dataset.current === "1";
    try {
      await API.del("/api/auth/devices/" + Number(button.dataset.deviceId));
      if (isCurrent) {
        window.location.href = "/login.html";
        return;
      }
      await muatPerangkat();
      pesan("device", "info", "Perangkat dilupakan.");
    } catch (err) {
      pesan("device", "error", err.message);
      button.disabled = false;
    }
  });

  logoutAll.addEventListener("click", async function () {
    if (!window.confirm("Keluar dari semua perangkat? Anda harus login ulang dengan password di semua perangkat.")) {
      return;
    }
    logoutAll.disabled = true;
    try {
      await API.post("/api/auth/logout-all", {});
    } catch (err) {
      pesan("device", "error", err.message);
      logoutAll.disabled = false;
      return;
    }
    window.location.href = "/login.html";
  });

  muatProfil();
  muatPerangkat();
})();
