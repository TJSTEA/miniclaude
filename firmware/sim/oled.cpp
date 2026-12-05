#include "oled.h"

#include "font5x7.h"
#include "png.h"

namespace {
const int kWidth = 128;
const int kHeight = 64;
const int kCellW = 6;
const int kCellH = 8;
const int kXOffset = 1;  // centers 21*6=126 px on a 128 px wide display
}  // namespace

OledSim::OledSim() { clear(); }

void OledSim::clear() {
  for (int r = 0; r < mc::ROWS; r++)
    for (int c = 0; c < mc::COLS; c++) {
      chars_[r][c] = ' ';
      inv_[r][c] = false;
    }
}

void OledSim::print(int col, int row, const std::string& text, bool inverted) {
  if (row < 0 || row >= mc::ROWS) return;
  std::string safe = mc::asciiSafe(text);
  for (size_t i = 0; i < safe.size(); i++) {
    int c = col + static_cast<int>(i);
    if (c < 0 || c >= mc::COLS) continue;
    chars_[row][c] = safe[i];
    inv_[row][c] = inverted;
  }
}

void OledSim::flush() {
  std::string frame;
  for (int r = 0; r < mc::ROWS; r++) {
    if (r) frame += '\n';
    frame += rowText(r);
  }
  frames_.push_back(frame);
}

std::string OledSim::rowText(int row) const {
  if (row < 0 || row >= mc::ROWS) return "";
  std::string s(chars_[row], mc::COLS);
  size_t end = s.find_last_not_of(' ');
  return end == std::string::npos ? "" : s.substr(0, end + 1);
}

bool OledSim::inverted(int col, int row) const {
  if (row < 0 || row >= mc::ROWS || col < 0 || col >= mc::COLS) return false;
  return inv_[row][col];
}

std::vector<unsigned char> OledSim::pixels() const {
  std::vector<unsigned char> p(static_cast<size_t>(kWidth) * kHeight, 0);
  for (int r = 0; r < mc::ROWS; r++)
    for (int c = 0; c < mc::COLS; c++) {
      int x0 = kXOffset + c * kCellW;
      int y0 = r * kCellH;
      bool inv = inv_[r][c];
      if (inv)
        for (int y = 0; y < kCellH; y++)
          for (int x = 0; x < kCellW; x++) p[static_cast<size_t>(y0 + y) * kWidth + x0 + x] = 1;
      unsigned char ch = static_cast<unsigned char>(chars_[r][c]);
      if (ch < 32 || ch > 126) ch = '?';
      const unsigned char* glyph = FONT5X7[ch - 32];
      for (int y = 0; y < 7; y++)
        for (int x = 0; x < 5; x++)
          if (glyph[y] & (0x80 >> x)) p[static_cast<size_t>(y0 + y) * kWidth + x0 + x] = inv ? 0 : 1;
    }
  return p;
}

bool OledSim::savePng(const std::string& path, int scale) const {
  if (scale < 1) return false;
  std::vector<unsigned char> p = pixels();
  const unsigned char on[3] = {0x7F, 0xD8, 0xFF};
  const unsigned char off[3] = {0x05, 0x07, 0x0A};
  int w = kWidth * scale, h = kHeight * scale;
  std::vector<unsigned char> rgb(static_cast<size_t>(w) * h * 3);
  for (int y = 0; y < h; y++)
    for (int x = 0; x < w; x++) {
      const unsigned char* col = p[static_cast<size_t>(y / scale) * kWidth + x / scale] ? on : off;
      unsigned char* dst = &rgb[(static_cast<size_t>(y) * w + x) * 3];
      dst[0] = col[0];
      dst[1] = col[1];
      dst[2] = col[2];
    }
  return writePng(path, w, h, rgb);
}
