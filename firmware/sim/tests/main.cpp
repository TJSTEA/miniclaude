#include "test.h"

int main() {
  int failedTests = 0;
  for (size_t i = 0; i < mctest::registry().size(); i++) {
    const mctest::Case& c = mctest::registry()[i];
    int before = mctest::failures();
    c.fn();
    if (mctest::failures() != before) {
      failedTests++;
      std::cerr << "FAIL: " << c.name << "\n";
    }
  }
  std::cout << mctest::registry().size() << " tests, " << failedTests << " failed\n";
  return failedTests == 0 ? 0 : 1;
}
