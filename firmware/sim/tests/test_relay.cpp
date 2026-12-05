#include "fakes.h"
#include "relay.h"
#include "test.h"

using namespace mc;

TEST(ask_builds_request) {
  FakeHttp http;
  http.responses.push_back(httpResponse(200, "{\"text\":\"x\"}"));
  RelayClient c(http);
  c.ask("Wie spaet ist es?");
  CHECK_EQ(http.requests.size(), 1u);
  CHECK_EQ(http.requests[0].method, std::string("POST"));
  CHECK_EQ(http.requests[0].path, std::string("/ask"));
  CHECK_EQ(http.requests[0].body, std::string("{\"question\":\"Wie spaet ist es?\"}"));
}

TEST(ask_escapes_quotes) {
  FakeHttp http;
  http.responses.push_back(httpResponse(200, "{\"text\":\"x\"}"));
  RelayClient c(http);
  c.ask("Sag \"hi\"");
  CHECK_EQ(http.requests[0].body, std::string("{\"question\":\"Sag \\\"hi\\\"\"}"));
}

TEST(ask_invalid_question_sends_nothing) {
  FakeHttp http;
  RelayClient c(http);
  CHECK(c.ask(std::string(301, 'x')).status == RelayStatus::BadRequest);
  CHECK(c.ask("   ").status == RelayStatus::BadRequest);
  CHECK(c.ask("").status == RelayStatus::BadRequest);
  CHECK_EQ(http.requests.size(), 0u);
}

TEST(ask_ok) {
  FakeHttp http;
  http.responses.push_back(httpResponse(200, "{\"text\":\"Lima.\"}"));
  RelayClient c(http);
  RelayResult r = c.ask("Hauptstadt von Peru?");
  CHECK(r.status == RelayStatus::Ok);
  CHECK_EQ(r.text, std::string("Lima."));
}

TEST(latest_ok) {
  FakeHttp http;
  http.responses.push_back(
      httpResponse(200, "{\"id\":\"5\",\"source\":\"telegram\",\"text\":\"Hallo\"}"));
  RelayClient c(http);
  RelayResult r = c.latest();
  CHECK_EQ(http.requests[0].method, std::string("GET"));
  CHECK_EQ(http.requests[0].path, std::string("/latest"));
  CHECK(r.status == RelayStatus::Ok);
  CHECK_EQ(r.source, std::string("telegram"));
  CHECK_EQ(r.text, std::string("Hallo"));
}

TEST(latest_empty) {
  FakeHttp http;
  http.responses.push_back(httpResponse(204, ""));
  RelayClient c(http);
  CHECK(c.latest().status == RelayStatus::Empty);
}

TEST(status_mapping) {
  struct Row {
    int status;
    const char* body;
    RelayStatus expected;
  };
  const Row rows[] = {
      {401, "{\"error\":\"unauthorized\"}", RelayStatus::Unauthorized},
      {400, "{\"error\":\"bad_request\"}", RelayStatus::BadRequest},
      {429, "{\"error\":\"daily_limit\"}", RelayStatus::DailyLimit},
      {429, "{\"error\":\"llm_rate_limited\"}", RelayStatus::LlmBusy},
      {429, "", RelayStatus::LlmBusy},
      {502, "{\"error\":\"llm_unavailable\"}", RelayStatus::Unavailable},
      {500, "", RelayStatus::Unavailable},
      {0, "", RelayStatus::NetworkError},
      {200, "kaputt", RelayStatus::Unreadable},
      {200, "{\"id\":\"1\"}", RelayStatus::Unreadable},
  };
  for (size_t i = 0; i < sizeof(rows) / sizeof(rows[0]); i++) {
    RelayResult r = interpretAsk(httpResponse(rows[i].status, rows[i].body));
    CHECK(r.status == rows[i].expected);
  }
  CHECK(interpretAsk(httpResponse(204, "")).status == RelayStatus::Unreadable);
  CHECK(interpretLatest(httpResponse(401, "")).status == RelayStatus::Unauthorized);
  CHECK(interpretLatest(httpResponse(0, "")).status == RelayStatus::NetworkError);
  CHECK(interpretLatest(httpResponse(200, "kaputt")).status == RelayStatus::Unreadable);
}

TEST(messages_are_short_ascii) {
  const RelayStatus all[] = {RelayStatus::Ok,          RelayStatus::Empty,       RelayStatus::NetworkError,
                             RelayStatus::Unauthorized, RelayStatus::DailyLimit, RelayStatus::LlmBusy,
                             RelayStatus::Unavailable, RelayStatus::BadRequest, RelayStatus::Unreadable};
  for (size_t i = 0; i < sizeof(all) / sizeof(all[0]); i++) {
    std::string m = messageFor(all[i]);
    CHECK(m.size() <= 100u);
    for (size_t j = 0; j < m.size(); j++) CHECK(m[j] >= 0x20 && m[j] <= 0x7e);
    if (all[i] == RelayStatus::Ok) CHECK(m.empty()); else CHECK(!m.empty());
  }
}
