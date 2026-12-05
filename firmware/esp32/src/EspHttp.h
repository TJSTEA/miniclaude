// HTTPS client for the relay. Verifies the server certificate with the ESP32 CA bundle.
#pragma once
#include <esp_crt_bundle.h>
#include <esp_http_client.h>

#include <string>

#include "EspWifi.h"
#include "relay.h"
#include "secrets.h"

class EspHttp : public mc::Http {
 public:
  explicit EspHttp(EspWifi& wifi) : wifi_(wifi) {}

  mc::HttpResponse post(const std::string& path, const std::string& jsonBody) override {
    return request(HTTP_METHOD_POST, path, &jsonBody);
  }

  mc::HttpResponse get(const std::string& path) override { return request(HTTP_METHOD_GET, path, NULL); }

 private:
  static const size_t kMaxBody = 4096;

  EspWifi& wifi_;

  static esp_err_t onEvent(esp_http_client_event_t* evt) {
    if (evt->event_id == HTTP_EVENT_ON_DATA && evt->data && evt->data_len > 0) {
      std::string* body = static_cast<std::string*>(evt->user_data);
      size_t room = body->size() < kMaxBody ? kMaxBody - body->size() : 0;
      size_t take = static_cast<size_t>(evt->data_len) < room ? static_cast<size_t>(evt->data_len) : room;
      body->append(static_cast<const char*>(evt->data), take);
    }
    return ESP_OK;
  }

  mc::HttpResponse request(esp_http_client_method_t method, const std::string& path, const std::string* body) {
    mc::HttpResponse out;
    out.status = 0;

    std::string base = RELAY_BASE_URL;
    while (!base.empty() && base[base.size() - 1] == '/') base.erase(base.size() - 1);
    // The device token must never travel over plain HTTP.
    if (base.compare(0, 8, "https://") != 0) return out;

    if (!wifi_.connected() && !wifi_.autoConnect()) return out;

    std::string url = base + path;
    std::string auth = std::string("Bearer ") + DEVICE_TOKEN;

    esp_http_client_config_t cfg = {};
    cfg.url = url.c_str();
    cfg.method = method;
    cfg.timeout_ms = 20000;
    cfg.crt_bundle_attach = esp_crt_bundle_attach;
    cfg.event_handler = onEvent;
    cfg.user_data = &out.body;

    esp_http_client_handle_t client = esp_http_client_init(&cfg);
    if (!client) return out;
    esp_http_client_set_header(client, "Authorization", auth.c_str());
    esp_http_client_set_header(client, "Content-Type", "application/json");
    if (body) esp_http_client_set_post_field(client, body->c_str(), static_cast<int>(body->size()));

    if (esp_http_client_perform(client) == ESP_OK) out.status = esp_http_client_get_status_code(client);
    esp_http_client_cleanup(client);
    if (out.status <= 0) out.body.clear();
    return out;
  }
};
