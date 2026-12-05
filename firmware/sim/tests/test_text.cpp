#include "test.h"
#include "text.h"

using mc::wrapText;
using mc::clipText;

static std::vector<std::string> V(const char* a = 0, const char* b = 0, const char* c = 0) {
  std::vector<std::string> v;
  if (a) v.push_back(a);
  if (b) v.push_back(b);
  if (c) v.push_back(c);
  return v;
}

TEST(wrap_short_text_one_line) { CHECK_EQ(wrapText("Hallo Welt"), V("Hallo Welt")); }

TEST(wrap_breaks_at_spaces) {
  CHECK_EQ(wrapText("aaaa bbbb cccc dddd eeee ffff"), V("aaaa bbbb cccc dddd", "eeee ffff"));
}

TEST(wrap_exact_width_stays_one_line) {
  CHECK_EQ(wrapText(std::string(21, 'x')), V(std::string(21, 'x').c_str()));
  CHECK_EQ(wrapText("aaaaaaaaaa bbbbbbbbbb c"), V("aaaaaaaaaa bbbbbbbbbb", "c"));
}

TEST(wrap_hard_breaks_long_word) {
  std::vector<std::string> v = wrapText(std::string(50, 'x'));
  CHECK_EQ(v.size(), 3u);
  CHECK_EQ(v[0].size(), 21u);
  CHECK_EQ(v[1].size(), 21u);
  CHECK_EQ(v[2].size(), 8u);
}

TEST(wrap_collapses_spaces_and_trims) { CHECK_EQ(wrapText("  a   b  "), V("a b")); }

TEST(wrap_newline_forces_break) { CHECK_EQ(wrapText("ab\ncd"), V("ab", "cd")); }

TEST(wrap_empty_is_empty) {
  CHECK(wrapText("").empty());
  CHECK(wrapText("   ").empty());
}

TEST(clip_cuts_and_keeps_short) {
  CHECK_EQ(clipText("abcdef", 4), std::string("abcd"));
  CHECK_EQ(clipText("ab", 4), std::string("ab"));
}

TEST(ascii_safe_replaces_non_ascii_per_character) {
  CHECK_EQ(mc::asciiSafe("Heim"), std::string("Heim"));
  CHECK_EQ(mc::asciiSafe("\xC3\xA4"), std::string("?"));
  CHECK_EQ(mc::asciiSafe("Tom\xE2\x80\x99s iPhone"), std::string("Tom?s iPhone"));
  CHECK_EQ(mc::asciiSafe("\x01x"), std::string("?x"));
}
