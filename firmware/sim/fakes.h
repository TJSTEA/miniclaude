// Test doubles for the firmware core (host only).
#pragma once
#include <functional>
#include <string>
#include <vector>

#include "relay.h"
#include "ui.h"

struct FakeHttp : mc::Http {
  struct Request {
    std::string method, path, body;
  };
  std::vector<Request> requests;
  std::vector<mc::HttpResponse> responses;  // consumed in order; when empty: network error (status 0)
  std::function<void(const Request&)> onRequest;

  FakeHttp() : next_(0) {}

  mc::HttpResponse post(const std::string& path, const std::string& jsonBody) override {
    return handle("POST", path, jsonBody);
  }
  mc::HttpResponse get(const std::string& path) override { return handle("GET", path, ""); }

 private:
  size_t next_;
  mc::HttpResponse handle(const char* method, const std::string& path, const std::string& body) {
    Request r;
    r.method = method;
    r.path = path;
    r.body = body;
    requests.push_back(r);
    if (onRequest) onRequest(r);
    if (next_ < responses.size()) return responses[next_++];
    mc::HttpResponse none;
    none.status = 0;
    return none;
  }
};

inline mc::HttpResponse httpResponse(int status, const std::string& body) {
  mc::HttpResponse r;
  r.status = status;
  r.body = body;
  return r;
}

#include <map>

#include "wifi.h"

struct FakeWifi : mc::WifiService {
  std::vector<mc::WifiNetwork> networks;        // what scan() returns
  std::map<std::string, std::string> passwords;  // right password per SSID (missing or "" = open)
  std::vector<mc::SavedNetwork> savedList;
  std::map<std::string, std::string> savedPasswords;
  std::vector<std::string> calls;
  bool isConnected;
  std::string ssidNow;

  FakeWifi() : isConnected(true), ssidNow("HeimWLAN") {}

  std::vector<mc::WifiNetwork> scan() override {
    calls.push_back("scan");
    return networks;
  }
  bool connect(const std::string& ssid, const std::string& password) override {
    calls.push_back("connect:" + ssid + ":" + password);
    return tryConnect(ssid, password);
  }
  bool connectSaved(const std::string& ssid) override {
    calls.push_back("connectSaved:" + ssid);
    return tryConnect(ssid, savedPasswords[ssid]);
  }
  bool connected() const override { return isConnected; }
  std::string currentSsid() const override { return isConnected ? ssidNow : ""; }
  std::vector<mc::SavedNetwork> saved() const override { return savedList; }
  bool save(const std::string& ssid, const std::string& password) override {
    calls.push_back("save:" + ssid);
    size_t own = 0;
    for (size_t i = 0; i < savedList.size(); i++) {
      if (savedList[i].ssid == ssid && !savedList[i].builtin) {
        savedPasswords[ssid] = password;
        return true;
      }
      if (!savedList[i].builtin) own++;
    }
    if (own >= mc::WIFI_MAX_SAVED) return false;
    mc::SavedNetwork n;
    n.ssid = ssid;
    n.builtin = false;
    savedList.push_back(n);
    savedPasswords[ssid] = password;
    return true;
  }
  bool forget(const std::string& ssid) override {
    calls.push_back("forget:" + ssid);
    for (size_t i = 0; i < savedList.size(); i++) {
      if (savedList[i].ssid != ssid) continue;
      if (savedList[i].builtin) return false;
      savedList.erase(savedList.begin() + static_cast<std::ptrdiff_t>(i));
      savedPasswords.erase(ssid);
      return true;
    }
    return false;
  }

 private:
  bool tryConnect(const std::string& ssid, const std::string& password) {
    bool visible = false;
    for (size_t i = 0; i < networks.size(); i++)
      if (networks[i].ssid == ssid) visible = true;
    std::map<std::string, std::string>::const_iterator it = passwords.find(ssid);
    std::string expected = it == passwords.end() ? "" : it->second;
    if (!visible || expected != password) return false;
    isConnected = true;
    ssidNow = ssid;
    return true;
  }
};

inline mc::WifiNetwork net(const std::string& ssid, int rssi, bool secured = true) {
  mc::WifiNetwork n;
  n.ssid = ssid;
  n.rssi = rssi;
  n.secured = secured;
  return n;
}

inline mc::SavedNetwork savedNet(const std::string& ssid, bool builtin = false) {
  mc::SavedNetwork s;
  s.ssid = ssid;
  s.builtin = builtin;
  return s;
}

struct FakeStatus : mc::StatusProvider {
  std::vector<std::string> data;
  std::vector<std::string> lines() override { return data; }
};
