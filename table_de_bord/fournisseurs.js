const supplierRows = document.querySelector("#supplier-rows");
const supplierSearch = document.querySelector("#supplier-search");
const supplierStatus = document.querySelector("#supplier-status");
const supplierCategory = document.querySelector("#supplier-category");
const supplierForm = document.querySelector("#supplier-form");
const supplierDialog = document.querySelector("#supplier-dialog");
const supplierDetails = document.querySelector("#supplier-details");
const API = "/suppliers";

let suppliers = [];

async function loadSuppliers() {
  try {
    suppliers = await associationApi.request(API);
    associationApi.clearError();
    renderSuppliers();
  } catch (error) {
    associationApi.showError(`Chargement des fournisseurs impossible : ${error.message}`);
  }
}

function getFilteredSuppliers() {
  const query = supplierSearch.value.trim().toLocaleLowerCase("fr");
  return suppliers.filter((supplier) => {
    const matchesText = Object.values(supplier).some((value) => String(value).toLocaleLowerCase("fr").includes(query));
    const matchesStatus = supplierStatus.value === "Tous" || supplier.status === supplierStatus.value;
    const matchesCategory = supplierCategory.value === "Toutes" || supplier.category === supplierCategory.value;
    return matchesText && matchesStatus && matchesCategory;
  });
}

function renderSuppliers() {
  const results = getFilteredSuppliers();
  const visible = results.slice(0, 8);
  const rows = visible.map(createSupplierRow);
  if (!visible.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 8;
    cell.className = "supplier-empty-state";
    cell.textContent = "Aucun fournisseur ne correspond à votre recherche.";
    row.append(cell);
    rows.push(row);
  }
  supplierRows.replaceChildren(...rows);
  document.querySelector("#supplier-count").textContent = String(suppliers.length);
  document.querySelector("#supplier-active").textContent = String(suppliers.filter((item) => item.status === "Actif").length);
  document.querySelector("#supplier-pending").textContent = String(suppliers.filter((item) => item.status === "En attente").length);
  document.querySelector("#supplier-inactive").textContent = String(suppliers.filter((item) => item.status === "Désactivé").length);
}

function supplierIcon(action, supplier, label, icon) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "mini-icon";
  button.dataset.action = action;
  button.setAttribute("aria-label", `${label} ${supplier.name}`);
  button.title = `${label} ${supplier.name}`;
  button.innerHTML = icon;
  return button;
}

function createSupplierRow(supplier) {
  const row = document.createElement("tr");
  row.dataset.supplierId = supplier.id;
  const markCell = document.createElement("td");
  markCell.className = "supplier-mark-cell";
  const mark = document.createElement("span");
  mark.className = "supplier-mark";
  mark.textContent = supplier.name.slice(0, 1);
  markCell.append(mark);
  row.append(markCell);

  [supplier.name, supplier.category, supplier.taxId, supplier.phone, supplier.address].forEach((value) => {
    const cell = document.createElement("td");
    cell.textContent = value || "—";
    row.append(cell);
  });
  const statusCell = document.createElement("td");
  const status = document.createElement("span");
  status.className = supplier.status === "Actif" ? "status success" : supplier.status === "En attente" ? "status pending" : "status inactive";
  status.textContent = supplier.status;
  statusCell.append(status);
  row.append(statusCell);

  const actionsCell = document.createElement("td");
  const actions = document.createElement("div");
  actions.className = "supplier-actions";
  actions.append(
    supplierIcon("view", supplier, "Voir", '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.2-6 9.5-6 9.5 6 9.5 6-3.2 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.5"/></svg>'),
    supplierIcon("edit", supplier, "Modifier", '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 5 5 5M4 20l4.2-.8L19 8.4a2.1 2.1 0 0 0-3-3L5.2 16.2 4 20Z"/></svg>'),
    supplierIcon("more", supplier, "Plus d’actions", '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/></svg>')
  );
  const menu = document.createElement("div");
  menu.className = "supplier-more-menu";
  menu.hidden = true;
  const statusAction = document.createElement("button");
  statusAction.type = "button";
  statusAction.dataset.menuAction = "status";
  statusAction.textContent = supplier.status === "Actif" ? "Mettre en attente" : "Activer";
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

function openSupplierForm(supplier) {
  supplierForm.reset();
  supplierForm.dataset.supplierId = supplier ? String(supplier.id) : "";
  document.querySelector("#supplier-dialog-title").textContent = supplier ? "Modifier le fournisseur" : "Ajouter un fournisseur";
  if (supplier) {
    supplierForm.elements.name.value = supplier.name;
    supplierForm.elements.category.value = supplier.category;
    supplierForm.elements.taxId.value = supplier.taxId;
    supplierForm.elements.phone.value = supplier.phone;
    supplierForm.elements.address.value = supplier.address;
    supplierForm.elements.status.value = supplier.status;
  }
  supplierDialog.showModal();
}

function findSupplier(id) {
  return suppliers.find((supplier) => supplier.id === Number(id));
}

document.querySelector("#add-supplier").addEventListener("click", () => openSupplierForm());
document.querySelector("#close-supplier-dialog").addEventListener("click", () => supplierDialog.close());
document.querySelector("#cancel-supplier").addEventListener("click", () => supplierDialog.close());
document.querySelector("#close-supplier-details").addEventListener("click", () => supplierDetails.close());

supplierForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const values = new FormData(supplierForm);
  const oldId = Number(supplierForm.dataset.supplierId);
  const supplier = {
    name: values.get("name").trim(),
    category: values.get("category"),
    taxId: values.get("taxId").trim(),
    phone: values.get("phone").trim(),
    address: values.get("address").trim(),
    status: values.get("status")
  };
  try {
    if (oldId) {
      const saved = await associationApi.request(`${API}/${oldId}`, { method: "PUT", body: JSON.stringify(supplier) });
      suppliers = suppliers.map((item) => item.id === oldId ? saved : item);
    } else {
      suppliers.unshift(await associationApi.request(API, { method: "POST", body: JSON.stringify(supplier) }));
    }
    associationApi.clearError();
    renderSuppliers();
    supplierDialog.close();
  } catch (error) {
    associationApi.showError(`Enregistrement du fournisseur impossible : ${error.message}`);
  }
});

supplierRows.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const supplier = findSupplier(button.closest("tr").dataset.supplierId);
  if (button.dataset.action === "more") {
    const menu = button.parentElement.querySelector(".supplier-more-menu");
    document.querySelectorAll(".supplier-more-menu").forEach((item) => { item.hidden = true; });
    menu.hidden = !menu.hidden;
    return;
  }
  if (button.dataset.menuAction === "status") {
    const updated = { ...supplier, status: supplier.status === "Actif" ? "En attente" : "Actif" };
    try {
      const saved = await associationApi.request(`${API}/${supplier.id}`, { method: "PUT", body: JSON.stringify(updated) });
      suppliers = suppliers.map((item) => item.id === supplier.id ? saved : item);
      renderSuppliers();
    } catch (error) { associationApi.showError(`Mise à jour du fournisseur impossible : ${error.message}`); }
    return;
  }
  if (button.dataset.menuAction === "delete") {
    if (window.confirm(`Supprimer ${supplier.name} ?`)) {
      try {
        await associationApi.request(`${API}/${supplier.id}`, { method: "DELETE" });
        suppliers = suppliers.filter((item) => item.id !== supplier.id);
        renderSuppliers();
      } catch (error) { associationApi.showError(`Suppression du fournisseur impossible : ${error.message}`); }
    }
    return;
  }
  if (button.dataset.action === "edit") {
    openSupplierForm(supplier);
  } else if (button.dataset.action === "view") {
    const fields = [["Nom du magasin", supplier.name], ["Catégorie", supplier.category], ["Matricule fiscal", supplier.taxId], ["Téléphone", supplier.phone], ["Adresse", supplier.address], ["Statut", supplier.status]];
    const details = document.querySelector("#supplier-details-content");
    details.replaceChildren(...fields.flatMap(([label, value]) => {
      const term = document.createElement("dt");
      term.textContent = label;
      const description = document.createElement("dd");
      description.textContent = value || "—";
      return [term, description];
    }));
    supplierDetails.showModal();
  }
});

supplierSearch.addEventListener("input", renderSuppliers);
supplierStatus.addEventListener("change", renderSuppliers);
supplierCategory.addEventListener("change", renderSuppliers);
document.querySelector("#reset-supplier-filters").addEventListener("click", () => {
  supplierSearch.value = "";
  supplierStatus.value = "Tous";
  supplierCategory.value = "Toutes";
  renderSuppliers();
});
loadSuppliers();
