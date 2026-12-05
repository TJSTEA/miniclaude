// Screen state machine for the pocket device. No Arduino dependencies.
#pragma once
#include <string>
#include <vector>

#include "display.h"
#include "editor.h"
#include "keys.h"
#include "relay.h"
#include "wifi.h"

namespace mc {

class StatusProvider {
 public:
  virtual ~StatusProvider() {}
  virtual std::vector<std::string> lines() = 0;
};

class Ui {
 public:
  enum class Screen { Menu, Quick, Editor, Busy, Answer, Message, Status, Wifi };

  Ui(RelayClient& relay, Display& display, StatusProvider& status, WifiService& wifi);

  void start();         // shows the main menu
  void onKey(Key key);  // handles the key and redraws (flushes at least once)
  Screen screen() const { return screen_; }

 private:
  RelayClient& relay_;
  Display& display_;
  StatusProvider& status_;
  WifiService& wifi_;

  Screen screen_;
  int menuSel_;

  // Answer view
  std::string answerTitle_;
  std::vector<std::string> answerLines_;
  int answerTop_;

  // Message view
  std::vector<std::string> messageLines_;

  // Editor and quick questions
  Editor editor_;
  int quickSel_;
  int quickTop_;
  std::vector<std::string> history_;  // newest first, at most 5, no duplicates
  bool passwordMode_;                 // editor asks for a WLAN password instead of a question
  std::string passwordSsid_;          // original SSID bytes the password is for

  // WLAN list
  std::vector<WifiEntry> wifiEntries_;
  int wifiSel_;
  int wifiTop_;

  void render();
  void showMenu();
  void showBusy(const std::string& text);
  void showMessage(const std::string& text);
  void showAnswer(const std::string& title, const std::string& text);
  void showRelayResult(const RelayResult& r, bool fromInbox);

  void onKeyMenu(Key key);
  void onKeyAnswer(Key key);
  void onKeyEditor(Key key);
  void onKeyQuick(Key key);
  void onKeyWifi(Key key);
  void openInbox();
  void openEditor(const std::string& initialText);
  void openQuick();
  void sendQuestion(const std::string& question);
  void openWifi();
  void openPasswordEditor(const std::string& ssid);
  void connectWithPassword();
  void showConnectResult(bool ok, const std::string& ssid);
  void forgetSelected();
};

}  // namespace mc
