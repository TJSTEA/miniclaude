// MiniClaude firmware entry point: wires hardware to the tested core logic.
#include <Arduino.h>

#include <string>
#include <vector>

#include "EspDisplay.h"
#include "EspHttp.h"
#include "EspWifi.h"
#include "buttons.h"
#include "pins.h"
#include "relay.h"
#include "secrets.h"
#include "ui.h"
#include "wifi.h"

namespace {

const char* const kVersion = "FW v0.1";

// Host part of RELAY_BASE_URL for the status screen.
std::string relayHost() {
  std::string url = RELAY_BASE_URL;
  size_t scheme = url.find("://");
  if (scheme != std::string::npos) url = url.substr(scheme + 3);
  size_t slash = url.find('/');
  return slash == std::string::npos ? url : url.substr(0, slash);
}

class DeviceStatus : public mc::StatusProvider {
 public:
  explicit DeviceStatus(EspWifi& wifi) : wifi_(wifi) {}

  std::vector<std::string> lines() override {
    std::vector<std::string> v;
    if (wifi_.connected()) {
      v.push_back("WLAN: " + mc::displaySsid(wifi_.currentSsid()));
      v.push_back("IP: " + wifi_.ip());
    } else {
      v.push_back("WLAN: nicht verbunden");
    }
    v.push_back("Relay:");
    v.push_back(relayHost());
    v.push_back(kVersion);
    return v;
  }

 private:
  EspWifi& wifi_;
};

EspDisplay display;
EspWifi wifi;
EspHttp http(wifi);
mc::RelayClient relay(http);
DeviceStatus status(wifi);
mc::Ui ui(relay, display, status, wifi);
mc::ButtonScanner scanner;

}  // namespace

void setup() {
  Serial.begin(115200);
  for (int i = 0; i < 6; i++) pinMode(PIN_KEYS[i], INPUT_PULLUP);
  display.begin();
  display.clear();
  display.print(0, 3, "Suche WLAN...");
  display.flush();
  wifi.begin();
  wifi.autoConnect();
  ui.start();
  Serial.println(kVersion);
}

void loop() {
  bool raw[mc::ButtonScanner::KEYS];
  for (int i = 0; i < mc::ButtonScanner::KEYS; i++) raw[i] = digitalRead(PIN_KEYS[i]) == LOW;
  mc::Key events[mc::ButtonScanner::KEYS];
  int n = scanner.update(millis(), raw, events);
  for (int i = 0; i < n; i++) ui.onKey(events[i]);
  delay(5);
}
