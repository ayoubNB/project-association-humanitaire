const donorBody = document.querySelector("#donor-rows");
const donorSearch = document.querySelector("#donor-search");
const donorType = document.querySelector("#donor-type");
const donorStatus = document.querySelector("#donor-status");
const donorPager = document.querySelector("#donor-pager");
const donorRange = document.querySelector("#donor-range");
const donorForm = document.querySelector("#donor-form");
const donorDialog = document.querySelector("#donor-dialog");
const donorDetails = document.querySelector("#donor-details");
const donorPhone = donorForm.elements.phone;
const donorPageSize = 5;
const API = "/donors";

let donors = [];
let currentPage = 1;

async function loadDonors() {
  try {
    donors = await associationApi.request(API);
    associationApi.clearError();
    renderDonors();
  } catch (error) {
    associationApi.showError(`Chargement des donateurs impossible : ${error.message}`);
  }
}

function formatTotal(total) {
  return `${Number(total).toLocaleString("fr-FR").replace(/[\u00a0\u202f]/g, " ")} TND`;
}

function dateToInput(displayDate) {
  const [day, month, year] = displayDate.split("/");
  return year ? `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}` : "";
}

function dateToDisplay(inputDate) {
  const [year, month, day] = inputDate.split("-");
  return `${day}/${month}/${year}`;
}

function validateDonorPhone() {
  const digitCount = donorPhone.value.replace(/\D/g, "").length;
  donorPhone.setCustomValidity(donorPhone.value.trim() && digitCount < 8 ? "Entrez au moins 8 chiffres." : "");
}

function filteredDonors() {
  const query = donorSearch.value.trim().toLocaleLowerCase("fr");
  return donors.filter((donor) => {
    const matchesText = [donor.name, donor.phone, donor.email, donor.type, donor.total, donor.lastDonation, donor.status]
      .some((value) => String(value).toLocaleLowerCase("fr").includes(query));
    return matchesText && (donorType.value === "Tous" || donor.type === donorType.value)
      && (donorStatus.value === "Tous" || donor.status === donorStatus.value);
  });
}

function iconButton(action, donor, label) {
  const icons = {
    view: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.2-6 9.5-6 9.5 6 9.5 6-3.2 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.5"/></svg>',
    edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 5 5 5M4 20l4.2-.8L19 8.4a2.1 2.1 0 0 0-3-3L5.2 16.2 4 20Z"/></svg>',
    more: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/></svg>'
  };
  const button = document.createElement("button");
  button.type = "button";
  button.className = "mini-icon";
  button.dataset.action = action;
  button.setAttribute("aria-label", `${label} ${donor.name}`);
  button.title = `${label} ${donor.name}`;
  button.innerHTML = icons[action];
  return button;
}

function createDonorRow(donor) {
  const row = document.createElement("tr");
  row.dataset.donorId = donor.id;
  [donor.name, donor.phone, donor.email, donor.type, formatTotal(donor.total), donor.lastDonation].forEach((value, index) => {
    const cell = document.createElement("td");
    cell.textContent = value;
    if (index === 0) cell.className = "donor-name";
    row.append(cell);
  });
  const statusCell = document.createElement("td");
  const badge = document.createElement("span");
  badge.className = `donor-status ${donor.status === "Actif" ? "active" : "inactive"}`;
  badge.textContent = donor.status;
  statusCell.append(badge);
  row.append(statusCell);
  const actionsCell = document.createElement("td");
  const actions = document.createElement("div");
  actions.className = "donor-actions";
  actions.append(iconButton("view", donor, "Voir"), iconButton("edit", donor, "Modifier"), iconButton("more", donor, "Plus d'actions"));
  const menu = document.createElement("div");
  menu.className = "donor-more-menu";
  menu.hidden = true;
  const statusAction = document.createElement("button");
  statusAction.type = "button";
  statusAction.dataset.menuAction = "status";
  statusAction.textContent = donor.status === "Actif" ? "Désactiver" : "Activer";
  const deleteAction = document.createElement("button");
  deleteAction.type = "button";
  deleteAction.dataset.menuAction = "delete";
  deleteAction.textContent = "Supprimer";
  menu.append(statusAction, deleteAction);
  actions.append(menu);
  actionsCell.append(actions);
  row.append(actionsCell);
  return row;
}

function renderDonors() {
  const results = filteredDonors();
  const pageCount = Math.max(1, Math.ceil(results.length / donorPageSize));
  currentPage = Math.min(currentPage, pageCount);
  const start = (currentPage - 1) * donorPageSize;
  const visible = results.slice(start, start + donorPageSize);
  const rows = visible.map(createDonorRow);
  if (!visible.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 8;
    cell.className = "donor-empty-state";
    cell.textContent = "Aucun donateur ne correspond à votre recherche.";
    row.append(cell);
    rows.push(row);
  }
  donorBody.replaceChildren(...rows);
  document.querySelector("#donor-count").textContent = String(visible.length);
  document.querySelector("#active-count").textContent = String(visible.filter((item) => item.status === "Actif").length);
  document.querySelector("#individual-count").textContent = String(visible.filter((item) => item.type === "Particulier").length);
  document.querySelector("#company-count").textContent = String(visible.filter((item) => item.type === "Entreprise").length);
  donorRange.textContent = visible.length ? `Affichage de ${start + 1} à ${start + visible.length} sur ${results.length} donateurs` : "Aucun résultat";
  const previous = document.createElement("button");
  previous.type = "button";
  previous.dataset.page = String(currentPage - 1);
  previous.textContent = "‹";
  previous.setAttribute("aria-label", "Page précédente");
  previous.disabled = currentPage === 1;
  donorPager.replaceChildren(previous);
  const first = Math.max(1, Math.min(currentPage - 2, pageCount - 4));
  for (let page = first; page <= Math.min(pageCount, first + 4); page += 1) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.page = String(page);
    button.textContent = String(page);
    button.setAttribute("aria-label", `Page ${page}`);
    if (page === currentPage) { button.className = "pager-current"; button.setAttribute("aria-current", "page"); }
    donorPager.append(button);
  }
  const next = document.createElement("button");
  next.type = "button";
  next.dataset.page = String(currentPage + 1);
  next.textContent = "›";
  next.setAttribute("aria-label", "Page suivante");
  next.disabled = currentPage === pageCount;
  donorPager.append(next);
}

function openDonorForm(donor) {
  donorForm.reset();
  donorForm.dataset.donorId = donor ? String(donor.id) : "";
  document.querySelector("#donor-dialog-title").textContent = donor ? "Modifier le donateur" : "Ajouter un donateur";
  donorForm.elements.lastDonation.value = donor ? dateToInput(donor.lastDonation) : new Date().toISOString().slice(0, 10);
  if (donor) {
    donorForm.elements.name.value = donor.name;
    donorForm.elements.phone.value = donor.phone;
    donorForm.elements.email.value = donor.email;
    donorForm.elements.type.value = donor.type;
    donorForm.elements.status.value = donor.status;
    donorForm.elements.total.value = donor.total;
  }
  donorDialog.showModal();
}

function findDonor(id) { return donors.find((donor) => donor.id === Number(id)); }

document.querySelector("#add-donor").addEventListener("click", () => openDonorForm());
document.querySelector("#close-donor-dialog").addEventListener("click", () => donorDialog.close());
document.querySelector("#cancel-donor").addEventListener("click", () => donorDialog.close());
document.querySelector("#close-donor-details").addEventListener("click", () => donorDetails.close());

donorForm.addEventListener("submit", async (event) => {
  validateDonorPhone();
  if (!donorPhone.checkValidity()) { event.preventDefault(); donorPhone.reportValidity(); return; }
  event.preventDefault();
  const values = new FormData(donorForm);
  const oldId = Number(donorForm.dataset.donorId);
  const donor = {
    name: values.get("name").trim(),
    phone: values.get("phone").trim(),
    email: values.get("email").trim(),
    type: values.get("type"),
    status: values.get("status"),
    total: Number(values.get("total")),
    lastDonation: dateToDisplay(values.get("lastDonation"))
  };
  if (oldId) {
    const saved = await associationApi.request(`${API}/${oldId}`, { method: "PUT", body: JSON.stringify(donor) });
    donors = donors.map((item) => item.id === oldId ? saved : item);
  } else {
    const created = await associationApi.request(API, { method: "POST", body: JSON.stringify(donor) });
    donors.unshift(created);
  }
  associationApi.clearError();
  currentPage = 1;
  renderDonors();
  donorDialog.close();
});

donorPhone.addEventListener("input", validateDonorPhone);

donorBody.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const donor = findDonor(button.closest("tr").dataset.donorId);
  if (button.dataset.menuAction === "status") {
    donor.status = donor.status === "Actif" ? "Inactif" : "Actif";
    const saved = await associationApi.request(`${API}/${donor.id}`, { method: "PUT", body: JSON.stringify(donor) });
    donors = donors.map((item) => item.id === saved.id ? saved : item);
    renderDonors(); return;
  }
  if (button.dataset.menuAction === "delete") {
    if (window.confirm(`Supprimer ${donor.name} ?`)) {
      await associationApi.request(`${API}/${donor.id}`, { method: "DELETE" });
      donors = donors.filter((item) => item.id !== donor.id);
      renderDonors();
    }
    return;
  }
  if (button.dataset.action === "more") {
    const menu = button.parentElement.querySelector(".donor-more-menu");
    document.querySelectorAll(".donor-more-menu").forEach((item) => { item.hidden = true; });
    menu.hidden = !menu.hidden; return;
  }
  if (button.dataset.action === "view") {
    const details = [["Nom complet", donor.name], ["Téléphone", donor.phone], ["Email", donor.email], ["Type", donor.type], ["Total des dons", formatTotal(donor.total)], ["Dernier don", donor.lastDonation], ["Statut", donor.status]];
    const list = document.querySelector("#donor-details-content");
    list.replaceChildren(...details.flatMap(([label, value]) => {
      const term = document.createElement("dt"); term.textContent = label;
      const description = document.createElement("dd"); description.textContent = value;
      return [term, description];
    }));
    donorDetails.showModal();
  } else if (button.dataset.action === "edit") {
    openDonorForm(donor);
  }
});

donorPager.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-page]");
  if (!button || button.disabled) return;
  currentPage = Number(button.dataset.page);
  renderDonors();
});
donorSearch.addEventListener("input", () => { currentPage = 1; renderDonors(); });
donorType.addEventListener("change", () => { currentPage = 1; renderDonors(); });
donorStatus.addEventListener("change", () => { currentPage = 1; renderDonors(); });
document.querySelector("#reset-donor-filters").addEventListener("click", () => {
  donorSearch.value = ""; donorType.value = "Tous"; donorStatus.value = "Tous"; currentPage = 1; renderDonors();
});

loadDonors();