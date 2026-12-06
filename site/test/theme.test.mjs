import assert from 'node:assert/strict';
import test from 'node:test';

import { initialTheme } from '../js/theme.js';

test('stored_wins', () => {
  assert.equal(initialTheme('light', true), 'light');
  assert.equal(initialTheme('dark', false), 'dark');
});

test('invalid_stored_uses_system', () => {
  assert.equal(initialTheme('pink', true), 'dark');
  assert.equal(initialTheme('', false), 'light');
});

test('no_stored_dark_system', () => {
  assert.equal(initialTheme(null, true), 'dark');
});

test('no_stored_light_system', () => {
  assert.equal(initialTheme(null, false), 'light');
});
