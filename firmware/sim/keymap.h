// Maps terminal bytes to the six device keys (host simulator only).
#pragma once
#include <string>
#include <vector>

#include "keys.h"

// w/s/a/d or arrow keys: Up/Down/Left/Right; Enter or space: Ok; Backspace or b: Back.
// Everything else (including incomplete or unknown escape sequences) is ignored.
void parseKeys(const std::string& bytes, std::vector<mc::Key>& out);
