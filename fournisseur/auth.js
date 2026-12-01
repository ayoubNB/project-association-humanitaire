(() => {
  /* Espace fournisseur : session dédiée, réservée aux comptes fournisseur. */
  const SESSION_KEY = "solidarite-auth-session:fournisseur";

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

  if (!session || session.role !== "fournisseur") {
    window.location.replace("../login/index.html");
    return;
  }

  document.addEventListener("DOMContentLoaded", () => {
    const profile = document.querySelector(".profile");
    if (!profile) return;

    const name = profile.querySelector(".profile-copy strong");
    if (name && session.name) name.textContent = session.name;
    const avatar = profile.querySelector(".avatar");
    if (avatar && session.name) avatar.textContent = session.name.slice(0, 1).toUpperCase();
    if (profile.querySelector(".logout-button")) return;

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
  });
})();
