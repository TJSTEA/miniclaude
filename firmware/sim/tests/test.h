// Minimal test harness (no third-party dependency).
#pragma once
#include <iostream>
#include <sstream>
#include <string>
#include <vector>

namespace mctest {

struct Case {
  const char* name;
  void (*fn)();
};

inline std::vector<Case>& registry() {
  static std::vector<Case> r;
  return r;
}

inline int& failures() {
  static int f = 0;
  return f;
}

struct Registrar {
  Registrar(const char* name, void (*fn)()) {
    Case c;
    c.name = name;
    c.fn = fn;
    registry().push_back(c);
  }
};

template <class T>
std::string show(const T& v) {
  std::ostringstream o;
  o << v;
  return o.str();
}
inline std::string show(const std::string& s) { return "\"" + s + "\""; }
inline std::string show(const std::vector<std::string>& v) {
  std::string out = "{";
  for (size_t i = 0; i < v.size(); i++) {
    if (i) out += ", ";
    out += "\"" + v[i] + "\"";
  }
  return out + "}";
}

}  // namespace mctest

#define TEST(name)                                          \
  static void name();                                       \
  static mctest::Registrar mctest_reg_##name(#name, name); \
  static void name()

#define CHECK(cond)                                                                      \
  do {                                                                                   \
    if (!(cond)) {                                                                       \
      ++mctest::failures();                                                              \
      std::cerr << __FILE__ << ":" << __LINE__ << ": CHECK failed: " << #cond << "\n";   \
    }                                                                                    \
  } while (0)

#define CHECK_EQ(a, b)                                                                   \
  do {                                                                                   \
    auto&& mctest_a = (a);                                                               \
    auto&& mctest_b = (b);                                                               \
    if (!(mctest_a == mctest_b)) {                                                       \
      ++mctest::failures();                                                              \
      std::cerr << __FILE__ << ":" << __LINE__ << ": CHECK_EQ failed: " << #a << " == "  \
                << #b << "\n  left:  " << mctest::show(mctest_a)                         \
                << "\n  right: " << mctest::show(mctest_b) << "\n";                      \
    }                                                                                    \
  } while (0)
