// WLAN service interface and network selection logic. No Arduino dependencies.
#pragma once
#include <stddef.h>

#include <string>
#include <vector>

namespace mc {

struct WifiNetwork {
  std::string ssid;  // original bytes, used to connect
  int rssi;
  bool secured;
};

struct SavedNetwork {
  std::string ssid;
  bool builtin;  // compiled in via secrets.h, cannot be forgotten
};

struct WifiEntry {
  WifiNetwork net;
  bool saved;
};

constexpr size_t WIFI_MAX_SAVED = 5;
constexpr size_t WIFI_PASSWORD_MIN = 8;
constexpr size_t WIFI_PASSWORD_MAX = 63;

// Implemented by the hardware layer.
class WifiService {
 public:
  virtual ~WifiService() {}
  virtual std::vector<WifiNetwork> scan() = 0;  // blocks
  virtual bool connect(const std::string& ssid, const std::string& password) = 0;  // blocks up to ~15 s
  virtual bool connectSaved(const std::string& ssid) = 0;                          // password from storage
  virtual bool connected() const = 0;
  virtual std::string currentSsid() const = 0;
  virtual std::vector<SavedNetwork> saved() const = 0;
  // false when WIFI_MAX_SAVED own networks are already stored (an existing SSID is overwritten)
  virtual bool save(const std::string& ssid, const std::string& password) = 0;
  // false for builtin or unknown networks
  virtual bool forget(const std::string& ssid) = 0;
};

// SSID for the display: ASCII only, one '?' per non-ASCII character.
std::string displaySsid(const std::string& ssid);

// List order for the WLAN screen: hidden (empty) SSIDs dropped, duplicate SSIDs
// keep the strongest signal, saved networks first, each group by rssi descending.
std::vector<WifiEntry> sortForDisplay(const std::vector<WifiNetwork>& scan,
                                      const std::vector<SavedNetwork>& saved);

// SSIDs of visible saved networks, strongest first, each once.
std::vector<std::string> connectOrder(const std::vector<WifiNetwork>& scan,
                                      const std::vector<SavedNetwork>& saved);

}  // namespace mc
