// Simulated 128x64 OLED with a 21x8 character grid (5x7 font in 6x8 cells).
#pragma once
#include <string>
#include <vector>

#include "display.h"

class OledSim : public mc::Display {
 public:
  OledSim();
  void clear() override;
  void print(int col, int row, const std::string& text, bool inverted = false) override;
  void flush() override;

  std::string rowText(int row) const;                 // working grid, trailing spaces trimmed
  bool inverted(int col, int row) const;
  const std::vector<std::string>& frames() const { return frames_; }  // one snapshot per flush()
  void clearFrames() { frames_.clear(); }             // long-running hosts (web) drop old snapshots
  std::vector<unsigned char> pixels() const;          // 128*64, row after row, 0/1
  bool savePng(const std::string& path, int scale = 4) const;

 private:
  char chars_[mc::ROWS][mc::COLS];
  bool inv_[mc::ROWS][mc::COLS];
  std::vector<std::string> frames_;
};
