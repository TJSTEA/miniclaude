// Display abstraction: a 21x8 character grid on a 128x64 monochrome OLED.
#pragma once
#include <string>

#include "text.h"

namespace mc {

class Display {
 public:
  virtual ~Display() {}
  virtual void clear() = 0;
  // Writes `text` at (col,row), clipped at COLS; rows outside 0..ROWS-1 are ignored.
  virtual void print(int col, int row, const std::string& text, bool inverted = false) = 0;
  virtual void flush() = 0;
};

}  // namespace mc
