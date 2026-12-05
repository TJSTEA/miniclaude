#include "buttons.h"
#include "keys.h"
#include "test.h"

using namespace mc;

namespace {

// Polls every 10 ms from t=0 to `totalMs`; `pressed(t)` gives the raw state of `key`.
struct Run {
  ButtonScanner scanner;
  std::vector<Key> events;

  template <class F>
  void play(Key key, uint32_t totalMs, F pressed) {
    for (uint32_t t = 0; t <= totalMs; t += 10) {
      bool raw[ButtonScanner::KEYS] = {false, false, false, false, false, false};
      raw[static_cast<int>(key)] = pressed(t);
      Key out[ButtonScanner::KEYS];
      int n = scanner.update(t, raw, out);
      for (int i = 0; i < n; i++) events.push_back(out[i]);
    }
  }
};

struct Until {
  uint32_t end;
  bool operator()(uint32_t t) const { return t < end; }
};

}  // namespace

TEST(no_event_for_short_press) {
  Run r;
  r.play(Key::Ok, 300, Until{20});
  CHECK_EQ(r.events.size(), 0u);
}

struct Bounce {
  bool operator()(uint32_t t) const { return t < 200 && (t / 10) % 2 == 0; }
};

TEST(bounce_is_ignored) {
  Run r;
  r.play(Key::Ok, 400, Bounce());
  CHECK_EQ(r.events.size(), 0u);
}

TEST(single_event_for_ok_hold) {
  Run r;
  r.play(Key::Ok, 1300, Until{1030});
  CHECK_EQ(r.events.size(), 1u);
  CHECK(r.events[0] == Key::Ok);
}

TEST(up_repeats_while_held) {
  Run r;
  r.play(Key::Up, 1300, Until{1030});  // first event at 30 ms, held 1000 ms after it
  CHECK_EQ(r.events.size(), 6u);       // 1 + repeats at +500, +620, +740, +860, +980
  Run d;
  d.play(Key::Down, 1300, Until{1030});
  CHECK_EQ(d.events.size(), 6u);
  Run b;
  b.play(Key::Back, 1300, Until{1030});
  CHECK_EQ(b.events.size(), 1u);
}

struct ReleaseBounce {
  bool operator()(uint32_t t) const { return t < 1030 && t != 500; }
};

TEST(release_bounce_does_not_retrigger) {
  Run r;
  r.play(Key::Ok, 1300, ReleaseBounce());
  CHECK_EQ(r.events.size(), 1u);
}

TEST(two_keys_same_update) {
  ButtonScanner s;
  Key out[ButtonScanner::KEYS];
  int total = 0;
  Key first[2] = {Key::Up, Key::Up};
  for (uint32_t t = 0; t <= 100; t += 10) {
    bool raw[ButtonScanner::KEYS] = {false, false, false, false, false, false};
    raw[static_cast<int>(Key::Left)] = true;
    raw[static_cast<int>(Key::Right)] = true;
    int n = s.update(t, raw, out);
    if (n > 0) {
      CHECK_EQ(n, 2);
      first[0] = out[0];
      first[1] = out[1];
    }
    total += n;
  }
  CHECK_EQ(total, 2);
  CHECK(first[0] == Key::Left && first[1] == Key::Right);
}
