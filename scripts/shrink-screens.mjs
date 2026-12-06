// Shrinks the simulator screenshots (512x256 RGB, 4x scaled) to the real 128x64 OLED as a
// 2-bit palette PNG in the colours of the two-colour module: rows 0-15 yellow, the rest blue.
// The page scales them back up with `image-rendering: pixelated`. ~400 KB -> < 1 KB each.
// Usage: node scripts/shrink-screens.mjs <src-dir> <dst-dir>
import { deflateSync, inflateSync } from 'node:zlib';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const W = 128;
const H = 64;
const SCALE = 4;
const YELLOW_ROWS = 16;
const PALETTE = [[5, 7, 10], [242, 201, 76], [58, 141, 255]];  // off, --oled-yellow, --oled-blue

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}

// Decodes the PNGs this project writes: 8-bit RGB or 2-bit palette, no interlace, filter 0 only.
export function decodePng(buf) {
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const depth = buf[24];
  const type = buf[25];
  let palette = null;
  const idat = [];
  for (let i = 8; i < buf.length;) {
    const len = buf.readUInt32BE(i);
    const t = buf.toString('ascii', i + 4, i + 8);
    const data = buf.subarray(i + 8, i + 8 + len);
    if (t === 'PLTE') palette = Array.from({ length: len / 3 }, (_, k) => [data[3 * k], data[3 * k + 1], data[3 * k + 2]]);
    if (t === 'IDAT') idat.push(data);
    i += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = type === 2 ? width * 3 : Math.ceil((width * depth) / 8);
  for (let y = 0; y < height; y++) {
    if (raw[y * (stride + 1)] !== 0) throw new Error('unsupported PNG filter');
  }
  const row = (y) => raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
  const pixel = (x, y) => {
    const r = row(y);
    if (type === 2) return [r[3 * x], r[3 * x + 1], r[3 * x + 2]];
    if (type === 3 && depth === 2) return palette[(r[x >> 2] >> (6 - 2 * (x & 3))) & 3];
    throw new Error(`unsupported PNG type ${type}/${depth}`);
  };
  return { width, height, pixel };
}

export function shrinkScreen(buf) {
  const src = decodePng(buf);
  if (src.width !== W * SCALE || src.height !== H * SCALE) throw new Error(`expected ${W * SCALE}x${H * SCALE}`);
  const stride = W / 4;
  const raw = Buffer.alloc(H * (stride + 1));
  for (let y = 0; y < H; y++) {
    const colour = y < YELLOW_ROWS ? 1 : 2;
    for (let x = 0; x < W; x++) {
      const [, g] = src.pixel(x * SCALE + 1, y * SCALE + 1);  // centre of the 4x4 block
      if (g > 100) raw[y * (stride + 1) + 1 + (x >> 2)] |= colour << (6 - 2 * (x & 3));
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr.set([2, 3, 0, 0, 0], 8);  // 2-bit, palette
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('PLTE', Buffer.from(PALETTE.flat())),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [srcDir, dstDir] = process.argv.slice(2);
  mkdirSync(dstDir, { recursive: true });
  for (const name of readdirSync(srcDir).filter((n) => n.endsWith('.png'))) {
    writeFileSync(join(dstDir, name), shrinkScreen(readFileSync(join(srcDir, name))));
  }
}
