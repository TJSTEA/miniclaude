// Writes the ten documentation screenshots: scenarios <output-dir>
#include <iostream>
#include <string>

#include "oled.h"
#include "world.h"

using namespace mc;

namespace {

struct Rig {
  OledSim d;
  simworld::Http http;
  RelayClient relay;
  simworld::Wifi wifi;
  simworld::Status status;
  Ui ui;
  Rig() : relay(http), status(wifi), ui(relay, d, status, wifi) { ui.start(); }
  void press(Key k, int n = 1) { for (int i = 0; i < n; i++) ui.onKey(k); }
};

int failures = 0;

void shot(const Rig& r, const std::string& dir, const std::string& name) {
  std::string path = dir + "/" + name + ".png";
  if (!r.d.savePng(path, 4)) {
    std::cerr << "cannot write " << path << "\n";
    failures++;
  } else {
    std::cout << "wrote " << path << "\n";
  }
}

}  // namespace

int main(int argc, char** argv) {
  if (argc != 2) {
    std::cerr << "usage: scenarios <output-dir>\n";
    return 2;
  }
  std::string dir = argv[1];

  { Rig r; shot(r, dir, "01-menu"); }

  { Rig r; r.press(Key::Down); r.press(Key::Ok); shot(r, dir, "02-quick"); }

  { Rig r; r.press(Key::Ok); simworld::typeText(r.ui, "Hallo"); r.press(Key::Up, 3); shot(r, dir, "03-editor"); }

  {
    Rig r;
    r.press(Key::Ok);
    simworld::typeText(r.ui, "Hauptstadt von Peru");
    r.press(Key::Ok);
    shot(r, dir, "04-answer");
  }

  {
    Rig r;
    std::string longAnswer;
    while (longAnswer.size() < 400) longAnswer += "Dies ist ein langer Beispieltext, damit die Antwort ueber mehrere Seiten scrollt. ";
    r.http.fixedAnswer = longAnswer.substr(0, 400);
    r.press(Key::Ok);
    simworld::typeText(r.ui, "Erklaere mir alles");
    r.press(Key::Ok);
    r.press(Key::Down, 6);
    shot(r, dir, "05-answer-scrolled");
  }

  { Rig r; r.press(Key::Down, 2); r.press(Key::Ok); shot(r, dir, "06-inbox-phone"); }

  {
    Rig r;
    r.press(Key::Ok);
    simworld::typeText(r.ui, "kein netz");
    r.press(Key::Ok);
    shot(r, dir, "07-error-network");
  }

  { Rig r; r.press(Key::Down, 4); r.press(Key::Ok); shot(r, dir, "08-status"); }

  { Rig r; r.press(Key::Down, 3); r.press(Key::Ok); shot(r, dir, "09-wlan-list"); }

  {
    Rig r;
    r.press(Key::Down, 3);
    r.press(Key::Ok);
    r.press(Key::Down);  // Hotspot-Handy
    r.press(Key::Ok);
    simworld::typeText(r.ui, "hotspot1");
    shot(r, dir, "10-wlan-password");
  }

  return failures == 0 ? 0 : 1;
}
