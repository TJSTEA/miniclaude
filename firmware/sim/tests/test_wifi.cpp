#include "fakes.h"
#include "test.h"
#include "wifi.h"

using namespace mc;

TEST(display_ssid_sanitizes) {
  CHECK_EQ(displaySsid("Tom\xE2\x80\x99s iPhone"), std::string("Tom?s iPhone"));
  CHECK_EQ(displaySsid("Heim"), std::string("Heim"));
  CHECK_EQ(displaySsid("\x01x"), std::string("?x"));
}

TEST(connect_order_strongest_known_first) {
  std::vector<WifiNetwork> scan;
  scan.push_back(net("A", -70));
  scan.push_back(net("B", -50));
  scan.push_back(net("C", -30));
  std::vector<SavedNetwork> saved;
  saved.push_back(savedNet("A"));
  saved.push_back(savedNet("B", true));
  std::vector<std::string> order = connectOrder(scan, saved);
  CHECK_EQ(order.size(), 2u);
  CHECK_EQ(order[0], std::string("B"));
  CHECK_EQ(order[1], std::string("A"));
}

TEST(connect_order_dedupes_and_handles_none) {
  std::vector<WifiNetwork> scan;
  scan.push_back(net("A", -70));
  scan.push_back(net("A", -40));
  std::vector<SavedNetwork> saved;
  saved.push_back(savedNet("A"));
  CHECK_EQ(connectOrder(scan, saved).size(), 1u);
  saved.clear();
  saved.push_back(savedNet("Z"));
  CHECK(connectOrder(scan, saved).empty());
}

TEST(sort_for_display_saved_first) {
  std::vector<WifiNetwork> scan;
  scan.push_back(net("X", -40));
  scan.push_back(net("A", -70));
  scan.push_back(net("B", -50));
  scan.push_back(net("Y", -60));
  std::vector<SavedNetwork> saved;
  saved.push_back(savedNet("A"));
  saved.push_back(savedNet("B"));
  std::vector<WifiEntry> e = sortForDisplay(scan, saved);
  CHECK_EQ(e.size(), 4u);
  CHECK_EQ(e[0].net.ssid, std::string("B"));
  CHECK_EQ(e[1].net.ssid, std::string("A"));
  CHECK_EQ(e[2].net.ssid, std::string("X"));
  CHECK_EQ(e[3].net.ssid, std::string("Y"));
  CHECK(e[0].saved && e[1].saved && !e[2].saved && !e[3].saved);
}

TEST(sort_for_display_drops_hidden_and_dedupes) {
  std::vector<WifiNetwork> scan;
  scan.push_back(net("", -30));
  scan.push_back(net("Mesh", -80));
  scan.push_back(net("Mesh", -55));
  std::vector<WifiEntry> e = sortForDisplay(scan, std::vector<SavedNetwork>());
  CHECK_EQ(e.size(), 1u);
  CHECK_EQ(e[0].net.ssid, std::string("Mesh"));
  CHECK_EQ(e[0].net.rssi, -55);
}

TEST(fake_wifi_connect_rules) {
  FakeWifi w;
  w.isConnected = false;
  w.networks.push_back(net("Heim", -50));
  w.networks.push_back(net("Cafe", -60, false));
  w.passwords["Heim"] = "geheim";
  CHECK(!w.connect("Heim", "falsch"));
  CHECK(!w.connected());
  CHECK(!w.connect("Unsichtbar", "x"));
  CHECK(w.connect("Heim", "geheim"));
  CHECK(w.connected());
  CHECK_EQ(w.currentSsid(), std::string("Heim"));
  CHECK(w.connect("Cafe", ""));
  CHECK_EQ(w.currentSsid(), std::string("Cafe"));
}
