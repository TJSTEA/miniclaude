// Text editor state for six keys: pick a character from a ring, then accept it.
#pragma once
#include <stddef.h>

#include <string>

namespace mc {

class Editor {
 public:
  Editor();

  void reset(const std::string& initialText, size_t maxLen);

  const std::string& text() const { return text_; }
  size_t maxLen() const { return maxLen_; }
  char pending() const;         // proposed character, not yet part of the text
  const char* setTag() const;   // "abc", "ABC", "123" or "?!%"

  void nextChar();  // next character in the current set (ring)
  void prevChar();  // previous character (ring)
  void nextSet();   // abc -> ABC -> 123 -> ?!% -> abc, pending = start of the set
  void accept();    // appends the pending character (ignored at maxLen), pending = start of set
  bool backspace(); // removes the last character; false if the text was empty

 private:
  std::string text_;
  size_t maxLen_;
  int set_;
  size_t idx_;
};

}  // namespace mc
