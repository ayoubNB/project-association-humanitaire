(() => {
  /* Session dédiée à l'administrateur : le back-office ne regarde que cette clé. */
  const sessionKey = "solidarite-auth-session:admin";
  const dashboardPath = "/table_de_bord/";

  function clearStoredSession() {
    localStorage.removeItem(sessionKey);
    sessionStorage.removeItem(sessionKey);
  }

  function getValidSession() {
    for (const storage of [localStorage, sessionStorage]) {
      const serialized = storage.getItem(sessionKey);
      if (!serialized) continue;

      try {
        const session = JSON.parse(serialized);
        if (Number.isFinite(session.expiresAt) && session.expiresAt > Date.now()) {
          return session;
        }
      } catch {
        // Clear malformed or expired session data below.
      }
      storage.removeItem(sessionKey);
    }
    return null;
  }

  const currentPath = window.location.pathname;
  const onDashboardPage = currentPath.includes(dashboardPath);
  const session = getValidSession();
  const role = session && session.role;

  if (onDashboardPage && role !== "admin") {
    window.location.replace("../login/index.html");
    return;
  }

 
  if (!onDashboardPage) return;

  window.setTimeout(() => {
    clearStoredSession();
    window.location.replace("../login/index.html");
  }, Math.max(0, session.expiresAt - Date.now()));

  document.addEventListener("DOMContentLoaded", () => {
    const header = document.querySelector(".header-bar");
    if (!header || header.querySelector(".logout-button")) return;

    const logoutButton = document.createElement("button");
    logoutButton.type = "button";
    logoutButton.className = "logout-button";
    logoutButton.textContent = "Déconnexion";
    logoutButton.addEventListener("click", () => {
      clearStoredSession();
      window.location.replace("../login/index.html");
    });
    header.append(logoutButton);
  });
})();
