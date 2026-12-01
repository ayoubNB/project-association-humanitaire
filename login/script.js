document.addEventListener('DOMContentLoaded', () => {
  const form = document.querySelector('.login-form');
  const emailInput = document.getElementById('email');
  const passwordInput = document.getElementById('password');
  const togglePassword = document.querySelector('.toggle-password');
  const message = document.getElementById('login-message');

  togglePassword?.addEventListener('click', () => {
    const isPassword = passwordInput.type === 'password';
    passwordInput.type = isPassword ? 'text' : 'password';
    togglePassword.textContent = isPassword ? 'Masquer' : 'Afficher';
    togglePassword.setAttribute('aria-label', isPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe');
    togglePassword.setAttribute('aria-pressed', String(isPassword));
    passwordInput.focus();
  });

  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    const originalText = button.textContent;
    const email = emailInput.value.trim().toLowerCase();
    const password = passwordInput.value;

    button.textContent = 'Connexion...';
    button.disabled = true;
    message.hidden = true;

    try {
      const response = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || 'Adresse e-mail ou mot de passe incorrect.');
      }

      const session = {
        email: data.email,
        name: data.name,
        role: data.role,
        reference: data.reference || null,
        id: data.id || null,
        expiresAt: Date.now() + 24 * 60 * 60 * 1000
      };

      /* Une session par rôle : admin, personnel et bénéficiaire coexistent. */
      const sessionKey = `solidarite-auth-session:${data.role}`;
      const storage = document.getElementById('remember').checked ? localStorage : sessionStorage;
      const otherStorage = storage === localStorage ? sessionStorage : localStorage;
      storage.setItem(sessionKey, JSON.stringify(session));
      otherStorage.removeItem(sessionKey);
      const home = data.role === 'beneficiaire'
        ? '../beneficiaire/beneficiaire-accueil.html'
        : data.role === 'personnel'
          ? '../personnel/index.html'
          : data.role === 'fournisseur'
            ? '../fournisseur/validation.html'
            : data.role === 'donateur'
              ? '../donateur/accueil.html'
              : '../table_de_bord/table_de_bord.html';
      window.location.assign(home);
      return;
    } catch (error) {
      message.textContent = error.message || 'La connexion a échoué.';
    }

    message.hidden = false;
    button.textContent = originalText;
    button.disabled = false;
    passwordInput.select();
  });
});
