"use strict";

(function () {
  class ApiError extends Error {
    constructor(message, status, code, data) {
      super(message);
      this.name = "ApiError";
      this.status = status;
      this.code = code;
      this.data = data;
    }
  }

  async function request(path, options) {
    const opts = options || {};
    const token = window.getClerkToken ? await window.getClerkToken() : null;
    const init = {
      method: opts.method || "GET",
      credentials: "same-origin",
      headers: Object.assign(
        { "Accept": "application/json" },
        token ? { "Authorization": "Bearer " + token } : {}
      )
    };

    if (opts.body !== undefined) {
      init.headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(opts.body);
    }

    let response;
    try {
      response = await fetch(path, init);
    } catch (err) {
      throw new ApiError("Tidak dapat terhubung ke server. Periksa koneksi Anda.", 0, "NETWORK_ERROR", null);
    }

    const text = await response.text();
    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch (err) {
        data = null;
      }
    }

    if (!response.ok) {
      if (response.status === 401 && !opts.noRedirect) {
        window.location.href = "/login.html";
      }
      throw new ApiError(
        (data && data.error) || "Terjadi kesalahan. Coba lagi.",
        response.status,
        (data && data.code) || "ERROR",
        data
      );
    }

    return data;
  }

  function jagaFokusKeyboard() {
    const sentuh = window.matchMedia("(pointer: coarse)");
    if (!sentuh.matches) return;

    let timer = null;

    function gulir(el) {
      if (!el || !el.matches) return;
      if (!el.matches("input, select, textarea")) return;
      if (!sentuh.matches) return;

      clearTimeout(timer);
      timer = setTimeout(function () {
        el.scrollIntoView({ block: "center", behavior: "smooth" });
      }, 300);
    }

    document.addEventListener("focusin", function (e) {
      gulir(e.target);
    });

    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", function () {
        gulir(document.activeElement);
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", jagaFokusKeyboard);
  } else {
    jagaFokusKeyboard();
  }

  window.ApiError = ApiError;
  window.API = {
    get: function (path, options) {
      return request(path, Object.assign({}, options, { method: "GET" }));
    },
    post: function (path, body, options) {
      return request(path, Object.assign({}, options, { method: "POST", body }));
    },
    patch: function (path, body, options) {
      return request(path, Object.assign({}, options, { method: "PATCH", body }));
    },
    del: function (path, options) {
      return request(path, Object.assign({}, options, { method: "DELETE" }));
    }
  };
})();
