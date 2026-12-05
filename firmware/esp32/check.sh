#!/usr/bin/env bash
# Syntax check of the ESP32 layer against minimal stub headers (host g++, no hardware libraries).
# Catches syntax and type errors in our code; it cannot catch API differences of the real
# Arduino/ESP-IDF/U8g2 versions. The build/ copy of the example secrets always wins over a real secrets.h.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p build
cp include/secrets.h.example build/secrets.h
g++ -std=gnu++11 -fsyntax-only -Wall -Wextra -Istubs -I../core -Ibuild -Iinclude src/main.cpp ../core/*.cpp
echo "ESP32 syntax check OK"
