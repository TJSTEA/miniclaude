// KeyHold: a tap must last long enough for the firmware's 25 ms debounce to see it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KeyHold } from '../js/keys.js';

test('tap_held_min_40ms', () => {
  const k = new KeyHold();
  k.press(4, 0);
  k.release(4, 1);
  assert.equal(k.mask(39), 1 << 4);
  assert.equal(k.mask(40), 0);
});

test('long_hold_until_release', () => {
  const k = new KeyHold();
  k.press(0, 100);
  assert.equal(k.mask(900), 1);
  k.release(0, 1000);
  assert.equal(k.mask(1000), 0);
});

test('release_all', () => {
  const k = new KeyHold();
  k.press(0, 0);
  k.press(5, 0);
  k.releaseAll(100);
  assert.equal(k.mask(100), 0);
  assert.equal(k.active(100), false);
});

test('independent_keys', () => {
  const k = new KeyHold();
  k.press(1, 0);
  k.press(3, 10);
  k.release(1, 50);
  assert.equal(k.mask(60), 1 << 3);
  assert.equal(k.active(60), true);
});

test('release_without_press_is_ignored', () => {
  const k = new KeyHold();
  k.release(2, 5);
  assert.equal(k.mask(5), 0);
});

test('press_again_while_held_keeps_first_press_time', () => {
  const k = new KeyHold();
  k.press(0, 0);
  k.press(0, 30);  // e.g. pointer and keyboard both pressing
  k.release(0, 31);
  assert.equal(k.mask(39), 1);
  assert.equal(k.mask(40), 0);
});

test('mask_before_press_time_is_empty', () => {
  // The device replays missed 10 ms steps; a key must not appear before it was pressed.
  const k = new KeyHold();
  k.press(1, 100);
  assert.equal(k.mask(95), 0);
  assert.equal(k.mask(100), 1 << 1);
});
