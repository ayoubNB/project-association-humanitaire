const beneficiaryRows = document.querySelector("#beneficiary-rows");
const beneficiarySearch = document.querySelector("#beneficiary-search");
const beneficiaryAid = document.querySelector("#beneficiary-aid");
const beneficiaryStatus = document.querySelector("#beneficiary-status");
const beneficiaryPager = document.querySelector("#beneficiary-pager");
const beneficiaryForm = document.querySelector("#beneficiary-form");
const dependentNames = document.querySelector("#dependent-names");
const beneficiaryDialog = document.querySelector("#beneficiary-dialog");
const beneficiaryDetails = document.querySelector("#beneficiary-details");
const beneficiaryRange = document.querySelector("#beneficiary-range");
const beneficiaryPageSize = 8;
const API = "/beneficiaries";

let beneficiaries = [];
let currentPage = 1;

async function loadBeneficiaries() {
  try {
    beneficiaries = await associationApi.request(API);
    associationApi.clearError();
  } catch (error) {
    associationApi.showError(`Chargement des bénéficiaires impossible : ${error.message}`);
    beneficiaries = [];
  }
  renderBeneficiaries();
}

function dateToInput(displayDate) {
  if (!displayDate || displayDate === "—") return "";
  const [day, month, year] = displayDate.split("/");
  return year ? `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}` : "";
}

function dateToDisplay(inputDate) {
  if (!inputDate) return "—";
  const [year, month, day] = inputDate.split("-");
  return `${day}/${month}/${year}`;
}

function filteredBeneficiaries() {
  const query = beneficiarySearch.value.trim().toLocaleLowerCase("fr");
  return beneficiaries.filter((beneficiary) => {
    const matchesText = Object.values(beneficiary).some((value) => String(value).toLocaleLowerCase("fr").includes(query));
    const matchesAid = beneficiaryAid.value === "Tous" || beneficiary.aidType === beneficiaryAid.value;
    const matchesStatus = beneficiaryStatus.value === "Tous" || beneficiary.status === beneficiaryStatus.value;
    return matchesText && matchesAid && matchesStatus;
  });
}

/* Nombre total de personnes partageant la même référence famille. */
function familySize(reference) {
  if (!reference) return 1;
  return beneficiaries.filter((item) => item.reference === reference).length;
}

function actionButton(action, beneficiary, icon, label) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "mini-icon";
  button.dataset.action = action;
  button.setAttribute("aria-label", `${label} ${beneficiary.name}`);
  button.title = `${label} ${beneficiary.name}`;
  button.innerHTML = icon;
  return button;
}

function createBeneficiaryRow(beneficiary) {
  const row = document.createElement("tr");
  row.dataset.beneficiaryId = beneficiary.id;
  const members = familySize(beneficiary.reference);
  [beneficiary.reference, beneficiary.name, beneficiary.phone, beneficiary.city, `${members} ${members === 1 ? "personne" : "personnes"}`, beneficiary.aidType, beneficiary.lastAid].forEach((value) => {
    const cell = document.createElement("td");
    cell.textContent = value;
    row.append(cell);
  });

  const statusCell = document.createElement("td");
  const badge = document.createElement("span");
  const statusClass = beneficiary.status === "Actif" ? "success" : beneficiary.status === "À valider" ? "pending" : "inactive";
  badge.className = `status ${statusClass}`;
  badge.textContent = beneficiary.status;
  statusCell.append(badge);
  row.append(statusCell);

  const actionsCell = document.createElement("td");
  const actions = document.createElement("div");
  actions.className = "beneficiary-actions";
  actions.append(
    actionButton("view", beneficiary, '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.2-6 9.5-6 9.5 6 9.5 6-3.2 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.5"/></svg>', "Voir"),
    actionButton("edit", beneficiary, '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 5 5 5M4 20l4.2-.8L19 8.4a2.1 2.1 0 0 0-3-3L5.2 16.2 4 20Z"/></svg>', "Modifier"),
    actionButton("more", beneficiary, '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/></svg>', "Plus d’actions")
  );

  const menu = document.createElement("div");
  menu.className = "beneficiary-menu";
  menu.hidden = true;
  const statusAction = document.createElement("button");
  statusAction.type = "button";
  statusAction.dataset.menuAction = "status";
  statusAction.textContent = beneficiary.status === "Actif" ? "Désactiver" : "Activer";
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

function renderBeneficiaries() {
  const results = filteredBeneficiaries();
  const pageCount = Math.max(1, Math.ceil(results.length / beneficiaryPageSize));
  currentPage = Math.min(currentPage, pageCount);
  const start = (currentPage - 1) * beneficiaryPageSize;
  const visible = results.slice(start, start + beneficiaryPageSize);
  const rows = visible.map(createBeneficiaryRow);

  if (!visible.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 9;
    cell.className = "beneficiary-empty";
    cell.textContent = "Aucun bénéficiaire ne correspond à votre recherche.";
    row.append(cell);
    rows.push(row);
  }
  beneficiaryRows.replaceChildren(...rows);
  document.querySelector("#beneficiary-count").textContent = String(visible.length);
  document.querySelector("#beneficiary-active").textContent = String(beneficiaries.filter((item) => item.status === "Actif").length);
  document.querySelector("#beneficiary-pending").textContent = String(beneficiaries.filter((item) => item.status === "À valider").length);
  document.querySelector("#beneficiary-inactive").textContent = String(beneficiaries.filter((item) => item.status === "Inactif").length);
  beneficiaryRange.textContent = visible.length
    ? `Affichage de ${start + 1} à ${start + visible.length} sur ${results.length} bénéficiaires`
    : "Aucun résultat";

  const previous = document.createElement("button");
  previous.type = "button";
  previous.dataset.page = String(currentPage - 1);
  previous.setAttribute("aria-label", "Page précédente");
  previous.disabled = currentPage === 1;
  previous.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 5-7 7 7 7"/></svg>';
  beneficiaryPager.replaceChildren(previous);
  for (let page = 1; page <= pageCount; page += 1) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.page = String(page);
    button.textContent = String(page);
    button.setAttribute("aria-label", `Page ${page}`);
    if (page === currentPage) {
      button.className = "pager-current";
      button.setAttribute("aria-current", "page");
    }
    beneficiaryPager.append(button);
  }
  const next = document.createElement("button");
  next.type = "button";
  next.dataset.page = String(currentPage + 1);
  next.setAttribute("aria-label", "Page suivante");
  next.disabled = currentPage === pageCount;
  next.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 5 7 7-7 7"/></svg>';
  beneficiaryPager.append(next);
}

function populateFamilyOptions(selectedReference) {
  const select = beneficiaryForm.elements.reference;
  const counts = new Map();
  beneficiaries.forEach((item) => {
    if (item.reference) counts.set(item.reference, (counts.get(item.reference) || 0) + 1);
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
  const match = beneficiaries.find((item) => item.reference === reference);
  return match ? match.name || "" : "";
}

/* Une référence existante impose le nom de la famille : champ verrouillé.
   « autofill » remplit le nom avec celui de la famille (choix explicite). */
function syncFamilyNameLock({ autofill = true } = {}) {
  const select = beneficiaryForm.elements.reference;
  const nameInput = beneficiaryForm.elements.name;
  const isExisting = Boolean(select.value) && select.value !== "__new__";
  nameInput.readOnly = isExisting;
  if (isExisting && autofill) nameInput.value = familyNameFor(select.value);
}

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
  dependentNames.replaceChildren(...fields);
  dependentNames.hidden = count === 0;
}

function openBeneficiaryForm(beneficiary) {
  beneficiaryForm.reset();
  beneficiaryForm.dataset.beneficiaryId = beneficiary ? String(beneficiary.id) : "";
  document.querySelector("#beneficiary-dialog-title").textContent = beneficiary ? "Modifier le bénéficiaire" : "Ajouter un bénéficiaire";
  populateFamilyOptions(beneficiary ? beneficiary.reference : "");
  renderDependentFields(0);
  if (beneficiary) {
    beneficiaryForm.elements.name.value = beneficiary.name;
    beneficiaryForm.elements.phone.value = beneficiary.phone;
    beneficiaryForm.elements.city.value = beneficiary.city;
    beneficiaryForm.elements.dependents.value = beneficiary.dependents;
    beneficiaryForm.elements.aidType.value = beneficiary.aidType;
    beneficiaryForm.elements.lastAid.value = dateToInput(beneficiary.lastAid);
    beneficiaryForm.elements.status.value = beneficiary.status;
  }
  syncFamilyNameLock({ autofill: false }); /* verrouille le nom si la référence existe déjà */
  beneficiaryDialog.showModal();
}

function findBeneficiary(id) {
  return beneficiaries.find((beneficiary) => beneficiary.id === Number(id));
}

function showBeneficiaryDetails(beneficiary) {
  const details = [
    ["Référence famille", beneficiary.reference],
    ["Nom complet", beneficiary.name],
    ["Téléphone", beneficiary.phone],
    ["Ville", beneficiary.city],
    ["Personnes à charge", String(familySize(beneficiary.reference))],
    ["Type d’aide", beneficiary.aidType],
    ["Dernière aide", beneficiary.lastAid],
    ["Statut", beneficiary.status],
    ["E-mail", beneficiary.email],
    ["Mot de passe", beneficiary.password]
  ];
  const list = document.querySelector("#beneficiary-details-content");
  list.replaceChildren(...details.flatMap(([label, value]) => {
    const term = document.createElement("dt");
    term.textContent = label;
    const description = document.createElement("dd");
    description.textContent = value;
    return [term, description];
  }));
  if (!beneficiaryDetails.open) beneficiaryDetails.showModal();
}

document.querySelector("#add-beneficiary").addEventListener("click", () => openBeneficiaryForm());
document.querySelector("#close-beneficiary-dialog").addEventListener("click", () => beneficiaryDialog.close());
document.querySelector("#cancel-beneficiary").addEventListener("click", () => beneficiaryDialog.close());
document.querySelector("#close-beneficiary-details").addEventListener("click", () => beneficiaryDetails.close());

beneficiaryForm.elements.reference.addEventListener("change", () => syncFamilyNameLock());

beneficiaryForm.elements.dependents.addEventListener("input", () => {
  if (beneficiaryForm.dataset.beneficiaryId) return;
  const typed = Number(beneficiaryForm.elements.dependents.value) || 0;
  const count = Math.max(0, Math.min(20, typed));
  const names = [...dependentNames.querySelectorAll("input")].map((input) => input.value);
  renderDependentFields(count, names);
});

beneficiaryForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const values = new FormData(beneficiaryForm);
  const oldId = Number(beneficiaryForm.dataset.beneficiaryId);
  const chosenReference = values.get("reference");
  const beneficiary = {
    reference: chosenReference === "__new__" ? "" : chosenReference,
    name: values.get("name").trim(),
    phone: values.get("phone").trim(),
    city: values.get("city").trim(),
    dependents: Number(values.get("dependents")),
    aidType: values.get("aidType"),
    lastAid: dateToDisplay(values.get("lastAid")),
    status: values.get("status")
  };
  let createdHead = null;
  try {
    if (oldId) {
      const saved = await associationApi.request(`${API}/${oldId}`, { method: "PUT", body: JSON.stringify(beneficiary) });
      beneficiaries = beneficiaries.map((item) => item.id === oldId ? saved : item);
    } else {
      const created = [await associationApi.request(API, { method: "POST", body: JSON.stringify(beneficiary) })];
      createdHead = created[0];
      const reference = created[0].reference;
      for (let index = 1; index <= beneficiary.dependents; index += 1) {
        const name = String(values.get(`dependent${index}`) || "").trim();
        if (!name) continue;
        const member = {
          reference,
          name,
          phone: beneficiary.phone,
          city: beneficiary.city,
          dependents: 0,
          aidType: beneficiary.aidType,
          lastAid: beneficiary.lastAid,
          status: beneficiary.status
        };
        created.push(await associationApi.request(API, { method: "POST", body: JSON.stringify(member) }));
      }
      beneficiaries = [...created, ...beneficiaries];
    }
    associationApi.clearError();
    currentPage = 1;
    renderBeneficiaries();
    beneficiaryDialog.close();
    /* Affiche les identifiants générés pour le nouveau bénéficiaire. */
    if (createdHead) showBeneficiaryDetails(createdHead);
  } catch (error) {
    associationApi.showError(`Enregistrement du bénéficiaire impossible : ${error.message}`);
  }
});

beneficiaryRows.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const beneficiary = findBeneficiary(button.closest("tr").dataset.beneficiaryId);
  if (button.dataset.action === "more") {
    const menu = button.parentElement.querySelector(".beneficiary-menu");
    document.querySelectorAll(".beneficiary-menu").forEach((item) => { item.hidden = true; });
    menu.hidden = !menu.hidden;
    return;
  }
  if (button.dataset.menuAction === "status") {
    const updated = { ...beneficiary, status: beneficiary.status === "Actif" ? "Inactif" : "Actif" };
    try {
      const saved = await associationApi.request(`${API}/${beneficiary.id}`, { method: "PUT", body: JSON.stringify(updated) });
      beneficiaries = beneficiaries.map((item) => item.id === beneficiary.id ? saved : item);
      renderBeneficiaries();
    } catch (error) {
      associationApi.showError(`Mise à jour du bénéficiaire impossible : ${error.message}`);
    }
    return;
  }
  if (button.dataset.menuAction === "delete") {
    if (window.confirm(`Supprimer ${beneficiary.name} (${beneficiary.reference}) ?`)) {
      try {
        await associationApi.request(`${API}/${beneficiary.id}`, { method: "DELETE" });
        beneficiaries = beneficiaries.filter((item) => item.id !== beneficiary.id);
        renderBeneficiaries();
      } catch (error) {
        associationApi.showError(`Suppression du bénéficiaire impossible : ${error.message}`);
      }
    }
    return;
  }
  if (button.dataset.action === "edit") {
    openBeneficiaryForm(beneficiary);
    return;
  }
  showBeneficiaryDetails(beneficiary);
});

beneficiaryPager.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-page]");
  if (!button || button.disabled) return;
  currentPage = Number(button.dataset.page);
  renderBeneficiaries();
});

beneficiarySearch.addEventListener("input", () => { currentPage = 1; renderBeneficiaries(); });
beneficiaryAid.addEventListener("change", () => { currentPage = 1; renderBeneficiaries(); });
beneficiaryStatus.addEventListener("change", () => { currentPage = 1; renderBeneficiaries(); });
document.querySelector("#reset-beneficiary-filters").addEventListener("click", () => {
  beneficiarySearch.value = "";
  beneficiaryAid.value = "Tous";
  beneficiaryStatus.value = "Tous";
  currentPage = 1;
  renderBeneficiaries();
});

loadBeneficiaries();