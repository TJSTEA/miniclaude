#include "fakes.h"
#include "oled.h"
#include "test.h"
#include "ui.h"

using namespace mc;

namespace {

struct Fx {
  OledSim d;
  FakeHttp http;
  RelayClient relay;
  FakeStatus st;
  FakeWifi wifi;
  Ui ui;

  Fx() : relay(http), ui(relay, d, st, wifi) { ui.start(); }

  void press(Key k, int times = 1) {
    for (int i = 0; i < times; i++) ui.onKey(k);
  }
  void reply(int status, const std::string& body) { http.responses.push_back(httpResponse(status, body)); }
  bool endsWith(int row, const std::string& suffix) const {
    std::string t = d.rowText(row);
    return t.size() >= suffix.size() && t.compare(t.size() - suffix.size(), suffix.size(), suffix) == 0;
  }
};

std::string words(size_t n) {
  std::string s;
  while (s.size() < n) s += "lorem ipsum ";
  return s.substr(0, n);
}

std::string latestBody(const std::string& source, const std::string& text) {
  return "{\"id\":\"1\",\"source\":\"" + source + "\",\"text\":\"" + text + "\"}";
}

}  // namespace

TEST(start_shows_menu) {
  Fx f;
  CHECK(f.ui.screen() == Ui::Screen::Menu);
  CHECK_EQ(f.d.rowText(0), std::string("MINICLAUDE       WLAN"));
  CHECK_EQ(f.d.rowText(1), std::string("> Frage tippen"));
  CHECK_EQ(f.d.rowText(2), std::string("  Schnellfragen"));
  CHECK_EQ(f.d.rowText(3), std::string("  Inbox (Handy)"));
  CHECK_EQ(f.d.rowText(4), std::string("  WLAN"));
  CHECK_EQ(f.d.rowText(5), std::string("  Status"));
  CHECK(f.d.inverted(0, 0) && f.d.inverted(20, 0));
  CHECK(f.d.inverted(0, 1));
  CHECK(!f.d.inverted(0, 2));
}

TEST(menu_shows_no_network) {
  Fx f;
  f.wifi.isConnected = false;
  f.ui.start();
  CHECK_EQ(f.d.rowText(0), std::string("MINICLAUDE  kein Netz"));
}

TEST(menu_navigation_wraps) {
  Fx f;
  f.press(Key::Up);
  CHECK_EQ(f.d.rowText(5), std::string("> Status"));
  f.press(Key::Down);
  CHECK_EQ(f.d.rowText(1), std::string("> Frage tippen"));
  f.press(Key::Back);
  CHECK(f.ui.screen() == Ui::Screen::Menu);
  CHECK_EQ(f.d.rowText(1), std::string("> Frage tippen"));
}

TEST(inbox_shows_phone_answer) {
  Fx f;
  f.reply(200, latestBody("telegram", "Hallo vom Handy"));
  f.press(Key::Down, 2);
  f.press(Key::Ok);
  CHECK_EQ(f.http.requests.size(), 1u);
  CHECK_EQ(f.http.requests[0].method, std::string("GET"));
  CHECK_EQ(f.http.requests[0].path, std::string("/latest"));
  CHECK(f.ui.screen() == Ui::Screen::Answer);
  CHECK_EQ(f.d.rowText(0), std::string("Vom Handy"));
  CHECK_EQ(f.d.rowText(1), std::string("Hallo vom Handy"));
  bool busyBefore = false;
  for (size_t i = 0; i + 1 < f.d.frames().size(); i++)
    if (f.d.frames()[i].find("Hole Antwort...") != std::string::npos) busyBefore = true;
  CHECK(busyBefore);
}

TEST(inbox_empty_shows_message) {
  Fx f;
  f.reply(204, "");
  f.press(Key::Down, 2);
  f.press(Key::Ok);
  CHECK(f.ui.screen() == Ui::Screen::Message);
  CHECK_EQ(f.d.rowText(0), std::string("Hinweis"));
  CHECK_EQ(f.d.rowText(1), std::string("Noch keine Antwort."));
}

TEST(network_error_recovers) {
  Fx f;
  f.press(Key::Down, 2);
  f.press(Key::Ok);  // no response queued -> status 0
  CHECK(f.ui.screen() == Ui::Screen::Message);
  std::vector<std::string> lines = wrapText(messageFor(RelayStatus::NetworkError));
  for (size_t i = 0; i < lines.size(); i++) CHECK_EQ(f.d.rowText(static_cast<int>(i) + 1), lines[i]);
  CHECK_EQ(f.d.rowText(7), std::string("Back:Menue"));
  f.press(Key::Back);
  CHECK(f.ui.screen() == Ui::Screen::Menu);
  f.press(Key::Ok);  // selection is still on Inbox; fails again (no response queued)
  CHECK(f.ui.screen() == Ui::Screen::Message);
  f.press(Key::Ok);
  CHECK(f.ui.screen() == Ui::Screen::Menu);
}

TEST(all_error_statuses_show_message) {
  const int codes[] = {401, 429, 502};
  const char* bodies[] = {"{\"error\":\"unauthorized\"}", "{\"error\":\"daily_limit\"}", "{\"error\":\"llm_unavailable\"}"};
  for (int i = 0; i < 3; i++) {
    Fx f;
    f.reply(codes[i], bodies[i]);
    f.press(Key::Down, 2);
    f.press(Key::Ok);
    CHECK(f.ui.screen() == Ui::Screen::Message);
    CHECK(!f.d.rowText(1).empty());
  }
}

TEST(answer_scrolls_and_clamps) {
  Fx f;
  std::string text = words(400);
  size_t n = wrapText(text).size();
  CHECK(n > 6u);
  f.reply(200, latestBody("device", text));
  f.press(Key::Down, 2);
  f.press(Key::Ok);
  CHECK(f.endsWith(0, "1/" + std::to_string(n)));
  f.press(Key::Down);
  CHECK(f.endsWith(0, "2/" + std::to_string(n)));
  f.press(Key::Down, 50);
  CHECK(f.endsWith(0, std::to_string(n - 5) + "/" + std::to_string(n)));
  f.press(Key::Up, 100);
  CHECK(f.endsWith(0, "1/" + std::to_string(n)));
  f.press(Key::Up);
  CHECK(f.endsWith(0, "1/" + std::to_string(n)));
}

TEST(answer_long_word_hard_wrapped) {
  Fx f;
  f.reply(200, latestBody("device", std::string(50, 'x')));
  f.press(Key::Down, 2);
  f.press(Key::Ok);
  CHECK_EQ(f.d.rowText(1), std::string(21, 'x'));
  CHECK_EQ(f.d.rowText(2), std::string(21, 'x'));
  CHECK_EQ(f.d.rowText(3), std::string(8, 'x'));
}

TEST(answer_back_keeps_menu_selection) {
  Fx f;
  f.reply(200, latestBody("telegram", "Hallo"));
  f.press(Key::Down, 2);
  f.press(Key::Ok);
  CHECK_EQ(f.d.rowText(7), std::string("OK:neu  Back:Menue"));
  f.press(Key::Back);
  CHECK(f.ui.screen() == Ui::Screen::Menu);
  CHECK_EQ(f.d.rowText(3), std::string("> Inbox (Handy)"));
}

TEST(status_screen_shows_clipped_lines) {
  Fx f;
  f.st.data.push_back("WLAN: HeimWLAN");
  f.st.data.push_back(std::string(30, 'y'));
  f.press(Key::Up);  // wraps to Status
  f.press(Key::Ok);
  CHECK(f.ui.screen() == Ui::Screen::Status);
  CHECK_EQ(f.d.rowText(0), std::string("Status"));
  CHECK_EQ(f.d.rowText(1), std::string("WLAN: HeimWLAN"));
  CHECK_EQ(f.d.rowText(2), std::string(21, 'y'));
  CHECK_EQ(f.d.rowText(7), std::string("Back:Menue"));
  f.press(Key::Back);
  CHECK(f.ui.screen() == Ui::Screen::Menu);
}
