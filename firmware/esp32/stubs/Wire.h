// Minimal stand-in for Arduino Wire.h (host syntax check only; U8g2 hardware I2C pulls it in).
#pragma once
#include <Arduino.h>

class TwoWire {
 public:
  bool begin(int sda = -1, int scl = -1, uint32_t frequency = 0);
};
extern TwoWire Wire;
