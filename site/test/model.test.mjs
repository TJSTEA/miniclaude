// Voxel model of the finished device: plausible geometry, no parts inside each other.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDevice } from '../js/model.js';

const device = buildDevice();
const part = (name) => device.parts.find((p) => p.name === name);
const key = (name) => device.keys.find((k) => k.name === name);

test('bounding_box_60x40x15', () => {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const p of device.parts) for (const v of p.voxels) for (let i = 0; i < 3; i++) {
    min[i] = Math.min(min[i], v[i]);
    max[i] = Math.max(max[i], v[i]);
  }
  assert.deepEqual(min, [0, 0, 0]);
  assert.deepEqual(max.map((m) => m + 1), [device.size.x, device.size.y, device.size.z]);
  assert.deepEqual([device.size.x, device.size.y, device.size.z].sort((a, b) => a - b), [15, 40, 60]);
  assert.equal(device.size.z, 15, 'z is the thickness');
});

test('all_named_parts_present', () => {
  const names = ['case-bottom', 'case-top', 'pcb', 'esp32', 'battery', 'charger', 'oled-glass', 'usb-c',
    'key-up', 'key-down', 'key-left', 'key-right', 'key-ok', 'key-back'];
  assert.deepEqual(device.parts.map((p) => p.name).sort(), [...names].sort());
  for (const p of device.parts) {
    assert.match(p.color, /^#[0-9a-f]{6}$/i, p.name);
    assert.ok(p.voxels.length > 0, p.name);
  }
});

test('no_overlapping_voxels_between_parts', () => {
  const owner = new Map();
  const clashes = [];
  for (const p of device.parts) for (const [x, y, z] of p.voxels) {
    const k = `${x},${y},${z}`;
    if (owner.has(k) && owner.get(k) !== p.name) clashes.push(`${owner.get(k)}/${p.name}@${k}`);
    owner.set(k, p.name);
  }
  assert.deepEqual(clashes.slice(0, 5), []);
});

test('six_keys_in_key_order', () => {
  assert.deepEqual(device.keys.map((k) => k.key), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(device.keys.map((k) => k.name), ['Hoch', 'Runter', 'Links', 'Rechts', 'OK', 'Zurück']);
  device.keys.forEach((k, i) => assert.equal(k.part, ['key-up', 'key-down', 'key-left', 'key-right', 'key-ok', 'key-back'][i]));
});

test('dpad_geometry', () => {
  const [ox, oy] = key('OK').center;
  assert.ok(key('Hoch').center[1] > oy && key('Hoch').center[0] === ox);
  assert.ok(key('Runter').center[1] < oy && key('Runter').center[0] === ox);
  assert.ok(key('Links').center[0] < ox && key('Links').center[1] === oy);
  assert.ok(key('Rechts').center[0] > ox && key('Rechts').center[1] === oy);
  assert.ok(key('Zurück').center[0] > key('Rechts').center[0]);
  assert.ok(key('Hoch').center[1] < device.screen.y, 'keys below the screen');
});

test('keys_stick_out_one_voxel_and_sit_in_lid_holes', () => {
  const lid = new Set(part('case-top').voxels.map((v) => v.join(',')));
  for (const k of device.keys) {
    const vox = part(k.part).voxels;
    assert.equal(Math.max(...vox.map((v) => v[2])), device.size.z - 1, `${k.name} top`);
    for (const [x, y, z] of vox) assert.ok(!lid.has(`${x},${y},${z}`));
  }
  const lidTop = Math.max(...part('case-top').voxels.map((v) => v[2]));
  assert.equal(lidTop, device.size.z - 2, 'lid one voxel below the key tops');
});

test('screen_inside_top_face', () => {
  const s = device.screen;
  const lidTop = Math.max(...part('case-top').voxels.map((v) => v[2]));
  assert.equal(s.z, lidTop + 1, 'screen plane is flush with the lid surface');
  assert.ok(s.x >= 1 && s.x + s.w <= device.size.x - 1);
  assert.ok(s.y >= 1 && s.y + s.h <= device.size.y - 1);
  assert.equal(s.w / s.h, 2, '128x64 aspect');
  // nothing of the lid covers the screen area
  const lid = part('case-top').voxels.filter((v) => v[2] === lidTop);
  const covered = lid.filter(([x, y]) => x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h);
  assert.deepEqual(covered, []);
  // the glass fills the opening
  const glass = new Set(part('oled-glass').voxels.filter((v) => v[2] === lidTop).map(([x, y]) => `${x},${y}`));
  for (let x = s.x; x < s.x + s.w; x++) for (let y = s.y; y < s.y + s.h; y++) assert.ok(glass.has(`${x},${y}`));
});

test('usb_c_on_a_short_side', () => {
  const ys = part('usb-c').voxels.map((v) => v[1]);
  const short = device.size.x < device.size.y ? 'y' : 'x';
  assert.equal(short, 'y');
  assert.ok(ys.includes(device.size.y - 1) || ys.includes(0), 'port reaches the outside');
  const wall = new Set(part('case-bottom').voxels.map((v) => v.join(',')));
  for (const v of part('usb-c').voxels) assert.ok(!wall.has(v.join(',')));
});

test('explode_offsets_nonzero_for_inner_parts', () => {
  for (const name of ['battery', 'charger', 'pcb', 'esp32', 'oled-glass', 'case-top', 'case-bottom']) {
    assert.ok(part(name).explode.some((d) => d !== 0), name);
  }
  assert.ok(part('case-top').explode[2] > part('oled-glass').explode[2], 'lid moves furthest up');
  assert.ok(part('case-bottom').explode[2] < part('battery').explode[2], 'bottom moves furthest down');
});
