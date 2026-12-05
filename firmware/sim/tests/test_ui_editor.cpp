#include "test.h"
#include "ui_fixture.h"

using namespace mc;
using namespace uitest;

namespace {

// Row text padded to the full width, so substr never throws on a short row.
std::string padded(const Fx& f, int row) { return f.d.rowText(row) + std::string(21, ' '); }

std::string afterSlash(const Fx& f) {
  std::string t = f.d.rowText(0);
  size_t sp = t.find_last_of(' ');
  return sp == std::string::npos ? t : t.substr(sp + 1);
}

// Sends the one-letter question `c` from the main menu and returns to the menu.
void ask(Fx& f, char c) {
  f.toMenuTop();
  f.press(Key::Ok);  // Frage tippen
  f.type(std::string(1, c));
  f.reply(200, "{\"text\":\"ok\"}");
  f.press(Key::Ok);
  f.press(Key::Back);
}

// Opens the quick list and returns the history rows ("> *x") in list order.
std::vector<std::string> historyRows(Fx& f) {
  f.toMenuTop();
  f.press(Key::Down);
  f.press(Key::Ok);
  std::vector<std::string> out;
  for (int i = 0; i < 6; i++) f.press(Key::Down);
  for (int i = 6; i < 11; i++) {
    for (int r = 1; r <= 7; r++)
      if (f.d.rowText(r).compare(0, 3, "> *") == 0) out.push_back(f.d.rowText(r));
    f.press(Key::Down);
  }
  return out;
}

}  // namespace

TEST(editor_layout) {
  Fx f;
  f.press(Key::Ok);
  CHECK(f.ui.screen() == Ui::Screen::Editor);
  CHECK_EQ(f.d.rowText(0), std::string("Frage           0/300"));
  CHECK(f.d.inverted(0, 0) && f.d.inverted(20, 0));
  CHECK_EQ(f.d.rowText(6), std::string("[abc] a   Back:loesch"));
  CHECK(f.d.inverted(6, 6) && !f.d.inverted(5, 6) && !f.d.inverted(7, 6));
  CHECK_EQ(f.d.rowText(7), std::string("<:Satz >:ok OK:senden"));
}

TEST(editor_typing) {
  Fx f;
  f.press(Key::Ok);
  f.press(Key::Up);
  f.press(Key::Right);
  f.press(Key::Right);
  CHECK_EQ(f.d.rowText(1), std::string("ba"));
  CHECK_EQ(afterSlash(f), std::string("2/300"));
}

TEST(editor_char_ring) {
  Fx f;
  f.press(Key::Ok);
  f.press(Key::Down);
  CHECK_EQ(padded(f, 6).substr(6, 1), std::string(" "));
  f.press(Key::Down);
  CHECK_EQ(padded(f, 6).substr(6, 1), std::string("z"));
  f.press(Key::Up);
  CHECK_EQ(padded(f, 6).substr(6, 1), std::string(" "));
  f.press(Key::Up);
  CHECK_EQ(padded(f, 6).substr(6, 1), std::string("a"));
}

TEST(editor_sets) {
  Fx f;
  f.press(Key::Ok);
  f.press(Key::Left);
  CHECK_EQ(padded(f, 6).substr(0, 7), std::string("[ABC] A"));
  f.press(Key::Left, 2);
  CHECK_EQ(padded(f, 6).substr(0, 7), std::string("[?!%] ?"));
  f.press(Key::Left);
  CHECK_EQ(padded(f, 6).substr(0, 7), std::string("[abc] a"));
  f.press(Key::Left, 2);  // digits
  CHECK_EQ(padded(f, 6).substr(0, 7), std::string("[123] 0"));
}

TEST(editor_backspace_and_exit) {
  Fx f;
  f.press(Key::Ok);
  f.type("ab");
  CHECK_EQ(f.d.rowText(1), std::string("ab"));
  f.press(Key::Back);
  CHECK_EQ(f.d.rowText(1), std::string("a"));
  f.press(Key::Back);
  CHECK_EQ(f.d.rowText(1), std::string(""));
  CHECK(f.ui.screen() == Ui::Screen::Editor);
  f.press(Key::Back);
  CHECK(f.ui.screen() == Ui::Screen::Menu);
}

TEST(editor_cap_300) {
  Fx f;
  f.press(Key::Ok);
  f.press(Key::Right, 300);
  CHECK_EQ(afterSlash(f), std::string("300/300"));
  f.press(Key::Right, 5);
  CHECK_EQ(afterSlash(f), std::string("300/300"));
}

TEST(editor_ignores_empty_send) {
  Fx f;
  f.press(Key::Ok);
  f.press(Key::Ok);
  CHECK_EQ(f.http.requests.size(), 0u);
  CHECK(f.ui.screen() == Ui::Screen::Editor);
  f.press(Key::Down);
  f.press(Key::Right);  // a single space
  f.press(Key::Ok);
  CHECK_EQ(f.http.requests.size(), 0u);
  CHECK(f.ui.screen() == Ui::Screen::Editor);
}

TEST(editor_send_ok) {
  Fx f;
  f.press(Key::Ok);
  f.type("hi");
  f.reply(200, "{\"text\":\"Hallo\"}");
  f.press(Key::Ok);
  CHECK_EQ(f.http.requests.size(), 1u);
  CHECK_EQ(f.http.requests[0].method, std::string("POST"));
  CHECK_EQ(f.http.requests[0].path, std::string("/ask"));
  CHECK_EQ(f.http.requests[0].body, std::string("{\"question\":\"hi\"}"));
  bool busyBefore = false;
  for (size_t i = 0; i + 1 < f.d.frames().size(); i++)
    if (f.d.frames()[i].find("Sende Frage...") != std::string::npos) busyBefore = true;
  CHECK(busyBefore);
  CHECK(f.ui.screen() == Ui::Screen::Answer);
  CHECK_EQ(f.d.rowText(0), std::string("Antwort"));
  CHECK_EQ(f.d.rowText(1), std::string("Hallo"));
  f.press(Key::Ok);
  CHECK(f.ui.screen() == Ui::Screen::Editor);
  CHECK_EQ(afterSlash(f), std::string("0/300"));
}

TEST(editor_send_error_returns) {
  Fx f;
  f.press(Key::Ok);
  f.type("hi");
  f.press(Key::Ok);  // no response queued -> network error
  CHECK(f.ui.screen() == Ui::Screen::Message);
  f.press(Key::Back);
  CHECK(f.ui.screen() == Ui::Screen::Menu);
}

TEST(quick_list_layout) {
  Fx f;
  f.press(Key::Down);
  f.press(Key::Ok);
  CHECK(f.ui.screen() == Ui::Screen::Quick);
  CHECK_EQ(f.d.rowText(0), std::string("Schnellfragen"));
  CHECK_EQ(f.d.rowText(1), std::string("> Ins Englische"));
  CHECK_EQ(f.d.rowText(2), std::string("  Ins Deutsche"));
  CHECK_EQ(f.d.rowText(3), std::string("  Erklaere kurz"));
  CHECK_EQ(f.d.rowText(4), std::string("  Rechnen"));
  CHECK_EQ(f.d.rowText(5), std::string("  Witz"));
  CHECK_EQ(f.d.rowText(6), std::string("  Zufallsfakt"));
  CHECK_EQ(f.d.rowText(7), std::string(""));
  f.press(Key::Back);
  CHECK(f.ui.screen() == Ui::Screen::Menu);
}

TEST(quick_template_opens_editor_prefilled) {
  Fx f;
  f.press(Key::Down);
  f.press(Key::Ok);
  f.press(Key::Ok);  // Ins Englische
  CHECK(f.ui.screen() == Ui::Screen::Editor);
  CHECK_EQ(f.d.rowText(1), std::string("Uebersetze ins"));
  CHECK_EQ(f.d.rowText(2), std::string("Englische:"));
  CHECK_EQ(afterSlash(f), std::string("26/300"));
}

TEST(quick_direct_sends) {
  Fx f;
  f.reply(200, "{\"text\":\"Haha\"}");
  f.press(Key::Down);
  f.press(Key::Ok);
  f.press(Key::Down, 4);  // Witz
  f.press(Key::Ok);
  CHECK_EQ(f.http.requests.size(), 1u);
  CHECK_EQ(f.http.requests[0].body, std::string("{\"question\":\"Erzaehl einen kurzen Witz\"}"));
  CHECK(f.ui.screen() == Ui::Screen::Answer);
}

TEST(history_newest_first_max_5_no_duplicates) {
  Fx f;
  const char* letters = "abcdef";
  for (int i = 0; i < 6; i++) ask(f, letters[i]);
  std::vector<std::string> h = historyRows(f);
  CHECK_EQ(h.size(), 5u);
  const char* expect1[] = {"> *f", "> *e", "> *d", "> *c", "> *b"};
  for (size_t i = 0; i < h.size() && i < 5; i++) CHECK_EQ(h[i], std::string(expect1[i]));

  f.press(Key::Back);
  ask(f, 'c');  // repeated question moves to the front
  h = historyRows(f);
  CHECK_EQ(h.size(), 5u);
  const char* expect2[] = {"> *c", "> *f", "> *e", "> *d", "> *b"};
  for (size_t i = 0; i < h.size() && i < 5; i++) CHECK_EQ(h[i], std::string(expect2[i]));

  f.press(Key::Back);
  f.toMenuTop();
  f.press(Key::Down);
  f.press(Key::Ok);
  f.press(Key::Down, 6);  // first history entry: "c"
  f.reply(200, "{\"text\":\"again\"}");
  size_t before = f.http.requests.size();
  f.press(Key::Ok);
  CHECK_EQ(f.http.requests.size(), before + 1);
  CHECK_EQ(f.http.requests.back().body, std::string("{\"question\":\"c\"}"));
}

TEST(history_scrolls) {
  Fx f;
  const char* letters = "abcde";
  for (int i = 0; i < 5; i++) ask(f, letters[i]);
  f.toMenuTop();
  f.press(Key::Down);
  f.press(Key::Ok);
  f.press(Key::Down, 10);  // last of 11 entries
  bool visible = false;
  for (int r = 1; r <= 7; r++)
    if (f.d.rowText(r) == "> *a") visible = true;
  CHECK(visible);
  f.press(Key::Down);  // wraps to the first entry
  CHECK_EQ(f.d.rowText(1), std::string("> Ins Englische"));
}
