#!/usr/bin/env python3
"""Generates the pixel logo (inline SVG in site/index.html) and the app icons.

The logo uses the device's own 5x7 font (firmware/sim/font5x7.h) so the site and the OLED
share one look; only the M gets a wider 5-pixel form, the font's 4-pixel M reads as H at logo size.
Run from the repo root: python3 scripts/gen-pixel-assets.py
"""
import re
import struct
import zlib

FONT_H = "firmware/sim/font5x7.h"
INDEX = "site/index.html"

M_WIDE = [0x88, 0xD8, 0xA8, 0x88, 0x88, 0x88, 0x00]


def load_font():
    src = open(FONT_H).read()
    rows = re.findall(r"\{((?:0x[0-9A-F]{2},? ?){7})\},\s+// (.)", src)
    return {c: [int(x, 16) for x in r.replace(" ", "").split(",") if x] for r, c in rows}


def logo_svg(text):
    font = load_font()
    rects = []
    for i, ch in enumerate(text):
        glyph = M_WIDE if ch == "M" else font[ch]
        for y, bits in enumerate(glyph):
            for x in range(5):
                if bits & (0x80 >> x):
                    rects.append(f'<rect x="{i * 6 + x}" y="{y}" width="1" height="1"/>')
    w = len(text) * 6 - 1
    return (f'<svg class="logo-mark" viewBox="0 0 {w} 7" width="{w * 3}" height="21" role="img" '
            f'aria-label="MiniClaude" shape-rendering="crispEdges">{"".join(rects)}</svg>')


# 16x16 pixel icon: device body, two-colour OLED, copper D-pad.
ICON = [
    "................",
    ".gggggggggggggg.",
    ".gYYYYYYYYYYYYg.",
    ".gBBBBBBBBBBBBg.",
    ".gBBBBBBBBBBBBg.",
    ".gBBBBBBBBBBBBg.",
    ".gBBBBBBBBBBBBg.",
    ".gggggggggggggg.",
    ".ggggOggggggggg.",
    ".gggOGOggggOggg.",
    ".ggggOggggggggg.",
    ".gggggggggggggg.",
    ".gggggggggggggg.",
    ".gggggggggggggg.",
    ".gggggggggggggg.",
    "................",
]
COLORS = {
    ".": (0x16, 0x1A, 0x1D), "g": (0x2B, 0x33, 0x39), "Y": (0xF2, 0xC9, 0x4C),
    "B": (0x3A, 0x8D, 0xFF), "O": (0xFF, 0x9F, 0x43), "G": (0x4C, 0xD0, 0x7D),
}


def png(path, size):
    scale = size // 16
    raw = bytearray()
    for y in range(size):
        raw.append(0)
        row = ICON[y // scale]
        for x in range(size):
            raw.extend(COLORS[row[x // scale]])
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    data = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0))
    data += chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b"")
    open(path, "wb").write(data)


def svg_icon(path):
    rects = []
    for y, row in enumerate(ICON):
        for x, c in enumerate(row):
            r, g, b = COLORS[c]
            rects.append(f'<rect x="{x}" y="{y}" width="1" height="1" fill="#{r:02x}{g:02x}{b:02x}"/>')
    open(path, "w").write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" '
                          f'shape-rendering="crispEdges">{"".join(rects)}</svg>\n')


def main():
    html = open(INDEX).read()
    new = re.sub(r"<!-- logo:start -->.*?<!-- logo:end -->",
                 "<!-- logo:start -->" + logo_svg("MINICLAUDE") + "<!-- logo:end -->", html, flags=re.S)
    open(INDEX, "w").write(new)
    svg_icon("site/img/icon.svg")
    png("site/img/icon-192.png", 192)
    png("site/img/icon-512.png", 512)


if __name__ == "__main__":
    main()
