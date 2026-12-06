// Voxel model of the finished MiniClaude (1 voxel = 1 mm), pure data without three.js.
// Coordinates: x = width (40), y = length (60, screen end at high y), z = thickness (15, top face up).
// Layers (z): 0 floor | 1-6 battery, charger | 7 perfboard | 8-11 ESP32, key switches |
//             12-13 OLED glass | 13 lid | 12-14 key caps (stick out 1 voxel above the lid).
// The inside is schematic: it shows how the parts stack, not every component.

export const VOXEL_MM = 1;

const W = 40;
const L = 60;
const H = 15;
const LID = 13;

// Keys in the order of enum class mc::Key. Centre = middle of a 4x4 cap.
const KEYS = [
  { key: 0, name: 'Hoch', part: 'key-up', cx: 15, cy: 27 },
  { key: 1, name: 'Runter', part: 'key-down', cx: 15, cy: 11 },
  { key: 2, name: 'Links', part: 'key-left', cx: 7, cy: 19 },
  { key: 3, name: 'Rechts', part: 'key-right', cx: 23, cy: 19 },
  { key: 4, name: 'OK', part: 'key-ok', cx: 15, cy: 19 },
  { key: 5, name: 'Zurück', part: 'key-back', cx: 32, cy: 19 },
];

const GLASS = { x0: 7, x1: 32, y0: 38, y1: 52 };       // 26 x 15 window in the lid
const SCREEN = { x: 9, y: 40, z: LID + 1, w: 22, h: 11 };  // active area 22 x 11 (2:1 like 128x64)
const USB = { x0: 16, x1: 23, y0: 57, y1: 59, z0: 1, z1: 3 };

function box(x0, x1, y0, y1, z0, z1, skip = () => false) {
  const out = [];
  for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (!skip(x, y, z)) out.push([x, y, z]);
  }
  return out;
}

const inside = (x, y, r) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;
const capRect = (k) => ({ x0: k.cx - 2, x1: k.cx + 1, y0: k.cy - 2, y1: k.cy + 1 });
const isWall = (x, y) => x === 0 || y === 0 || x === W - 1 || y === L - 1;

export function buildDevice() {
  const inUsb = (x, y, z) => x >= USB.x0 && x <= USB.x1 && y >= USB.y0 && z >= USB.z0 && z <= USB.z1;
  const inKeyHole = (x, y) => KEYS.some((k) => inside(x, y, capRect(k)));

  const parts = [
    { name: 'case-bottom', color: '#b9beb8', explode: [0, 0, -16],
      voxels: box(0, W - 1, 0, L - 1, 0, 6, (x, y, z) => (z > 0 && !isWall(x, y)) || inUsb(x, y, z)) },
    { name: 'case-top', color: '#dfe2dc', explode: [0, 0, 26],
      voxels: box(0, W - 1, 0, L - 1, 7, LID, (x, y, z) =>
        (z < LID && !isWall(x, y)) || (z === LID && (inside(x, y, GLASS) || inKeyHole(x, y)))) },
    { name: 'battery', color: '#9fb0bf', explode: [0, 0, -9], voxels: box(3, 36, 2, 33, 1, 6) },
    { name: 'charger', color: '#2f5fa8', explode: [0, 0, -9], voxels: box(12, 28, 35, 56, 1, 3) },
    { name: 'usb-c', color: '#8d969e', explode: [0, 0, -9], voxels: box(USB.x0, USB.x1, USB.y0, USB.y1, USB.z0, USB.z1) },
    { name: 'pcb', color: '#1f6b3a', explode: [0, 0, 3],
      voxels: [
        ...box(2, 37, 1, 58, 7, 7),
        // tactile switch bodies (6 x 6) under the caps
        ...KEYS.flatMap((k) => box(k.cx - 3, k.cx + 2, k.cy - 3, k.cy + 2, 8, 11)),
      ] },
    { name: 'esp32', color: '#20252b', explode: [0, 0, 8], voxels: box(11, 28, 35, 57, 8, 10) },
    { name: 'oled-glass', color: '#05080a', explode: [0, 0, 17], voxels: box(GLASS.x0, GLASS.x1, GLASS.y0, GLASS.y1, 12, LID) },
    ...KEYS.map((k) => {
      const r = capRect(k);
      const color = k.part === 'key-ok' ? '#3fbf6f' : k.part === 'key-back' ? '#6b747b' : '#f08a2c';
      return { name: k.part, color, explode: [0, 0, 21], voxels: box(r.x0, r.x1, r.y0, r.y1, LID - 1, H - 1) };
    }),
  ];

  return {
    size: { x: W, y: L, z: H },
    parts,
    keys: KEYS.map((k) => ({ key: k.key, name: k.name, part: k.part, center: [k.cx, k.cy, H] })),
    screen: { ...SCREEN },
  };
}
