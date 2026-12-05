#include "buttons.h"

namespace mc {

ButtonScanner::ButtonScanner(uint32_t debounceMs, uint32_t repeatDelayMs, uint32_t repeatEveryMs)
    : debounceMs_(debounceMs), repeatDelayMs_(repeatDelayMs), repeatEveryMs_(repeatEveryMs) {
  for (int i = 0; i < KEYS; i++) {
    lastRaw_[i] = false;
    stable_[i] = false;
    lastChange_[i] = 0;
    nextRepeat_[i] = 0;
  }
}

int ButtonScanner::update(uint32_t nowMs, const bool raw[KEYS], Key out[KEYS]) {
  int n = 0;
  for (int i = 0; i < KEYS; i++) {
    if (raw[i] != lastRaw_[i]) {
      lastRaw_[i] = raw[i];
      lastChange_[i] = nowMs;
    }
    bool repeatable = i == static_cast<int>(Key::Up) || i == static_cast<int>(Key::Down);
    if (lastRaw_[i] != stable_[i]) {
      if (nowMs - lastChange_[i] >= debounceMs_) {
        stable_[i] = lastRaw_[i];
        if (stable_[i]) {
          out[n++] = static_cast<Key>(i);
          nextRepeat_[i] = nowMs + repeatDelayMs_;
        }
      }
    } else if (stable_[i] && repeatable && nowMs >= nextRepeat_[i]) {
      out[n++] = static_cast<Key>(i);
      do {
        nextRepeat_[i] += repeatEveryMs_;
      } while (nextRepeat_[i] <= nowMs);
    }
  }
  return n;
}

}  // namespace mc
