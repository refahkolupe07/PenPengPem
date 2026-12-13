(function () {
  const CLERK_PUBLISHABLE_KEY = "pk_test_aGFuZHktYmlzb24tNTY3Ni5jbGVyay5hY2NvdW50cy5kZXYk";

  // Ambil Frontend API domain otomatis dari Publishable Key Clerk
  const base64Part = CLERK_PUBLISHABLE_KEY.replace(/^pk_(test|live)_/, "");
  const frontendApi = atob(base64Part).replace(/\$$/, "");

  let clerkReadyPromise = null;

  function loadScript(src, attrs) {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.crossOrigin = "anonymous";
      if (attrs) {
        Object.entries(attrs).forEach(([k, v]) => {
          script.dataset[k] = v;
        });
      }
      script.onload = resolve;
      script.onerror = () => reject(new Error("Gagal memuat script: " + src));
      document.head.appendChild(script);
    });
  }

  window.initClerk = function () {
    if (clerkReadyPromise) return clerkReadyPromise;

    clerkReadyPromise = (async () => {
      if (!window.Clerk) {
        await Promise.all([
          loadScript(`https://${frontendApi}/npm/@clerk/ui@1/dist/ui.browser.js`),
          loadScript(`https://${frontendApi}/npm/@clerk/clerk-js@6/dist/clerk.browser.js`, {
            clerkPublishableKey: CLERK_PUBLISHABLE_KEY
          })
        ]);
      }

      if (!window.Clerk.loaded) {
        const loadOpts = window.__internal_ClerkUICtor
          ? { ui: { ClerkUI: window.__internal_ClerkUICtor } }
          : undefined;
        await window.Clerk.load(loadOpts);
      }

      const path = window.location.pathname;
      const isAuthPage = path === "/login.html" || path === "/register.html" || path === "/login" || path === "/register";
      const loader = document.getElementById("auth-loader");

      if (!isAuthPage) {
        if (!window.Clerk.user) {
          window.location.replace("/login.html");
          return window.Clerk;
        }
        if (loader) {
          loader.classList.add("hidden");
        }
      }

      return window.Clerk;
    })();

    return clerkReadyPromise;
  };

  window.getClerkToken = async function () {
    const clerk = await window.initClerk();
    if (!clerk.session) return null;
    return await clerk.session.getToken();
  };
})();
