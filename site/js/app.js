// Page shell: theme toggle, tabs with hash routing, offline support.
import { applyTheme, initialTheme, saveTheme, storedTheme } from './theme.js';
import { initCopyButtons, initReveal, initToc } from './guide.js';

const doc = document;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// Theme
const prefersDark = !window.matchMedia('(prefers-color-scheme: light)').matches;
applyTheme(doc, initialTheme(storedTheme(localStorage), prefersDark));
doc.getElementById('theme-toggle').addEventListener('click', () => {
  const next = doc.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(doc, next);
  saveTheme(localStorage, next);
});

// Tabs: #geraet opens the device, every other hash (chapter anchors included) the guide.
const tabs = { anleitung: doc.getElementById('tab-anleitung'), geraet: doc.getElementById('tab-geraet') };
const panels = { anleitung: doc.getElementById('anleitung'), geraet: doc.getElementById('geraet') };
let current = null;
const listeners = [];

export function onTabChange(fn) { listeners.push(fn); }

function show(name, { focus = false, animate = true } = {}) {
  if (name === current) return;
  current = name;
  for (const key of Object.keys(tabs)) {
    const active = key === name;
    tabs[key].setAttribute('aria-selected', String(active));
    tabs[key].tabIndex = active ? 0 : -1;
    panels[key].hidden = !active;
  }
  const panel = panels[name];
  if (animate && !reducedMotion.matches) {
    panel.classList.remove('is-entering');
    void panel.offsetWidth;  // restart the entrance animation
    panel.classList.add('is-entering');
  }
  if (focus) panel.focus({ preventScroll: true });
  for (const fn of listeners) fn(name);
}

function route({ animate = true } = {}) {
  const hash = decodeURIComponent(location.hash.slice(1));
  if (hash === 'geraet') {
    show('geraet', { animate });
    return;
  }
  show('anleitung', { animate });
  if (hash && hash !== 'anleitung') doc.getElementById(hash)?.scrollIntoView();
}

window.addEventListener('hashchange', () => route());
route({ animate: false });  // first paint without entrance animation

// Arrow keys move between tabs (ARIA tabs pattern).
doc.querySelector('.tabs').addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  const next = current === 'anleitung' ? 'geraet' : 'anleitung';
  tabs[next].focus();
  location.hash = next;
  e.preventDefault();
});

// Guide
const announceEl = doc.getElementById('announce');
initCopyButtons(doc, (text) => {
  announceEl.textContent = '';
  setTimeout(() => { announceEl.textContent = text; }, 50);
});
initToc(doc, window);
initReveal(doc, window);

// Device tab: three.js and the firmware load only when the tab is opened for the first time.
let device = null;
let deviceLoading = null;
const debug = new URLSearchParams(location.search).has('debug');
function openDevice() {
  if (device) { device.setActive(true); return; }
  if (deviceLoading) return;
  const root = doc.getElementById('device');
  deviceLoading = import('./device3d.js')
    .then((m) => m.mountDevice(root, { reducedMotion: reducedMotion.matches, debug }))
    .then((d) => { device = d; if (current !== 'geraet') d.setActive(false); })
    .catch((err) => {
      root.dataset.state = 'error';
      root.querySelector('[data-status]').textContent = 'Das Gerät konnte nicht geladen werden. Seite neu laden oder später nochmal versuchen.';
      console.warn(err);
      deviceLoading = null;
    });
}
onTabChange((name) => {
  if (name === 'geraet') openDevice();
  else device?.setActive(false);
});
if (current === 'geraet') openDevice();

// Offline: cache the site after the first visit.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => { /* offline mode is optional */ });
  });
}
