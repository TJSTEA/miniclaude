#include <fstream>
#include <iterator>

#include "oled.h"
#include "png.h"
#include "test.h"

using namespace mc;

static bool px(const std::vector<unsigned char>& p, int x, int y) { return p[y * 128 + x] != 0; }

TEST(png_checksums) {
  const std::string a = "123456789";
  CHECK_EQ(crc32(reinterpret_cast<const unsigned char*>(a.data()), a.size()), 0xCBF43926u);
  const std::string b = "Wikipedia";
  CHECK_EQ(adler32(reinterpret_cast<const unsigned char*>(b.data()), b.size()), 0x11E60398u);
}

TEST(png_file_header) {
  OledSim d;
  d.print(0, 0, "Hallo");
  CHECK(d.savePng("build/test_header.png", 4));
  std::ifstream f("build/test_header.png", std::ios::binary);
  std::string s((std::istreambuf_iterator<char>(f)), std::istreambuf_iterator<char>());
  CHECK(s.size() > 33u);
  CHECK_EQ(s.substr(0, 8), std::string("\x89PNG\r\n\x1a\n", 8));
  CHECK_EQ(s.substr(12, 4), std::string("IHDR"));
  const unsigned char* u = reinterpret_cast<const unsigned char*>(s.data());
  CHECK_EQ(static_cast<int>((u[16] << 24) | (u[17] << 16) | (u[18] << 8) | u[19]), 512);
  CHECK_EQ(static_cast<int>((u[20] << 24) | (u[21] << 16) | (u[22] << 8) | u[23]), 256);
  CHECK_EQ(static_cast<int>(u[24]), 8);
  CHECK_EQ(static_cast<int>(u[25]), 2);
}

TEST(print_clips_and_replaces) {
  OledSim d;
  d.print(0, 0, std::string(30, 'x'));
  CHECK_EQ(d.rowText(0).size(), 21u);
  d.print(15, 1, "0123456789");
  CHECK_EQ(d.rowText(1), std::string("               012345"));
  d.print(0, 2, "\xC3\xA4");
  CHECK_EQ(d.rowText(2), std::string("?"));
  d.print(0, 9, "ignored");
  d.print(0, -1, "ignored");
  CHECK_EQ(d.rowText(7), std::string(""));
}

TEST(clear_empties) {
  OledSim d;
  d.print(0, 0, "abc", true);
  d.clear();
  for (int r = 0; r < ROWS; r++) CHECK_EQ(d.rowText(r), std::string(""));
  CHECK(!d.inverted(0, 0));
}

TEST(frames_snapshot_on_flush) {
  OledSim d;
  d.print(0, 0, "eins");
  d.flush();
  d.clear();
  d.print(0, 1, "zwei");
  d.flush();
  CHECK_EQ(d.frames().size(), 2u);
  CHECK_EQ(d.frames()[0], std::string("eins\n\n\n\n\n\n\n"));
  CHECK_EQ(d.frames()[1], std::string("\nzwei\n\n\n\n\n\n"));
}

TEST(glyph_pixels_A) {
  OledSim d;
  d.print(0, 0, "A");
  std::vector<unsigned char> p = d.pixels();
  CHECK_EQ(p.size(), 128u * 64u);
  CHECK(px(p, 2, 0) && px(p, 3, 0));
  CHECK(!px(p, 1, 0) && !px(p, 4, 0));
  CHECK(px(p, 1, 3) && px(p, 2, 3) && px(p, 3, 3) && px(p, 4, 3));
  CHECK(!px(p, 5, 3));
}

TEST(inverted_cell) {
  OledSim d;
  d.print(0, 0, " ", true);
  std::vector<unsigned char> p = d.pixels();
  CHECK(px(p, 1, 0) && px(p, 6, 7));
  CHECK(!px(p, 0, 0) && !px(p, 7, 0));
  CHECK(d.inverted(0, 0));
}

TEST(oled_clear_frames) {
  OledSim d;
  d.print(0, 0, "eins");
  d.flush();
  d.flush();
  CHECK_EQ(d.frames().size(), static_cast<size_t>(2));
  d.clearFrames();
  CHECK(d.frames().empty());
  CHECK_EQ(d.rowText(0), std::string("eins"));  // the grid is untouched
}
