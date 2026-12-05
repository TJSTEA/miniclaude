// Tiny JSON helpers for the relay's flat objects. No Arduino dependencies.
#pragma once
#include <string>

namespace mc {

// Escapes s for use inside a JSON string (no surrounding quotes).
std::string jsonEscape(const std::string& s);

// Reads a string value from the flat top-level object `json`. The object is
// parsed token by token, so keys inside string values never match. Escapes are
// resolved; \u escapes >= 0x80 become '?'. False if the key is missing, its
// value is not a string, or the JSON is invalid.
bool jsonGetString(const std::string& json, const std::string& key, std::string& out);

}  // namespace mc
