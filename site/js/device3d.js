// The 3D tab: a voxel MiniClaude (three.js) whose display runs the real firmware core (WebAssembly).
// Rendering happens only when something changes; idle rotation is skipped under reduced motion.
import * as THREE from '../vendor/three/three.module.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { buildDevice } from './model.js';
import { KeyHold } from './keys.js';
import { loadFirmware } from './firmware.js';

const OLED_W = 128;
const OLED_H = 64;
const YELLOW_ROWS = 16;
const OLED_COLOURS = { off: [5, 8, 10], yellow: [242, 201, 76], blue: [58, 141, 255] };
const TICK_MS = 10;
const TAIL_MS = 300;         // keep ticking a little after the last key event (release, debounce)
const IDLE_ROTATE_MS = 6000; // start the slow turn after this long without interaction
const TWEEN_MS = 650;

const KEYBOARD = {
  ArrowUp: 0, w: 0, W: 0,
  ArrowDown: 1, s: 1, S: 1,
  ArrowLeft: 2, a: 2, A: 2,
  ArrowRight: 3, d: 3, D: 3,
  Enter: 4, ' ': 4,
  Backspace: 5, b: 5, B: 5,
};

// Camera positions in world units (1 = 1 mm), looking at the device centre.
const VIEWS = {
  front: { pos: [0, 128, 10], target: [0, 0, -1] },
  angle: { pos: [58, 64, 76], target: [2, -7, 0] },
  explode: { pos: [112, 70, 122], target: [0, 12, 0] },
};

const FOV = 34;            // vertical field of view on a landscape stage
const FRAME_ASPECT = 1.35;  // stage aspect the VIEWS are framed for (desktop)

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** Builds one geometry per part with the faces between voxels of the same part removed. */
function partGeometry(part) {
  const filled = new Set(part.voxels.map((v) => v.join(',')));
  const base = new THREE.Color(part.color);
  const pos = [];
  const nrm = [];
  const col = [];
  const faces = [
    { n: [1, 0, 0], c: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
    { n: [-1, 0, 0], c: [[0, 1, 0], [0, 0, 0], [0, 0, 1], [0, 1, 1]] },
    { n: [0, 1, 0], c: [[1, 1, 0], [0, 1, 0], [0, 1, 1], [1, 1, 1]] },
    { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
    { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
    { n: [0, 0, -1], c: [[0, 1, 0], [1, 1, 0], [1, 0, 0], [0, 0, 0]] },
  ];
  const c = new THREE.Color();
  for (const [x, y, z] of part.voxels) {
    // A little per-voxel brightness noise gives the flat surfaces their pixel texture.
    const h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) >>> 0;
    const shade = 0.93 + ((h % 97) / 96) * 0.1;
    c.copy(base).multiplyScalar(shade);
    for (const f of faces) {
      if (filled.has(`${x + f.n[0]},${y + f.n[1]},${z + f.n[2]}`)) continue;
      const q = f.c.map(([dx, dy, dz]) => [x + dx, y + dy, z + dz]);
      for (const i of [0, 1, 2, 0, 2, 3]) {
        pos.push(...q[i]);
        nrm.push(...f.n);
        col.push(c.r, c.g, c.b);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

function drawOled(ctx, image, pixels) {
  const d = image.data;
  for (let y = 0; y < OLED_H; y++) {
    const on = y < YELLOW_ROWS ? OLED_COLOURS.yellow : OLED_COLOURS.blue;
    for (let x = 0; x < OLED_W; x++) {
      const rgb = pixels[y * OLED_W + x] ? on : OLED_COLOURS.off;
      const i = (y * OLED_W + x) * 4;
      d[i] = rgb[0];
      d[i + 1] = rgb[1];
      d[i + 2] = rgb[2];
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
}

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

/**
 * Mounts the device into `container`, which holds the panel markup:
 * [data-view], [data-status], [data-key], [data-camera], [data-action=reset], [data-display-text].
 */
export async function mountDevice(container, { reducedMotion = false, debug = false } = {}) {
  const view = container.querySelector('[data-view]');
  const status = container.querySelector('[data-status]');
  const displayText = container.querySelector('[data-display-text]');
  const cleanups = [];
  const on = (target, type, fn, opts) => {
    target.addEventListener(type, fn, opts);
    cleanups.push(() => target.removeEventListener(type, fn, opts));
  };

  const fw = await loadFirmware(new URL('../wasm/', import.meta.url));

  // Display canvas: texture on the 3D screen, or shown directly when WebGL is missing.
  const oled = document.createElement('canvas');
  oled.width = OLED_W;
  oled.height = OLED_H;
  oled.className = 'oled-flat';
  oled.setAttribute('aria-hidden', 'true');
  const octx = oled.getContext('2d');
  const oimg = octx.createImageData(OLED_W, OLED_H);

  const keys = new KeyHold(40);
  const t0 = performance.now();
  const now = () => performance.now() - t0;
  let active = true;
  let renders = 0;
  let lastMask = 0;
  let lastActivity = -Infinity;
  let tickTimer = 0;

  // ---------- 3D scene (optional) ----------
  const webgl = hasWebGL();
  let three = null;
  if (webgl) three = buildScene();
  else {
    view.append(oled);
    status.textContent = 'Dein Browser zeigt kein 3D (WebGL fehlt). Display und Tasten funktionieren trotzdem.';
  }

  function buildScene() {
    const device = buildDevice();
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    view.append(renderer.domElement);
    renderer.domElement.setAttribute('aria-hidden', 'true');

    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x445060, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.9);
    sun.position.set(40, 90, 60);
    scene.add(sun);

    // Model coordinates: x right, y away, z up. Rotate so z points up in three.js and centre it.
    const root = new THREE.Group();
    root.rotation.x = -Math.PI / 2;
    root.position.set(-device.size.x / 2, -device.size.z / 2, device.size.y / 2);
    scene.add(root);

    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    const groups = new Map();
    const keyMeshes = [];
    for (const part of device.parts) {
      const group = new THREE.Group();
      const mesh = new THREE.Mesh(partGeometry(part), material);
      mesh.name = part.name;
      group.add(mesh);
      group.userData = { explode: new THREE.Vector3(...part.explode), press: 0 };
      root.add(group);
      groups.set(part.name, group);
      const k = device.keys.find((kk) => kk.part === part.name);
      if (k) { mesh.userData.key = k.key; keyMeshes.push(mesh); }
    }

    // The OLED picture lies on the glass, flush with the lid.
    const texture = new THREE.CanvasTexture(oled);
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.colorSpace = THREE.SRGBColorSpace;
    const s = device.screen;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), new THREE.MeshBasicMaterial({ map: texture }));
    screen.position.set(s.x + s.w / 2, s.y + s.h / 2, s.z + 0.02);
    groups.get('oled-glass').add(screen);

    const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 1000);
    camera.position.set(...VIEWS.angle.pos);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...VIEWS.angle.target);
    controls.enableDamping = !reducedMotion;
    controls.enablePan = false;
    controls.minDistance = 60;
    controls.maxDistance = 220;
    controls.autoRotateSpeed = 0.6;
    controls.update();

    return { device, renderer, scene, camera, controls, groups, keyMeshes, texture, material, root };
  }

  // ---------- render loop (on demand) ----------
  let raf = 0;
  let dirty = true;
  let camTween = null;
  let explode = { from: 0, to: 0, start: 0, value: 0 };

  function requestRender() {
    dirty = true;
    if (three && !raf && active) raf = requestAnimationFrame(frame);
  }

  function frame(t) {
    raf = 0;
    if (!three || !active) return;
    let again = false;
    if (camTween) {
      const k = Math.min(1, (t - camTween.start) / TWEEN_MS);
      const e = ease(k);
      three.camera.position.lerpVectors(camTween.fromPos, camTween.toPos, e);
      three.controls.target.lerpVectors(camTween.fromTarget, camTween.toTarget, e);
      if (k >= 1) camTween = null;
      dirty = true;
      again = true;
    }
    if (explode.value !== explode.to) {
      const k = reducedMotion ? 1 : Math.min(1, (t - explode.start) / TWEEN_MS);
      explode.value = explode.from + (explode.to - explode.from) * ease(k);
      if (k >= 1) explode.value = explode.to;
      placeParts();
      again = true;
    }
    const idle = !reducedMotion && !document.hidden && performance.now() - lastInteraction > IDLE_ROTATE_MS;
    three.controls.autoRotate = idle && !camTween;
    if (three.controls.update()) { dirty = true; again = true; }
    if (three.controls.autoRotate) again = true;
    if (dirty) {
      three.renderer.render(three.scene, three.camera);
      renders++;
      if (debug) window.__mcRenders = renders;
      dirty = false;
    }
    if (again) raf = requestAnimationFrame(frame);
    else scheduleIdleRotation();
  }

  let idleTimer = 0;
  function scheduleIdleRotation() {
    if (reducedMotion || !three) return;
    clearTimeout(idleTimer);
    idleTimer = setTimeout(requestRender, Math.max(0, IDLE_ROTATE_MS - (performance.now() - lastInteraction)) + 20);
  }
  cleanups.push(() => clearTimeout(idleTimer));

  let lastInteraction = performance.now();
  const touched = () => { lastInteraction = performance.now(); };

  function placeParts() {
    for (const g of three.groups.values()) {
      g.position.copy(g.userData.explode).multiplyScalar(explode.value);
      g.position.z -= g.userData.press;
    }
    dirty = true;
  }

  function resize() {
    if (!three) return;
    const w = view.clientWidth;
    const h = view.clientHeight;
    if (!w || !h) return;
    three.renderer.setSize(w, h, false);
    const aspect = w / h;
    three.camera.aspect = aspect;
    // The views are framed for a landscape stage; on narrower stages keep the horizontal field of
    // view instead of the vertical one, so the device is not cut off left and right on phones.
    three.camera.fov = aspect >= FRAME_ASPECT ? FOV
      : (2 * Math.atan(Math.tan((FOV * Math.PI) / 360) * (FRAME_ASPECT / aspect)) * 180) / Math.PI;
    three.camera.updateProjectionMatrix();
    requestRender();
  }
  if (three) {
    const ro = new ResizeObserver(resize);
    ro.observe(view);
    cleanups.push(() => ro.disconnect());
    on(three.controls, 'change', () => requestRender());
    on(three.controls, 'start', () => { touched(); camTween = null; });
  }

  // ---------- firmware ticking ----------
  function refreshDisplay() {
    drawOled(octx, oimg, fw.pixels());
    displayText.textContent = fw.text().split('\n').map((l) => l.trimEnd()).join('\n');
    if (three) { three.texture.needsUpdate = true; requestRender(); }
  }

  function showPressed(mask) {
    if (mask === lastMask) return;
    for (let k = 0; k < 6; k++) {
      const down = Boolean((mask >> k) & 1);
      container.querySelector(`[data-key="${k}"]`)?.classList.toggle('is-down', down);
      if (three) three.groups.get(three.device.keys[k].part).userData.press = down ? 1 : 0;
    }
    if (three) { placeParts(); requestRender(); }
  }

  // Timers can fire late (busy main thread, slow phone). Each tick replays the missed time in
  // 10 ms steps with the key state of that moment, so the firmware's 25 ms debounce always sees a tap.
  let lastTick = 0;
  function tick() {
    const t = now();
    let changed = false;
    let mask = lastMask < 0 ? 0 : lastMask;
    while (lastTick + TICK_MS <= t) {
      lastTick += TICK_MS;
      mask = keys.mask(lastTick);
      if (fw.tick(lastTick, mask)) changed = true;
      showPressed(mask);
      lastMask = mask;
    }
    if (changed) refreshDisplay();
    if (!keys.active(t) && t - lastActivity > TAIL_MS) { clearInterval(tickTimer); tickTimer = 0; }
  }

  function wake() {
    const t = now();
    lastActivity = t;
    if (!tickTimer) {
      lastTick = Math.max(lastTick, t - TICK_MS);  // skip the idle gap
      tickTimer = setInterval(tick, TICK_MS);
    }
    tick();
  }
  cleanups.push(() => clearInterval(tickTimer));

  const press = (k) => { touched(); keys.press(k, now()); wake(); };
  const release = (k) => { keys.release(k, now()); wake(); };
  const releaseAll = () => { keys.releaseAll(now()); wake(); };

  // ---------- input: 3D keys ----------
  if (three) {
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const pointerKeys = new Map();  // pointerId -> key
    const hitKey = (e) => {
      const r = three.renderer.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, three.camera);
      const hit = ray.intersectObjects(three.keyMeshes, false)[0];
      return hit ? hit.object.userData.key : null;
    };
    // Capture phase on the wrapper: a key press must not start an orbit drag.
    on(view, 'pointerdown', (e) => {
      const k = hitKey(e);
      if (k === null) return;
      e.stopPropagation();
      e.preventDefault();
      pointerKeys.set(e.pointerId, k);
      view.setPointerCapture?.(e.pointerId);
      press(k);
    }, { capture: true });
    const up = (e) => {
      if (!pointerKeys.has(e.pointerId)) return;
      release(pointerKeys.get(e.pointerId));
      pointerKeys.delete(e.pointerId);
      e.stopPropagation();
    };
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) on(view, type, up, { capture: true });
    on(view, 'pointermove', (e) => {
      // Show a pointer over keys (desktop).
      if (e.pointerType === 'mouse' && !pointerKeys.size) view.classList.toggle('over-key', hitKey(e) !== null);
    });
  }

  // ---------- input: 2D keypad ----------
  for (const btn of container.querySelectorAll('[data-key]')) {
    const k = Number(btn.dataset.key);
    on(btn, 'pointerdown', (e) => { e.preventDefault(); btn.setPointerCapture?.(e.pointerId); press(k); });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) on(btn, type, () => release(k));
    // Keyboard activation (Enter/Space on a focused button) arrives as a click with detail 0.
    on(btn, 'click', (e) => { if (e.detail === 0) { press(k); release(k); } });
    on(btn, 'contextmenu', (e) => e.preventDefault());
  }

  // ---------- input: keyboard ----------
  on(window, 'keydown', (e) => {
    if (!active || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest?.('button, a, input, textarea, select, .tabs')) return;
    const k = KEYBOARD[e.key];
    if (k === undefined) return;
    e.preventDefault();
    if (!e.repeat) press(k);  // holding is handled by the firmware's own repeat
  });
  on(window, 'keyup', (e) => {
    const k = KEYBOARD[e.key];
    if (k !== undefined) release(k);
  });
  on(window, 'blur', releaseAll);
  on(document, 'visibilitychange', () => { if (document.hidden) releaseAll(); else requestRender(); });

  // ---------- buttons ----------
  const cameraButtons = [...container.querySelectorAll('[data-camera]')];
  function setView(name) {
    if (!three) return;
    touched();
    const v = VIEWS[name];
    const toPos = new THREE.Vector3(...v.pos);
    const toTarget = new THREE.Vector3(...v.target);
    if (reducedMotion) {
      three.camera.position.copy(toPos);
      three.controls.target.copy(toTarget);
      camTween = null;
    } else {
      camTween = { start: performance.now(), fromPos: three.camera.position.clone(), toPos,
        fromTarget: three.controls.target.clone(), toTarget };
    }
    const target = name === 'explode' ? 1 : 0;
    if (explode.to !== target) explode = { from: explode.value, to: target, start: performance.now(), value: explode.value };
    for (const b of cameraButtons) b.setAttribute('aria-pressed', String(b.dataset.camera === name));
    requestRender();
  }
  for (const b of cameraButtons) on(b, 'click', () => setView(b.dataset.camera));

  on(container.querySelector('[data-action="reset"]'), 'click', () => {
    fw.reset();
    keys.releaseAll(now());
    lastMask = -1;
    wake();
  });

  // ---------- start ----------
  lastTick = now();
  fw.tick(lastTick, 0);
  refreshDisplay();
  if (three) {
    resize();
    status.textContent = '';
  }
  container.dataset.state = 'ready';

  if (debug) {
    window.__mcRenders = renders;
    window.__mcDevice = {
      keyScreenPos(name) {
        const k = three.device.keys.find((kk) => kk.name === name);
        const p = new THREE.Vector3(k.center[0], k.center[1], k.center[2] - 0.5).applyMatrix4(three.root.matrixWorld);
        three.camera.updateMatrixWorld();
        p.project(three.camera);
        const r = three.renderer.domElement.getBoundingClientRect();
        return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height };
      },
      /** Screen-space box (CSS px, relative to the canvas) of every corner of every part's bounding box. */
      boundsOnScreen() {
        three.root.updateMatrixWorld(true);
        three.camera.updateMatrixWorld();
        const r = three.renderer.domElement.getBoundingClientRect();
        const out = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity, width: r.width, height: r.height };
        const box = new THREE.Box3();
        three.root.traverse((o) => {
          if (!o.isMesh) return;
          box.setFromObject(o);
          for (let i = 0; i < 8; i++) {
            const p = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(three.camera);
            const x = ((p.x + 1) / 2) * r.width;
            const y = ((1 - p.y) / 2) * r.height;
            out.left = Math.min(out.left, x); out.right = Math.max(out.right, x);
            out.top = Math.min(out.top, y); out.bottom = Math.max(out.bottom, y);
          }
        });
        for (const k of ['left', 'top', 'right', 'bottom']) out[k] = Math.round(out[k]);
        return out;
      },
    };
  }

  return {
    setActive(on) {
      active = on;
      if (!on) { releaseAll(); if (raf) cancelAnimationFrame(raf); raf = 0; }
      else { touched(); resize(); requestRender(); }
    },
    destroy() {
      active = false;
      if (raf) cancelAnimationFrame(raf);
      for (const fn of cleanups) fn();
      if (three) {
        three.controls.dispose();
        three.scene.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
        three.renderer.dispose();
        three.renderer.domElement.remove();
      }
      oled.remove();
    },
  };
}
