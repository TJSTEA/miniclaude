// C interface of the firmware core for the browser (Emscripten).
// The relay and the WLAN are simulated (sim/world.h): the website never talks to a real relay.
#include <emscripten/emscripten.h>
#include <stdint.h>

#include <memory>
#include <string>
#include <vector>

#include "buttons.h"
#include "oled.h"
#include "world.h"

namespace {

struct Device {
  OledSim display;
  simworld::Http http;
  mc::RelayClient relay;
  simworld::Wifi wifi;
  simworld::Status status;
  mc::Ui ui;
  mc::ButtonScanner scanner;
  Device() : relay(http), status(wifi), ui(relay, display, status, wifi), scanner(25, 500, 120) { ui.start(); }
};

std::unique_ptr<Device> dev;
std::vector<unsigned char> pixelBuf;
std::string textBuf;
std::string lastSnapshot;  // text plus inversion, to detect display changes

std::string snapshot() {
  std::string s;
  for (int r = 0; r < mc::ROWS; r++) {
    s += dev->display.rowText(r);
    s += '|';
    for (int c = 0; c < mc::COLS; c++) s += dev->display.inverted(c, r) ? '1' : '0';
  }
  return s;
}

}  // namespace

extern "C" {

EMSCRIPTEN_KEEPALIVE void mc_reset() {
  dev.reset(new Device());
  dev->display.clearFrames();
  lastSnapshot.clear();  // the first tick after a reset always reports a change
}

EMSCRIPTEN_KEEPALIVE int mc_tick(uint32_t nowMs, int mask) {
  if (!dev) mc_reset();
  bool raw[mc::ButtonScanner::KEYS];
  for (int i = 0; i < mc::ButtonScanner::KEYS; i++) raw[i] = (mask >> i) & 1;
  mc::Key events[mc::ButtonScanner::KEYS];
  int n = dev->scanner.update(nowMs, raw, events);
  for (int i = 0; i < n; i++) dev->ui.onKey(events[i]);
  dev->display.clearFrames();
  std::string now = snapshot();
  if (now == lastSnapshot) return 0;
  lastSnapshot = now;
  return 1;
}

EMSCRIPTEN_KEEPALIVE const uint8_t* mc_pixels() {
  if (!dev) mc_reset();
  pixelBuf = dev->display.pixels();
  return pixelBuf.data();
}

EMSCRIPTEN_KEEPALIVE const char* mc_text() {
  if (!dev) mc_reset();
  textBuf.clear();
  for (int r = 0; r < mc::ROWS; r++) {
    if (r) textBuf += '\n';
    textBuf += dev->display.rowText(r);
  }
  return textBuf.c_str();
}

}  // extern "C"
