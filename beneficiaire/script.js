/* Espace bénéficiaire : les pages lisent les données via l'API (SQLite). */
(() => {
  const API = "/api";
  const SESSION_KEY = "solidarite-auth-session:beneficiaire";

  function getSession() {
    for (const storage of [localStorage, sessionStorage]) {
      const serialized = storage.getItem(SESSION_KEY);
      if (!serialized) continue;
      try {
        const session = JSON.parse(serialized);
        if (Number.isFinite(session.expiresAt) && session.expiresAt > Date.now()) return session;
      } catch {
        /* session illisible : supprimée ci-dessous */
      }
      storage.removeItem(SESSION_KEY);
    }
    return null;
  }

  const session = getSession();

  if (!session || session.role !== "beneficiaire") {
    window.location.replace("../login/index.html");
    return;
  }

  async function request(path, options = {}) {
    const response = await fetch(`${API}${path}`, {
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
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  }

  /* ---------------------------------------------------------------- */
  /* Utilitaires d'affichage                                           */
  /* ---------------------------------------------------------------- */
  function reference(prefix, id) {
    return `${prefix}-${String(id).padStart(5, "0")}`;
  }

  function displayDate(value) {
    if (!value) return "—";
    if (String(value).includes("/")) return value;
    const [year, month, day] = String(value).split("-");
    return year ? `${day}/${month}/${year}` : value;
  }

  function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value === undefined || value === null || value === "" ? "—" : value;
  }

  function setValue(id, value) {
    const el = document.getElementById(id);
    if (el) el.value = value === undefined || value === null || value === "" ? "—" : value;
  }

  function textCell(value) {
    const cell = document.createElement("td");
    cell.textContent = value === undefined || value === null || value === "" ? "—" : value;
    return cell;
  }

  function badgeCell(value, className) {
    const cell = document.createElement("td");
    const span = document.createElement("span");
    if (className) span.className = className;
    span.textContent = value || "—";
    cell.append(span);
    return cell;
  }

  function aidDescription(aid) {
    return `${aid.value ?? ""}${aid.unit ? ` ${aid.unit}` : ""}`.trim() || "—";
  }

  const ELIGIBILITY = { Actif: "Éligible", "À valider": "En attente", Inactif: "Non éligible" };

  /* Nombre total de personnes actives partageant la même référence famille.
     Les comptes désactivés (statut « Inactif ») ne sont plus comptés. */
  function familySize(list, reference) {
    if (!reference) return 1;
    return list.filter((item) => item.reference === reference && item.status !== "Inactif").length;
  }

  /* ---------------------------------------------------------------- */
  /* Navigation                                                        */
  /* ---------------------------------------------------------------- */
  function highlightNavigation() {
    const currentPage = window.location.pathname.split("/").pop();
    const pages = {
      "beneficiaire-accueil.html": "accueil",
      "beneficiaire-aides.html": "aides",
      "beneficiaire-profil.html": "profil"
    };
    const activePage = pages[currentPage] || "accueil";
    document.querySelectorAll(".sidebar a").forEach((link) => {
      link.classList.toggle("active", pages[link.getAttribute("href")] === activePage);
    });
  }

  /* Bouton de déconnexion dans la barre supérieure. */
  function wireLogout() {
    const profile = document.querySelector(".topbar .profile");
    if (!profile || profile.querySelector(".logout-button")) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "logout-button";
    button.textContent = "Déconnexion";
    button.addEventListener("click", () => {
      localStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(SESSION_KEY);
      window.location.replace("../login/index.html");
    });
    profile.append(button);
  }

  /* ---------------------------------------------------------------- */
  /* Rendu par page                                                    */
  /* ---------------------------------------------------------------- */
  function renderAccueil(beneficiary, aids, members) {
    setText("stat-members", members);
    setText("stat-aids", aids.length);
    setText("stat-last-aid", displayDate(beneficiary.lastAid));
    setText("stat-eligibility", ELIGIBILITY[beneficiary.status] || beneficiary.status);

    setText("family-head", beneficiary.name);
    setText("family-ref", beneficiary.reference);
    setText("family-city", beneficiary.city);
    setText("family-aid-type", beneficiary.aidType);
    setText("family-members-text", `Nombre de membres : ${members}`);
    setText("family-last-aid-text", `Dernière aide : ${displayDate(beneficiary.lastAid)}`);

    const body = document.getElementById("recent-aids-body");
    if (!body) return;
    body.replaceChildren(...aids.slice(0, 5).map((aid) => {
      const row = document.createElement("tr");
      row.append(textCell(displayDate(aid.date)), textCell(aid.type), textCell(aidDescription(aid)));
      row.append(badgeCell(aid.status, "aid-status"));
      return row;
    }));
  }

  function renderAides(beneficiary, aids, vouchers) {
    setText("aid-stat-count", aids.length);
    setText("aid-stat-last", displayDate(beneficiary.lastAid));
    setText("aid-stat-vouchers", vouchers.filter((voucher) => voucher.status === "Actif").length);

    const body = document.getElementById("aids-body");
    if (body) {
      body.replaceChildren(...aids.map((aid) => {
        const row = document.createElement("tr");
        row.append(
          textCell(displayDate(aid.date)),
          textCell(aid.type),
          textCell(aidDescription(aid)),
          textCell(reference("DST", aid.id)),
          textCell(aid.status)
        );
        return row;
      }));
    }

    const list = document.getElementById("vouchers-list");
    if (!list) return;
    if (!vouchers.length) {
      const empty = document.createElement("p");
      empty.className = "voucher-empty";
      empty.textContent = "Aucun bon de donation disponible.";
      list.replaceChildren(empty);
      return;
    }
    list.replaceChildren(...vouchers.map((voucher) => {
      const card = document.createElement("div");
      card.className = "voucher-card";
      const ref = document.createElement("strong");
      ref.textContent = reference("BON", voucher.id);
      const value = document.createElement("span");
      value.textContent = `Valeur : ${voucher.amount ?? 0} TND`;
      const expiry = document.createElement("span");
      expiry.textContent = `Expire le : ${displayDate(voucher.expiryDate)}`;
      const status = document.createElement("span");
      const notes = document.createElement("strong");
      notes.textContent = reference(voucher.notes);
      
      status.className = "aid-status";
      status.textContent = voucher.status || "—";
      card.append(ref, value, expiry, status, notes);
      return card;
    }));
  }

  function renderProfil(beneficiary, members) {
    setValue("full-name", beneficiary.name);
    setValue("email", beneficiary.email);
    setValue("phone", beneficiary.phone);
    setValue("address", beneficiary.city);
    setValue("family-ref", beneficiary.reference);
    setValue("members", `${members} personne${members > 1 ? "s" : ""}`);
  }

  /* Changement de mot de passe du bénéficiaire connecté. */
  function setupPasswordForm() {
    const form = document.getElementById("password-form");
    if (!form) return;
    const message = document.getElementById("password-message");

    function showMessage(text, isError) {
      if (!message) return;
      message.textContent = text || "";
      message.classList.toggle("error", Boolean(isError));
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const current = document.getElementById("current-password");
      const next = document.getElementById("new-password");
      const confirm = document.getElementById("confirm-password");

      showMessage("");
      if ((next.value || "").trim().length < 4) {
        showMessage("Le nouveau mot de passe doit contenir au moins 4 caractères.", true);
        return;
      }
      if (next.value !== confirm.value) {
        showMessage("Les deux mots de passe ne correspondent pas.", true);
        return;
      }
      try {
        await request(`/beneficiaries/${session.id}/password`, {
          method: "PUT",
          body: JSON.stringify({ currentPassword: current.value, newPassword: next.value })
        });
        form.reset();
        showMessage("Mot de passe mis à jour.");
      } catch (error) {
        showMessage(error.message, true);
      }
    });
  }

  /* Désactivation du compte par le bénéficiaire connecté. */
  function setupDeactivate() {
    const button = document.getElementById("deactivate-account");
    if (!button) return;
    const message = document.getElementById("deactivate-message");

    function showMessage(text) {
      if (!message) return;
      message.textContent = text || "";
      message.classList.add("error");
    }

    button.addEventListener("click", async () => {
      if (!window.confirm("Voulez-vous vraiment désactiver votre compte ? Vous serez déconnecté.")) return;
      try {
        await request(`/beneficiaries/${session.id}/deactivate`, { method: "PUT" });
        localStorage.removeItem(SESSION_KEY);
        sessionStorage.removeItem(SESSION_KEY);
        window.location.replace("../login/index.html");
      } catch (error) {
        showMessage(error.message || "Désactivation impossible.");
      }
    });
  }

  /* ---------------------------------------------------------------- */
  /* Chargement                                                        */
  /* ---------------------------------------------------------------- */
  async function main() {
    highlightNavigation();
    wireLogout();
    setupPasswordForm();
    setupDeactivate();

    const profileName = document.getElementById("profile-name");
    if (profileName) profileName.textContent = session.name || "Bénéficiaire";

    let beneficiaries = [];
    let distributions = [];
    let vouchers = [];
    try {
      [beneficiaries, distributions, vouchers] = await Promise.all([
        request("/beneficiaries"),
        request("/family-distributions"),
        request("/vouchers")
      ]);
    } catch (error) {
      document.querySelectorAll("tbody, #vouchers-list").forEach((node) => node.replaceChildren());
      return;
    }

    const beneficiary =
      beneficiaries.find((item) => item.id === session.id) ||
      beneficiaries.find((item) => item.reference === session.reference && item.name === session.name) ||
      beneficiaries.find((item) => item.reference === session.reference) ||
      null;

    if (!beneficiary) return;

    const aids = distributions
      .filter((item) => item.family === beneficiary.reference)
      .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")) || b.id - a.id);
    const myVouchers = vouchers.filter((item) => item.family === beneficiary.reference);

    const members = familySize(beneficiaries, beneficiary.reference);
    renderAccueil(beneficiary, aids, members);
    renderAides(beneficiary, aids, myVouchers);
    renderProfil(beneficiary, members);
  }

  document.addEventListener("DOMContentLoaded", main);
})();
