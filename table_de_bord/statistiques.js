const startDateFilter = document.querySelector("#statistics-start");
const endDateFilter = document.querySelector("#statistics-end");
const typeFilter = document.querySelector("#statistics-type");
const monthLabels = ["Jan", "Fév", "Mar", "Avr", "Mai", "Juin", "Juil", "Août", "Sep", "Oct", "Nov", "Déc"];
const categories = [
  { key: "financial", label: "Dons financiers", color: "#45bfd5" },
  { key: "food", label: "Dons alimentaires", color: "#aebeb8" },
  { key: "clothing", label: "Vêtements", color: "#159c69" },
  { key: "other", label: "Autres", color: "#f5b334" }
];

let reportData = {};

async function loadReport() {
  try {
    reportData = await associationApi.request("/statistics");
    associationApi.clearError();
  } catch (error) {
    associationApi.showError(`Chargement des statistiques impossible : ${error.message}`);
    reportData = {};
  }
  applyStatisticsFilters();
}

function renderMonthlyChart(monthData) {
  const values = monthData.map((item) => item.value);
  const maxValue = Math.max(0, ...values);
  const bars = document.querySelector("#monthly-bars");
  bars.style.gridTemplateColumns = `repeat(${monthData.length}, minmax(0, 1fr))`;
  bars.replaceChildren(...monthData.map(({ value, label: monthName }) => {
    const column = document.createElement("div");
    column.className = "chart-month";
    column.setAttribute("aria-label", `${monthName} : ${Math.round(value)} familles`);
    const bar = document.createElement("div");
    bar.className = "chart-bar";
    bar.style.height = value > 0 ? `${Math.max(8, value / maxValue * 82)}%` : "0%";
    bar.title = `${Math.round(value)} familles`;
    const monthLabel = document.createElement("span");
    monthLabel.className = "chart-month-label";
    monthLabel.textContent = monthName;
    column.append(bar, monthLabel);
    return column;
  }));
}

function renderDonut(categoryTotals) {
  const total = Object.values(categoryTotals).reduce((sum, value) => sum + value, 0);
  let currentPercent = 0;
  const segments = categories.map((category) => {
    const value = categoryTotals[category.key];
    const start = currentPercent;
    currentPercent += total ? value / total * 100 : 0;
    return `${category.color} ${start}% ${currentPercent}%`;
  });
  document.querySelector("#donation-donut").style.background = total
    ? `conic-gradient(${segments.join(", ")})`
    : "conic-gradient(#dfe8e3 0% 100%)";
  document.querySelector("#donut-total").textContent = String(total);

  const legend = document.querySelector("#donation-legend");
  legend.replaceChildren(...categories.map((category) => {
    const item = document.createElement("li");
    const swatch = document.createElement("span");
    swatch.className = "legend-swatch";
    swatch.style.backgroundColor = category.color;
    const label = document.createElement("span");
    label.textContent = category.label;
    const count = document.createElement("span");
    count.className = "legend-value";
    count.textContent = String(categoryTotals[category.key]);
    item.append(swatch, label, count);
    return item;
  }));
}

function renderDistributions(distributions, selectedType, startDate, endDate) {
  const rows = distributions.filter((distribution) => {
    const [day, month, year] = distribution.date.split("/");
    const distributionDate = new Date(Number(year), Number(month) - 1, Number(day));
    return (selectedType === "all" || distribution.key === selectedType)
      && distributionDate >= startDate && distributionDate <= endDate;
  });
  const tableBody = document.querySelector("#distribution-rows");
  tableBody.replaceChildren(...rows.map((distribution) => {
    const row = document.createElement("tr");
    [distribution.date, distribution.type, distribution.families, distribution.status].forEach((value, index) => {
      const cell = document.createElement("td");
      cell.textContent = value;
      if (index === 3) cell.className = "distribution-status";
      row.append(cell);
    });
    return row;
  }));
  if (!rows.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 4;
    cell.className = "distribution-empty";
    cell.textContent = "Aucune distribution récente pour ce type de don.";
    row.append(cell);
    tableBody.append(row);
  }
}

function applyStatisticsFilters() {
  const startDate = new Date(`${startDateFilter.value}T00:00:00`);
  const endDate = new Date(`${endDateFilter.value}T23:59:59`);
  const filterError = document.querySelector("#statistics-filter-error");
  if (!startDateFilter.value || !endDateFilter.value || Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || startDate > endDate) {
    filterError.textContent = "Choisissez une période valide : la date de début doit précéder la date de fin.";
    filterError.hidden = false;
    return;
  }
  filterError.hidden = true;

  const selectedType = typeFilter.value;
  const monthlyData = [];
  const categoryTotals = Object.fromEntries(categories.map((category) => [category.key, 0]));
  let familyCount = 0;
  let voucherCount = 0;
  let aidCount = 0;

  for (let year = startDate.getFullYear(); year <= endDate.getFullYear(); year += 1) {
    const yearData = reportData[year];
    if (!yearData) continue;
    for (let month = 0; month < 12; month += 1) {
      const monthStart = new Date(year, month, 1);
      const monthEnd = new Date(year, month + 1, 0, 23, 59, 59);
      const overlapStart = new Date(Math.max(startDate.getTime(), monthStart.getTime()));
      const overlapEnd = new Date(Math.min(endDate.getTime(), monthEnd.getTime()));
      if (overlapStart > overlapEnd) continue;
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      const includedDays = Math.floor((overlapEnd - overlapStart) / 86400000) + 1;
      const monthShare = includedDays / daysInMonth;
      const allMonthlyDonations = categories.reduce((sum, category) => sum + yearData.categoriesByMonth[category.key][month], 0);
      const selectedMonthlyDonations = selectedType === "all"
        ? allMonthlyDonations
        : yearData.categoriesByMonth[selectedType][month];
      const typeShare = selectedType === "all" || !allMonthlyDonations ? 1 : selectedMonthlyDonations / allMonthlyDonations;

      categories.forEach((category) => {
        const categoryCount = yearData.categoriesByMonth[category.key][month];
        categoryTotals[category.key] += (selectedType === "all" || category.key === selectedType ? categoryCount : 0) * monthShare;
      });
      familyCount += yearData.monthly[month] * monthShare * typeShare;
      voucherCount += yearData.vouchersByMonth[month] * monthShare * typeShare;
      aidCount += yearData.aidByMonth[month] * monthShare * typeShare;
      monthlyData.push({
        label: startDate.getFullYear() === endDate.getFullYear() ? monthLabels[month] : `${monthLabels[month]} ${String(year).slice(-2)}`,
        value: yearData.monthly[month] * monthShare * typeShare
      });
    }
  }

  const selectedCount = Math.round(Object.values(categoryTotals).reduce((sum, value) => sum + value, 0));

  document.querySelector("#families-total").textContent = String(Math.round(familyCount));
  document.querySelector("#donations-total").textContent = String(selectedCount);
  document.querySelector("#vouchers-total").textContent = String(Math.round(voucherCount));
  document.querySelector("#aid-total").textContent = String(Math.round(aidCount));
  renderMonthlyChart(monthlyData);
  renderDonut(Object.fromEntries(categories.map((category) => [category.key, Math.round(categoryTotals[category.key])])));
  renderDistributions(Object.values(reportData).flatMap((data) => data.distributions), selectedType, startDate, endDate);
}

document.querySelector("#apply-statistics").addEventListener("click", applyStatisticsFilters);
startDateFilter.addEventListener("change", applyStatisticsFilters);
endDateFilter.addEventListener("change", applyStatisticsFilters);
typeFilter.addEventListener("change", applyStatisticsFilters);
loadReport();