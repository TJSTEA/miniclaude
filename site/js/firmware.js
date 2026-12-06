// Loads the firmware core compiled to WebAssembly (firmware/web) and wraps its C interface.

export async function loadFirmware(baseUrl) {
  const { default: createModule } = await import(new URL('device.mjs', baseUrl).href);
  const m = await createModule({ locateFile: (file) => new URL(file, baseUrl).href });
  m._mc_reset();
  return {
    reset() { m._mc_reset(); },
    /** Advances the device to `nowMs` with the given key mask; true if the display changed. */
    tick(nowMs, mask) { return m._mc_tick(nowMs >>> 0, mask) === 1; },
    /** 128 x 64 bytes, 0 or 1, row by row. Valid until the next call. */
    pixels() { const p = m._mc_pixels(); return m.HEAPU8.subarray(p, p + 128 * 64); },
    text() { return m.UTF8ToString(m._mc_text()); },
  };
}
