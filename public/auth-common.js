"use strict";

(function () {
  let recoveryValue = "";

  function showError(element, message) {
    if (!element) return;
    element.textContent = message;
    element.hidden = false;
  }

  function hideError(element) {
    if (element) element.hidden = true;
  }

  function setBusy(button, busy, busyText) {
    if (!button) return;
    if (!button.dataset.originalText) button.dataset.originalText = button.textContent;
    button.disabled = busy;
    button.textContent = busy ? (busyText || "Memproses...") : button.dataset.originalText;
  }

  function bindPasswordToggles() {
    document.querySelectorAll("[data-toggle-password]").forEach(function (button) {
      const target = document.getElementById(button.dataset.togglePassword);
      if (!target) return;
      button.addEventListener("click", function () {
        const visible = target.type === "text";
        target.type = visible ? "password" : "text";
        button.textContent = visible ? "Lihat" : "Sembunyikan";
        button.setAttribute("aria-pressed", visible ? "false" : "true");
      });
    });
  }

  async function copyRecoveryKey(button) {
    try {
      await navigator.clipboard.writeText(recoveryValue);
      button.textContent = "Tersalin";
      setTimeout(function () { button.textContent = "Salin"; }, 2000);
    } catch (err) {
      const range = document.createRange();
      const keyEl = document.getElementById("recovery-key");
      range.selectNodeContents(keyEl);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      button.textContent = "Tekan Ctrl+C";
    }
  }

  function downloadRecoveryKey() {
    const isi = [
      "KUNCI PEMULIHAN CATATUANG",
      "",
      recoveryValue,
      "",
      "Simpan di tempat aman dan jangan bagikan kunci ini.",
      "Kunci hanya dapat dipakai sekali untuk mengatur ulang password.",
      "Setelah dipakai, kunci baru akan dibuat otomatis.",
      "",
      "Tanggal dibuat: " + new Date().toLocaleString("id-ID")
    ].join("\n");

    const blob = new Blob([isi], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "kunci-pemulihan-catatuan.txt";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function showRecoveryKey(key, destination) {
    recoveryValue = key;
    const modal = document.getElementById("recovery-modal");
    const keyEl = document.getElementById("recovery-key");
    const finish = document.getElementById("recovery-finish");
    if (!modal || !keyEl || !finish) return;

    keyEl.textContent = key;
    finish.dataset.destination = destination || "/index.html";
    modal.classList.add("open");
    document.body.classList.add("modal-open");
    finish.focus();
  }

  document.addEventListener("DOMContentLoaded", function () {
    bindPasswordToggles();

    const copyBtn = document.getElementById("recovery-copy");
    const downloadBtn = document.getElementById("recovery-download");
    const finishBtn = document.getElementById("recovery-finish");

    if (copyBtn) {
      copyBtn.addEventListener("click", function () { copyRecoveryKey(copyBtn); });
    }
    if (downloadBtn) {
      downloadBtn.addEventListener("click", downloadRecoveryKey);
    }
    if (finishBtn) {
      finishBtn.addEventListener("click", function () {
        window.location.href = finishBtn.dataset.destination || "/index.html";
      });
    }

    const modal = document.getElementById("recovery-modal");
    if (modal) {
      modal.addEventListener("click", function (e) {
        if (e.target === modal) return;
      });
      document.addEventListener("keydown", function (e) {
        if (e.key === "Escape" && modal.classList.contains("open")) {
          e.preventDefault();
          finishBtn.focus();
        }
      });
    }
  });

  window.AuthUI = {
    showError: showError,
    hideError: hideError,
    setBusy: setBusy,
    showRecoveryKey: showRecoveryKey
  };
})();
