// Minimal stand-in for Arduino-ESP32 WiFi.h (host syntax check only).
#pragma once
#include <Arduino.h>

typedef enum { WIFI_MODE_NULL = 0, WIFI_MODE_STA, WIFI_MODE_AP, WIFI_MODE_APSTA } wifi_mode_t;
#define WIFI_STA WIFI_MODE_STA
typedef enum { WIFI_AUTH_OPEN = 0, WIFI_AUTH_WEP, WIFI_AUTH_WPA_PSK, WIFI_AUTH_WPA2_PSK } wifi_auth_mode_t;
typedef enum { WL_NO_SHIELD = 255, WL_IDLE_STATUS = 0, WL_CONNECTED = 3, WL_DISCONNECTED = 6 } wl_status_t;

class IPAddress {
 public:
  String toString() const;
};

class WiFiClass {
 public:
  bool mode(wifi_mode_t m);
  int16_t scanNetworks();
  String SSID(uint8_t i);
  String SSID() const;
  int32_t RSSI(uint8_t i);
  uint8_t encryptionType(uint8_t i);
  void scanDelete();
  bool disconnect(bool wifioff = false, bool eraseap = false);
  wl_status_t begin(const char* ssid, const char* passphrase = NULL);
  wl_status_t status();
  IPAddress localIP();
};
extern WiFiClass WiFi;
