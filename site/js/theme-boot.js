// Runs before first paint (classic script in <head>) so the page never flashes the wrong theme.
// Same rule as initialTheme() in theme.js: a valid stored choice wins, else the system preference.
(function () {
  var t = null;
  try { t = localStorage.getItem('mc-theme'); } catch (e) { t = null; }
  if (t !== 'dark' && t !== 'light') {
    t = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  document.documentElement.setAttribute('data-theme', t);
})();
