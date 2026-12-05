// Pin assignment (proposal): check against the real board before soldering.
// Strapping pins GPIO2, GPIO8, GPIO9 stay free; GPIO18/19 are USB.
#pragma once

constexpr int PIN_SDA = 5;  // OLED I2C data
constexpr int PIN_SCL = 6;  // OLED I2C clock

// Order = enum class mc::Key: Up, Down, Left, Right, Ok, Back. Each key connects the pin to GND.
constexpr int PIN_KEYS[6] = {0, 1, 3, 4, 7, 10};
