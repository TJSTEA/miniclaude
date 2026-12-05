// Relay protocol: request building and response interpretation. No Arduino dependencies.
#pragma once
#include <string>

namespace mc {

struct HttpResponse {
  int status;        // <= 0: no response (network error)
  std::string body;
};

// Implemented by the hardware layer (adds the Authorization header itself).
class Http {
 public:
  virtual ~Http() {}
  virtual HttpResponse post(const std::string& path, const std::string& jsonBody) = 0;
  virtual HttpResponse get(const std::string& path) = 0;
};

enum class RelayStatus {
  Ok,
  Empty,
  NetworkError,
  Unauthorized,
  DailyLimit,
  LlmBusy,
  Unavailable,
  BadRequest,
  Unreadable
};

struct RelayResult {
  RelayStatus status;
  std::string text;
  std::string source;
};

constexpr size_t MAX_QUESTION = 300;

RelayResult interpretAsk(const HttpResponse& r);     // POST /ask
RelayResult interpretLatest(const HttpResponse& r);  // GET /latest

class RelayClient {
 public:
  explicit RelayClient(Http& http) : http_(http) {}
  RelayResult ask(const std::string& question);
  RelayResult latest();

 private:
  Http& http_;
};

// Short German ASCII message for a status ("" for Ok).
const char* messageFor(RelayStatus status);

}  // namespace mc
