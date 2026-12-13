"use strict";

(function () {
  const nav = document.querySelector(".nav");
  if (!nav) return;

  const nameEl = document.getElementById("nav-name");
  const avatarEl = document.getElementById("nav-avatar");
  const greetingEl = document.getElementById("greeting");
  const logoutBtn = document.getElementById("nav-logout");

  if (window.initClerk) {
    window.initClerk().then(function (clerk) {
      if (!clerk.user) {
        window.location.href = "/login.html";
        return;
      }
      const nama = clerk.user.fullName ||
        clerk.user.firstName ||
        clerk.user.username ||
        (clerk.user.primaryEmailAddress && clerk.user.primaryEmailAddress.emailAddress) ||
        "Pengguna";
      if (nameEl) nameEl.textContent = nama;
      if (avatarEl) avatarEl.textContent = nama.charAt(0).toUpperCase();
      if (greetingEl) greetingEl.textContent = nama;
    }).catch(function () {
      // Clerk gagal dimuat
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener("click", async function () {
      logoutBtn.disabled = true;
      try {
        if (window.initClerk) {
          const clerk = await window.initClerk();
          await clerk.signOut();
        }
      } catch (err) {
        // Abaikan error signOut, tetap arahkan ke login
      }
      window.location.href = "/login.html";
    });
  }

  function pasangSapuan(box) {
    if (box.dataset.sapuan || box.closest(".recovery-modal")) return;
    box.dataset.sapuan = "1";

    let mulaiY = 0;
    let jarak = 0;
    let aktif = false;

    box.addEventListener("touchstart", function (e) {
      if (e.touches.length !== 1) return;
      if (!window.matchMedia("(max-width: 600px)").matches) return;
      if (box.scrollTop > 0) return;

      const rect = box.getBoundingClientRect();
      if (e.touches[0].clientY - rect.top > 32) return;

      mulaiY = e.touches[0].clientY;
      jarak = 0;
      aktif = true;
      box.classList.add("dragging");
    }, { passive: true });

    box.addEventListener("touchmove", function (e) {
      if (!aktif) return;
      jarak = Math.max(0, e.touches[0].clientY - mulaiY);
      if (jarak > 0) e.preventDefault();
      box.style.transform = "translateY(" + jarak + "px)";
    }, { passive: false });

    function selesai() {
      if (!aktif) return;
      aktif = false;
      box.classList.remove("dragging");
      box.style.transform = "";

      const modal = box.closest(".modal");
      if (jarak > 90 && modal) modal.click();
      jarak = 0;
    }

    box.addEventListener("touchend", selesai);
    box.addEventListener("touchcancel", selesai);
  }

  document.querySelectorAll(".modal-box").forEach(pasangSapuan);
})();
