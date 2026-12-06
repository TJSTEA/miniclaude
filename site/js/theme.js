// Theme choice: stored choice wins, otherwise the system preference. No cookies.
export const STORAGE_KEY = 'mc-theme';
const THEMES = ['dark', 'light'];

export function initialTheme(stored, prefersDark) {
  if (THEMES.includes(stored)) return stored;
  return prefersDark ? 'dark' : 'light';
}

export function applyTheme(doc, theme) {
  doc.documentElement.dataset.theme = theme;
  const toggle = doc.getElementById('theme-toggle');
  if (toggle) {
    toggle.setAttribute('aria-pressed', String(theme === 'light'));
    toggle.setAttribute('aria-label', theme === 'dark' ? 'Helles Design einschalten' : 'Dunkles Design einschalten');
  }
  const meta = doc.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#161A1D' : '#F5F6F4');
}

export function storedTheme(storage) {
  try {
    return storage.getItem(STORAGE_KEY);
  } catch {
    return null;  // storage blocked (private mode): fall back to the system preference
  }
}

export function saveTheme(storage, theme) {
  try {
    storage.setItem(STORAGE_KEY, theme);
  } catch {
    // not persisted; the page still switches
  }
}
