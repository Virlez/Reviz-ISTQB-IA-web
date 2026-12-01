(() => {
  const key = 'reviz-istqb-ia-web:theme';
  const system = matchMedia('(prefers-color-scheme: dark)');
  const root = document.documentElement;
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const valid = value => value === 'light' || value === 'dark';
  let preference;
  let button;

  try {
    preference = localStorage.getItem(key);
  } catch {
    // Le choix reste utilisable pendant la visite si le stockage est bloqué.
  }

  function apply() {
    const theme = valid(preference) ? preference : system.matches ? 'dark' : 'light';
    root.dataset.theme = theme;
    themeColor.content = theme === 'dark' ? '#101116' : '#f5f5f9';
    button?.setAttribute('aria-pressed', String(theme === 'dark'));
  }

  apply();

  document.addEventListener('DOMContentLoaded', () => {
    button = document.querySelector('#theme-toggle');
    apply();
    button.hidden = false;
    button.addEventListener('click', () => {
      preference = root.dataset.theme === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem(key, preference);
      } catch {
        // La mise à jour visuelle fonctionne même sans sauvegarde.
      }
      apply();
    });
  });
  system.addEventListener('change', apply);
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) {
      preference = event.key === null ? null : event.newValue;
      apply();
    }
  });
})();
