# Generates site/img/wiring.svg. Run after changing pins.h: python3 scripts/gen-wiring.py
# (site/test/links.test.mjs fails while the diagram and pins.h disagree).
BG, BOARD, LINE, TEXT, MUTED = '#161a1d', '#232a30', '#3b454c', '#eceff1', '#a9b2b8'
SIG, PWR, GND, OLEDC = '#4cd07d', '#ff9f43', '#8a949b', '#3a8dff'
o = []
def t(x, y, s, size=13, fill=TEXT, anchor='start', weight=400):
    o.append(f'<text x="{x}" y="{y}" font-size="{size}" fill="{fill}" text-anchor="{anchor}" font-weight="{weight}">{s}</text>')
def line(pts, col, w=2.5):
    o.append(f'<polyline points="{" ".join(f"{a},{b}" for a, b in pts)}" fill="none" stroke="{col}" stroke-width="{w}" stroke-linejoin="round" stroke-linecap="round"/>')
def dot(x, y, col):
    o.append(f'<circle cx="{x}" cy="{y}" r="4" fill="{col}"/>')
def button(x, y, label, col):
    # tactile switch symbol between x and x+36
    o.append(f'<circle cx="{x}" cy="{y}" r="3.5" fill="none" stroke="{col}" stroke-width="2"/>')
    o.append(f'<circle cx="{x+36}" cy="{y}" r="3.5" fill="none" stroke="{col}" stroke-width="2"/>')
    o.append(f'<line x1="{x-2}" y1="{y-9}" x2="{x+38}" y2="{y-9}" stroke="{col}" stroke-width="2"/>')
    o.append(f'<line x1="{x+18}" y1="{y-9}" x2="{x+18}" y2="{y-15}" stroke="{col}" stroke-width="2"/>')
def tag(x, y, s, col):
    w = 9 * len(s) + 12
    o.append(f'<rect x="{x}" y="{y-11}" width="{w}" height="20" rx="4" fill="none" stroke="{col}" stroke-width="1.5"/>')
    t(x + w / 2, y + 4, s, 12, col, 'middle')
    return w

W, H = 800, 430
o.append(f'<rect width="{W}" height="{H}" rx="14" fill="{BG}"/>')

# ESP32-C3 SuperMini, USB on top. Common pinout; check your board.
bx, by, bw, bh = 320, 74, 150, 316
o.append(f'<rect x="{bx}" y="{by}" width="{bw}" height="{bh}" rx="10" fill="{BOARD}" stroke="{LINE}" stroke-width="2"/>')
o.append(f'<rect x="{bx+50}" y="{by-14}" width="50" height="22" rx="5" fill="{LINE}"/>')
t(bx + bw / 2, by - 22, 'USB-C', 11, MUTED, 'middle')
t(bx + bw / 2, by + bh - 16, 'ESP32-C3', 13, TEXT, 'middle', 600)
t(bx + bw / 2, by + bh - 1 + 0, 'SuperMini', 11, MUTED, 'middle')
left = ['5V', 'GND', '3V3', 'GPIO4', 'GPIO3', 'GPIO2', 'GPIO1', 'GPIO0']
right = ['GPIO5', 'GPIO6', 'GPIO7', 'GPIO8', 'GPIO9', 'GPIO10', 'GPIO20', 'GPIO21']
ys = [110 + i * 30 for i in range(8)]
for name, y in zip(left, ys):
    dot(bx, y, MUTED); t(bx + 12, y + 4, name, 12)
for name, y in zip(right, ys):
    dot(bx + bw, y, MUTED); t(bx + bw - 12, y + 4, name, 12, anchor='end')

# Power: LiPo -> TP4056 (B+/B-) -> OUT+/OUT- -> 5V/GND
tx, ty = 150, 78
o.append(f'<rect x="{tx}" y="{ty}" width="110" height="84" rx="8" fill="{BOARD}" stroke="{LINE}" stroke-width="2"/>')
t(tx + 55, ty - 8, 'TP4056 (USB-C)', 12, MUTED, 'middle')
t(tx + 10, 114, 'B+', 12); t(tx + 10, 144, 'B−', 12)
t(tx + 100, 114, 'OUT+', 12, anchor='end'); t(tx + 100, 144, 'OUT−', 12, anchor='end')
line([(tx + 110, 110), (bx, 110)], PWR); line([(tx + 110, 140), (bx, 140)], GND)
# battery symbol
o.append(f'<rect x="28" y="88" width="66" height="70" rx="8" fill="none" stroke="{PWR}" stroke-width="2"/>')
t(61, 118, 'LiPo', 13, TEXT, 'middle', 600); t(61, 136, '3,7 V', 12, MUTED, 'middle')
t(104, 104, '+', 14, PWR, 'middle', 700); t(104, 154, '−', 14, GND, 'middle', 700)
line([(94, 110), (tx, 110)], PWR); line([(94, 140), (tx, 140)], GND)

# Left buttons to a GND rail
rail = 150
line([(rail, 196), (rail, 338)], GND)
t(rail, 360, 'GND', 12, GND, 'middle')
for name, label in [('GPIO4', 'Rechts'), ('GPIO3', 'Links'), ('GPIO1', 'Runter'), ('GPIO0', 'Hoch')]:
    y = ys[left.index(name)]
    line([(bx, y), (250, y)], SIG); button(214, y, label, SIG); line([(214, y), (rail, y)], GND)
    t(182, y - 6, label, 12, MUTED, 'middle')
    dot(rail, y, GND)
# GPIO2 strapping pin stays free
t(bx - 10, ys[5] + 4, 'frei', 11, MUTED, 'end')
# 3V3 -> OLED VCC (net label)
line([(bx, ys[2]), (bx - 22, ys[2])], PWR)
tag(bx - 22 - 90, ys[2], 'OLED VCC', PWR)

# OLED on the right: SDA/SCL wired, VCC/GND as net labels
ox, oy = 600, 52
o.append(f'<rect x="{ox}" y="{oy}" width="184" height="102" rx="8" fill="{BOARD}" stroke="{LINE}" stroke-width="2"/>')
o.append(f'<rect x="{ox+50}" y="{oy+12}" width="104" height="52" rx="2" fill="#05080a"/>')
o.append(f'<rect x="{ox+54}" y="{oy+16}" width="96" height="12" rx="2" fill="{"#f2c94c"}" opacity="0.85"/>')
o.append(f'<rect x="{ox+54}" y="{oy+30}" width="96" height="30" rx="2" fill="{OLEDC}" opacity="0.55"/>')
t(ox + 102, oy + 78, 'OLED 0,96" I2C', 12, MUTED, 'middle')
for lbl, y in [('SDA', ys[0]), ('SCL', ys[1])]:
    dot(ox, y, MUTED); t(ox + 8, y + 4, lbl, 11)
line([(bx + bw, ys[0]), (ox, ys[0])], SIG); line([(bx + bw, ys[1]), (ox, ys[1])], SIG)
t(ox + 102, oy + 94, 'VCC: 3V3, GND: GND', 11, MUTED, 'middle')

# Right buttons: GPIO7 OK, GPIO10 Zurück
rrail = 720
line([(rrail, ys[2]), (rrail, ys[5] + 22)], GND)
t(rrail, ys[5] + 40, 'GND', 12, GND, 'middle')
for name, label in [('GPIO7', 'OK'), ('GPIO10', 'Zurück')]:
    y = ys[right.index(name)]
    line([(bx + bw, y), (540, y)], SIG); button(540, y, '', SIG); line([(576, y), (rrail, y)], GND)
    dot(rrail, y, GND); t(648, y - 6, label, 12, MUTED, 'middle')
for name in ['GPIO8', 'GPIO9']:
    t(bx + bw + 10, ys[right.index(name)] + 4, 'frei', 11, MUTED)

# legend
lx, ly = 28, 412
for col, s in [(SIG, 'Signal'), (PWR, 'Plus'), (GND, 'Masse (GND)')]:
    line([(lx, ly - 4), (lx + 22, ly - 4)], col); t(lx + 30, ly, s, 12, MUTED); lx += 30 + 9 * len(s) + 26

svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" '
       f'font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" role="img">'
       '<title>Schaltplan MiniClaude</title>' + ''.join(o) + '</svg>\n')
open(__import__('os').path.join(__import__('os').path.dirname(__file__), '..', 'site', 'img', 'wiring.svg'), 'w').write(svg)
print(len(svg))
