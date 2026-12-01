const tableBody = document.querySelector(".data-table tbody");
const searchInput = document.querySelector("#donation-search");
const typeFilter = document.querySelector("#type-filter");
const statusFilter = document.querySelector("#status-filter");
const rangeLabel = document.querySelector("#donation-range");
const pager = document.querySelector("#donation-pager");
const donationDialog = document.querySelector("#donation-dialog");
const donationForm = document.querySelector("#donation-form");
const dialogTitle = document.querySelector("#donation-dialog-title");
const donationAmountLabel = document.querySelector("#donation-amount-label");
const unitField = document.querySelector("#unit-field");
const descriptionField = document.querySelector("#description-field");
const pageSize = 5;
const API = "/donations";

/* Champs à adapter selon le type de don choisi. */
const DONATION_TYPE_FIELDS = {
  Financier: { amountLabel: "Montant (TND)", placeholder: "Saisir un montant", min: "0.01", step: "0.01", units: ["TND"], unitRequired: false },
  Alimentaire: { amountLabel: "Quantité", placeholder: "Nombre de colis", min: "1", step: "1", units: ["colis", "kg", "cartons"], unitRequired: true },
  Vêtements: { amountLabel: "Quantité", placeholder: "Nombre de pièces", min: "1", step: "1", units: ["pièces", "sacs"], unitRequired: true },
  Équipement: { amountLabel: "Quantité", placeholder: "Nombre d'unités", min: "1", step: "1", units: ["pièces", "lots"], unitRequired: true },
  Médicaments: { amountLabel: "Quantité", placeholder: "Nombre de boîtes", min: "1", step: "1", units: ["boîtes", "pochettes"], unitRequired: true }
};

let donations = [];
let donors = [];
let currentPage = 1;

async function loadDonations() {
  try {
    donations = await associationApi.request(API);
    associationApi.clearError();
  } catch (error) {
    associationApi.showError(`Chargement des dons impossible : ${error.message}`);
    donations = [];
  }
  renderDonations();
}

async function loadDonationStats() {
  try {
    const [stats, treasury] = await Promise.all([
      associationApi.request(`${API}/stats`),
      associationApi.request("/treasury")
    ]);
    document.querySelector("#stat-donations-received").textContent = String(stats.total);
    document.querySelector("#stat-donations-validated").textContent = String(stats.validated);
    document.querySelector("#stat-donations-pending").textContent = String(stats.pending);
    document.querySelector("#stat-donations-amount").textContent = `${formatAmountShort(treasury.balance)} TND`;
  } catch (error) {
    associationApi.showError(`Chargement des statistiques de dons impossible : ${error.message}`);
  }
}

function dateToInput(displayDate) {
  if (!displayDate) return "";
  if (String(displayDate).includes("-")) return String(displayDate).slice(0, 10);
  const [day, month, year] = String(displayDate).split("/");
  return `${year}-${month}-${day}`;
}

function dateToDisplay(inputDate) {
  if (!inputDate) return "—";
  if (String(inputDate).includes("/")) return inputDate;
  const [year, month, day] = String(inputDate).split("-");
  return `${day}/${month}/${year}`;
}

function formatAmount(value, unit = "TND") {
  return `${Number(value).toLocaleString("fr-FR").replace(/[\u00a0\u202f]/g, " ")} ${unit}`;
}

function formatAmountShort(value) {
  const amount = Number(value);
  return amount >= 1000 ? `${(amount / 1000).toFixed(1)}K` : String(amount);
}

function currentFilteredDonations() {
  const query = searchInput.value.trim().toLocaleLowerCase("fr");
  return donations.filter((donation) => {
    const matchesSearch = Object.values(donation).some((value) =>
      String(value).toLocaleLowerCase("fr").includes(query)
    );
    const matchesType = typeFilter.value === "Tous" || donation.type === typeFilter.value;
    const matchesStatus = statusFilter.value === "Tous" || donation.status === statusFilter.value;
    return matchesSearch && matchesType && matchesStatus;
  });
}

function createActionButton(action, label, icon, isDanger = false) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = isDanger ? "mini-icon danger" : "mini-icon";
  button.dataset.action = action;
  button.setAttribute("aria-label", `${action === "edit" ? "Modifier" : "Supprimer"} le don de ${label}`);
  button.textContent = icon;
  return button;
}

function renderDonations() {
  const filteredDonations = currentFilteredDonations();
  const pageCount = Math.max(1, Math.ceil(filteredDonations.length / pageSize));
  currentPage = Math.min(currentPage, pageCount);
  const firstIndex = (currentPage - 1) * pageSize;
  const visibleDonations = filteredDonations.slice(firstIndex, firstIndex + pageSize);

  const rows = visibleDonations.map((donation) => {
    const row = document.createElement("tr");
    [donation.donor, donation.type, donation.mode, dateToDisplay(donation.date), formatAmount(donation.amount, donation.unit || "TND")].forEach((value) => {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.append(cell);
    });

    const statusCell = document.createElement("td");
    const statusBadge = document.createElement("span");
    statusBadge.className = donation.status === "Reçu" ? "status success" : "status pending";
    statusBadge.textContent = donation.status;
    statusCell.append(statusBadge);
    row.append(statusCell);

    const actionCell = document.createElement("td");
    actionCell.className = "action-cell";
    actionCell.append(
      createActionButton("edit", donation.donor, "✎"),
      createActionButton("delete", donation.donor, "🗑", true)
    );
    row.append(actionCell);
    row.dataset.donationId = donation.id;
    return row;
  });

  if (visibleDonations.length === 0) {
    const emptyRow = document.createElement("tr");
    const emptyCell = document.createElement("td");
    emptyCell.colSpan = 7;
    emptyCell.className = "empty-state";
    emptyCell.textContent = "Aucun don ne correspond à votre recherche.";
    emptyRow.append(emptyCell);
    rows.push(emptyRow);
  }
  tableBody.replaceChildren(...rows);

  if (filteredDonations.length === 0) {
    rangeLabel.textContent = "Aucun résultat";
  } else {
    rangeLabel.textContent = `Affiche de ${firstIndex + 1} à ${firstIndex + visibleDonations.length} sur ${filteredDonations.length} dons`;
  }

  const previous = document.createElement("button");
  previous.type = "button";
  previous.textContent = "‹";
  previous.setAttribute("aria-label", "Page précédente");
  previous.dataset.page = String(currentPage - 1);
  previous.disabled = currentPage === 1;
  pager.replaceChildren(previous);

  for (let page = 1; page <= pageCount; page += 1) {
    const pageButton = document.createElement("button");
    pageButton.type = "button";
    pageButton.textContent = String(page);
    pageButton.dataset.page = String(page);
    pageButton.setAttribute("aria-label", `Page ${page}`);
    if (page === currentPage) {
      pageButton.className = "pager-current";
      pageButton.setAttribute("aria-current", "page");
    }
    pager.append(pageButton);
  }

  const next = document.createElement("button");
  next.type = "button";
  next.textContent = "›";
  next.setAttribute("aria-label", "Page suivante");
  next.dataset.page = String(currentPage + 1);
  next.disabled = currentPage === pageCount;
  pager.append(next);
}

async function loadDonors() {
  try {
    donors = await associationApi.request("/donors");
    associationApi.clearError();
  } catch (error) {
    associationApi.showError(`Chargement des donateurs impossible : ${error.message}`);
    donors = [];
  }
}

/* Liste des donateurs : un donateur enregistré ou un don anonyme. */
function populateDonorOptions(selectedName) {
  const select = donationForm.elements.donor;
  const names = [...new Set(donors.map((donor) => donor.name).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "fr"));
  const options = [new Option("Choisir un donateur", "")];
  options.push(new Option("Donateur anonyme", "Anonyme"));
  names.forEach((name) => options.push(new Option(name, name)));
  /* Conserve le donateur d'un don existant même s'il n'est plus dans le registre. */
  if (selectedName && selectedName !== "Anonyme" && !names.includes(selectedName)) {
    options.push(new Option(selectedName, selectedName));
  }
  select.replaceChildren(...options);
  select.value = selectedName || "";
}

/* Adapte le libellé et l'unité du champ montant selon le type de don choisi. */
function syncDonationFields(selectedUnit) {
  const config = DONATION_TYPE_FIELDS[donationForm.elements.type.value];
  if (!config) return;
  const amountInput = donationForm.elements.amount;
  const unitSelect = donationForm.elements.unit;
  donationAmountLabel.textContent = config.amountLabel;
  amountInput.placeholder = config.placeholder;
  amountInput.min = config.min;
  amountInput.step = config.step;
  const implicitUnit = config.units.length === 1; /* Financier : unité imposée (TND) */
  unitField.hidden = implicitUnit;
  unitSelect.required = config.unitRequired;
  /* Description utile uniquement pour les dons non monétaires. */
  descriptionField.hidden = donationForm.elements.type.value === "Financier";
  const units = [...config.units];
  /* Conserve l'unité d'un don existant même si elle n'est pas proposée par défaut. */
  if (selectedUnit && !units.includes(selectedUnit)) units.push(selectedUnit);
  unitSelect.replaceChildren(...units.map((unit) => new Option(unit, unit)));
  unitSelect.value = selectedUnit || config.units[0];
}

function openDonationDialog(donation) {
  donationForm.reset();
  donationForm.elements.date.value = new Date().toISOString().slice(0, 10);
  donationForm.dataset.donationId = donation ? String(donation.id) : "";
  dialogTitle.textContent = donation ? "Modifier le don" : "Ajouter un don";
  populateDonorOptions(donation ? donation.donor : "");

  if (donation) {
    donationForm.elements.donor.value = donation.donor;
    donationForm.elements.type.value = donation.type;
    donationForm.elements.mode.value = donation.mode;
    donationForm.elements.date.value = dateToInput(donation.date);
    donationForm.elements.amount.value = String(donation.amount);
    donationForm.elements.notes.value = donation.notes || "";
    donationForm.elements.status.value = donation.status;
  }
  syncDonationFields(donation ? donation.unit : "");
  donationDialog.showModal();
  donationForm.elements.donor.focus();
}

document.querySelector("#add-donation").addEventListener("click", () => openDonationDialog());
document.querySelector("#close-donation-dialog").addEventListener("click", () => donationDialog.close());
document.querySelector("#cancel-donation").addEventListener("click", () => donationDialog.close());

donationForm.elements.type.addEventListener("change", () => syncDonationFields());

donationForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const formData = new FormData(donationForm);
  const donationId = Number(donationForm.dataset.donationId);
  const donation = {
    donor: formData.get("donor").trim(),
    type: formData.get("type"),
    mode: formData.get("mode"),
    date: formData.get("date"),
    amount: Number(formData.get("amount")),
    unit: formData.get("unit") || "TND",
    notes: String(formData.get("notes") || "").trim(),
    status: formData.get("status")
  };

  try {
    if (donationId) {
      const saved = await associationApi.request(`${API}/${donationId}`, { method: "PUT", body: JSON.stringify(donation) });
      donations = donations.map((current) => current.id === donationId ? saved : current);
    } else {
      donations.unshift(await associationApi.request(API, { method: "POST", body: JSON.stringify(donation) }));
    }
    associationApi.clearError();
    currentPage = 1;
    renderDonations();
    loadDonationStats();
    donationDialog.close();
  } catch (error) {
    associationApi.showError(`Enregistrement du don impossible : ${error.message}`);
  }
});

tableBody.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const row = button.closest("tr");
  const donation = donations.find((item) => item.id === Number(row.dataset.donationId));
  if (!donation) return;

  if (button.dataset.action === "edit") {
    openDonationDialog(donation);
    return;
  }

  if (window.confirm(`Supprimer le don de ${donation.donor} ?`)) {
    try {
      await associationApi.request(`${API}/${donation.id}`, { method: "DELETE" });
      donations = donations.filter((item) => item.id !== donation.id);
      renderDonations();
      loadDonationStats();
    } catch (error) {
      associationApi.showError(`Suppression du don impossible : ${error.message}`);
    }
  }
});

pager.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-page]");
  if (!button || button.disabled) return;
  currentPage = Number(button.dataset.page);
  renderDonations();
});

searchInput.addEventListener("input", () => {
  currentPage = 1;
  renderDonations();
});
typeFilter.addEventListener("change", () => {
  currentPage = 1;
  renderDonations();
});
statusFilter.addEventListener("change", () => {
  currentPage = 1;
  renderDonations();
});

document.querySelector("#reset-filters").addEventListener("click", () => {
  searchInput.value = "";
  typeFilter.value = "Tous";
  statusFilter.value = "Tous";
  currentPage = 1;
  renderDonations();
});

document.querySelector("#export-donations").addEventListener("click", () => {
  const headers = ["Donateur", "Type", "Mode", "Date", "Montant", "Statut"];
  const rows = currentFilteredDonations().map((donation) => [
    donation.donor, donation.type, donation.mode, dateToDisplay(donation.date), formatAmount(donation.amount, donation.unit || "TND"), donation.status
  ]);
  const csv = [headers, ...rows]
    .map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(";"))
    .join("\r\n");
  const file = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = "historique-des-dons.csv";
  link.click();
  URL.revokeObjectURL(url);
});

loadDonations();
loadDonationStats();
loadDonors();
