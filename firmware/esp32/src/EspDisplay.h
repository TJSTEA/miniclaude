// SSD1306 128x64 as a 21x8 character grid (5x7 font in 6x8 cells).
#pragma once
#include <U8g2lib.h>

#include <string>

#include "display.h"
#include "pins.h"

class EspDisplay : public mc::Display {
 public:
  EspDisplay() : u8g2_(U8G2_R0, U8X8_PIN_NONE, PIN_SCL, PIN_SDA) {}

  void begin() {
    u8g2_.begin();
    u8g2_.setFont(u8g2_font_5x7_tr);
    u8g2_.setFontMode(1);  // transparent: we draw our own background boxes
    u8g2_.setDrawColor(1);
  }

  void clear() override { u8g2_.clearBuffer(); }

  void print(int col, int row, const std::string& text, bool inverted = false) override {
    if (row < 0 || row >= mc::ROWS || col < 0 || col >= mc::COLS) return;
    size_t n = text.size();
    if (n > static_cast<size_t>(mc::COLS - col)) n = static_cast<size_t>(mc::COLS - col);
    if (n == 0) return;
    int y = 8 * row + 6;  // baseline
    if (inverted) {
      u8g2_.setDrawColor(1);
      u8g2_.drawBox(6 * col, 8 * row, static_cast<int>(6 * n), 8);
      u8g2_.setDrawColor(0);
    }
    for (size_t i = 0; i < n; i++) {
      unsigned char c = static_cast<unsigned char>(text[i]);
      if (c < 32 || c > 126) c = '?';
      u8g2_.drawGlyph(1 + 6 * (col + static_cast<int>(i)), y, c);  // glyphs advance 5 px, cells are 6 px
    }
    u8g2_.setDrawColor(1);
  }

  void flush() override { u8g2_.sendBuffer(); }

 private:
  U8G2_SSD1306_128X64_NONAME_F_HW_I2C u8g2_;
};
