// Interactive terminal simulator of the pocket device: play
//   arrows or WASD = keys, Enter/Space = OK, Backspace or b = Back, q = quit.
// When stdin is not a terminal, all bytes are applied and only the last frame is printed.
#include <termios.h>
#include <unistd.h>

#include <cstdlib>
#include <iostream>
#include <string>

#include "keymap.h"
#include "oled.h"
#include "world.h"

using namespace mc;

namespace {

void draw(const OledSim& d, bool color, bool home) {
  std::string out;
  if (home) out += "\x1b[H\x1b[2J";
  out += "+" + std::string(COLS, '-') + "+\n";
  for (int r = 0; r < ROWS; r++) {
    std::string t = d.rowText(r);
    out += "|";
    bool inv = false;
    for (int c = 0; c < COLS; c++) {
      char ch = c < static_cast<int>(t.size()) ? t[static_cast<size_t>(c)] : ' ';
      bool now = d.inverted(c, r);
      if (color && now != inv) {
        out += now ? "\x1b[7m" : "\x1b[0m";
        inv = now;
      }
      out += ch;
    }
    if (color && inv) out += "\x1b[0m";
    out += "|\n";
  }
  out += "+" + std::string(COLS, '-') + "+\n";
  if (home) out += "Pfeile/WASD  Enter=OK  Backspace/b=Zurueck  q=Ende\n";
  std::cout << out << std::flush;
}

}  // namespace

int main() {
  OledSim display;
  simworld::Http http;
  RelayClient relay(http);
  simworld::Wifi wifi;
  simworld::Status status(wifi);
  Ui ui(relay, display, status, wifi);
  ui.start();

  bool color = std::getenv("NO_COLOR") == NULL;

  if (!isatty(STDIN_FILENO)) {
    std::string bytes, line;
    char buf[256];
    ssize_t n;
    while ((n = read(STDIN_FILENO, buf, sizeof buf)) > 0) bytes.append(buf, static_cast<size_t>(n));
    size_t q = bytes.find('q');
    if (q != std::string::npos) bytes.resize(q);
    std::vector<Key> keys;
    parseKeys(bytes, keys);
    for (size_t i = 0; i < keys.size(); i++) ui.onKey(keys[i]);
    draw(display, color, false);
    return 0;
  }

  struct termios old;
  tcgetattr(STDIN_FILENO, &old);
  struct termios raw = old;
  raw.c_lflag &= static_cast<tcflag_t>(~(ICANON | ECHO));
  tcsetattr(STDIN_FILENO, TCSANOW, &raw);
  draw(display, color, true);
  for (;;) {
    char buf[16];
    ssize_t n = read(STDIN_FILENO, buf, sizeof buf);
    if (n <= 0) break;
    std::string bytes(buf, static_cast<size_t>(n));
    bool quit = bytes.find('q') != std::string::npos;
    std::vector<Key> keys;
    parseKeys(bytes, keys);
    for (size_t i = 0; i < keys.size(); i++) ui.onKey(keys[i]);
    draw(display, color, true);
    if (quit) break;
  }
  tcsetattr(STDIN_FILENO, TCSANOW, &old);
  return 0;
}
