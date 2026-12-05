#include "wifi.h"

#include <algorithm>

#include "text.h"

namespace mc {

std::string displaySsid(const std::string& ssid) { return asciiSafe(ssid); }

static bool isSaved(const std::vector<SavedNetwork>& saved, const std::string& ssid) {
  for (size_t i = 0; i < saved.size(); i++)
    if (saved[i].ssid == ssid) return true;
  return false;
}

// Visible networks, empty SSIDs dropped, strongest signal per SSID, rssi descending.
static std::vector<WifiNetwork> strongestPerSsid(const std::vector<WifiNetwork>& scan) {
  std::vector<WifiNetwork> out;
  for (size_t i = 0; i < scan.size(); i++) {
    if (scan[i].ssid.empty()) continue;
    bool merged = false;
    for (size_t j = 0; j < out.size(); j++) {
      if (out[j].ssid != scan[i].ssid) continue;
      if (scan[i].rssi > out[j].rssi) out[j] = scan[i];
      merged = true;
      break;
    }
    if (!merged) out.push_back(scan[i]);
  }
  std::stable_sort(out.begin(), out.end(),
                   [](const WifiNetwork& a, const WifiNetwork& b) { return a.rssi > b.rssi; });
  return out;
}

std::vector<WifiEntry> sortForDisplay(const std::vector<WifiNetwork>& scan,
                                      const std::vector<SavedNetwork>& saved) {
  std::vector<WifiNetwork> sorted = strongestPerSsid(scan);
  std::vector<WifiEntry> out;
  for (int pass = 0; pass < 2; pass++)
    for (size_t i = 0; i < sorted.size(); i++) {
      bool s = isSaved(saved, sorted[i].ssid);
      if (s == (pass == 0)) {
        WifiEntry e;
        e.net = sorted[i];
        e.saved = s;
        out.push_back(e);
      }
    }
  return out;
}

std::vector<std::string> connectOrder(const std::vector<WifiNetwork>& scan,
                                      const std::vector<SavedNetwork>& saved) {
  std::vector<WifiNetwork> sorted = strongestPerSsid(scan);
  std::vector<std::string> out;
  for (size_t i = 0; i < sorted.size(); i++)
    if (isSaved(saved, sorted[i].ssid)) out.push_back(sorted[i].ssid);
  return out;
}

}  // namespace mc
