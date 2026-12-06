// The build shrinks the 512x256 simulator screenshots to the real 128x64 OLED in its two colours.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodePng, shrinkScreen } from '../../scripts/shrink-screens.mjs';

const src = readFileSync('firmware/docs/screens/01-menu.png');

function litCount(img, test) {
  let n = 0;
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) if (test(img.pixel(x, y))) n++;
  return n;
}

test('output_is_128x64_and_small', () => {
  const out = shrinkScreen(src);
  const img = decodePng(out);
  assert.equal(img.width, 128);
  assert.equal(img.height, 64);
  assert.ok(out.length < 3000, `expected < 3 KB, got ${out.length}`);
});

test('same_pixels_lit_as_source', () => {
  const big = decodePng(src);
  const small = decodePng(shrinkScreen(src));
  const bigLit = litCount(big, ([, g]) => g > 100);
  const smallLit = litCount(small, ([r, g, b]) => r + g + b > 300);
  assert.equal(smallLit * 16, bigLit);
});

test('top_16_rows_yellow_rest_blue', () => {
  const small = decodePng(shrinkScreen(src));
  const colours = (y0, y1) => {
    const set = new Set();
    for (let y = y0; y < y1; y++) for (let x = 0; x < 128; x++) {
      const [r, g, b] = small.pixel(x, y);
      if (r + g + b > 300) set.add(`${r},${g},${b}`);
    }
    return [...set];
  };
  assert.deepEqual(colours(0, 16), ['242,201,76']);   // --oled-yellow #f2c94c
  assert.deepEqual(colours(16, 64), ['58,141,255']);  // --oled-blue #3a8dff
});
