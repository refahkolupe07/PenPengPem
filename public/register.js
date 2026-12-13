"use strict";

(function () {
  const form = document.getElementById("register-form");
  const error = document.getElementById("error");
  const submit = document.getElementById("submit");

  form.addEventListener("submit", async function (e) {
    e.preventDefault();
    AuthUI.hideError(error);

    const username = document.getElementById("username").value.trim();
    const displayName = document.getElementById("display-name").value.trim();
    const password = document.getElementById("password").value;
    const pin = document.getElementById("pin").value;
    const pinConfirm = document.getElementById("pin-confirm").value;

    if (!/^[A-Za-z0-9._-]{3,20}$/.test(username)) {
      AuthUI.showError(error, "Username 3–20 karakter, tanpa spasi.");
      return;
    }
    if (!displayName) {
      AuthUI.showError(error, "Nama tampilan wajib diisi.");
      return;
    }
    if (password.length < 8) {
      AuthUI.showError(error, "Password minimal 8 karakter.");
      return;
    }
    if (!/^\d{4,6}$/.test(pin)) {
      AuthUI.showError(error, "PIN harus 4–6 digit angka.");
      return;
    }
    if (pin !== pinConfirm) {
      AuthUI.showError(error, "Konfirmasi PIN tidak sama.");
      return;
    }

    AuthUI.setBusy(submit, true, "Membuat akun...");
    try {
      const data = await API.post("/api/auth/register", {
        username, displayName, password, pin
      });
      form.reset();
      AuthUI.setBusy(submit, false);
      AuthUI.showRecoveryKey(data.recoveryKey, "/index.html");
    } catch (err) {
      AuthUI.showError(error, err.message);
      AuthUI.setBusy(submit, false);
    }
  });
})();
