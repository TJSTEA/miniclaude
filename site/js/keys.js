// Key state for the simulated device. A key stays pressed from press() until
// max(release time, press time + minHoldMs), so a quick tap still lasts longer than the
// firmware's 25 ms debounce. Keys are numbered like enum class mc::Key (0 = Up … 5 = Back).

export class KeyHold {
  constructor(minHoldMs = 40) {
    this.minHoldMs = minHoldMs;
    this.keys = new Map();  // key -> { pressedAt, releasedAt|null }
  }

  press(key, now) {
    const k = this.keys.get(key);
    if (k && k.releasedAt === null) return;  // already held
    this.keys.set(key, { pressedAt: now, releasedAt: null });
  }

  release(key, now) {
    const k = this.keys.get(key);
    if (k && k.releasedAt === null) k.releasedAt = now;
  }

  releaseAll(now) {
    for (const k of this.keys.values()) if (k.releasedAt === null) k.releasedAt = now;
  }

  mask(now) {
    let m = 0;
    for (const [key, k] of this.keys) {
      const until = k.releasedAt === null ? Infinity : Math.max(k.releasedAt, k.pressedAt + this.minHoldMs);
      if (now >= until) this.keys.delete(key);
      else if (now >= k.pressedAt) m |= 1 << key;
    }
    return m;
  }

  active(now) {
    return this.mask(now) !== 0;
  }
}
