#include "keymap.h"

using mc::Key;

void parseKeys(const std::string& bytes, std::vector<Key>& out) {
  for (size_t i = 0; i < bytes.size(); i++) {
    char c = bytes[i];
    switch (c) {
      case 'w': case 'W': out.push_back(Key::Up); break;
      case 's': case 'S': out.push_back(Key::Down); break;
      case 'a': case 'A': out.push_back(Key::Left); break;
      case 'd': case 'D': out.push_back(Key::Right); break;
      case '\n': case '\r': case ' ': out.push_back(Key::Ok); break;
      case 0x7f: case 0x08: case 'b': case 'B': out.push_back(Key::Back); break;
      case 0x1b:
        if (i + 2 < bytes.size() && bytes[i + 1] == '[') {
          char f = bytes[i + 2];
          if (f == 'A') out.push_back(Key::Up);
          else if (f == 'B') out.push_back(Key::Down);
          else if (f == 'D') out.push_back(Key::Left);
          else if (f == 'C') out.push_back(Key::Right);
          i += 2;  // the whole sequence is consumed, known or not
        }
        break;
      default: break;
    }
  }
}
