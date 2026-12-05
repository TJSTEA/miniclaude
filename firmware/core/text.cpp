#include "text.h"

namespace mc {

static void wrapParagraph(const std::string& para, size_t cols, std::vector<std::string>& out) {
  std::string line;
  size_t i = 0;
  while (i < para.size()) {
    while (i < para.size() && (para[i] == ' ' || para[i] == '\t' || para[i] == '\r')) i++;
    size_t start = i;
    while (i < para.size() && para[i] != ' ' && para[i] != '\t' && para[i] != '\r') i++;
    if (i == start) break;
    std::string word = para.substr(start, i - start);

    if (!line.empty() && line.size() + 1 + word.size() > cols) {
      out.push_back(line);
      line.clear();
    }
    if (word.size() > cols) {
      if (!line.empty()) {
        out.push_back(line);
        line.clear();
      }
      while (word.size() > cols) {
        out.push_back(word.substr(0, cols));
        word = word.substr(cols);
      }
    }
    if (!line.empty()) line += ' ';
    line += word;
  }
  if (!line.empty()) out.push_back(line);
}

std::vector<std::string> wrapText(const std::string& text, int cols) {
  std::vector<std::string> out;
  size_t width = cols < 1 ? 1 : static_cast<size_t>(cols);
  size_t start = 0;
  while (start <= text.size()) {
    size_t nl = text.find('\n', start);
    if (nl == std::string::npos) nl = text.size();
    wrapParagraph(text.substr(start, nl - start), width, out);
    start = nl + 1;
  }
  return out;
}

std::string clipText(const std::string& s, int cols) {
  size_t n = cols < 0 ? 0 : static_cast<size_t>(cols);
  return s.size() <= n ? s : s.substr(0, n);
}

}  // namespace mc
