// Guide content checks: the page must agree with the repository it describes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const html = readFileSync('site/index.html', 'utf8');
const REPO = 'https://github.com/TJSTEA/miniclaude';
const BLOB = `${REPO}/blob/claude/eloquent-ramanujan-ot1wmk/`;
const KEY_NAMES = ['Hoch', 'Runter', 'Links', 'Rechts', 'OK', 'Zurück'];  // order of enum class mc::Key

function section(id) {
  const start = html.indexOf(`id="${id}"`);
  assert.ok(start >= 0, `section #${id} missing`);
  const end = html.indexOf('</section>', start);
  return html.slice(start, end);
}

test('every_hash_link_has_target', () => {
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  const missing = [...html.matchAll(/href="#([^"]*)"/g)].map((m) => m[1]).filter((id) => !ids.has(id));
  assert.deepEqual(missing, []);
});

test('repo_links_point_to_existing_files', () => {
  const links = [...html.matchAll(/href="(https:\/\/github\.com\/[^"]+)"/gi)].map((m) => m[1]);
  assert.ok(links.length >= 3, 'guide should link to the READMEs');
  for (const link of links) {
    if (link === REPO) continue;
    assert.ok(link.startsWith(BLOB), `${link} must start with ${BLOB}`);
    const path = link.slice(BLOB.length).split('#')[0];
    assert.ok(existsSync(path), `${path} does not exist in the repo`);
  }
});

test('pin_table_matches_pins_h', () => {
  const pins = readFileSync('firmware/esp32/include/pins.h', 'utf8');
  const sda = Number(pins.match(/PIN_SDA = (\d+)/)[1]);
  const scl = Number(pins.match(/PIN_SCL = (\d+)/)[1]);
  const keys = pins.match(/PIN_KEYS\[6\] = \{([^}]+)\}/)[1].split(',').map((s) => Number(s.trim()));
  const table = section('pins');
  const rows = new Map([...table.matchAll(/<tr><td>([^<]+)<\/td><td>GPIO(\d+)<\/td>/g)].map((m) => [m[1].trim(), Number(m[2])]));
  assert.equal(rows.get('OLED SDA'), sda);
  assert.equal(rows.get('OLED SCL'), scl);
  KEY_NAMES.forEach((name, i) => assert.equal(rows.get(`Taste ${name}`), keys[i], `Taste ${name}`));
});

test('wiring_svg_matches_pins_h', () => {
  const svg = readFileSync('site/img/wiring.svg', 'utf8');
  const pins = readFileSync('firmware/esp32/include/pins.h', 'utf8');
  const gpios = [...pins.matchAll(/= (\d+);|\{([^}]+)\}/g)]
    .flatMap((m) => (m[1] ? [m[1]] : m[2].split(',').map((s) => s.trim())));
  for (const n of gpios) assert.match(svg, new RegExp(`>GPIO${n}<`), `GPIO${n} missing in wiring.svg`);
});

test('every_device_message_is_explained', () => {
  const src = readFileSync('firmware/core/relay.cpp', 'utf8');
  const body = src.slice(src.indexOf('messageFor'), src.indexOf('namespace mc', src.indexOf('messageFor')));
  const messages = [...body.matchAll(/return "([^"]+)";/g)].map((m) => m[1]);
  assert.ok(messages.length >= 8);
  const table = section('fehlersuche');
  for (const msg of messages) assert.ok(table.includes(msg), `"${msg}" missing in Fehlersuche`);
});

test('images_have_alt_and_size', () => {
  const imgs = [...html.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
  assert.ok(imgs.length >= 4, 'guide should show the wiring and screenshots');
  for (const img of imgs) {
    for (const attr of ['alt', 'width', 'height']) assert.match(img, new RegExp(`\\s${attr}="[^"]*"`), `${img} lacks ${attr}`);
  }
});

test('eleven_chapters_in_order', () => {
  const ids = ['ueberblick', 'teile', 'relay', 'telegram', 'verdrahtung', 'akku', 'firmware', 'bedienung', 'hotspot', 'fehlersuche', 'stand'];
  const positions = ids.map((id) => html.indexOf(`<section class="chapter" id="${id}"`));
  positions.forEach((p, i) => assert.ok(p > 0, `chapter ${ids[i]} missing`));
  assert.deepEqual([...positions].sort((a, b) => a - b), positions);
});

// Accessibility audit findings (axe): repeated same-named landmarks, a name on a generic element.
test('callouts_are_notes_not_landmarks', () => {
  assert.equal((html.match(/<aside\b[^>]*class="callout/g) ?? []).length, 0, 'callouts must not be <aside> landmarks');
  const callouts = html.match(/<div class="callout[^"]*"[^>]*>/g) ?? [];
  assert.ok(callouts.length >= 9, `expected the guide's callouts, found ${callouts.length}`);
  for (const c of callouts) assert.match(c, /role="note"/, c);
});

test('display_text_live_region_has_a_role_that_allows_a_name', () => {
  const pre = html.match(/<pre data-display-text[^>]*>/)?.[0];
  assert.ok(pre, 'display text missing');
  assert.match(pre, /role="status"/);
  assert.match(pre, /aria-labelledby="display-text-title"/);
});
