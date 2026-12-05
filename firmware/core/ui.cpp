#include "ui.h"

#include "text.h"

namespace mc {

namespace {

const int kMenuItems = 5;
const char* kMenuLabels[kMenuItems] = {"Frage tippen", "Schnellfragen", "Inbox (Handy)", "WLAN", "Status"};
enum MenuItem { MenuAsk, MenuQuick, MenuInbox, MenuWifi, MenuStatus };

const int kBodyRows = 6;  // rows 1..6 between title and hint row

std::string num(int v) {
  if (v == 0) return "0";
  std::string s;
  bool neg = v < 0;
  unsigned u = neg ? 0u - static_cast<unsigned>(v) : static_cast<unsigned>(v);
  while (u) {
    s.insert(s.begin(), static_cast<char>('0' + u % 10));
    u /= 10;
  }
  return neg ? "-" + s : s;
}

// A full-width row: `left` at the start, `right` right-aligned.
std::string fullRow(const std::string& left, const std::string& right = "") {
  std::string row(COLS, ' ');
  size_t room = COLS;
  if (!right.empty()) room = right.size() >= static_cast<size_t>(COLS) ? 0 : COLS - right.size() - 1;
  for (size_t i = 0; i < left.size() && i < room; i++) row[i] = left[i];
  for (size_t i = 0; i < right.size() && i < static_cast<size_t>(COLS); i++)
    row[COLS - right.size() + i] = right[i];
  return row;
}

}  // namespace

Ui::Ui(RelayClient& relay, Display& display, StatusProvider& status, WifiService& wifi)
    : relay_(relay),
      display_(display),
      status_(status),
      wifi_(wifi),
      screen_(Screen::Menu),
      menuSel_(0),
      answerTop_(0) {}

void Ui::start() {
  showMenu();
  render();
}

void Ui::showMenu() { screen_ = Screen::Menu; }

void Ui::showBusy(const std::string& text) {
  screen_ = Screen::Busy;
  messageLines_.assign(1, text);
  render();
}

void Ui::showMessage(const std::string& text) {
  screen_ = Screen::Message;
  messageLines_ = wrapText(text);
}

void Ui::showAnswer(const std::string& title, const std::string& text) {
  screen_ = Screen::Answer;
  answerTitle_ = title;
  answerLines_ = wrapText(text);
  if (answerLines_.empty()) answerLines_.push_back("");
  answerTop_ = 0;
}

void Ui::showRelayResult(const RelayResult& r, bool fromInbox) {
  if (r.status == RelayStatus::Ok) {
    std::string title = "Antwort";
    if (fromInbox) title = r.source == "telegram" ? "Vom Handy" : r.source == "device" ? "Vom Geraet" : "Antwort";
    showAnswer(title, r.text);
  } else {
    showMessage(messageFor(r.status));
  }
}

void Ui::openInbox() {
  showBusy("Hole Antwort...");
  showRelayResult(relay_.latest(), true);
}

void Ui::onKey(Key key) {
  switch (screen_) {
    case Screen::Menu: onKeyMenu(key); break;
    case Screen::Answer: onKeyAnswer(key); break;
    case Screen::Message:
    case Screen::Status:
      if (key == Key::Back || (screen_ == Screen::Message && key == Key::Ok)) showMenu();
      break;
    default: showMenu(); break;
  }
  render();
}

void Ui::onKeyMenu(Key key) {
  if (key == Key::Up) menuSel_ = (menuSel_ + kMenuItems - 1) % kMenuItems;
  if (key == Key::Down) menuSel_ = (menuSel_ + 1) % kMenuItems;
  if (key != Key::Ok) return;
  switch (menuSel_) {
    case MenuInbox: openInbox(); break;
    case MenuStatus: screen_ = Screen::Status; break;
    default: break;  // Frage tippen, Schnellfragen, WLAN follow in later tasks
  }
}

void Ui::onKeyAnswer(Key key) {
  int maxTop = static_cast<int>(answerLines_.size()) > kBodyRows ? static_cast<int>(answerLines_.size()) - kBodyRows : 0;
  if (key == Key::Up && answerTop_ > 0) answerTop_--;
  if (key == Key::Down && answerTop_ < maxTop) answerTop_++;
  if (key == Key::Back || key == Key::Ok) showMenu();  // OK opens the editor from Task 8 on
}

void Ui::render() {
  display_.clear();
  switch (screen_) {
    case Screen::Menu:
      display_.print(0, 0, fullRow("MINICLAUDE", wifi_.connected() ? "WLAN" : "kein Netz"), true);
      for (int i = 0; i < kMenuItems; i++) {
        bool sel = i == menuSel_;
        display_.print(0, 1 + i, fullRow(std::string(sel ? "> " : "  ") + kMenuLabels[i]), sel);
      }
      break;
    case Screen::Busy:
      display_.print(0, 0, fullRow("Bitte warten"), true);
      display_.print(0, 3, messageLines_.empty() ? "" : messageLines_[0]);
      break;
    case Screen::Answer: {
      int total = static_cast<int>(answerLines_.size());
      display_.print(0, 0, fullRow(answerTitle_, total > kBodyRows ? num(answerTop_ + 1) + "/" + num(total) : ""), true);
      for (int i = 0; i < kBodyRows && answerTop_ + i < total; i++) display_.print(0, 1 + i, answerLines_[answerTop_ + i]);
      display_.print(0, 7, "OK:neu  Back:Menue");
      break;
    }
    case Screen::Message:
      display_.print(0, 0, fullRow("Hinweis"), true);
      for (int i = 0; i < kBodyRows && i < static_cast<int>(messageLines_.size()); i++) display_.print(0, 1 + i, messageLines_[i]);
      display_.print(0, 7, "Back:Menue");
      break;
    case Screen::Status: {
      display_.print(0, 0, fullRow("Status"), true);
      std::vector<std::string> lines = status_.lines();
      for (int i = 0; i < kBodyRows && i < static_cast<int>(lines.size()); i++) display_.print(0, 1 + i, clipText(lines[i], COLS));
      display_.print(0, 7, "Back:Menue");
      break;
    }
    default: break;
  }
  display_.flush();
}

}  // namespace mc
