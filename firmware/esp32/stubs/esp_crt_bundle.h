// Minimal stand-in for ESP-IDF esp_crt_bundle.h (host syntax check only).
#pragma once
#include "esp_http_client.h"

esp_err_t esp_crt_bundle_attach(void* conf);
