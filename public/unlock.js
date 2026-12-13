"use strict";

(function () {
  const form = document.getElementById("unlock-form");
  const pin = document.getElementById("pin");
  const error = document.getElementById("error");
  const submit = document.getElementById("submit");
  const forget = document.getElementById("forget");
  let locked = false;

  function showMessage(message) {
    AuthUI.showError(error, message);
  }

  function disablePin() {
    locked = true;
    pin.disabled = true;
    submit.disabled = true;
  }

  async function muatInfo() {
    try {
      const info = await API.get("/api/auth/device-info", { noRedirect: true });
      const nama = info.displayName;
      document.getElementById("unlock-avatar").textContent = nama.charAt(0).toUpperCase();
      document.getElementById("unlock-greeting").textContent = "Halo, " + nama;
      document.getElementById("unlock-sub").textContent = "@" + info.username + " · " + info.label;
      document.title = "Halo, " + nama + " — CatatUang";

      if (info.pinLength >= 4 && info.pinLength <= 6) {
        pin.maxLength = info.pinLength;
        pin.minLength = info.pinLength;
        pin.placeholder = "•".repeat(info.pinLength);
      }

      if (info.lockedUntil) {
        disablePin();
        showMessage("PIN terkunci sementara karena salah 5 kali. Masuk dengan password.");
      }
    } catch (err) {
      if (err.code === "DEVICE_UNKNOWN") {
        window.location.href = "/login.html";
        return;
      }
      showMessage(err.message);
    }
  }

  pin.addEventListener("input", function () {
    pin.value = pin.value.replace(/\D/g, "").slice(0, 6);
    AuthUI.hideError(error);
  });

  form.addEventListener("submit", async function (e) {
    e.preventDefault();
    if (locked) return;
    AuthUI.hideError(error);

    if (!/^\d{4,6}$/.test(pin.value)) {
      showMessage("PIN harus 4–6 digit angka.");
      return;
    }

    AuthUI.setBusy(submit, true, "Membuka...");
    try {
      await API.post("/api/auth/unlock", { pin: pin.value }, { noRedirect: true });
      window.location.href = "/index.html";
    } catch (err) {
      showMessage(err.message);
      AuthUI.setBusy(submit, false);
      pin.value = "";
      pin.focus();
      if (err.code === "PIN_LOCKED" || err.code === "DEVICE_UNKNOWN") {
        disablePin();
        if (err.code === "DEVICE_UNKNOWN") {
          setTimeout(function () { window.location.href = "/login.html"; }, 1200);
        }
      }
    }
  });

  forget.addEventListener("click", async function () {
    if (!window.confirm("Lupakan perangkat ini? Anda harus masuk lagi dengan username dan password.")) {
      return;
    }
    forget.disabled = true;
    try {
      await API.post("/api/auth/forget-device", {}, { noRedirect: true });
    } catch (err) {
      // Perangkat mungkin sudah tidak dikenal; tetap arahkan ke halaman masuk.
    }
    window.location.href = "/login.html";
  });

  muatInfo();
})();
