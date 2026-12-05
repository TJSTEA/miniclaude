// Minimal stand-in for the Arduino core (host syntax check only, never used by PlatformIO).
#pragma once
#include <stddef.h>
#include <stdint.h>
#include <string.h>
#include <time.h>

#define HIGH 0x1
#define LOW 0x0
#define INPUT_PULLUP 0x05

void pinMode(uint8_t pin, uint8_t mode);
int digitalRead(uint8_t pin);
unsigned long millis();
void delay(uint32_t ms);
void configTime(long gmtOffset_sec, int daylightOffset_sec, const char* server1, const char* server2 = NULL,
                const char* server3 = NULL);

class String {
 public:
  String(const char* s = "");
  String(unsigned int v);
  String operator+(const String& other) const;
  String operator+(unsigned int v) const;
  unsigned int length() const;
  const char* c_str() const;
};

class HardwareSerial {
 public:
  void begin(unsigned long baud);
  size_t println(const char* s);
};
extern HardwareSerial Serial;
