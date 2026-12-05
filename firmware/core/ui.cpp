#include "ui.h"

#include "text.h"

namespace mc {

namespace {

const int kMenuItems = 5;
const char* kMenuLabels[kMenuItems] = {"Frage tippen", "Schnellfragen", "Inbox (Handy)", "WLAN", "Status"};
enum MenuItem { MenuAsk, MenuQuick, MenuInbox, MenuWifi, MenuStatus };

const int kBodyRows = 6;  // rows 1..6 between title and hint row
const int kQuickRows = 7;  // rows 1..7 of the quick list
const size_t kHistoryMax = 5;

struct QuickItem {
  const char* label;
  const char* text;
  bool direct;  // true: send right away; false: open the editor with the text
};
const int kQuickFixed = 6;
const QuickItem kQuick[kQuickFixed] = {
    {"Ins Englische", "Uebersetze ins Englische: ", false},
    {"Ins Deutsche", "Uebersetze ins Deutsche: ", false},
    {"Erklaere kurz", "Erklaere in 2 Saetzen: ", false},
    {"Rechnen", "Rechne: ", false},
    {"Witz", "Erzaehl einen kurzen Witz", true},
    {"Zufallsfakt", "Nenne einen Zufallsfakt", true},
};

std::string trim(const std::string& s) {
  size_t b = s.find_first_not_of(" \t");
  if (b == std::string::npos) return "";
  size_t e = s.find_last_not_of(" \t");
  return s.substr(b, e - b + 1);
}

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
      answerTop_(0),
      quickSel_(0),
      quickTop_(0),
      passwordMode_(false),
      wifiSel_(0),
      wifiTop_(0) {}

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

void Ui::openEditor(const std::string& initialText) {
  passwordMode_ = false;
  editor_.reset(initialText, MAX_QUESTION);
  screen_ = Screen::Editor;
}

void Ui::openPasswordEditor(const std::string& ssid) {
  passwordMode_ = true;
  passwordSsid_ = ssid;
  editor_.reset("", WIFI_PASSWORD_MAX);
  screen_ = Screen::Editor;
}

void Ui::openWifi() {
  showBusy("Suche Netze...");
  wifiEntries_ = sortForDisplay(wifi_.scan(), wifi_.saved());
  if (wifiEntries_.empty()) {
    showMessage("Keine Netze gefunden. Hotspot an? Nur 2,4 GHz.");
    return;
  }
  wifiSel_ = 0;
  wifiTop_ = 0;
  screen_ = Screen::Wifi;
}

void Ui::showConnectResult(bool ok, const std::string& ssid) {
  if (ok) showMessage("Verbunden mit " + displaySsid(ssid) + ".");
  else showMessage("Verbindung fehlgeschlagen. Passwort pruefen.");
}

void Ui::connectWithPassword() {
  showBusy("Verbinde...");
  if (!wifi_.connect(passwordSsid_, editor_.text())) {
    showConnectResult(false, passwordSsid_);
    return;
  }
  if (wifi_.save(passwordSsid_, editor_.text())) showConnectResult(true, passwordSsid_);
  else showMessage("Verbunden. Nicht gespeichert (Speicher voll).");
}

void Ui::forgetSelected() {
  const WifiEntry& e = wifiEntries_[static_cast<size_t>(wifiSel_)];
  if (!e.saved) return;
  std::vector<SavedNetwork> own = wifi_.saved();
  for (size_t i = 0; i < own.size(); i++)
    if (own[i].ssid == e.net.ssid && own[i].builtin) {
      showMessage("Fest eingetragen (secrets.h), nicht loeschbar.");
      return;
    }
  if (wifi_.forget(e.net.ssid)) showMessage(displaySsid(e.net.ssid) + " vergessen.");
  else showMessage("Konnte nicht vergessen werden.");
}

void Ui::onKeyWifi(Key key) {
  int total = static_cast<int>(wifiEntries_.size());
  if (key == Key::Up) wifiSel_ = (wifiSel_ + total - 1) % total;
  if (key == Key::Down) wifiSel_ = (wifiSel_ + 1) % total;
  if (wifiSel_ < wifiTop_) wifiTop_ = wifiSel_;
  if (wifiSel_ >= wifiTop_ + kBodyRows) wifiTop_ = wifiSel_ - kBodyRows + 1;
  if (key == Key::Back) showMenu();
  if (key == Key::Left) forgetSelected();
  if (key != Key::Ok) return;
  const WifiEntry& e = wifiEntries_[static_cast<size_t>(wifiSel_)];
  std::string ssid = e.net.ssid;
  if (e.saved) {
    showBusy("Verbinde...");
    showConnectResult(wifi_.connectSaved(ssid), ssid);
  } else if (!e.net.secured) {
    showBusy("Verbinde...");
    showConnectResult(wifi_.connect(ssid, ""), ssid);
  } else {
    openPasswordEditor(ssid);
  }
}

void Ui::openQuick() {
  quickSel_ = 0;
  quickTop_ = 0;
  screen_ = Screen::Quick;
}

void Ui::sendQuestion(const std::string& question) {
  std::string q = trim(question);
  for (size_t i = 0; i < history_.size(); i++)
    if (history_[i] == q) {
      history_.erase(history_.begin() + static_cast<std::ptrdiff_t>(i));
      break;
    }
  history_.insert(history_.begin(), q);
  if (history_.size() > kHistoryMax) history_.resize(kHistoryMax);
  showBusy("Sende Frage...");
  showRelayResult(relay_.ask(q), false);
}

void Ui::onKey(Key key) {
  switch (screen_) {
    case Screen::Menu: onKeyMenu(key); break;
    case Screen::Answer: onKeyAnswer(key); break;
    case Screen::Editor: onKeyEditor(key); break;
    case Screen::Quick: onKeyQuick(key); break;
    case Screen::Wifi: onKeyWifi(key); break;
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
    case MenuAsk: openEditor(""); break;
    case MenuQuick: openQuick(); break;
    case MenuInbox: openInbox(); break;
    case MenuStatus: screen_ = Screen::Status; break;
    case MenuWifi: openWifi(); break;
    default: break;
  }
}

void Ui::onKeyAnswer(Key key) {
  int maxTop = static_cast<int>(answerLines_.size()) > kBodyRows ? static_cast<int>(answerLines_.size()) - kBodyRows : 0;
  if (key == Key::Up && answerTop_ > 0) answerTop_--;
  if (key == Key::Down && answerTop_ < maxTop) answerTop_++;
  if (key == Key::Back) showMenu();
  if (key == Key::Ok) openEditor("");
}

void Ui::onKeyEditor(Key key) {
  switch (key) {
    case Key::Up: editor_.nextChar(); break;
    case Key::Down: editor_.prevChar(); break;
    case Key::Left: editor_.nextSet(); break;
    case Key::Right: editor_.accept(); break;
    case Key::Back:
      if (!editor_.backspace()) showMenu();
      break;
    case Key::Ok:
      if (passwordMode_) {
        if (editor_.text().size() >= WIFI_PASSWORD_MIN) connectWithPassword();
      } else if (!trim(editor_.text()).empty()) {
        sendQuestion(editor_.text());
      }
      break;
  }
}

void Ui::onKeyQuick(Key key) {
  int total = kQuickFixed + static_cast<int>(history_.size());
  if (key == Key::Up) quickSel_ = (quickSel_ + total - 1) % total;
  if (key == Key::Down) quickSel_ = (quickSel_ + 1) % total;
  if (quickSel_ < quickTop_) quickTop_ = quickSel_;
  if (quickSel_ >= quickTop_ + kQuickRows) quickTop_ = quickSel_ - kQuickRows + 1;
  if (key == Key::Back) showMenu();
  if (key != Key::Ok) return;
  if (quickSel_ >= kQuickFixed) {
    std::string q = history_[static_cast<size_t>(quickSel_ - kQuickFixed)];
    sendQuestion(q);
  } else if (kQuick[quickSel_].direct) {
    sendQuestion(kQuick[quickSel_].text);
  } else {
    openEditor(kQuick[quickSel_].text);
  }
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
    case Screen::Editor: {
      display_.print(0, 0, fullRow(passwordMode_ ? "Passwort" : "Frage", num(static_cast<int>(editor_.text().size())) + "/" + num(static_cast<int>(editor_.maxLen()))), true);
      std::vector<std::string> lines = wrapText(editor_.text());
      size_t first = lines.size() > 5 ? lines.size() - 5 : 0;
      for (size_t i = first; i < lines.size(); i++) display_.print(0, 1 + static_cast<int>(i - first), lines[i]);
      display_.print(0, 6, std::string("[") + editor_.setTag() + "] ");
      display_.print(6, 6, std::string(1, editor_.pending()), true);
      display_.print(7, 6, "   Back:loesch");
      display_.print(0, 7, "<:Satz >:ok OK:senden");
      break;
    }
    case Screen::Quick: {
      display_.print(0, 0, fullRow("Schnellfragen"), true);
      int total = kQuickFixed + static_cast<int>(history_.size());
      for (int i = 0; i < kQuickRows && quickTop_ + i < total; i++) {
        int idx = quickTop_ + i;
        bool sel = idx == quickSel_;
        std::string label = idx < kQuickFixed ? std::string(kQuick[idx].label) : "*" + history_[static_cast<size_t>(idx - kQuickFixed)];
        std::string row = clipText(std::string(sel ? "> " : "  ") + label, COLS);
        display_.print(0, 1 + i, sel ? fullRow(row) : row, sel);
      }
      break;
    }
    case Screen::Wifi: {
      std::string now = wifi_.connected() ? clipText(displaySsid(wifi_.currentSsid()), 15) : "getrennt";
      display_.print(0, 0, fullRow("WLAN", now), true);
      int total = static_cast<int>(wifiEntries_.size());
      for (int i = 0; i < kBodyRows && wifiTop_ + i < total; i++) {
        int idx = wifiTop_ + i;
        const WifiEntry& e = wifiEntries_[static_cast<size_t>(idx)];
        bool sel = idx == wifiSel_;
        char marker = e.saved ? '*' : (e.net.secured ? ' ' : '-');
        std::string row = std::string(sel ? "> " : "  ") + marker + clipText(displaySsid(e.net.ssid), 18);
        display_.print(0, 1 + i, sel ? fullRow(row) : row, sel);
      }
      display_.print(0, 7, "OK:verb. <:vergessen");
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
