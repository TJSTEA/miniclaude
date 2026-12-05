#include "test.h"
#include "ui_fixture.h"

using namespace mc;
using namespace uitest;

namespace {

const std::string kTom = "Tom\xE2\x80\x99s iPhone";  // typographic apostrophe, shown as "Tom?s iPhone"

// Heim (saved, built in, -40), Cafe (open, -50), Tom's iPhone (secured, unknown, -60).
void world(Fx& f) {
  f.wifi.networks.clear();
  f.wifi.networks.push_back(net("Heim", -40));
  f.wifi.networks.push_back(net("Cafe", -50, false));
  f.wifi.networks.push_back(net(kTom, -60));
  f.wifi.passwords["Heim"] = "heimpasswort";
  f.wifi.passwords[kTom] = "hotspot123";
  f.wifi.savedList.push_back(savedNet("Heim", true));
  f.wifi.savedPasswords["Heim"] = "heimpasswort";
  f.wifi.ssidNow = "Heim";
  f.wifi.calls.clear();
}

void openWifi(Fx& f) {
  f.press(Key::Down, 3);
  f.press(Key::Ok);
}

// The message rows 1..6 joined with single spaces.
std::string messageText(const Fx& f) {
  std::string out;
  for (int r = 1; r <= 6; r++) {
    std::string t = f.d.rowText(r);
    if (t.empty()) continue;
    if (!out.empty()) out += " ";
    out += t;
  }
  return out;
}

bool called(const Fx& f, const std::string& call) {
  for (size_t i = 0; i < f.wifi.calls.size(); i++)
    if (f.wifi.calls[i] == call) return true;
  return false;
}

bool calledPrefix(const Fx& f, const std::string& prefix) {
  for (size_t i = 0; i < f.wifi.calls.size(); i++)
    if (f.wifi.calls[i].compare(0, prefix.size(), prefix) == 0) return true;
  return false;
}

// Letters in the abc set, then digits in the 123 set.
void typePassword(Fx& f, const std::string& letters, const std::string& digits) {
  f.type(letters);
  if (digits.empty()) return;
  f.press(Key::Left, 2);  // abc -> ABC -> 123
  for (size_t i = 0; i < digits.size(); i++) {
    f.press(Key::Up, digits[i] - '0');
    f.press(Key::Right);
  }
}

// Opens the password editor of the unknown secured network.
void toPasswordEditor(Fx& f) {
  world(f);
  openWifi(f);
  f.press(Key::Down, 2);  // Tom's iPhone
  f.press(Key::Ok);
}

}  // namespace

TEST(wlan_scans_and_lists) {
  Fx f;
  world(f);
  openWifi(f);
  bool busy = false;
  for (size_t i = 0; i < f.d.frames().size(); i++)
    if (f.d.frames()[i].find("Suche Netze...") != std::string::npos) busy = true;
  CHECK(busy);
  CHECK(f.ui.screen() == Ui::Screen::Wifi);
  CHECK(f.d.rowText(0).compare(0, 4, "WLAN") == 0);
  CHECK(f.endsWith(0, "Heim"));
  CHECK(f.d.inverted(0, 0) && f.d.inverted(20, 0));
  CHECK_EQ(f.d.rowText(1), std::string("> *Heim"));
  CHECK_EQ(f.d.rowText(2), std::string("  -Cafe"));
  CHECK_EQ(f.d.rowText(3), std::string("   Tom?s iPhone"));
  CHECK_EQ(f.d.rowText(7), std::string("OK:verb. <:vergessen"));
  CHECK(called(f, "scan"));
}

TEST(wlan_header_clips_and_shows_disconnected) {
  Fx f;
  world(f);
  f.wifi.ssidNow = "EinSehrLangerNetzwerkName";
  openWifi(f);
  CHECK(f.endsWith(0, "EinSehrLangerNe"));  // clipped to 15 characters
  CHECK(!f.endsWith(0, "EinSehrLangerNet"));
  CHECK_EQ(f.d.rowText(0).size(), static_cast<size_t>(21));
  f.press(Key::Back);
  f.wifi.isConnected = false;
  f.press(Key::Ok);  // the menu still has WLAN selected
  CHECK(f.endsWith(0, "getrennt"));
}

TEST(wlan_empty_scan_message) {
  Fx f;
  f.wifi.networks.clear();
  openWifi(f);
  CHECK(f.ui.screen() == Ui::Screen::Message);
  CHECK_EQ(messageText(f), std::string("Keine Netze gefunden. Hotspot an? Nur 2,4 GHz."));
}

TEST(wlan_connect_saved) {
  Fx f;
  world(f);
  openWifi(f);
  f.press(Key::Ok);  // Heim
  CHECK(called(f, "connectSaved:Heim"));
  CHECK_EQ(messageText(f), std::string("Verbunden mit Heim."));

  Fx g;
  world(g);
  g.wifi.passwords["Heim"] = "anderes";  // stored password no longer matches
  openWifi(g);
  g.press(Key::Ok);
  CHECK_EQ(messageText(g), std::string("Verbindung fehlgeschlagen. Passwort pruefen."));
}

TEST(wlan_open_network_not_saved) {
  Fx f;
  world(f);
  openWifi(f);
  f.press(Key::Down);  // Cafe
  f.press(Key::Ok);
  CHECK(called(f, "connect:Cafe:"));
  CHECK(!calledPrefix(f, "save:"));
  CHECK_EQ(messageText(f), std::string("Verbunden mit Cafe."));
}

TEST(wlan_new_network_password_flow) {
  Fx f;
  toPasswordEditor(f);
  CHECK(f.ui.screen() == Ui::Screen::Editor);
  CHECK(f.d.rowText(0).compare(0, 8, "Passwort") == 0);
  CHECK(f.endsWith(0, "0/63"));
  typePassword(f, "hotspot", "123");
  CHECK(f.endsWith(0, "10/63"));
  f.press(Key::Ok);
  CHECK(called(f, "connect:" + kTom + ":hotspot123"));
  CHECK(called(f, "save:" + kTom));
  CHECK_EQ(messageText(f), std::string("Verbunden mit Tom?s iPhone."));
  CHECK_EQ(f.wifi.saved().size(), static_cast<size_t>(2));
  CHECK_EQ(f.wifi.saved()[1].ssid, kTom);
  CHECK_EQ(f.wifi.savedPasswords[kTom], std::string("hotspot123"));
}

TEST(wlan_password_min_8) {
  Fx f;
  toPasswordEditor(f);
  f.type("abcdefg");  // 7 characters
  f.press(Key::Ok);
  CHECK(f.ui.screen() == Ui::Screen::Editor);
  CHECK(!calledPrefix(f, "connect:"));
  f.type("h");
  f.press(Key::Ok);
  CHECK(calledPrefix(f, "connect:" + kTom + ":abcdefgh"));
}

TEST(wlan_password_keeps_spaces) {
  Fx f;
  toPasswordEditor(f);
  f.type("ab cd ef");  // 8 characters including spaces, no trimming
  f.press(Key::Ok);
  CHECK(called(f, "connect:" + kTom + ":ab cd ef"));
}

TEST(wlan_wrong_password_not_saved) {
  Fx f;
  toPasswordEditor(f);
  f.type("falschespw");
  f.press(Key::Ok);
  CHECK(calledPrefix(f, "connect:"));
  CHECK(!calledPrefix(f, "save:"));
  CHECK_EQ(messageText(f), std::string("Verbindung fehlgeschlagen. Passwort pruefen."));
}

TEST(wlan_save_full_message) {
  Fx f;
  world(f);
  for (int i = 1; i <= 5; i++) f.wifi.savedList.push_back(savedNet("alt" + std::string(1, static_cast<char>('0' + i))));
  openWifi(f);
  f.press(Key::Down, 2);
  f.press(Key::Ok);
  typePassword(f, "hotspot", "123");
  f.press(Key::Ok);
  CHECK(called(f, "save:" + kTom));
  CHECK_EQ(messageText(f), std::string("Verbunden. Nicht gespeichert (Speicher voll)."));
}

TEST(wlan_password_cap_63) {
  Fx f;
  toPasswordEditor(f);
  f.press(Key::Right, 70);
  CHECK(f.endsWith(0, "63/63"));
  CHECK(f.d.rowText(0).compare(0, 8, "Passwort") == 0);
}

TEST(wlan_password_not_in_history) {
  Fx f;
  toPasswordEditor(f);
  f.type("hotspot");
  f.press(Key::Left, 2);
  f.press(Key::Right);  // '0'
  f.press(Key::Up, 1);
  f.press(Key::Right);
  f.press(Key::Up, 1);
  f.press(Key::Right);  // hotspot011 is wrong, fails -- but must never appear in the quick list
  f.press(Key::Ok);
  f.press(Key::Back);   // message -> menu
  f.press(Key::Up, 3);  // WLAN -> Frage tippen
  f.press(Key::Down);   // Schnellfragen
  f.press(Key::Ok);
  for (int r = 1; r <= 7; r++) CHECK(f.d.rowText(r).find('*') == std::string::npos);
}

TEST(wlan_forget) {
  Fx f;
  world(f);
  f.wifi.savedList.push_back(savedNet(kTom));  // own saved network
  f.wifi.savedPasswords[kTom] = "hotspot123";
  openWifi(f);
  f.press(Key::Down);  // Tom's iPhone is saved, so it sorts right after Heim
  CHECK_EQ(f.d.rowText(2), std::string("> *Tom?s iPhone"));
  f.press(Key::Left);
  CHECK(called(f, "forget:" + kTom));
  CHECK_EQ(messageText(f), std::string("Tom?s iPhone vergessen."));
  CHECK_EQ(f.wifi.saved().size(), static_cast<size_t>(1));

  Fx g;  // built-in network
  world(g);
  openWifi(g);
  g.press(Key::Left);
  CHECK(!calledPrefix(g, "forget:"));
  CHECK_EQ(messageText(g), std::string("Fest eingetragen (secrets.h), nicht loeschbar."));

  Fx h;  // unknown network: nothing happens
  world(h);
  openWifi(h);
  h.press(Key::Down);
  h.press(Key::Left);
  CHECK(h.ui.screen() == Ui::Screen::Wifi);
  CHECK(!calledPrefix(h, "forget:"));
}

TEST(wlan_back_to_menu) {
  Fx f;
  world(f);
  openWifi(f);
  f.press(Key::Back);
  CHECK(f.ui.screen() == Ui::Screen::Menu);
  CHECK_EQ(f.d.rowText(4), std::string("> WLAN"));

  Fx g;
  toPasswordEditor(g);
  g.press(Key::Back);  // empty password
  CHECK(g.ui.screen() == Ui::Screen::Menu);
}

TEST(wlan_list_scrolls) {
  Fx f;
  f.wifi.networks.clear();
  for (int i = 1; i <= 8; i++) f.wifi.networks.push_back(net("n" + std::string(1, static_cast<char>('0' + i)), -30 - i, false));
  openWifi(f);
  CHECK_EQ(f.d.rowText(1), std::string("> -n1"));
  f.press(Key::Up);  // wraps to the last network
  CHECK_EQ(f.d.rowText(6), std::string("> -n8"));
  CHECK_EQ(f.d.rowText(1), std::string("  -n3"));
  f.press(Key::Down);  // wraps back to the first
  CHECK_EQ(f.d.rowText(1), std::string("> -n1"));
}
