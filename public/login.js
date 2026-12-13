"use strict";

(function () {
  const form = document.getElementById("login-form");
  const error = document.getElementById("error");
  const submit = document.getElementById("submit");

  form.addEventListener("submit", async function (e) {
    e.preventDefault();
    AuthUI.hideError(error);

    const username = document.getElementById("username").value.trim();
    const password = document.getElementById("password").value;

    if (!username || !password) {
      AuthUI.showError(error, "Username dan password wajib diisi.");
      return;
    }

    AuthUI.setBusy(submit, true, "Memeriksa...");
    try {
      await API.post("/api/auth/login", { username, password });
      window.location.href = "/index.html";
    } catch (err) {
      AuthUI.showError(error, err.message);
      AuthUI.setBusy(submit, false);
      document.getElementById("password").focus();
    }
  });
})();
