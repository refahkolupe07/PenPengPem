"use strict";

(async function () {
  const nameEl = document.getElementById("account-name");
  const emailEl = document.getElementById("account-email");
  const avatarEl = document.getElementById("account-avatar");
  const manageBtn = document.getElementById("btn-manage-profile");
  const errorEl = document.getElementById("profile-error");

  try {
    const clerk = await window.initClerk();
    if (!clerk.user) {
      window.location.href = "/login.html";
      return;
    }

    const user = clerk.user;
    const nama = user.fullName ||
      user.firstName ||
      user.username ||
      (user.primaryEmailAddress && user.primaryEmailAddress.emailAddress) ||
      "Pengguna";
    const email = (user.primaryEmailAddress && user.primaryEmailAddress.emailAddress) ||
      (user.username ? "@" + user.username : "");

    if (nameEl) nameEl.textContent = nama;
    if (emailEl) emailEl.textContent = email;
    if (avatarEl) avatarEl.textContent = nama.charAt(0).toUpperCase();

    if (manageBtn) {
      manageBtn.disabled = false;
      manageBtn.addEventListener("click", function () {
        clerk.openUserProfile();
      });
    }
  } catch (err) {
    if (errorEl) {
      errorEl.textContent = "Gagal memuat profil Clerk.";
      errorEl.hidden = false;
    }
  }
})();
