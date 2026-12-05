// Text helpers for the 21x8 character display. No Arduino dependencies.
#pragma once
#include <string>
#include <vector>

namespace mc {

constexpr int COLS = 21;
constexpr int ROWS = 8;

// Greedy word wrap. '\n' forces a break, runs of spaces collapse, words longer
// than `cols` are hard-broken. Empty or blank input yields no lines.
std::vector<std::string> wrapText(const std::string& text, int cols = COLS);

// Truncate to at most `cols` characters.
std::string clipText(const std::string& s, int cols);

// Replaces every non-ASCII UTF-8 character (and control character) with one '?'.
std::string asciiSafe(const std::string& s);

}  // namespace mc
