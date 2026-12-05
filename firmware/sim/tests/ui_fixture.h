// Shared fixture for UI tests.
#pragma once
#include <string>

#include "fakes.h"
#include "oled.h"
#include "ui.h"

namespace uitest {

using namespace mc;

struct Fx {
  OledSim d;
  FakeHttp http;
  RelayClient relay;
  FakeStatus st;
  FakeWifi wifi;
  Ui ui;

  Fx() : relay(http), ui(relay, d, st, wifi) { ui.start(); }

  void press(Key k, int times = 1) {
    for (int i = 0; i < times; i++) ui.onKey(k);
  }
  void reply(int status, const std::string& body) { http.responses.push_back(httpResponse(status, body)); }
  // Types lowercase letters and spaces in the abc set of the editor.
  void type(const std::string& s) {
    for (size_t i = 0; i < s.size(); i++) {
      if (s[i] == ' ') press(Key::Down);
      else press(Key::Up, s[i] - 'a');
      press(Key::Right);
    }
  }
  void toMenuTop() {  // back to the menu with "Frage tippen" selected
    if (ui.screen() != Ui::Screen::Menu) press(Key::Back);
    for (int i = 0; i < 5 && d.rowText(1) != "> Frage tippen"; i++) press(Key::Down);
  }
  bool endsWith(int row, const std::string& suffix) const {
    std::string t = d.rowText(row);
    return t.size() >= suffix.size() && t.compare(t.size() - suffix.size(), suffix.size(), suffix) == 0;
  }
};

inline std::string words(size_t n) {
  std::string s;
  while (s.size() < n) s += "lorem ipsum ";
  return s.substr(0, n);
}

inline std::string latestBody(const std::string& source, const std::string& text) {
  return "{\"id\":\"1\",\"source\":\"" + source + "\",\"text\":\"" + text + "\"}";
}


}  // namespace uitest
