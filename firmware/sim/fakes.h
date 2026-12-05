// Test doubles for the firmware core (host only).
#pragma once
#include <functional>
#include <string>
#include <vector>

#include "relay.h"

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
