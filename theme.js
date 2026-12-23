// Apply the visitor's saved choice before the first paint.
(() => {
  const root = document.documentElement;
  function apply(dark) {
    root.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]').content = dark ? '#151619' : '#ffffff';
    const button = document.getElementById('theme');
    if (!button) return;
    button.title = dark ? 'Switch to light mode' : 'Switch to dark mode';
    button.setAttribute('aria-label', button.title);
    button.querySelector('use').setAttribute('href', dark ? '#sun' : '#moon');
  }
  let dark = false;
  try { dark = localStorage.getItem('cyberlab-theme') === 'dark' } catch {}
  apply(dark);
  document.addEventListener('DOMContentLoaded', () => {
    apply(dark);
    document.getElementById('theme').addEventListener('click', () => {
      dark = !dark;
      apply(dark);
      try { localStorage.setItem('cyberlab-theme',root.dataset.theme) } catch {}
    });
  });
})();
