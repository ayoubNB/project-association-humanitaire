/* Espace personnel : accès réservé aux comptes personnel et admin. */
(() => {
  const SESSION_PREFIX = "solidarite-auth-session";

  function getSession(key) {
    for (const storage of [localStorage, sessionStorage]) {
      const serialized = storage.getItem(key);
      if (!serialized) continue;
      try {
        const session = JSON.parse(serialized);
        if (Number.isFinite(session.expiresAt) && session.expiresAt > Date.now()) return session;
      } catch {
        /* session illisible : supprimée ci-dessous */
      }
      storage.removeItem(key);
    }
    return null;
  }

  /* Session « personnel » prioritaire, sinon celle de l'administrateur. */
  let sessionKey = `${SESSION_PREFIX}:personnel`;
  let session = getSession(sessionKey);
  if (!session) {
    sessionKey = `${SESSION_PREFIX}:admin`;
    session = getSession(sessionKey);
  }

  if (!session) {
    window.location.replace("../login/index.html");
    throw new Error("Accès refusé : veuillez vous connecter.");
  }

  document.addEventListener("DOMContentLoaded", () => {
    const profile = document.querySelector(".topbar .profile");
    if (!profile) return;
    const name = profile.querySelector(".profile-copy strong");
    if (name && session.name) name.textContent = session.name;
    if (profile.querySelector(".logout-button")) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "logout-button";
    button.textContent = "Déconnexion";
    button.addEventListener("click", () => {
      localStorage.removeItem(sessionKey);
      sessionStorage.removeItem(sessionKey);
      window.location.replace("../login/index.html");
    });
    profile.append(button);
  });
})();

/* Espace personnel : toutes les pages lisent et enregistrent via l'API (SQLite). */
const API = "/api";

const toast = document.getElementById("toast");
let toastTimer;

function notify(message) {
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("visible"), 2600);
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
  if (response.status === 204) return null;
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

/* ---------------------------------------------------------------- */
/* Utilitaires d'affichage                                           */
/* ---------------------------------------------------------------- */
const STATUS_CLASS = {
  Actif: "active",
  "À valider": "pending",
  Inactif: "inactive",
  "Reçu": "active",
  "En cours": "pending",
  Remis: "active",
  Terminée: "active",
  Utilisé: "used",
  "À venir": "upcoming"
};

function statusBadge(status) {
  const span = document.createElement("span");
  span.className = `status ${STATUS_CLASS[status] || "active"}`;
  span.textContent = `● ${status || "—"}`;
  return span;
}

function displayDate(value) {
  if (!value) return "—";
  if (String(value).includes("/")) return value;
  const [datePart, timePart] = String(value).split("T");
  const [year, month, day] = datePart.split("-");
  const date = year ? `${day}/${month}/${year}` : datePart;
  return timePart ? `${date} ${timePart.slice(0, 5)}` : date;
}

function reference(prefix, id) {
  return `${prefix}-${String(id).padStart(5, "0")}`;
}

function setText(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = String(value);
}

function buildRow(cells) {
  const tr = document.createElement("tr");
  cells.forEach((cell) => {
    const td = document.createElement("td");
    if (cell instanceof Node) {
      td.appendChild(cell);
    } else if (cell && typeof cell === "object") {
      if (cell.className) td.className = cell.className;
      if (cell.html !== undefined) td.innerHTML = cell.html;
      else td.textContent = cell.text === undefined ? "—" : cell.text;
    } else {
      td.textContent = cell === undefined || cell === null || cell === "" ? "—" : cell;
    }
    tr.appendChild(td);
  });
  return tr;
}

function button(label, dataset = {}) {
  const el = document.createElement("button");
  el.type = "button";
  el.textContent = label;
  Object.entries(dataset).forEach(([key, value]) => { el.dataset[key] = value; });
  return el;
}

function setOptions(select, entries, placeholder) {
  if (!select) return;
  const options = [];
  if (placeholder) {
    const first = document.createElement("option");
    first.value = "";
    first.textContent = placeholder;
    options.push(first);
  }
  entries.forEach(({ value, label }) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    options.push(option);
  });
  select.replaceChildren(...options);
}

/* ---------------------------------------------------------------- */
/* Pagination                                                        */
/* ---------------------------------------------------------------- */
const PAGE_SIZE = 5;

/* Découpe une liste en pages de 5 lignes et renvoie la page courante. */
function slicePage(items, page, pageSize = PAGE_SIZE) {
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(Math.max(1, page), pageCount);
  const start = (current - 1) * pageSize;
  return { page: current, pageCount, start, rows: items.slice(start, start + pageSize) };
}

/* Construit les boutons ‹ 1 2 … › dans le conteneur fourni. */
function renderPager(container, page, pageCount, onGo) {
  if (!container) return;
  const nodes = [];
  const navButton = (label, target, disabled) => {
    const el = document.createElement("button");
    el.type = "button";
    el.textContent = label;
    el.disabled = disabled;
    el.addEventListener("click", () => onGo(target));
    return el;
  };
  nodes.push(navButton("‹", page - 1, page <= 1));
  for (let index = 1; index <= pageCount; index += 1) {
    const el = document.createElement("button");
    el.type = "button";
    el.textContent = String(index);
    if (index === page) el.className = "current";
    el.addEventListener("click", () => onGo(index));
    nodes.push(el);
  }
  nodes.push(navButton("›", page + 1, page >= pageCount));
  container.replaceChildren(...nodes);
}

/* ---------------------------------------------------------------- */
/* Fenêtres modales                                                  */
/* ---------------------------------------------------------------- */
document.querySelectorAll("[data-modal]").forEach((el) => {
  el.addEventListener("click", () => document.getElementById(el.dataset.modal)?.showModal());
});
document.querySelectorAll("[data-close]").forEach((el) => {
  el.addEventListener("click", () => el.closest("dialog")?.close());
});
document.querySelectorAll(".modal").forEach((modal) => {
  modal.addEventListener("click", (event) => {
    if (event.target === modal) modal.close();
  });
});

/* Actions génériques (imprimer, voir, modifier, actions rapides). */
document.addEventListener("click", (event) => {
  const printable = event.target.closest("[data-print]");
  if (printable) {
    window.print();
    return;
  }
  const quick = event.target.closest(".quick-card");
  if (quick) {
    if (quick.dataset.href) {
      window.location.href = quick.dataset.href;
    } else {
      notify(`${quick.dataset.action} : ouvrez la section correspondante pour continuer.`);
    }
    return;
  }
  const view = event.target.closest("[data-view]");
  if (view) {
    notify(`Consultation de ${view.dataset.view}.`);
    return;
  }
  const edit = event.target.closest("[data-edit]");
  if (edit) {
    notify(`Modification de ${edit.dataset.edit} : ouvrez « Mettre à jour une famille » pour modifier les données.`);
  }
});

/* ---------------------------------------------------------------- */
/* Bénéficiaires                                                     */
/* ---------------------------------------------------------------- */
const familyTable = document.getElementById("families-table");

async function loadFamilyOptions(select) {
  const families = await request("/beneficiaries");
  const seen = new Map();
  families.forEach((family) => {
    if (family.reference && !seen.has(family.reference)) seen.set(family.reference, family.name);
  });
  setOptions(
    select,
    [...seen].map(([value, name]) => ({ value, label: `${value} — ${name}` })),
    "Rechercher une référence ou un nom"
  );
  return seen;
}

if (familyTable) {
  const search = document.getElementById("family-search");
  const aidFilter = document.getElementById("aid-filter");
  const statusFilter = document.getElementById("family-status");
  const form = document.getElementById("family-form");
  const dialog = document.getElementById("family-modal");
  const dialogTitle = document.getElementById("family-modal-title");
  const dependentFields = document.getElementById("family-dependents");
  let families = [];
  let familyPage = 1;

  /* Convertit une date d'affichage (jj/mm/aaaa) en valeur d'input date (aaaa-mm-jj). */
  function dateToInput(displayDate) {
    if (!displayDate || displayDate === "—") return "";
    if (String(displayDate).includes("-")) return String(displayDate).slice(0, 10);
    const [day, month, year] = String(displayDate).split("/");
    return year ? `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}` : "";
  }

  function filteredFamilies() {
    const query = (search.value || "").toLowerCase().trim();
    return families.filter((family) => {
      const matchesText = !query || [family.reference, family.name]
        .some((value) => String(value || "").toLowerCase().includes(query));
      const matchesAid = !aidFilter.value || family.aidType === aidFilter.value;
      const matchesStatus = !statusFilter.value || family.status === statusFilter.value;
      return matchesText && matchesAid && matchesStatus;
    });
  }

  /* Nombre total de personnes partageant la même référence famille. */
  function familySize(reference) {
    if (!reference) return 1;
    return families.filter((family) => family.reference === reference).length;
  }

  function renderFamilies() {
    const visible = filteredFamilies();
    const paged = slicePage(visible, familyPage);
    familyPage = paged.page;
    familyTable.tBodies[0].replaceChildren(...paged.rows.map((family) => {
      const actions = document.createElement("td");
      actions.className = "actions";
      actions.append(
        button("Voir", { view: family.reference || "—" }),
        button("Modifier", { familyEdit: String(family.id) })
      );
      const members = familySize(family.reference);
      return buildRow([
        family.reference || "—",
        family.name,
        family.phone,
        family.city,
        `${members} personne${members > 1 ? "s" : ""}`,
        family.aidType,
        family.lastAid && family.lastAid !== "—" ? displayDate(family.lastAid) : "—",
        statusBadge(family.status),
        actions
      ]);
    }));

    setText("family-total", families.length);
    const cards = document.querySelectorAll(".stats-grid .stat-card strong");
    if (cards.length >= 4) {
      cards[1].textContent = String(families.filter((family) => family.status === "Actif").length);
      cards[2].textContent = String(families.filter((family) => family.status === "À valider").length);
      cards[3].textContent = String(families.filter((family) => family.status === "Inactif").length);
    }

    document.getElementById("family-count").textContent =
      `Affichage de ${paged.rows.length ? paged.start + 1 : 0} à ${paged.start + paged.rows.length} sur ${visible.length} bénéficiaires`;
    renderPager(document.getElementById("family-pagination"), paged.page, paged.pageCount, (page) => {
      familyPage = page;
      renderFamilies();
    });
  }

  async function loadFamilies() {
    try {
      families = await request("/beneficiaries");
    } catch (error) {
      notify(`Chargement des bénéficiaires impossible : ${error.message}`);
      families = [];
    }
    renderFamilies();
  }

  /* Alimente la liste des références à partir des familles existantes. */
  function populateReferenceOptions(selectedReference) {
    const select = form.elements.reference;
    const counts = new Map();
    families.forEach((family) => {
      if (family.reference) counts.set(family.reference, (counts.get(family.reference) || 0) + 1);
    });
    const options = [new Option("Nouvelle famille (créer une référence)", "__new__")];
    [...counts.keys()].sort().forEach((reference) => {
      const count = counts.get(reference);
      options.push(new Option(`${reference} · ${count} membre${count > 1 ? "s" : ""}`, reference));
    });
    select.replaceChildren(...options);
    select.value = selectedReference || "__new__";
  }

  /* Nom de la famille associée à une référence existante. */
  function familyNameFor(reference) {
    const match = families.find((family) => family.reference === reference);
    return match ? match.name || "" : "";
  }

  /* Une référence existante impose le nom de la famille : champ verrouillé.
     « autofill » remplit le nom avec celui de la famille (choix explicite). */
  function syncFamilyNameLock({ autofill = true } = {}) {
    const select = form.elements.reference;
    const nameInput = form.elements.name;
    const isExisting = Boolean(select.value) && select.value !== "__new__";
    nameInput.readOnly = isExisting;
    if (isExisting && autofill) nameInput.value = familyNameFor(select.value);
  }

  /* Affiche un champ « nom » pour chaque personne à charge. */
  function renderDependentFields(count, names = []) {
    const fields = [];
    for (let index = 0; index < count; index += 1) {
      const label = document.createElement("label");
      label.textContent = `Personne à charge ${index + 1}`;
      const input = document.createElement("input");
      input.name = `dependent${index + 1}`;
      input.maxLength = 100;
      input.required = true;
      input.value = names[index] || "";
      label.append(input);
      fields.push(label);
    }
    dependentFields.replaceChildren(...fields);
    dependentFields.hidden = count === 0;
  }

  /* Ouvre le formulaire : création (family = null) ou modification (famille existante). */
  function openFamilyForm(family) {
    form.reset();
    form.dataset.familyId = family ? String(family.id) : "";
    dialogTitle.textContent = family ? "Modifier le bénéficiaire" : "Ajouter un bénéficiaire";
    populateReferenceOptions(family ? family.reference : "");
    if (family) {
      form.elements.name.value = family.name || "";
      form.elements.phone.value = family.phone || "";
      form.elements.city.value = family.city || "";
      form.elements.dependents.value = family.dependents ?? 0;
      form.elements.aidType.value = family.aidType || "Alimentaire";
      form.elements.lastAid.value = dateToInput(family.lastAid);
      form.elements.status.value = family.status || "Actif";
      renderDependentFields(0); /* la modification ne gère pas les personnes à charge */
    } else {
      renderDependentFields(Math.max(0, Number(form.elements.dependents.value) || 0));
    }
    syncFamilyNameLock({ autofill: false }); /* verrouille le nom si la référence existe déjà */
    dialog.showModal();
  }

  function findFamily(id) {
    return families.find((family) => family.id === Number(id));
  }

  document.getElementById("open-family-modal").addEventListener("click", () => openFamilyForm());

  familyTable.addEventListener("click", (event) => {
    const editButton = event.target.closest("[data-family-edit]");
    if (editButton) openFamilyForm(findFamily(editButton.dataset.familyEdit));
  });

  form.elements.reference.addEventListener("change", () => syncFamilyNameLock());

  form.elements.dependents.addEventListener("input", () => {
    if (form.dataset.familyId) return;
    const typed = Number(form.elements.dependents.value) || 0;
    const count = Math.max(0, Math.min(20, typed));
    const names = [...dependentFields.querySelectorAll("input")].map((input) => input.value);
    renderDependentFields(count, names);
  });

  [search, aidFilter, statusFilter].forEach((el) => el.addEventListener("input", () => {
    familyPage = 1;
    renderFamilies();
  }));
  document.getElementById("reset-family").addEventListener("click", () => {
    search.value = "";
    aidFilter.value = "";
    statusFilter.value = "";
    familyPage = 1;
    renderFamilies();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const values = new FormData(form);
    const oldId = Number(form.dataset.familyId);
    const chosenReference = values.get("reference");
    const payload = {
      reference: chosenReference === "__new__" ? "" : chosenReference,
      name: values.get("name").trim(),
      phone: values.get("phone").trim(),
      city: values.get("city").trim(),
      dependents: Number(values.get("dependents")) || 0,
      aidType: values.get("aidType"),
      lastAid: values.get("lastAid") ? displayDate(values.get("lastAid")) : "—",
      status: values.get("status")
    };
    let createdHead = null;
    try {
      if (oldId) {
        /* Mise à jour d'une famille existante. */
        await request(`/beneficiaries/${oldId}`, { method: "PUT", body: JSON.stringify(payload) });
      } else {
        const created = [await request("/beneficiaries", { method: "POST", body: JSON.stringify(payload) })];
        createdHead = created[0];
        const familyReference = created[0].reference;
        for (let index = 1; index <= payload.dependents; index += 1) {
          const name = String(values.get(`dependent${index}`) || "").trim();
          if (!name) continue; /* le premier membre porte déjà le nom principal */
          created.push(await request("/beneficiaries", {
            method: "POST",
            body: JSON.stringify({ ...payload, reference: familyReference, name, dependents: 0 })
          }));
        }
      }
      form.reset();
      dialog.close();
      familyPage = oldId ? familyPage : Number.MAX_SAFE_INTEGER; /* afficher la nouvelle famille */
      await loadFamilies();
      notify(oldId
        ? "Bénéficiaire mis à jour."
        : `Bénéficiaire créé. Identifiants : ${createdHead.email} / ${createdHead.password}`);
    } catch (error) {
      notify(`Enregistrement impossible : ${error.message}`);
    }
  });

  loadFamilies();
}

/* ---------------------------------------------------------------- */
/* Donateurs                                                         */
/* ---------------------------------------------------------------- */
const donorTable = document.getElementById("donors-table");

if (donorTable) {
  const search = document.getElementById("donor-search");
  const stateFilter = document.getElementById("donor-state");
  let donors = [];
  let donorPage = 1;

  function formatDonorTotal(total) {
    return `${Number(total || 0).toLocaleString("fr-FR").replace(/[\u00a0\u202f]/g, " ")} TND`;
  }

  /* Dernier don stocké au format jj/mm/aaaa (ou aaaa-mm-jj). */
  function donorDate(value) {
    if (!value || value === "—") return "—";
    if (String(value).includes("/")) return String(value);
    return displayDate(value);
  }

  function filteredDonors() {
    const query = (search.value || "").toLowerCase().trim();
    return donors.filter((donor) => {
      const matchesText = !query || [donor.name, donor.phone, donor.email, donor.type, donor.status]
        .some((value) => String(value || "").toLowerCase().includes(query));
      const matchesState = !stateFilter.value || donor.status === stateFilter.value;
      return matchesText && matchesState;
    });
  }

  function renderDonors() {
    const visible = filteredDonors();
    const paged = slicePage(visible, donorPage);
    donorPage = paged.page;
    donorTable.tBodies[0].replaceChildren(...paged.rows.map((donor) => {
      const actions = document.createElement("td");
      actions.className = "actions";
      const toggle = button(donor.status === "Actif" ? "Désactiver" : "Activer", { donorToggle: String(donor.id) });
      toggle.title = donor.status === "Actif"
        ? `Désactiver le compte de ${donor.name}`
        : `Réactiver le compte de ${donor.name}`;
      actions.append(toggle);
      return buildRow([
        donor.name || "—",
        donor.phone || "—",
        donor.email || "—",
        donor.type || "—",
        formatDonorTotal(donor.total),
        donorDate(donor.lastDonation),
        statusBadge(donor.status),
        actions
      ]);
    }));

    setText("donor-total", donors.length);
    const cards = document.querySelectorAll(".stats-grid .stat-card strong");
    if (cards.length >= 4) {
      cards[1].textContent = String(donors.filter((donor) => donor.status === "Actif").length);
      cards[2].textContent = String(donors.filter((donor) => donor.status === "Inactif").length);
      cards[3].textContent = String(donors.filter((donor) => donor.type === "Entreprise").length);
    }

    setText("donor-count",
      `Affichage de ${paged.rows.length ? paged.start + 1 : 0} à ${paged.start + paged.rows.length} sur ${visible.length} donateurs`);
    renderPager(document.getElementById("donor-pagination"), paged.page, paged.pageCount, (page) => {
      donorPage = page;
      renderDonors();
    });
  }

  async function loadDonors() {
    try {
      donors = await request("/donors");
    } catch (error) {
      notify(`Chargement des donateurs impossible : ${error.message}`);
      donors = [];
    }
    renderDonors();
  }

  /* Change le statut du compte : « Inactif » bloque la connexion du donateur. */
  donorTable.addEventListener("click", async (event) => {
    const trigger = event.target.closest("[data-donor-toggle]");
    if (!trigger) return;
    const donor = donors.find((item) => String(item.id) === trigger.dataset.donorToggle);
    if (!donor) return;

    const nextStatus = donor.status === "Actif" ? "Inactif" : "Actif";
    const question = nextStatus === "Inactif"
      ? `Désactiver le compte de ${donor.name} ? Il ne pourra plus se connecter.`
      : `Réactiver le compte de ${donor.name} ?`;
    if (!window.confirm(question)) return;

    try {
      const payload = {
        name: donor.name,
        phone: donor.phone,
        email: donor.email,
        type: donor.type,
        total: donor.total,
        lastDonation: donor.lastDonation,
        status: nextStatus
      };
      const saved = await request(`/donors/${donor.id}`, { method: "PUT", body: JSON.stringify(payload) });
      donors = donors.map((item) => item.id === saved.id ? saved : item);
      notify(nextStatus === "Actif" ? "Compte réactivé." : "Compte désactivé.");
      renderDonors();
    } catch (error) {
      notify(`Mise à jour impossible : ${error.message}`);
    }
  });

  search.addEventListener("input", () => { donorPage = 1; renderDonors(); });
  stateFilter.addEventListener("change", () => { donorPage = 1; renderDonors(); });
  document.getElementById("reset-donors").addEventListener("click", () => {
    search.value = "";
    stateFilter.value = "";
    donorPage = 1;
    renderDonors();
  });

  loadDonors();
}

/* ---------------------------------------------------------------- */
/* Dons                                                              */
/* ---------------------------------------------------------------- */
const donationTable = document.getElementById("donations-table");

if (donationTable) {
  const form = document.getElementById("donation-form");
  const donorSelect = form.querySelector("select");
  const typeSelect = document.getElementById("don-type");
  const amountInput = document.getElementById("don-amount");
  const amountLabel = document.getElementById("don-amount-label");
  const unitLabel = document.getElementById("don-unit-label");
  const unitCaption = document.getElementById("don-unit-caption");
  const unitSelect = document.getElementById("don-unit");
  let donations = [];
  let donationPage = 1;

  /* Champs à remplir selon le type de don choisi. */
  const DONATION_TYPE_FIELDS = {
    Financier: { amountLabel: "Montant (TND) *", placeholder: "Saisir un montant", units: ["TND"], unitRequired: false },
    Alimentaire: { amountLabel: "Quantité *", placeholder: "Nombre de colis", units: ["colis", "kg", "cartons"], unitRequired: true },
    Vestimentaire: { amountLabel: "Quantité *", placeholder: "Nombre de pièces", units: ["pièces", "sacs"], unitRequired: true },
    Scolaire: { amountLabel: "Quantité *", placeholder: "Nombre d'articles", units: ["pièces", "colis", "kits"], unitRequired: true }
  };
  const DONATION_DEFAULT_FIELDS = {
    amountLabel: "Montant ou quantité *",
    placeholder: "Saisir une valeur",
    units: ["TND", "colis", "pièces"],
    unitRequired: true
  };

  /* Affiche/masque et ajuste les champs selon le type de don. */
  function syncDonationFields() {
    const config = DONATION_TYPE_FIELDS[typeSelect.value] || DONATION_DEFAULT_FIELDS;
    amountLabel.textContent = config.amountLabel;
    amountInput.placeholder = config.placeholder;
    const implicitUnit = config.units.length === 1; /* Financier : unité imposée (TND) */
    unitLabel.hidden = implicitUnit;
    unitCaption.textContent = implicitUnit ? "Unité (TND) *" : "Unité *";
    setOptions(
      unitSelect,
      config.units.map((unit) => ({ value: unit, label: unit })),
      implicitUnit ? "" : "Choisir une unité"
    );
    unitSelect.required = config.unitRequired;
    if (implicitUnit) unitSelect.value = config.units[0];
  }

  function renderDonations() {
    const paged = slicePage(donations, donationPage);
    donationPage = paged.page;
    donationTable.tBodies[0].replaceChildren(...paged.rows.map((donation) => buildRow([
      { html: `<strong>${reference("DON", donation.id)}</strong>` },
      donation.donor,
      donation.type,
      `${donation.amount ?? 0}${donation.unit ? ` ${donation.unit}` : ""}`,
      statusBadge(donation.status)
    ])));

    setText("don-total", donations.length);
    const cards = document.querySelectorAll(".stats-grid .stat-card strong");
    const totalOf = (type) => donations
      .filter((donation) => donation.type === type)
      .reduce((sum, donation) => sum + Number(donation.amount || 0), 0);
    if (cards.length >= 4) {
      cards[1].textContent = `${totalOf("Financier")} TND`;
      cards[2].textContent = String(totalOf("Alimentaire"));
      cards[3].textContent = `${totalOf("Vestimentaire")} pièces`;
    }

    const count = document.getElementById("don-count");
    if (count) {
      count.textContent = `Affichage de ${paged.rows.length ? paged.start + 1 : 0} à ${paged.start + paged.rows.length} sur ${donations.length} dons`;
    }
    renderPager(document.getElementById("don-pagination"), paged.page, paged.pageCount, (page) => {
      donationPage = page;
      renderDonations();
    });
  }

  async function loadDonations() {
    try {
      donations = await request("/donations");
    } catch (error) {
      notify(`Chargement des dons impossible : ${error.message}`);
      donations = [];
    }
    renderDonations();
  }

  async function loadDonors() {
    try {
      const donors = await request("/donors");
      const entries = [
        { value: "Anonyme", label: "Donateur anonyme" },
        ...donors.map((donor) => ({ value: donor.name, label: donor.name }))
      ];
      setOptions(donorSelect, entries, "Rechercher ou saisir un donateur");
    } catch {
      /* le champ reste utilisable avec les options déjà présentes */
    }
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const fields = form.querySelectorAll("input, select, textarea");
    const payload = {
      donor: fields[0].value.trim(),
      date: fields[1].value,
      type: fields[2].value,
      amount: Number(fields[3].value) || 0,
      unit: fields[4].value,
      mode: fields[5].value,
      notes: fields[6].value.trim(),
      status: "Reçu"
    };
    try {
      await request("/donations", { method: "POST", body: JSON.stringify(payload) });
      form.reset();
      syncDonationFields();
      donationPage = Number.MAX_SAFE_INTEGER; /* afficher le nouveau don (dernière page) */
      await loadDonations();
      notify("Don enregistré.");
    } catch (error) {
      notify(`Enregistrement impossible : ${error.message}`);
    }
  });

  typeSelect.addEventListener("change", syncDonationFields);
  form.addEventListener("reset", () => window.setTimeout(syncDonationFields, 0));
  syncDonationFields();
  loadDonors();
  loadDonations();
}

/* ---------------------------------------------------------------- */
/* Distributions                                                     */
/* ---------------------------------------------------------------- */
const distributionTable = document.getElementById("distributions-table");

if (distributionTable) {
  const form = document.getElementById("distribution-form");
  const familySelect = form.querySelector("select");
  let distributions = [];
  let familyNames = new Map();
  let distributionPage = 1;

  function renderDistributions() {
    const paged = slicePage(distributions, distributionPage);
    distributionPage = paged.page;
    distributionTable.tBodies[0].replaceChildren(...paged.rows.map((distribution) => buildRow([
      { html: `<strong>${reference("DST", distribution.id)}</strong>` },
      { html: `<strong>${distribution.family || "—"}</strong><small>${distribution.familyName || ""}</small>` },
      distribution.type,
      `${distribution.value ?? ""}${distribution.unit ? ` ${distribution.unit}` : ""}`,
      statusBadge(distribution.status)
    ])));

    setText("dist-total", distributions.length);
    const cards = document.querySelectorAll(".stats-grid .stat-card strong");
    if (cards.length >= 4) {
      cards[1].textContent = String(new Set(distributions.map((item) => item.family).filter(Boolean)).size);
      cards[2].textContent = String(distributions.filter((item) => item.unit === "colis").length);
      cards[3].textContent = `${distributions
        .filter((item) => String(item.type || "").toLowerCase().includes("bon"))
        .reduce((sum, item) => sum + Number(item.value || 0), 0)} TND`;
    }

    const count = document.getElementById("dist-count");
    if (count) {
      count.textContent = `Affichage de ${paged.rows.length ? paged.start + 1 : 0} à ${paged.start + paged.rows.length} sur ${distributions.length} distributions`;
    }
    renderPager(document.getElementById("dist-pagination"), paged.page, paged.pageCount, (page) => {
      distributionPage = page;
      renderDistributions();
    });
  }

  async function loadDistributions() {
    try {
      distributions = await request("/family-distributions");
    } catch (error) {
      notify(`Chargement des distributions impossible : ${error.message}`);
      distributions = [];
    }
    renderDistributions();
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const fields = form.querySelectorAll("input, select, textarea");
    const family = fields[0].value;
    const payload = {
      family,
      familyName: familyNames.get(family) || "",
      date: fields[1].value,
      type: fields[2].value,
      value: fields[3].value.trim(),
      unit: fields[4].value,
      voucher: fields[5].value.trim(),
      notes: fields[6].value.trim(),
      status: "Remis"
    };
    try {
      await request("/family-distributions", { method: "POST", body: JSON.stringify(payload) });
      form.reset();
      distributionPage = Number.MAX_SAFE_INTEGER; /* afficher la nouvelle distribution (dernière page) */
      await loadDistributions();
      notify("Distribution enregistrée.");
    } catch (error) {
      notify(`Enregistrement impossible : ${error.message}`);
    }
  });

  loadFamilyOptions(familySelect).then((names) => { familyNames = names; }).catch(() => {});
  loadDistributions();
}

/* ---------------------------------------------------------------- */
/* Bons de donation                                                  */
/* ---------------------------------------------------------------- */
const voucherTable = document.getElementById("vouchers-table");

if (voucherTable) {
  const form = document.getElementById("voucher-form");
  const familySelect = form.querySelector("select");
  let vouchers = [];
  let familyNames = new Map();
  let voucherPage = 1;

  function renderVouchers() {
    const paged = slicePage(vouchers, voucherPage);
    voucherPage = paged.page;
    voucherTable.tBodies[0].replaceChildren(...paged.rows.map((voucher) => {
      const actions = document.createElement("td");
      actions.className = "voucher-actions";
      actions.append(
        voucher.status === "Utilisé"
          ? button("Voir", { view: reference("BON", voucher.id) })
          : button("Utiliser", { use: String(voucher.id) }),
        button("Imprimer", { print: reference("BON", voucher.id) })
      );
      return buildRow([
        { html: `<strong>${reference("BON", voucher.id)}</strong>` },
        { html: `<strong>${voucher.family || "—"}</strong><small>${voucher.familyName || ""}</small>` },
        { html: `<strong>${voucher.amount ?? 0} TND</strong>` },
        displayDate(voucher.expiryDate),
        statusBadge(voucher.status),
        actions
      ]);
    }));

    setText("voucher-total", vouchers.length);
    const cards = document.querySelectorAll(".stats-grid .stat-card strong");
    if (cards.length >= 4) {
      cards[1].textContent = String(vouchers.filter((voucher) => voucher.status === "Actif").length);
      cards[2].textContent = String(vouchers.filter((voucher) => voucher.status === "Utilisé").length);
      cards[3].textContent = `${vouchers.reduce((sum, voucher) => sum + Number(voucher.amount || 0), 0)} TND`;
    }

    const count = document.getElementById("voucher-count");
    if (count) {
      count.textContent = `Affichage de ${paged.rows.length ? paged.start + 1 : 0} à ${paged.start + paged.rows.length} sur ${vouchers.length} bons`;
    }
    renderPager(document.getElementById("voucher-pagination"), paged.page, paged.pageCount, (page) => {
      voucherPage = page;
      renderVouchers();
    });
  }

  async function loadVouchers() {
    try {
      vouchers = await request("/vouchers");
    } catch (error) {
      notify(`Chargement des bons impossible : ${error.message}`);
      vouchers = [];
    }
    renderVouchers();
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const fields = form.querySelectorAll("input, select, textarea");
    const family = fields[0].value;
    const payload = {
      family,
      familyName: familyNames.get(family) || "",
      amount: Number(fields[1].value) || 0,
      usage: fields[2].value,
      issueDate: fields[3].value,
      expiryDate: fields[4].value,
      partner: fields[5].value,
      notes: fields[6].value.trim(),
      status: "Actif"
    };
    try {
      await request("/vouchers", { method: "POST", body: JSON.stringify(payload) });
      form.reset();
      voucherPage = Number.MAX_SAFE_INTEGER; /* afficher le nouveau bon (dernière page) */
      await loadVouchers();
      notify("Bon créé.");
    } catch (error) {
      notify(`Enregistrement impossible : ${error.message}`);
    }
  });

  voucherTable.addEventListener("click", async (event) => {
    const useButton = event.target.closest("button[data-use]");
    if (!useButton) return;
    const voucher = vouchers.find((item) => item.id === Number(useButton.dataset.use));
    if (!voucher) return;
    try {
      await request(`/vouchers/${voucher.id}`, {
        method: "PUT",
        body: JSON.stringify({ ...voucher, status: "Utilisé" })
      });
      await loadVouchers();
      notify(`Le bon ${reference("BON", voucher.id)} a été marqué comme utilisé.`);
    } catch (error) {
      notify(`Mise à jour du bon impossible : ${error.message}`);
    }
  });

  loadFamilyOptions(familySelect).then((names) => { familyNames = names; }).catch(() => {});
  loadVouchers();
}

/* ---------------------------------------------------------------- */
/* Événements                                                        */
/* ---------------------------------------------------------------- */
const eventsTable = document.getElementById("events-table");

if (eventsTable) {
  const form = document.getElementById("event-form");
  const titleInput = document.getElementById("event-title");
  const startInput = document.getElementById("event-start");
  const endInput = document.getElementById("event-end");
  const briefInput = document.getElementById("event-brief");
  const fileInput = document.getElementById("event-image-file");
  const urlInput = document.getElementById("event-image-url");
  const preview = document.getElementById("event-image-preview");
  const previewImage = document.getElementById("event-image-preview-img");
  const formTitle = document.getElementById("event-form-title");
  const submitButton = form.querySelector("button[type='submit']");
  let events = [];
  let eventPage = 1;
  let editingImage = "";

  /* Date du jour au format aaaa-mm-jj. */
  function today() {
    return new Date().toISOString().slice(0, 10);
  }

  /* Un événement disparaît dès que sa date de fin est dépassée. */
  function isCurrent(event) {
    const end = event.endDate || event.startDate;
    return !end || end >= today();
  }

  function eventStatus(event) {
    return String(event.startDate || "").slice(0, 10) > today() ? "À venir" : "En cours";
  }

  function showPreview(source) {
    if (!preview || !previewImage) return;
    if (source) {
      previewImage.src = source;
      preview.hidden = false;
    } else {
      previewImage.removeAttribute("src");
      preview.hidden = true;
    }
  }

  /* Réinitialise le formulaire et quitte le mode modification. */
  function clearForm() {
    form.dataset.eventId = "";
    editingImage = "";
    titleInput.value = "";
    startInput.value = "";
    endInput.value = "";
    briefInput.value = "";
    form.elements.description.value = "";
    fileInput.value = "";
    urlInput.value = "";
    if (submitButton) submitButton.textContent = "Ajouter l'événement";
    if (formTitle) formTitle.textContent = "Ajouter un événement";
    showPreview("");
  }

  /* Charge un événement existant dans le formulaire pour le modifier. */
  function startEdit(target) {
    clearForm();
    form.dataset.eventId = String(target.id);
    titleInput.value = target.title || "";
    startInput.value = target.startDate || "";
    endInput.value = target.endDate || "";
    briefInput.value = target.briefDescription || "";
    form.elements.description.value = target.description || "";
    urlInput.value = /^https?:\/\//i.test(target.image || "") ? target.image : "";
    editingImage = target.image || "";
    if (submitButton) submitButton.textContent = "Mettre à jour l'événement";
    if (formTitle) formTitle.textContent = "Modifier l'événement";
    showPreview(editingImage);
    titleInput.focus();
  }

  function renderEvents() {
    const visible = events.filter(isCurrent);
    const paged = slicePage(visible, eventPage);
    eventPage = paged.page;
    eventsTable.tBodies[0].replaceChildren(...paged.rows.map((event) => {
      const cell = document.createElement("div");
      cell.className = "event-cell";
      if (event.image) {
        const image = document.createElement("img");
        image.className = "event-thumb";
        image.src = event.image;
        image.alt = event.title || "Événement";
        cell.appendChild(image);
      }
      const copy = document.createElement("div");
      copy.className = "event-copy";
      const title = document.createElement("strong");
      title.textContent = event.title || "—";
      copy.appendChild(title);
      if (event.description) {
        const note = document.createElement("small");
        note.textContent = event.description;
        copy.appendChild(note);
      }
      cell.appendChild(copy);

      const actions = document.createElement("td");
      actions.className = "actions";
      actions.append(
        button("Modifier", { eventEdit: String(event.id) }),
        button("Supprimer", { eventDelete: String(event.id) })
      );

      return buildRow([
        cell,
        displayDate(event.startDate),
        displayDate(event.endDate),
        statusBadge(eventStatus(event)),
        actions
      ]);
    }));

    setText("event-total", visible.length);
    const current = today();
    const week = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    const cards = document.querySelectorAll(".stats-grid .stat-card strong");
    if (cards.length >= 4) {
      cards[1].textContent = String(visible.filter((event) => eventStatus(event) === "En cours").length);
      cards[2].textContent = String(visible.filter((event) => eventStatus(event) === "À venir").length);
      cards[3].textContent = String(visible.filter((event) => {
        const start = String(event.startDate || "").slice(0, 10);
        return start >= current && start <= week;
      }).length);
    }

    const count = document.getElementById("event-count");
    if (count) {
      count.textContent = `Affichage de ${paged.rows.length ? paged.start + 1 : 0} à ${paged.start + paged.rows.length} sur ${visible.length} événements`;
    }
    renderPager(document.getElementById("event-pagination"), paged.page, paged.pageCount, (page) => {
      eventPage = page;
      renderEvents();
    });
  }

  async function loadEvents() {
    try {
      events = await request("/events");
    } catch (error) {
      notify(`Chargement des événements impossible : ${error.message}`);
      events = [];
    }
    renderEvents();
  }

  /* Enregistre l'événement : mise à jour si un identifiant est chargé, sinon création. */
  async function saveEvent(image) {
    const id = form.dataset.eventId;
    const payload = {
      title: titleInput.value.trim(),
      startDate: startInput.value,
      endDate: endInput.value,
      briefDescription: briefInput.value.trim(),
      description: form.elements.description.value.trim(),
      image: image || ""
    };
    try {
      if (id) {
        await request(`/events/${id}`, { method: "PUT", body: JSON.stringify(payload) });
      } else {
        await request("/events", { method: "POST", body: JSON.stringify(payload) });
      }
      clearForm();
      eventPage = 1;
      await loadEvents();
      notify(id ? "Événement mis à jour." : "Événement programmé.");
    } catch (error) {
      notify(`Enregistrement impossible : ${error.message}`);
    }
  }

  /* L'image téléversée depuis l'appareil est prioritaire sur le lien URL. */
  function pickFile() {
    return fileInput.files && fileInput.files[0] ? fileInput.files[0] : null;
  }

  fileInput.addEventListener("change", () => {
    const file = pickFile();
    if (!file) {
      showPreview(urlInput.value.trim() || editingImage);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => showPreview(String(reader.result));
    reader.readAsDataURL(file);
  });

  urlInput.addEventListener("input", () => {
    if (!pickFile()) showPreview(urlInput.value.trim() || editingImage);
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (endInput.value < startInput.value) {
      notify("La date de fin doit être postérieure à la date de début.");
      return;
    }
    const file = pickFile();
    if (!file) {
      saveEvent(urlInput.value.trim() || editingImage);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => saveEvent(String(reader.result));
    reader.onerror = () => saveEvent(urlInput.value.trim() || editingImage);
    reader.readAsDataURL(file);
  });

  form.addEventListener("reset", () => clearForm());

  eventsTable.addEventListener("click", async (event) => {
    const editButton = event.target.closest("button[data-event-edit]");
    if (editButton) {
      const target = events.find((item) => item.id === Number(editButton.dataset.eventEdit));
      if (target) startEdit(target);
      return;
    }
    const removeButton = event.target.closest("button[data-event-delete]");
    if (!removeButton) return;
    if (!window.confirm("Supprimer cet événement ?")) return;
    try {
      await request(`/events/${removeButton.dataset.eventDelete}`, { method: "DELETE" });
      await loadEvents();
      notify("Événement supprimé.");
    } catch (error) {
      notify(`Suppression impossible : ${error.message}`);
    }
  });

  loadEvents();
}

/* ---------------------------------------------------------------- */
/* Tableau de bord                                                   */
/* ---------------------------------------------------------------- */
const activityTable = document.querySelector(".activity-card tbody");

if (activityTable) {
  async function loadDashboard() {
    let donations = [];
    let distributions = [];
    let vouchers = [];
    let beneficiaries = [];
    try {
      [donations, distributions, vouchers, beneficiaries] = await Promise.all([
        request("/donations"),
        request("/family-distributions"),
        request("/vouchers"),
        request("/beneficiaries")
      ]);
    } catch (error) {
      notify(`Chargement du tableau de bord impossible : ${error.message}`);
    }

    const cards = document.querySelectorAll(".stats-grid .stat-card strong");
    if (cards.length >= 4) {
      cards[0].textContent = String(donations.length);
      cards[1].textContent = String(distributions.length);
      cards[2].textContent = String(vouchers.length);
      cards[3].textContent = String(new Set(beneficiaries.map((item) => item.reference).filter(Boolean)).size);
    }

    const events = [
      ...donations.map((item) => ({
        date: item.date,
        id: item.id,
        label: "Don reçu",
        ref: reference("DON", item.id),
        detail: `${item.donor} · ${item.amount ?? 0}${item.unit ? ` ${item.unit}` : ""}`
      })),
      ...distributions.map((item) => ({
        date: item.date,
        id: item.id,
        label: "Distribution enregistrée",
        ref: reference("DST", item.id),
        detail: `${item.family} · ${item.value ?? ""}${item.unit ? ` ${item.unit}` : ""}`
      })),
      ...vouchers.map((item) => ({
        date: item.issueDate,
        id: item.id,
        label: "Bon créé",
        ref: reference("BON", item.id),
        detail: `${item.family} · ${item.amount ?? 0} TND`
      }))
    ];
    events.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")) || b.id - a.id);

    activityTable.replaceChildren(...events.slice(0, 5).map((event) => buildRow([
      displayDate(event.date),
      { className: "activity-name", text: event.label },
      event.ref,
      event.detail
    ])));
  }

  loadDashboard();
}

/* ---------------------------------------------------------------- */
/* Mon profil                                                        */
/* ---------------------------------------------------------------- */
const staffProfile = document.getElementById("staff-profile");

if (staffProfile) {
  const SESSION_PREFIX = "solidarite-auth-session";

  /* Récupère la session personnel (ou administrateur) en cours. */
  function currentSession() {
    for (const key of [`${SESSION_PREFIX}:personnel`, `${SESSION_PREFIX}:admin`]) {
      for (const storage of [localStorage, sessionStorage]) {
        const serialized = storage.getItem(key);
        if (!serialized) continue;
        try {
          const session = JSON.parse(serialized);
          if (Number.isFinite(session.expiresAt) && session.expiresAt > Date.now()) return session;
        } catch {
          /* session illisible : ignorée */
        }
      }
    }
    return null;
  }

  const session = currentSession();
  const passwordForm = document.getElementById("staff-password-form");
  const passwordMessage = document.getElementById("staff-password-message");
  const unavailable = document.getElementById("staff-password-unavailable");

  function fillField(id, value) {
    const field = document.getElementById(id);
    if (field) field.value = value === undefined || value === null || value === "" ? "—" : String(value);
  }

  function showPasswordMessage(message, isError) {
    if (!passwordMessage) return;
    passwordMessage.textContent = message || "";
    passwordMessage.classList.toggle("error", Boolean(isError));
  }

  /* L'administrateur n'a pas de fiche : le formulaire de mot de passe est masqué. */
  function renderAdminProfile() {
    fillField("staff-name", session.name || "Administrateur");
    fillField("staff-email", session.email);
    fillField("staff-cin", "—");
    fillField("staff-role", "Administrateur");
    fillField("staff-phone", "—");
    fillField("staff-status", "Actif");
    if (passwordForm) passwordForm.hidden = true;
    if (unavailable) unavailable.hidden = false;
  }

  async function loadProfile() {
    if (!session) return;
    if (session.role === "admin") {
      renderAdminProfile();
      return;
    }
    try {
      const members = await request("/personnel");
      const member = members.find((item) => String(item.id) === String(session.id))
        || members.find((item) => String(item.email || "").toLowerCase() === String(session.email || "").toLowerCase());
      if (!member) {
        notify("Fiche du personnel introuvable.");
        return;
      }
      fillField("staff-name", member.name);
      fillField("staff-email", member.email);
      fillField("staff-cin", member.cin);
      fillField("staff-role", member.role);
      fillField("staff-phone", member.phone);
      fillField("staff-status", member.status);
    } catch (error) {
      notify(`Chargement du profil impossible : ${error.message}`);
    }
  }

  if (passwordForm) {
    passwordForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const current = document.getElementById("staff-current-password");
      const next = document.getElementById("staff-new-password");
      const confirm = document.getElementById("staff-confirm-password");

      showPasswordMessage("");
      if ((next.value || "").trim().length < 4) {
        showPasswordMessage("Le nouveau mot de passe doit contenir au moins 4 caractères.", true);
        return;
      }
      if (next.value !== confirm.value) {
        showPasswordMessage("Les deux mots de passe ne correspondent pas.", true);
        return;
      }
      try {
        await request(`/personnel/${session.id}/password`, {
          method: "PUT",
          body: JSON.stringify({ currentPassword: current.value, newPassword: next.value })
        });
        passwordForm.reset();
        showPasswordMessage("Mot de passe mis à jour.");
        notify("Mot de passe mis à jour.");
      } catch (error) {
        showPasswordMessage(error.message, true);
      }
    });
  }

  loadProfile();
}
