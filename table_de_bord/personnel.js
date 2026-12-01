const staffRows = document.querySelector("#staff-rows");
const staffSearch = document.querySelector("#staff-search");
const staffFunction = document.querySelector("#staff-function");
const staffStatus = document.querySelector("#staff-status");
const staffForm = document.querySelector("#staff-form");
const staffDialog = document.querySelector("#staff-dialog");
const staffDetails = document.querySelector("#staff-details");
const staffPageSize = 5;
const API = "/personnel";

let staff = [];
let currentPage = 1;

async function loadStaff() {
  try {
    staff = await associationApi.request(API);
    associationApi.clearError();
  } catch (error) {
    associationApi.showError(`Chargement du personnel impossible : ${error.message}`);
    staff = [];
  }
  renderStaff();
}

function filteredStaff() {
  const query = staffSearch.value.trim().toLocaleLowerCase("fr");
  return staff.filter((member) => {
    const matchesQuery = [member.name, member.email, member.cin, member.phone].some((value) => String(value).toLocaleLowerCase("fr").includes(query));
    const matchesFunction = staffFunction.value === "Toutes" || member.role === staffFunction.value;
    const matchesStatus = staffStatus.value === "Tous" || member.status === staffStatus.value;
    return matchesQuery && matchesFunction && matchesStatus;
  });
}

function initials(name) {
  return name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

function createStaffRow(member, index) {
  const row = document.createElement("tr");
  row.dataset.staffId = member.id;
  const memberCell = document.createElement("td");
  const memberWrap = document.createElement("div");
  memberWrap.className = "staff-member-cell";
  const avatar = document.createElement("span");
  avatar.className = `staff-avatar ${["", "blue", "gold", "violet", "red"][index % 5]}`;
  avatar.textContent = initials(member.name);
  const info = document.createElement("span");
  info.className = "staff-member-info";
  const name = document.createElement("strong");
  name.textContent = member.name;
  const email = document.createElement("span");
  email.textContent = member.email;
  info.append(name, email);
  memberWrap.append(avatar, info);
  memberCell.append(memberWrap);
  row.append(memberCell);

  [member.cin, member.role, member.phone].forEach((value) => {
    const cell = document.createElement("td");
    cell.textContent = value;
    row.append(cell);
  });

  const statusCell = document.createElement("td");
  const badge = document.createElement("span");
  badge.className = member.status === "Actif" ? "status success" : "status inactive";
  badge.textContent = member.status;
  statusCell.append(badge);
  row.append(statusCell);

  const actionsCell = document.createElement("td");
  const actions = document.createElement("div");
  actions.className = "staff-row-actions";
  const view = document.createElement("button");
  view.type = "button";
  view.className = "mini-icon";
  view.dataset.action = "view";
  view.setAttribute("aria-label", `Voir ${member.name}`);
  view.title = `Voir ${member.name}`;
  view.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.2-6 9.5-6 9.5 6 9.5 6-3.2 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.5"/></svg>';
  const edit = document.createElement("button");
  edit.type = "button";
  edit.className = "mini-icon";
  edit.dataset.action = "edit";
  edit.setAttribute("aria-label", `Modifier ${member.name}`);
  edit.title = `Modifier ${member.name}`;
  edit.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 5 5 5M4 20l4.2-.8L19 8.4a2.1 2.1 0 0 0-3-3L5.2 16.2 4 20Z"/></svg>';
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "mini-icon danger";
  remove.dataset.action = "delete";
  remove.setAttribute("aria-label", `Supprimer ${member.name}`);
  remove.title = `Supprimer ${member.name}`;
  remove.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9.5 7V5.5A1.5 1.5 0 0 1 11 4h2a1.5 1.5 0 0 1 1.5 1.5V7M6.5 7l.8 12.1A1.6 1.6 0 0 0 8.9 20.6h6.2a1.6 1.6 0 0 0 1.6-1.5L17.5 7"/></svg>';
  actions.append(view, edit, remove);
  actionsCell.append(actions);
  row.append(actionsCell);
  return row;
}

function renderStaff() {
  const results = filteredStaff();
  const pageCount = Math.max(1, Math.ceil(results.length / staffPageSize));
  currentPage = Math.min(currentPage, pageCount);
  const start = (currentPage - 1) * staffPageSize;
  const visible = results.slice(start, start + staffPageSize);
  document.querySelector("#staff-total").textContent = String(staff.length);
  document.querySelector("#staff-active").textContent = String(staff.filter((member) => member.status === "Actif").length);
  document.querySelector("#staff-volunteers").textContent = String(staff.filter((member) => member.role === "Bénévole").length);
  document.querySelector("#staff-disabled").textContent = String(staff.filter((member) => member.status === "Désactivé").length);
  document.querySelector("#staff-list-summary").textContent = `${staff.length} membres au total · affichage de ${visible.length} exemple${visible.length === 1 ? "" : "s"}`;
  const rows = visible.map(createStaffRow);
  if (!visible.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 6;
    cell.className = "staff-empty";
    cell.textContent = "Aucun membre ne correspond à votre recherche.";
    row.append(cell);
    rows.push(row);
  }
  staffRows.replaceChildren(...rows);
  renderPager(results.length, pageCount, start, visible.length);
}

function renderPager(total, pageCount, start, visibleCount) {
  const pager = document.querySelector("#staff-pager");
  document.querySelector("#staff-range").textContent = visibleCount
    ? `Affichage de ${start + 1} à ${start + visibleCount} sur ${total} membres`
    : "Aucun résultat";
  const previous = document.createElement("button");
  previous.type = "button";
  previous.dataset.page = String(currentPage - 1);
  previous.textContent = "‹";
  previous.setAttribute("aria-label", "Page précédente");
  previous.disabled = currentPage === 1;
  pager.replaceChildren(previous);
  const first = Math.max(1, Math.min(currentPage - 2, pageCount - 4));
  for (let page = first; page <= Math.min(pageCount, first + 4); page += 1) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.page = String(page);
    button.textContent = String(page);
    button.setAttribute("aria-label", `Page ${page}`);
    if (page === currentPage) { button.className = "pager-current"; button.setAttribute("aria-current", "page"); }
    pager.append(button);
  }
  const next = document.createElement("button");
  next.type = "button";
  next.dataset.page = String(currentPage + 1);
  next.textContent = "›";
  next.setAttribute("aria-label", "Page suivante");
  next.disabled = currentPage === pageCount;
  pager.append(next);
}

function openStaffForm(member) {
  staffForm.reset();
  staffForm.dataset.staffId = member ? String(member.id) : "";
  document.querySelector("#staff-dialog-title").textContent = member ? "Modifier le membre" : "Ajouter un membre";
  if (member) {
    staffForm.elements.name.value = member.name;
    staffForm.elements.email.value = member.email;
    staffForm.elements.cin.value = member.cin;
    staffForm.elements.role.value = member.role;
    staffForm.elements.phone.value = member.phone;
    staffForm.elements.status.value = member.status;
  }
  staffDialog.showModal();
}

function findStaff(id) {
  return staff.find((member) => member.id === Number(id));
}

document.querySelector("#add-member").addEventListener("click", () => openStaffForm());
document.querySelector("#close-staff-dialog").addEventListener("click", () => staffDialog.close());
document.querySelector("#cancel-staff").addEventListener("click", () => staffDialog.close());
document.querySelector("#close-staff-details").addEventListener("click", () => staffDetails.close());

staffForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const values = new FormData(staffForm);
  const oldId = Number(staffForm.dataset.staffId);
  const member = {
    name: values.get("name").trim(),
    email: values.get("email").trim(),
    cin: values.get("cin").trim(),
    role: values.get("role"),
    phone: values.get("phone").trim(),
    status: values.get("status")
  };
  try {
    if (oldId) {
      const saved = await associationApi.request(`${API}/${oldId}`, { method: "PUT", body: JSON.stringify(member) });
      staff = staff.map((item) => item.id === oldId ? saved : item);
    } else {
      staff.unshift(await associationApi.request(API, { method: "POST", body: JSON.stringify(member) }));
    }
    associationApi.clearError();
    currentPage = 1;
    renderStaff();
    staffDialog.close();
  } catch (error) {
    associationApi.showError(`Enregistrement du membre impossible : ${error.message}`);
  }
});

staffRows.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const member = findStaff(button.closest("tr").dataset.staffId);
  if (button.dataset.action === "edit") {
    openStaffForm(member);
    return;
  }
  if (button.dataset.action === "delete") {
    if (!window.confirm(`Supprimer ${member.name} ?`)) return;
    try {
      await associationApi.request(`${API}/${member.id}`, { method: "DELETE" });
      staff = staff.filter((item) => item.id !== member.id);
      associationApi.clearError();
      renderStaff();
    } catch (error) {
      associationApi.showError(`Suppression du membre impossible : ${error.message}`);
    }
    return;
  }
  const details = [["Nom complet", member.name], ["Email", member.email], ["CIN", member.cin], ["Fonction", member.role], ["Téléphone", member.phone], ["Statut", member.status]];
  const list = document.querySelector("#staff-details-content");
  list.replaceChildren(...details.flatMap(([label, value]) => {
    const term = document.createElement("dt");
    term.textContent = label;
    const description = document.createElement("dd");
    description.textContent = value;
    return [term, description];
  }));
  staffDetails.showModal();
});

document.querySelector("#staff-pager").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-page]");
  if (!button || button.disabled) return;
  currentPage = Number(button.dataset.page);
  renderStaff();
});

staffSearch.addEventListener("keydown", (event) => {
  if (event.key === "Enter") { currentPage = 1; renderStaff(); }
});
staffFunction.addEventListener("change", () => { currentPage = 1; renderStaff(); });
staffStatus.addEventListener("change", () => { currentPage = 1; renderStaff(); });
document.querySelector("#reset-staff-filters").addEventListener("click", () => {
  staffSearch.value = "";
  staffFunction.value = "Toutes";
  staffStatus.value = "Tous";
  currentPage = 1;
  renderStaff();
});
loadStaff();