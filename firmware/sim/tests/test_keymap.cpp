#include "keymap.h"
#include "test.h"

using namespace mc;

namespace {
std::vector<Key> parse(const std::string& bytes) {
  std::vector<Key> keys;
  parseKeys(bytes, keys);
  return keys;
}
}  // namespace

TEST(keys_wasd) {
  std::vector<Key> k = parse("wsad");
  CHECK_EQ(k.size(), static_cast<size_t>(4));
  CHECK(k[0] == Key::Up && k[1] == Key::Down && k[2] == Key::Left && k[3] == Key::Right);
  std::vector<Key> u = parse("WSAD");
  CHECK_EQ(u.size(), static_cast<size_t>(4));
  CHECK(u[0] == Key::Up && u[1] == Key::Down && u[2] == Key::Left && u[3] == Key::Right);
}

TEST(keys_arrows) {
  std::vector<Key> k = parse("\x1b[A\x1b[B\x1b[D\x1b[C");
  CHECK_EQ(k.size(), static_cast<size_t>(4));
  CHECK(k[0] == Key::Up && k[1] == Key::Down && k[2] == Key::Left && k[3] == Key::Right);
}

TEST(keys_ok_back) {
  std::vector<Key> k = parse("\n \x7f");
  CHECK_EQ(k.size(), static_cast<size_t>(3));
  CHECK(k[0] == Key::Ok && k[1] == Key::Ok && k[2] == Key::Back);
  std::vector<Key> m = parse("\r\x08" "bB");
  CHECK_EQ(m.size(), static_cast<size_t>(4));
  CHECK(m[0] == Key::Ok && m[1] == Key::Back && m[2] == Key::Back && m[3] == Key::Back);
}

TEST(keys_ignores_unknown) {
  CHECK(parse("xyz?").empty());
  CHECK(parse("\x1b").empty());          // lone ESC
  CHECK(parse("\x1b[Z").empty());        // unknown escape sequence is swallowed whole
  CHECK_EQ(parse("\x1b[Zw").size(), static_cast<size_t>(1));
}
