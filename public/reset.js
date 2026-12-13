"use strict";

(function () {
  const form = document.getElementById("reset-form");
  const error = document.getElementById("error");
  const submit = document.getElementById("submit");

  form.addEventListener("submit", async function (e) {
    e.preventDefault();
    AuthUI.hideError(error);

    const username = document.getElementById("username").value.trim();
    const recoveryKey = document.getElementById("recovery-input").value.trim();
    const newPassword = document.getElementById("new-password").value;
    const confirm = document.getElementById("confirm-password").value;

    if (!username || !recoveryKey || !newPassword) {
      AuthUI.showError(error, "Lengkapi semua isian.");
      return;
    }
    if (newPassword.length < 8) {
      AuthUI.showError(error, "Password baru minimal 8 karakter.");
      return;
    }
    if (newPassword !== confirm) {
      AuthUI.showError(error, "Konfirmasi password tidak sama.");
      return;
    }

    AuthUI.setBusy(submit, true, "Memulihkan...");
    try {
      const data = await API.post("/api/auth/recover", {
        username, recoveryKey, newPassword
      });
      form.reset();
      AuthUI.setBusy(submit, false);
      AuthUI.showRecoveryKey(data.recoveryKey, "/login.html");
    } catch (err) {
      AuthUI.showError(error, err.message);
      AuthUI.setBusy(submit, false);
    }
  });
})();
