#!/usr/bin/env node
// Checks WCAG AA contrast (>= 4.5:1) of the colour pairs used for text in both themes.
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../site/css/tokens.css', import.meta.url), 'utf8');

function block(theme) {
  const m = css.match(new RegExp(`:root\\[data-theme="${theme}"\\]\\s*\\{([^}]*)\\}`));
  if (!m) throw new Error(`theme ${theme} not found`);
  const vars = {};
  for (const [, k, v] of m[1].matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)) vars[k] = v;
  return vars;
}

function lum(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const PAIRS = [
  ['text', 'bg'], ['text', 'surface'], ['text', 'surface-2'], ['text', 'code-bg'], ['muted', 'bg'], ['muted', 'surface'],
  ['orange', 'bg'], ['orange', 'surface'], ['orange', 'warn-bg'], ['green', 'bg'], ['green', 'surface'], ['green', 'code-bg'],
  ['green', 'tip-bg'], ['text', 'warn-bg'], ['text', 'tip-bg'], ['on-orange', 'orange'], ['on-green', 'green'],
];

let bad = 0;
for (const theme of ['dark', 'light']) {
  const v = block(theme);
  for (const [fg, bg] of PAIRS) {
    if (!v[fg] || !v[bg]) { console.error(`${theme}: missing --${fg} or --${bg}`); bad++; continue; }
    const r = ratio(v[fg], v[bg]);
    const ok = r >= 4.5;
    if (!ok) bad++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${theme.padEnd(5)} --${fg} on --${bg}: ${r.toFixed(2)}`);
  }
}
if (bad) { console.error(`check-contrast: ${bad} pair(s) below 4.5:1`); process.exit(1); }
console.log('check-contrast: all pairs >= 4.5:1');
