// Simulated relay, WLAN and status for the host tools (screenshots, interactive play).
#pragma once
#include <algorithm>
#include <cctype>
#include <string>
#include <vector>

#include "json.h"
#include "keys.h"
#include "relay.h"
#include "ui.h"
#include "wifi.h"

namespace simworld {

// A 150 character message as if it came from Telegram.
inline std::string phoneText() {
  return "Vergiss nicht: morgen um 8:00 Uhr den Muell rausstellen und die Stromrechnung bezahlen. Danach Brot kaufen und Oma anrufen. Schluessel nicht vergessen";
}

struct Http : mc::Http {
  std::string fixedAnswer;  // when set, /ask answers this instead of the generic text

  mc::HttpResponse post(const std::string& path, const std::string& body) override {
    mc::HttpResponse r;
    std::string q;
    if (path != "/ask" || !mc::jsonGetString(body, "question", q)) {
      r.status = 400;
      r.body = "{\"error\":\"bad_request\"}";
      return r;
    }
    std::string lower = q;
    for (size_t i = 0; i < lower.size(); i++) lower[i] = static_cast<char>(std::tolower(static_cast<unsigned char>(lower[i])));
    if (lower.find("netz") != std::string::npos) {
      r.status = 0;  // simulated network failure
      return r;
    }
    r.status = 200;
    std::string answer = fixedAnswer.empty() ? "Simulierte Antwort auf: " + q.substr(0, 60) : fixedAnswer;
    r.body = "{\"text\":\"" + mc::jsonEscape(answer) + "\"}";
    return r;
  }

  mc::HttpResponse get(const std::string& path) override {
    mc::HttpResponse r;
    if (path != "/latest") {
      r.status = 404;
      return r;
    }
    r.status = 200;
    r.body = "{\"id\":\"1\",\"source\":\"telegram\",\"text\":\"" + mc::jsonEscape(phoneText()) + "\"}";
    return r;
  }
};

// HeimWLAN (saved, built in), Hotspot-Handy (secured, password hotspot123), Cafe-Gast (open).
struct Wifi : mc::WifiService {
  std::vector<mc::SavedNetwork> savedList;
  std::string ssidNow;
  bool isConnected;
  std::string hotspotSaved;  // password stored for Hotspot-Handy after a successful connect

  Wifi() : ssidNow("HeimWLAN"), isConnected(true) {
    mc::SavedNetwork s;
    s.ssid = "HeimWLAN";
    s.builtin = true;
    savedList.push_back(s);
  }

  std::vector<mc::WifiNetwork> scan() override {
    std::vector<mc::WifiNetwork> v;
    mc::WifiNetwork n;
    n.ssid = "HeimWLAN"; n.rssi = -45; n.secured = true; v.push_back(n);
    n.ssid = "Hotspot-Handy"; n.rssi = -55; n.secured = true; v.push_back(n);
    n.ssid = "Cafe-Gast"; n.rssi = -65; n.secured = false; v.push_back(n);
    return v;
  }
  bool connect(const std::string& ssid, const std::string& password) override {
    bool ok = (ssid == "Cafe-Gast" && password.empty()) || (ssid == "Hotspot-Handy" && password == "hotspot123") ||
              (ssid == "HeimWLAN" && password == "heimwlan-passwort");
    if (ok) { ssidNow = ssid; isConnected = true; }
    return ok;
  }
  bool connectSaved(const std::string& ssid) override {
    if (!isSaved(ssid)) return false;
    ssidNow = ssid;
    isConnected = true;
    return true;
  }
  bool connected() const override { return isConnected; }
  std::string currentSsid() const override { return isConnected ? ssidNow : ""; }
  std::vector<mc::SavedNetwork> saved() const override { return savedList; }
  bool save(const std::string& ssid, const std::string&) override {
    if (isSaved(ssid)) return true;
    mc::SavedNetwork s;
    s.ssid = ssid;
    s.builtin = false;
    savedList.push_back(s);
    return true;
  }
  bool forget(const std::string& ssid) override {
    for (size_t i = 0; i < savedList.size(); i++)
      if (savedList[i].ssid == ssid && !savedList[i].builtin) {
        savedList.erase(savedList.begin() + static_cast<std::ptrdiff_t>(i));
        return true;
      }
    return false;
  }

 private:
  bool isSaved(const std::string& ssid) const {
    for (size_t i = 0; i < savedList.size(); i++)
      if (savedList[i].ssid == ssid) return true;
    return false;
  }
};

struct Status : mc::StatusProvider {
  Wifi& wifi;
  explicit Status(Wifi& w) : wifi(w) {}
  std::vector<std::string> lines() override {
    std::vector<std::string> v;
    v.push_back(std::string("WLAN: ") + (wifi.connected() ? mc::displaySsid(wifi.currentSsid()) : "getrennt"));
    v.push_back("Relay: simuliert");
    v.push_back("Version: 0.1 (sim)");
    return v;
  }
};

// Types `text` into the editor: switches between abc / ABC / 123 as needed.
// Only letters, digits and spaces; the editor must be in its initial abc state.
inline void typeText(mc::Ui& ui, const std::string& text) {
  int set = 0;  // 0 abc, 1 ABC, 2 123 (cycle order in the editor)
  for (size_t i = 0; i < text.size(); i++) {
    char c = text[i];
    int want = std::isdigit(static_cast<unsigned char>(c)) ? 2 : std::isupper(static_cast<unsigned char>(c)) ? 1 : 0;
    while (set != want) { ui.onKey(mc::Key::Left); set = (set + 1) % 4; }
    if (c == ' ') ui.onKey(mc::Key::Down);
    else {
      int steps = want == 2 ? c - '0' : want == 1 ? c - 'A' : c - 'a';
      for (int s = 0; s < steps; s++) ui.onKey(mc::Key::Up);
    }
    ui.onKey(mc::Key::Right);
  }
}

}  // namespace simworld
