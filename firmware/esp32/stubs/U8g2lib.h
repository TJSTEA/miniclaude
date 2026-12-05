// Minimal stand-in for U8g2lib.h (host syntax check only).
#pragma once
#include <Wire.h>

struct u8g2_cb_t;
extern const u8g2_cb_t u8g2_cb_r0;
#define U8G2_R0 (&u8g2_cb_r0)
#define U8X8_PIN_NONE 255
extern const uint8_t u8g2_font_5x7_tr[];

class U8G2_SSD1306_128X64_NONAME_F_HW_I2C {
 public:
  U8G2_SSD1306_128X64_NONAME_F_HW_I2C(const u8g2_cb_t* rotation, uint8_t reset = U8X8_PIN_NONE,
                                      uint8_t clock = U8X8_PIN_NONE, uint8_t data = U8X8_PIN_NONE);
  bool begin();
  void clearBuffer();
  void sendBuffer();
  void setFont(const uint8_t* font);
  void setFontMode(uint8_t is_transparent);
  void setDrawColor(uint8_t color);
  void drawBox(int x, int y, int w, int h);
  int drawGlyph(int x, int y, uint16_t encoding);
};
