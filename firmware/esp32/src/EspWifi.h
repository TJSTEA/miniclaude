// WLAN: scan, connect, own saved networks in NVS, built-in networks from secrets.h.
#pragma once
#include <Arduino.h>
#include <Preferences.h>
#include <WiFi.h>
#include <time.h>

#include <string>
#include <vector>

#include "secrets.h"
#include "wifi.h"

class EspWifi : public mc::WifiService {
 public:
  EspWifi() : timeSynced_(false) {}

  void begin() { WiFi.mode(WIFI_STA); }

  std::vector<mc::WifiNetwork> scan() override {
    std::vector<mc::WifiNetwork> out;
    int n = WiFi.scanNetworks();  // blocks a few seconds
    for (int i = 0; i < n; i++) {
      mc::WifiNetwork net;
      net.ssid = WiFi.SSID(i).c_str();
      net.rssi = WiFi.RSSI(i);
      net.secured = WiFi.encryptionType(i) != WIFI_AUTH_OPEN;
      out.push_back(net);
    }
    WiFi.scanDelete();
    return out;
  }

  bool connect(const std::string& ssid, const std::string& password) override {
    return connectWithTimeout(ssid, password, 15000);
  }

  bool connectSaved(const std::string& ssid) override {
    std::string password;
    if (!passwordFor(ssid, password)) return false;
    return connectWithTimeout(ssid, password, 15000);
  }

  bool connected() const override { return WiFi.status() == WL_CONNECTED; }

  std::string currentSsid() const override { return connected() ? std::string(WiFi.SSID().c_str()) : std::string(); }

  std::string ip() const { return connected() ? std::string(WiFi.localIP().toString().c_str()) : std::string(); }

  std::vector<mc::SavedNetwork> saved() const override {
    std::vector<mc::SavedNetwork> out;
    for (int i = 0; i < KNOWN_NETWORK_COUNT; i++) {
      if (KNOWN_NETWORKS[i].ssid[0] == '\0') continue;
      mc::SavedNetwork s;
      s.ssid = KNOWN_NETWORKS[i].ssid;
      s.builtin = true;
      out.push_back(s);
    }
    std::vector<Own> own = loadOwn();
    for (size_t i = 0; i < own.size(); i++) {
      mc::SavedNetwork s;
      s.ssid = own[i].ssid;
      s.builtin = false;
      out.push_back(s);
    }
    return out;
  }

  bool save(const std::string& ssid, const std::string& password) override {
    if (isBuiltin(ssid)) return true;  // already known through secrets.h
    std::vector<Own> own = loadOwn();
    size_t idx = own.size();
    for (size_t i = 0; i < own.size(); i++)
      if (own[i].ssid == ssid) idx = i;
    if (idx == own.size()) {
      if (own.size() >= mc::WIFI_MAX_SAVED) return false;
      Own o;
      o.ssid = ssid;
      o.password = password;
      own.push_back(o);
    } else {
      own[idx].password = password;
    }
    return storeOwn(own);
  }

  bool forget(const std::string& ssid) override {
    if (isBuiltin(ssid)) return false;
    std::vector<Own> own = loadOwn();
    for (size_t i = 0; i < own.size(); i++) {
      if (own[i].ssid != ssid) continue;
      own.erase(own.begin() + static_cast<std::ptrdiff_t>(i));
      return storeOwn(own);
    }
    return false;
  }

  // Scans and joins the strongest visible known network (10 s each, strongest first).
  bool autoConnect() {
    std::vector<std::string> order = mc::connectOrder(scan(), saved());
    for (size_t i = 0; i < order.size(); i++) {
      std::string password;
      if (!passwordFor(order[i], password)) continue;
      if (connectWithTimeout(order[i], password, 10000)) return true;
    }
    return false;
  }

 private:
  struct Own {
    std::string ssid;
    std::string password;
  };

  bool timeSynced_;

  static bool isBuiltin(const std::string& ssid) {
    for (int i = 0; i < KNOWN_NETWORK_COUNT; i++)
      if (KNOWN_NETWORKS[i].ssid[0] != '\0' && ssid == KNOWN_NETWORKS[i].ssid) return true;
    return false;
  }

  static bool passwordFor(const std::string& ssid, std::string& out) {
    for (int i = 0; i < KNOWN_NETWORK_COUNT; i++)
      if (KNOWN_NETWORKS[i].ssid[0] != '\0' && ssid == KNOWN_NETWORKS[i].ssid) {
        out = KNOWN_NETWORKS[i].password;
        return true;
      }
    std::vector<Own> own = loadOwn();
    for (size_t i = 0; i < own.size(); i++)
      if (own[i].ssid == ssid) {
        out = own[i].password;
        return true;
      }
    return false;
  }

  // NVS namespace "wifi": n = count, s0..s4 = SSID, p0..p4 = password.
  static std::vector<Own> loadOwn() {
    std::vector<Own> out;
    Preferences prefs;
    prefs.begin("wifi", true);
    unsigned count = prefs.getUInt("n", 0);
    if (count > mc::WIFI_MAX_SAVED) count = static_cast<unsigned>(mc::WIFI_MAX_SAVED);
    for (unsigned i = 0; i < count; i++) {
      String ssid = prefs.getString((String("s") + i).c_str(), "");
      String pw = prefs.getString((String("p") + i).c_str(), "");
      if (ssid.length() == 0) continue;
      Own o;
      o.ssid = ssid.c_str();
      o.password = pw.c_str();
      out.push_back(o);
    }
    prefs.end();
    return out;
  }

  static bool storeOwn(const std::vector<Own>& own) {
    Preferences prefs;
    if (!prefs.begin("wifi", false)) return false;
    bool ok = true;
    for (size_t i = 0; i < mc::WIFI_MAX_SAVED; i++) {
      String sk = String("s") + static_cast<unsigned>(i);
      String pk = String("p") + static_cast<unsigned>(i);
      if (i < own.size()) {
        ok = prefs.putString(sk.c_str(), own[i].ssid.c_str()) == own[i].ssid.size() && ok;
        ok = prefs.putString(pk.c_str(), own[i].password.c_str()) == own[i].password.size() && ok;
      } else {
        prefs.remove(sk.c_str());
        prefs.remove(pk.c_str());
      }
    }
    prefs.putUInt("n", static_cast<unsigned>(own.size()));
    prefs.end();
    return ok;
  }

  bool connectWithTimeout(const std::string& ssid, const std::string& password, unsigned long timeoutMs) {
    WiFi.disconnect();
    WiFi.begin(ssid.c_str(), password.empty() ? NULL : password.c_str());
    unsigned long start = millis();
    while (WiFi.status() != WL_CONNECTED && millis() - start < timeoutMs) delay(100);
    if (WiFi.status() != WL_CONNECTED) {
      WiFi.disconnect();
      return false;
    }
    syncTime();
    return true;
  }

  // TLS certificate checks need a roughly correct clock, so sync once via NTP (max 5 s).
  void syncTime() {
    if (timeSynced_) return;
    timeSynced_ = true;
    configTime(0, 0, "pool.ntp.org");
    unsigned long start = millis();
    while (time(NULL) < 1700000000 && millis() - start < 5000) delay(100);
  }
};
