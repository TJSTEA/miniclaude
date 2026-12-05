#include "json.h"

namespace mc {

std::string jsonEscape(const std::string& s) {
  static const char* hex = "0123456789abcdef";
  std::string out;
  for (size_t i = 0; i < s.size(); i++) {
    unsigned char c = static_cast<unsigned char>(s[i]);
    switch (c) {
      case '"': out += "\\\""; break;
      case '\\': out += "\\\\"; break;
      case '\n': out += "\\n"; break;
      case '\r': out += "\\r"; break;
      case '\t': out += "\\t"; break;
      default:
        if (c < 0x20) {
          out += "\\u00";
          out += hex[c >> 4];
          out += hex[c & 0xf];
        } else {
          out += static_cast<char>(c);
        }
    }
  }
  return out;
}

namespace {

struct Parser {
  const std::string& s;
  size_t i;
  explicit Parser(const std::string& str) : s(str), i(0) {}

  void skipWs() {
    while (i < s.size() && (s[i] == ' ' || s[i] == '\t' || s[i] == '\n' || s[i] == '\r')) i++;
  }

  static int hexVal(char c) {
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'a' && c <= 'f') return c - 'a' + 10;
    if (c >= 'A' && c <= 'F') return c - 'A' + 10;
    return -1;
  }

  // Expects s[i] == '"'. On success i is behind the closing quote.
  bool parseString(std::string& out) {
    if (i >= s.size() || s[i] != '"') return false;
    i++;
    out.clear();
    while (i < s.size()) {
      char c = s[i++];
      if (c == '"') return true;
      if (c != '\\') {
        out += c;
        continue;
      }
      if (i >= s.size()) return false;
      char e = s[i++];
      switch (e) {
        case '"': out += '"'; break;
        case '\\': out += '\\'; break;
        case '/': out += '/'; break;
        case 'b': out += '\b'; break;
        case 'f': out += '\f'; break;
        case 'n': out += '\n'; break;
        case 'r': out += '\r'; break;
        case 't': out += '\t'; break;
        case 'u': {
          if (i + 4 > s.size()) return false;
          int code = 0;
          for (int k = 0; k < 4; k++) {
            int h = hexVal(s[i + k]);
            if (h < 0) return false;
            code = code * 16 + h;
          }
          i += 4;
          out += code < 0x80 ? static_cast<char>(code) : '?';
          break;
        }
        default: return false;
      }
    }
    return false;  // unterminated
  }

  // Skips a non-string value (number, literal, nested object/array).
  bool skipValue() {
    int depth = 0;
    while (i < s.size()) {
      char c = s[i];
      if (c == '"') {
        std::string ignored;
        if (!parseString(ignored)) return false;
        continue;
      }
      if (c == '{' || c == '[') depth++;
      if (c == '}' || c == ']') {
        if (depth == 0) return true;
        depth--;
      }
      if (c == ',' && depth == 0) return true;
      i++;
    }
    return false;
  }
};

}  // namespace

bool jsonGetString(const std::string& json, const std::string& key, std::string& out) {
  Parser p(json);
  p.skipWs();
  if (p.i >= json.size() || json[p.i] != '{') return false;
  p.i++;
  for (;;) {
    p.skipWs();
    if (p.i >= json.size() || json[p.i] == '}') return false;
    std::string k;
    if (!p.parseString(k)) return false;
    p.skipWs();
    if (p.i >= json.size() || json[p.i] != ':') return false;
    p.i++;
    p.skipWs();
    if (p.i >= json.size()) return false;
    bool isString = json[p.i] == '"';
    std::string value;
    if (isString) {
      if (!p.parseString(value)) return false;
    } else if (!p.skipValue()) {
      return false;
    }
    if (k == key) {
      if (!isString) return false;
      out = value;
      return true;
    }
    p.skipWs();
    if (p.i < json.size() && json[p.i] == ',') {
      p.i++;
      continue;
    }
    return false;
  }
}

}  // namespace mc
