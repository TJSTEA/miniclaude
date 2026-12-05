// Debouncing and key repeat for six buttons. No Arduino dependencies.
#pragma once
#include <stdint.h>

#include "keys.h"

namespace mc {

class ButtonScanner {
 public:
  enum { KEYS = 6 };

  ButtonScanner(uint32_t debounceMs = 25, uint32_t repeatDelayMs = 500, uint32_t repeatEveryMs = 120);

  // raw[i] is true while Key i (static_cast<Key>(i)) is physically pressed.
  // Writes the key events to handle now into `out` and returns their number.
  // A state change counts once the raw value has been stable for debounceMs.
  // One event per press; only Up and Down repeat while held.
  int update(uint32_t nowMs, const bool raw[KEYS], Key out[KEYS]);

 private:
  uint32_t debounceMs_, repeatDelayMs_, repeatEveryMs_;
  bool lastRaw_[KEYS];
  bool stable_[KEYS];
  uint32_t lastChange_[KEYS];
  uint32_t nextRepeat_[KEYS];
};

}  // namespace mc
