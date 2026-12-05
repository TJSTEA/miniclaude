#include "editor.h"

namespace mc {

namespace {

const int kSets = 4;
const char* kChars[kSets] = {
    " abcdefghijklmnopqrstuvwxyz",
    " ABCDEFGHIJKLMNOPQRSTUVWXYZ",
    "0123456789",
    "?!.,:;-'\"()+*/=%@#&_",
};
const size_t kStart[kSets] = {1, 1, 0, 0};  // first proposed character of each set
const char* kTags[kSets] = {"abc", "ABC", "123", "?!%"};

size_t length(int set) {
  size_t n = 0;
  while (kChars[set][n]) n++;
  return n;
}

}  // namespace

Editor::Editor() : maxLen_(0), set_(0), idx_(kStart[0]) {}

void Editor::reset(const std::string& initialText, size_t maxLen) {
  text_ = initialText.substr(0, maxLen);
  maxLen_ = maxLen;
  set_ = 0;
  idx_ = kStart[0];
}

char Editor::pending() const { return kChars[set_][idx_]; }

const char* Editor::setTag() const { return kTags[set_]; }

void Editor::nextChar() { idx_ = (idx_ + 1) % length(set_); }

void Editor::prevChar() { idx_ = (idx_ + length(set_) - 1) % length(set_); }

void Editor::nextSet() {
  set_ = (set_ + 1) % kSets;
  idx_ = kStart[set_];
}

void Editor::accept() {
  if (text_.size() < maxLen_) text_ += pending();
  idx_ = kStart[set_];
}

bool Editor::backspace() {
  if (text_.empty()) return false;
  text_.erase(text_.size() - 1);
  return true;
}

}  // namespace mc
