/* Client partagé pour l'API du back-office.
   Toutes les pages HTML l'incluent avant leur propre script. */
(function () {
  const base = "/api";

  function ensureBanner() {
    let banner = document.querySelector("#api-error-banner");
    if (banner) return banner;
    banner = document.createElement("div");
    banner.id = "api-error-banner";
    banner.hidden = true;
    banner.setAttribute("role", "alert");
    Object.assign(banner.style, {
      position: "fixed",
      top: "0",
      left: "0",
      right: "0",
      zIndex: "9999",
      padding: "12px 20px",
      background: "#fdecea",
      color: "#8a1c11",
      font: "600 14px 'Plus Jakarta Sans', system-ui, sans-serif",
      textAlign: "center",
      boxShadow: "0 2px 10px rgba(0,0,0,.12)"
    });
    banner.addEventListener("click", () => { banner.hidden = true; });
    document.body.append(banner);
    return banner;
  }

  window.associationApi = {
    async request(path, options = {}) {
      const url = /^https?:/i.test(path) ? path : `${base}${path}`;
      const response = await fetch(url, {
        headers: { "Content-Type": "application/json" },
        ...options
      });
      if (!response.ok) {
        let detail = "";
        try {
          detail = (await response.json()).error;
        } catch {
          detail = "";
        }
        throw new Error(detail || `Erreur ${response.status}`);
      }
      if (response.status === 204) return null;
      const text = await response.text();
      return text ? JSON.parse(text) : null;
    },

    showError(message) {
      const banner = ensureBanner();
      banner.textContent = `${message} (cliquez pour masquer)`;
      banner.hidden = false;
    },

    clearError() {
      const banner = document.querySelector("#api-error-banner");
      if (banner) banner.hidden = true;
    }
  };
})();
