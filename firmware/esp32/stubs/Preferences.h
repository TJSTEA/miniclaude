// Minimal stand-in for Arduino-ESP32 Preferences.h (host syntax check only).
#pragma once
#include <Arduino.h>

class Preferences {
 public:
  bool begin(const char* name, bool readOnly = false, const char* partition_label = NULL);
  void end();
  bool remove(const char* key);
  size_t putUInt(const char* key, uint32_t value);
  uint32_t getUInt(const char* key, uint32_t defaultValue = 0);
  size_t putString(const char* key, const char* value);
  String getString(const char* key, String defaultValue = String());
};
