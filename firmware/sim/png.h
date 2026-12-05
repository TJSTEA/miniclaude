// Minimal PNG writer (RGB, 8 bit, uncompressed deflate blocks).
#pragma once
#include <stdint.h>

#include <string>
#include <vector>

uint32_t crc32(const unsigned char* data, size_t len);
uint32_t adler32(const unsigned char* data, size_t len);
bool writePng(const std::string& path, int w, int h, const std::vector<unsigned char>& rgb);
