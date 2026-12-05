# Projekt-Website (Design)

Stand: 2026-12-05 · Status: Entwurf, wartet auf Freigabe · Ergänzung zu `2026-12-05-miniclaude-design.md` und `2026-12-05-firmware-design.md`

## Absicht und Warum
Der Nutzer will eine Website zum MiniClaude-Projekt auf GitHub Pages: **für sich allein**, aber **überall aufrufbar**, ohne sich mit Dateien herumzuschlagen. Zwei Reiter: eine **Anleitung** zum Nachschlagen beim Bauen und ein **3D-Modell** des fertigen Geräts im Pixel-/Voxel-Stil, das man **bedienen** kann (Weg B, vom Nutzer gewählt: "es soll gut ausgearbeitet sein"). Daraus folgt: Die Seite wird vor allem am **Handy** neben dem Lötkolben benutzt.

## Ziele
- Ein Link, der auf Handy und Mac funktioniert, ohne Anmeldung, ohne lokale Dateien.
- **Reiter "Anleitung":** knapp, praktisch, zum Abarbeiten beim Bauen.
- **Reiter "3D-Gerät":** voxelartiges Modell des fertigen Geräts, mit Finger/Maus drehbar; die 6 Tasten am Modell (und Pfeiltasten/WASD) bedienen das Gerät, das Display zeigt die echte Firmware-Oberfläche.
- Automatisch veröffentlicht bei jedem Push.

## Nicht-Ziele
Echte Fragen an das Relay von der Website aus, Mehrsprachigkeit, Benutzerkonten, Kommentarfunktion, Tracking/Analytics, Bearbeiten der Anleitung im Browser.

## Anti-Ziele
- **Geheimnisse oder persönliche Daten auf der Seite** (Token, Chat-ID, Relay-URL des Nutzers, Name, Adresse, Bestellung/Preise). Das Repo und die Seite sind öffentlich.
- Ein 3D-Gerät, das sich anders verhält als die Firmware (also eine nachgebaute JS-Kopie der Menülogik).
- Abhängigkeit von fremden CDNs zur Laufzeit (Seite soll auch ohne die laufen).

## Festlegungen (vom Nutzer)
- Hosting: GitHub Pages, öffentlich.
- Zwei Reiter: Anleitung und 3D-Modell.
- 3D-Modell bedienbar (Weg B), gut ausgearbeitet.

## Ansätze (abgewogen)
| Ansatz | Ergebnis |
|---|---|
| A: drehbares Modell, Display zeigt die 10 Screenshots nacheinander | wenig Aufwand, aber Tasten ohne echte Wirkung |
| **B: drehbares Modell, Firmware-Kern als WebAssembly im Browser** | **gewählt**: exakt dieselbe Logik wie auf dem ESP32, Bedienung vorab übbar |
| B': Menülogik in JavaScript nachbauen | verworfen: zweite Kopie, die mit der Firmware auseinanderläuft |

## Aufbau (vom Bauenden entschieden, Nutzer hat das "Wie" überlassen)

```
site/
  index.html          eine Seite, zwei Reiter (#anleitung, #geraet), Hash-Routing
  css/style.css       mobil zuerst, hell/dunkel nach Systemeinstellung
  js/app.js           Reiter, Kopier-Knöpfe, Inhaltsverzeichnis
  js/device3d.js      Voxel-Modell (three.js), Tasten-Treffer, Display-Textur
  js/firmware.js      lädt das WebAssembly-Modul, Schnittstelle zum Kern
  vendor/three/...    three.js, fest eingecheckte Version (kein CDN)
  img/                Screenshots aus firmware/docs/screens (beim Bauen kopiert)
  manifest.webmanifest, sw.js   installierbar, offline nutzbar
firmware/web/
  wasm_api.cpp        C-Schnittstelle um mc::Ui + OledSim + simulierte Welt
  Makefile            emcc-Build nach site/wasm/
.github/workflows/pages.yml   Tests, WASM bauen, Seite veröffentlichen
```

### Firmware im Browser
- Der Kern (`firmware/core`) plus `OledSim` und die simulierte Welt aus `firmware/sim/world.h` werden mit **Emscripten** (Ubuntu-Paket `emscripten`) nach WebAssembly übersetzt. Ausweichweg, falls Emscripten scheitert: clang 18 + `wasi-libc` + `libc++-18-dev-wasm32` mit kleinem JS-Shim.
- C-Schnittstelle: `mc_init()`, `mc_key(int key)` (Reihenfolge wie `enum class Key`), `mc_pixels()` → Zeiger auf 128×64 Bytes (0/1), `mc_frame()` → Zähler, damit JS nur bei Änderung neu zeichnet. Kein embind nötig.
- Relay und WLAN sind **simuliert** (wie `make play`): Antworten "Simulierte Antwort auf: …", das Wort `netz` erzeugt einen Netzfehler, WLANs `HeimWLAN`, `Hotspot-Handy` (Passwort `hotspot123`), `Cafe-Gast`. Die Seite sagt das deutlich. Echte Relay-Aufrufe gibt es nicht: der Token wäre im Browser öffentlich.
- Knopf "Neu starten" setzt das Gerät zurück.

### 3D-Modell
- **three.js**, fest eingecheckt (mit Lizenzdatei), als ES-Modul über eine Import-Map; OrbitControls zum Drehen/Zoomen, auf dem Handy per Finger.
- Gerät aus Voxeln (InstancedMesh, eine Box pro Voxel) nach den echten Maßen: Gehäuse ca. 60 × 40 × 15 mm (Voxel ≈ 1 mm), 0,96"-OLED oben (aktive Fläche ≈ 22 × 11 mm), 6 Tasten darunter im Steuerkreuz-Layout (Hoch/Runter/Links/Rechts um OK, Zurück daneben), USB-C-Buchse an der Schmalseite. Pixel-Look: flache Farben, harte Kanten, leichte Schatten.
- Das Display ist eine Fläche mit **CanvasTexture** aus `mc_pixels()`: 128×64, Nachbarpixel ohne Glättung (NearestFilter), OLED-Blau/Weiß auf Schwarz.
- Tasten: Antippen/Klicken per Raycast, sichtbarer Druck (Taste fährt 1 Voxel ein), Wiederholung bei Halten für Hoch/Runter wie am Gerät (500 ms, dann alle 120 ms). Zusätzlich Tastatur (Pfeile/WASD, Enter/Leertaste = OK, Backspace/b = Zurück) und eine **2D-Tastenleiste** unter dem Modell für sichere Bedienung am Handy.
- Kamera-Knöpfe: "Vorne", "Schräg", "Explosionsansicht" (Gehäuseteile, Platine, Akku, OLED auseinandergezogen, zeigt den Innenaufbau). Die Innenteile sind bewusst schematisch.

### Anleitung (Inhalt)
Deutsch, knapp, mit Kopier-Knöpfen an jedem Befehl. Kapitel:
1. Überblick (was das Gerät kann, Telegram-Weg vs. Tippen am Gerät, Bild des Systems)
2. Teileliste (Bauteiltypen, keine Shops/Preise)
3. Relay einrichten (Kurzfassung der Relay-README mit allen Befehlen; Hinweis auf Free-Tier-Datenschutz)
4. Telegram verbinden und Fotos
5. Verdrahtung (Pintabelle + SVG-Schaltbild: OLED, 6 Taster gegen GND, Akku → TP4056 → 5V-Pin)
6. Akku und Sicherheit (Polung messen, nie an 3V3, ein Kabel nach dem anderen, Lötkolben nicht auf die Matte, lüften)
7. Firmware: Simulator, `secrets.h`, Flashen, Monitor
8. Bedienung (Tastentabelle, Marker, Screenshots)
9. Unterwegs mit dem Hotspot
10. Fehlersuche (Meldungen → Ursache)
11. Ehrlicher Stand (was ungetestet ist)
- **Quelle der Wahrheit bleiben die READMEs** im Repo; die Seite ist die Bastel-Kurzfassung und verlinkt auf sie. Risiko: Auseinanderlaufen; gemildert, indem Pins und Befehle aus den Dateien zitiert und im Plan gegen sie geprüft werden.

### Überall aufrufbar
- GitHub Pages über **GitHub Actions** vom Standard-Branch `claude/eloquent-ramanujan-ot1wmk` (einziger Branch).
- Workflow: Firmware-Tests (`make -C firmware/sim test`), Relay-Tests, WASM bauen, Screenshots kopieren, Seite hochladen und veröffentlichen. Scheitern Tests, wird nicht veröffentlicht.
- **Installierbar und offline** (Web-App-Manifest + Service Worker): auf dem Handy "Zum Home-Bildschirm", danach auch ohne Netz in der Werkstatt lesbar. *(Entscheidung des Bauenden, passt zu "überall aufrufbar".)*
- **Einmaliger Schritt für den Nutzer:** *Settings → Pages → Source: GitHub Actions* (kann von hier nicht gesetzt werden). Adresse danach: `https://tjstea.github.io/miniclaude/`.

### Gestaltung
- Mit dem `frontend-design`-Skill: eigenständiger Look passend zum Gerät (dunkel, OLED-Blau als Akzent, Pixel-Schrift nur für Überschriften/Display-Anmutungen, gut lesbare Systemschrift für Text).
- Mobil zuerst: große Tippflächen, einspaltig, ausklappbares Inhaltsverzeichnis; ab Tablet zweispaltig.
- Barrierefreiheit: echte Reiter-Semantik (`role=tablist`), Tastaturbedienung, ausreichender Kontrast, Alternativtexte; 3D-Teil mit Textbeschreibung und 2D-Tastenleiste.
- Kein Tracking, keine externen Schriften/Skripte.

## Prüfung
- Firmware- und Relay-Tests wie bisher; zusätzlich ein Node-Test, der das WASM-Modul lädt, Tasten schickt und Pixel/Zeilen prüft (z. B. Menü → Schnellfragen).
- Seite lokal mit Playwright/Chromium öffnen: beide Reiter, Handy-Viewport (z. B. iPhone) und Desktop, Screenshots ansehen; im 3D-Reiter Tasten drücken und prüfen, dass sich das Display ändert; keine Konsolenfehler; offline nach erstem Laden.
- Link-Check der Anleitung (interne Anker, Links ins Repo).

## Dem Bauenden überlassen
Genaue Farben und Typografie, Voxel-Details und Proportionen, Texte der Anleitung im Einzelnen, Aufteilung von JS-Modulen, Kamera-Animationen.

## Offene Risiken
- Emscripten-Version aus Ubuntu (3.1.x) ist alt; Ausweichweg siehe oben.
- three.js-Größe (~700 KB) auf dem Handy: einmal geladen, danach aus dem Offline-Cache.
- Das 3D-Gerät zeigt einen **geplanten** Aufbau, nicht das real gebaute Gerät; Maße und Tastenlage können später abweichen.
