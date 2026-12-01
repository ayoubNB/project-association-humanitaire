const dashboardUrl = "/dashboard";

function formatTreasury(value) {
  const amount = Number(value) || 0;
  return `${amount >= 1000 ? `${(amount / 1000).toFixed(1)}K` : amount} TND`;
}

async function loadDashboard() {
  try {
    const stats = await associationApi.request(dashboardUrl);
    document.querySelector("#dashboard-families").textContent = String(stats.families);
    document.querySelector("#dashboard-donations").textContent = String(stats.donations);
    document.querySelector("#dashboard-vouchers").textContent = String(stats.vouchers);
    associationApi.clearError();
  } catch (error) {
    associationApi.showError(`Chargement du tableau de bord impossible : ${error.message}`);
  }
}

async function loadTreasury() {
  try {
    const treasury = await associationApi.request("/treasury");
    document.querySelector("#dashboard-treasury").textContent = formatTreasury(treasury.balance);
  } catch (error) {
    associationApi.showError(`Chargement du montant total impossible : ${error.message}`);
  }
}

loadDashboard();
loadTreasury();
