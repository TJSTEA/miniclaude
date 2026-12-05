#include "json.h"
#include "test.h"

using mc::jsonEscape;
using mc::jsonGetString;

TEST(json_escape_basic) {
  CHECK_EQ(jsonEscape("a\"b\\c\nd\te"), std::string("a\\\"b\\\\c\\nd\\te"));
  CHECK_EQ(jsonEscape(std::string(1, '\x01')), std::string("\\u0001"));
}

TEST(json_get_simple) {
  std::string out;
  CHECK(jsonGetString("{\"text\":\"Lima.\"}", "text", out));
  CHECK_EQ(out, std::string("Lima."));
}

TEST(json_get_unescapes) {
  std::string out;
  CHECK(jsonGetString("{\"text\":\"\\\" \\\\ \\/ \\n \\u0041\"}", "text", out));
  CHECK_EQ(out, std::string("\" \\ / \n A"));
  CHECK(jsonGetString("{\"text\":\"\\u00e4\"}", "text", out));
  CHECK_EQ(out, std::string("?"));
}

TEST(json_get_ignores_key_inside_value) {
  const std::string body = "{\"text\":\"x\\\",\\\"id\\\":\\\"boese\",\"id\":\"7\"}";
  std::string id, text;
  CHECK(jsonGetString(body, "id", id));
  CHECK_EQ(id, std::string("7"));
  CHECK(jsonGetString(body, "text", text));
  CHECK_EQ(text, std::string("x\",\"id\":\"boese"));
}

TEST(json_get_rejects) {
  std::string out;
  CHECK(!jsonGetString("{\"id\":5}", "id", out));
  CHECK(!jsonGetString("{\"id\":\"5\"}", "text", out));
  CHECK(!jsonGetString("{\"text\":\"abc", "text", out));
  CHECK(!jsonGetString("", "text", out));
  CHECK(!jsonGetString("kaputt", "text", out));
}

TEST(json_get_tolerates_whitespace) {
  std::string out;
  CHECK(jsonGetString("{ \"text\" : \"a\" }", "text", out));
  CHECK_EQ(out, std::string("a"));
}
