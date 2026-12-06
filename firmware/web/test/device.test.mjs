// Tests the WebAssembly build of the firmware (firmware/web/build/device.{mjs,wasm}).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const buildDir = new URL('../build/', import.meta.url);
const { default: createModule } = await import(new URL('device.mjs', buildDir));

const KEY = { Up: 0, Down: 1, Left: 2, Right: 3, Ok: 4, Back: 5 };

async function device() {
  const m = await createModule({ wasmBinary: fs.readFileSync(new URL('device.wasm', buildDir)) });
  const dev = {
    t: 0,
    reset() { m._mc_reset(); this.t = 0; },
    tick(mask) { const r = m._mc_tick(this.t, mask); this.t += 10; return r; },
    text() { return m.UTF8ToString(m._mc_text()); },
    row(i) { return this.text().split('\n')[i] ?? ''; },
    pixel(x, y) { return m.HEAPU8[m._mc_pixels() + y * 128 + x]; },
    // Holds `key` for `holdMs` and then releases it for 50 ms (like the site's 40 ms minimum hold).
    press(key, holdMs = 40) {
      const until = this.t + holdMs;
      while (this.t <= until) this.tick(1 << key);
      for (let i = 0; i < 5; i++) this.tick(0);
    },
  };
  dev.reset();
  return dev;
}

test('boots_to_menu', async () => {
  const d = await device();
  d.tick(0);
  assert.equal(d.row(1), '> Frage tippen');
  assert.equal(d.pixel(1, 7), 1);   // spacing row inside the inverted title bar
  assert.equal(d.pixel(1, 63), 0);  // empty last row
});

test('short_press_needs_hold', async () => {
  const d = await device();
  d.tick(1 << KEY.Down);  // pressed for a single 10 ms tick only: shorter than the 25 ms debounce
  for (let i = 0; i < 10; i++) d.tick(0);
  assert.equal(d.row(1), '> Frage tippen');
  d.press(KEY.Down, 40);
  assert.equal(d.row(2), '> Schnellfragen');
});

test('hold_repeats', async () => {
  const d = await device();
  while (d.t <= 800) d.tick(1 << KEY.Down);  // events at 30, 530, 650, 770
  for (let i = 0; i < 50; i++) d.tick(0);
  assert.equal(d.row(5), '> Status');
});

test('tick_reports_change', async () => {
  const d = await device();
  assert.equal(d.tick(0), 1);  // first frame after reset is new
  assert.equal(d.tick(0), 0);
  let changed = 0;
  for (let i = 0; i < 5; i++) changed |= d.tick(1 << KEY.Down);
  assert.equal(changed, 1);
});

test('network_error_sim', async () => {
  const d = await device();
  d.press(KEY.Ok);  // Frage tippen
  for (const c of 'netz') {
    for (let i = 0; i < c.charCodeAt(0) - 97; i++) d.press(KEY.Up);
    d.press(KEY.Right);
  }
  assert.match(d.row(1), /^netz/);
  d.press(KEY.Ok);
  assert.match(d.text(), /Kein Netz\./);
});

test('reset_returns_to_menu', async () => {
  const d = await device();
  d.press(KEY.Down);
  d.press(KEY.Ok);
  d.reset();
  d.tick(0);
  assert.equal(d.row(1), '> Frage tippen');
});
