#include "relay.h"

#include "json.h"

namespace mc {

static RelayResult make(RelayStatus status) {
  RelayResult r;
  r.status = status;
  return r;
}

static RelayResult errorResult(const HttpResponse& r) {
  if (r.status <= 0) return make(RelayStatus::NetworkError);
  if (r.status == 401) return make(RelayStatus::Unauthorized);
  if (r.status == 400) return make(RelayStatus::BadRequest);
  if (r.status == 429) {
    std::string err;
    if (jsonGetString(r.body, "error", err) && err == "daily_limit") return make(RelayStatus::DailyLimit);
    return make(RelayStatus::LlmBusy);
  }
  return make(RelayStatus::Unavailable);
}

RelayResult interpretAsk(const HttpResponse& r) {
  if (r.status == 200) {
    RelayResult out = make(RelayStatus::Ok);
    if (!jsonGetString(r.body, "text", out.text)) return make(RelayStatus::Unreadable);
    return out;
  }
  if (r.status == 204) return make(RelayStatus::Unreadable);
  return errorResult(r);
}

RelayResult interpretLatest(const HttpResponse& r) {
  if (r.status == 204) return make(RelayStatus::Empty);
  if (r.status == 200) {
    RelayResult out = make(RelayStatus::Ok);
    if (!jsonGetString(r.body, "text", out.text)) return make(RelayStatus::Unreadable);
    jsonGetString(r.body, "source", out.source);  // optional
    return out;
  }
  return errorResult(r);
}

RelayResult RelayClient::ask(const std::string& question) {
  bool blank = question.find_first_not_of(" \t\r\n") == std::string::npos;
  if (blank || question.size() > MAX_QUESTION) return make(RelayStatus::BadRequest);
  return interpretAsk(http_.post("/ask", "{\"question\":\"" + jsonEscape(question) + "\"}"));
}

RelayResult RelayClient::latest() { return interpretLatest(http_.get("/latest")); }

const char* messageFor(RelayStatus status) {
  switch (status) {
    case RelayStatus::NetworkError: return "Kein Netz. WLAN oder Relay nicht erreichbar.";
    case RelayStatus::Unauthorized: return "Token falsch (401). secrets.h pruefen.";
    case RelayStatus::DailyLimit: return "Tageslimit erreicht. Morgen wieder.";
    case RelayStatus::LlmBusy: return "Gemini ausgelastet. Spaeter nochmal.";
    case RelayStatus::Unavailable: return "Gemini nicht erreichbar.";
    case RelayStatus::BadRequest: return "Frage nicht akzeptiert.";
    case RelayStatus::Unreadable: return "Antwort unlesbar.";
    case RelayStatus::Empty: return "Noch keine Antwort.";
    case RelayStatus::Ok: return "";
  }
  return "";
}

}  // namespace mc
