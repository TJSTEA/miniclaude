# MiniClaude Firmware

**Anleitung und bedienbares 3D-Modell im Browser:** https://tjstea.github.io/miniclaude/

Firmware für das Taschengerät (ESP32-C3 SuperMini, 0,96"-OLED, 6 Tasten). Das Gerät schickt Fragen an das [Relay](../relay/README.md) (Gemini, kostenlos) und zeigt die Antwort auf 21 × 8 Zeichen an. Antworten, die du dem Telegram-Bot schickst, holst du am Gerät über **Inbox (Handy)** ab.

> **Ehrlicher Stand:** Die gesamte Logik (Menüs, Editor, WLAN-Auswahl, Protokoll) ist getestet und läuft im Simulator am Rechner. Der **ESP32-Teil (`esp32/`) wurde noch nie gebaut und lief noch nie auf echter Hardware.** Er ist nur mit Attrappen-Headern auf Syntaxfehler geprüft. Mehr dazu unter [Ungeprüft und bekannte Risiken](#ungeprüft-und-bekannte-risiken).

## Aufbau

```
firmware/
  core/    reine C++11-Logik ohne Arduino-Abhängigkeit (Bildschirme, Editor, Protokoll, WLAN-Auswahl)
  sim/     Host-Build: Tests, Screenshots, interaktiver Terminal-Simulator
  esp32/   PlatformIO-Projekt: dünne Hardware-Schicht (Display, Tasten, WLAN, HTTPS)
  docs/    Screenshots des Simulators
```

## Simulator am Rechner

Du brauchst nur einen C++-Compiler und `make` (auf dem Mac: `xcode-select --install`). Alle Befehle im Terminal, aus dem Projektordner:

```bash
make -C firmware/sim test
```

Führt alle Tests aus; am Ende muss `0 failed` stehen. Die Relay-Antwortformate kommen aus dem echten Relay-Code (`relay/test/firmware-fixtures.test.ts`), das Protokoll wird also gegen das Original geprüft.

```bash
make -C firmware/sim screenshots
```

Schreibt zehn Bilder des 128×64-Displays nach `firmware/docs/screens/` (Menü, Schnellfragen, Editor, Antwort, Antwort gescrollt, Inbox, Netzfehler, Status, WLAN-Liste, Passwort-Eingabe).

```bash
make -C firmware/sim play
```

Startet das Gerät im Terminal. Tasten: **Pfeiltasten oder WASD** = Hoch/Runter/Links/Rechts, **Enter oder Leertaste** = OK, **Backspace oder b** = Zurück, **q** = Ende. Das Relay und das WLAN sind dabei simuliert:

- Fragen werden mit `Simulierte Antwort auf: <Frage>` beantwortet. Enthält die Frage das Wort `netz`, simuliert das einen Netzfehler.
- WLANs: `HeimWLAN` (gespeichert, fest eingetragen), `Hotspot-Handy` (gesichert, Passwort `hotspot123`), `Cafe-Gast` (offen).

Der Simulator wurde unter Linux mit g++ geprüft. Auf dem Mac mit clang sollte er laufen, wurde aber dort nicht ausprobiert.

Die Schrift im Simulator ist die echte 5×7-Schrift des Geräts (`u8g2_font_5x7_tr`). Sie ist klein und gedrungen, ein `M` sieht z. B. wie ein breites `H` aus. Das ist auf dem Gerät genauso.

## Bedienung am Gerät

| Wo | Hoch / Runter | Links | Rechts | OK | Zurück |
|---|---|---|---|---|---|
| **Menü** | Eintrag wählen | – | – | öffnen | – |
| **Schnellfragen** | wählen (scrollt, Verlauf mit `*`) | – | – | Vorlage in den Editor, oder sofort senden (Witz, Zufallsfakt, Verlauf) | Menü |
| **Editor** | Zeichen wählen (Ring, z. B. a → b … z → Leerzeichen) | Zeichensatz wechseln (abc → ABC → 123 → ?!%) | gewähltes Zeichen übernehmen | senden | letztes Zeichen löschen; bei leerem Text zurück ins Menü |
| **Antwort** | scrollen | – | – | neue Frage | Menü |
| **WLAN-Liste** | wählen (scrollt) | Netz vergessen | – | verbinden | Menü |
| **Meldung / Status** | – | – | – | Menü (nur bei Meldung) | Menü |

Hoch/Runter wiederholen sich, wenn du sie gedrückt hältst. Fragen sind höchstens 300 Zeichen lang, Antworten höchstens 400.

**Die 6-Tasten-Eingabe ist bewusst langsam.** Für längere Fragen ist der Weg übers Handy gedacht: Frage dem Telegram-Bot schicken, am Gerät **Inbox (Handy)** öffnen. Schnellfragen (Übersetzen, Rechnen, Witz …) und der Verlauf der letzten fünf Fragen helfen beim Tippen.

**WLAN-Liste:** Die Marker vor dem Namen bedeuten `*` = gespeichert, `-` = offenes Netz, Leerzeichen = gesichertes, noch unbekanntes Netz. Gespeicherte Netze stehen oben, jeweils nach Signalstärke. Oben rechts steht das aktuelle Netz oder `getrennt`.

- OK auf einem gespeicherten Netz verbindet sofort.
- OK auf einem offenen Netz verbindet ohne Passwort (offene Netze werden nie gespeichert).
- OK auf einem gesicherten unbekannten Netz öffnet den Editor im Passwort-Modus (8 bis 63 Zeichen, Anzeige im Klartext). Erst wenn das Verbinden klappt, wird das Passwort gespeichert (höchstens 5 eigene Netze).
- Links vergisst ein selbst gespeichertes Netz. Netze aus `secrets.h` lassen sich am Gerät nicht löschen.

## Verdrahtung

Pins sind ein **Vorschlag**, bitte vor dem Löten gegen das echte Board prüfen (siehe Risiken). Die Strapping-Pins GPIO2, 8 und 9 bleiben frei.

| Bauteil | Pin am ESP32-C3 |
|---|---|
| OLED VCC | 3V3 |
| OLED GND | GND |
| OLED SDA | GPIO5 |
| OLED SCL | GPIO6 |
| Taste Hoch | GPIO0 |
| Taste Runter | GPIO1 |
| Taste Links | GPIO3 |
| Taste Rechts | GPIO4 |
| Taste OK | GPIO7 |
| Taste Zurück | GPIO10 |

Jede Taste verbindet ihren Pin mit **GND**, einen Widerstand brauchst du nicht (interner Pull-up). Die Pins stehen in `esp32/include/pins.h`.

## Flashen (ungetestet)

1. [PlatformIO](https://platformio.org) installieren (z. B. als VS-Code-Erweiterung oder `brew install platformio`).
2. Geheimnisse anlegen (die Datei ist git-ignoriert, committe sie nie und teile sie nicht):

   ```bash
   cp firmware/esp32/include/secrets.h.example firmware/esp32/include/secrets.h
   ```

   Trage in `secrets.h` deine WLANs (`KNOWN_NETWORKS`), den `DEVICE_TOKEN` (aus dem Relay-Setup) und die `RELAY_BASE_URL` ein. Die URL muss mit `https://` beginnen, sonst sendet das Gerät aus Sicherheitsgründen nichts.
3. Bauen und aufspielen:

   ```bash
   cd firmware/esp32 && pio run -t upload
   ```

4. Ausgaben ansehen:

   ```bash
   pio device monitor
   ```

Beim ersten Flashen muss der SuperMini eventuell in den Bootloader: BOOT-Taste gedrückt halten, USB einstecken, dann loslassen.

Vor dem Aufspielen kannst du die Syntaxprüfung laufen lassen (braucht kein PlatformIO, nur g++):

```bash
bash firmware/esp32/check.sh
```

Sie meldet `ESP32 syntax check OK`. Das prüft nur unseren Code gegen Attrappen, nicht die echten Bibliotheken.

## Unterwegs mit dem Handy-Hotspot

1. **Hotspot am Handy einschalten, bevor du fragst.** Das Gerät versucht vor jeder Anfrage selbst, sich neu zu verbinden, aber der Hotspot muss laufen.
2. **Nur 2,4 GHz:** Der ESP32-C3 kann kein 5 GHz. Beim iPhone unter *Einstellungen → Persönlicher Hotspot* **„Kompatibilität maximieren“** einschalten. Bei Android als Hotspot-Band **2,4 GHz** wählen.
3. **Am besten vorab eintragen:** Schreibe den Hotspot in `secrets.h` (`KNOWN_NETWORKS`). Dann verbindet sich das Gerät beim Start und unterwegs von selbst, ohne dass du etwas tippen musst.
4. **Alternativ am Gerät:** Menü → **WLAN** → Hotspot wählen → Passwort tippen. Das geht, ist aber mühsam. Das Passwort braucht mindestens 8 Zeichen; wähle es **kurz und einfach tippbar** (nur Buchstaben und Ziffern). Es kann nur ASCII eingegeben werden.
5. **Hotspot-Namen ohne Sonderzeichen:** Ein Name wie `Toms iPhone` mit typografischem Apostroph funktioniert zwar (das Gerät nutzt die Originalbytes), wird aber mit `?` angezeigt. Ein schlichter Name ist übersichtlicher.

## Grenzen

- Kein WPA2-Enterprise (Firmen- und Uni-WLAN).
- Keine Captive Portals (Hotel-, Café-, Bahn-WLAN mit Anmeldeseite): Das Gerät kann sich dort nicht anmelden.
- Keine versteckten Netze (Netze ohne sichtbaren Namen werden nicht angezeigt).
- WLAN-Passwörter, die du am Gerät speicherst, liegen **unverschlüsselt im Flash**. Wer das Gerät in die Hand bekommt, kann sie auslesen. Gleiches gilt für `DEVICE_TOKEN` im Programmcode. Bei Verlust des Geräts: Token im Relay neu setzen (siehe Relay-README, Abschnitt Sicherheit) und die WLAN-Passwörter ändern.
- Keine Stromsparfunktion, keine Akku-Anzeige, kein Gesprächsgedächtnis.
- Das Gerät ruft nur auf Tastendruck ab (Frage senden, Inbox öffnen), es fragt nicht dauernd nach.
- HTTPS prüft das Zertifikat mit dem CA-Bundle des ESP32 (kein `setInsecure()`). Dafür stellt sich die Uhr nach dem Verbinden einmal per NTP (`pool.ntp.org`, höchstens 5 Sekunden), sonst scheitert die Zertifikatsprüfung.

## Ungeprüft und bekannte Risiken

Ehrlich gesagt, was hier **nicht** getestet ist:

- **Der ESP32-Teil wurde nie gebaut und lief nie auf Hardware.** `check.sh` fängt Tippfehler und Typfehler, aber keine Abweichungen der echten Bibliotheken von den Attrappen.
- **Pins:** Vor dem Löten gegen das Pinout deines SuperMini-Boards prüfen (manche Boards belegen Pins anders oder führen sie nicht heraus).
- **Bibliotheksversionen:** `esp_http_client` samt CA-Bundle (`crt_bundle_attach`), `Preferences` und der U8g2-Konstruktor für Hardware-I2C mit frei gewählten Pins können je nach Arduino-ESP32-Version anders heißen oder sich anders verhalten. Wenn der Build daran scheitert, ist das der erste Ort zum Nachsehen.
- **Darstellung auf dem echten Display:** Die Position der Zeichen (Zelle 6×8, Grundlinie bei `8·Zeile + 6`) ist aus der Schriftbeschreibung abgeleitet, nicht am echten OLED gesehen. Sie kann um eine Pixelzeile abweichen.
- **Tasten und Entprellung:** Die Zeiten (25 ms Entprellung, Wiederholung ab 500 ms alle 120 ms) sind getestet, aber nicht an echten Tastern.
- **Editor:** Back löscht ein Zeichen. Den Editor mit nicht leerem Text zu verlassen geht nur durch Löschen. Mehrere Leerzeichen hintereinander sieht man auf dem Display erst, wenn danach ein Zeichen folgt; gesendet werden sie korrekt.
- **Simulator auf dem Mac:** nur unter Linux mit g++ geprüft.

## Fehlersuche

Meldungen auf dem Display und was dahintersteckt:

| Meldung | Ursache und Lösung |
|---|---|
| `Kein Netz. WLAN oder Relay nicht erreichbar.` | Kein WLAN, falsche `RELAY_BASE_URL` oder Relay/Cloudflare nicht erreichbar. Unter **Status** WLAN und Relay-Host ansehen, unter **WLAN** neu verbinden. |
| `Token falsch (401). secrets.h pruefen.` | `DEVICE_TOKEN` in `secrets.h` stimmt nicht mit dem Cloudflare-Secret überein. |
| `Tageslimit erreicht. Morgen wieder.` | Eingebaute Bremse im Relay (`DAILY_LIMIT`). |
| `Gemini ausgelastet. Spaeter nochmal.` | Limit des kostenlosen Gemini-Tarifs, kurz warten. |
| `Gemini nicht erreichbar.` | Gemini-Schlüssel oder Modell im Relay prüfen (siehe Relay-README, Fehlersuche). |
| `Frage nicht akzeptiert.` | Frage leer oder zu lang (höchstens 300 Zeichen). |
| `Antwort unlesbar.` | Unerwartete Antwort vom Relay; Relay und Firmware auf gleichem Stand? |
| `Noch keine Antwort.` | In der Inbox liegt noch nichts: erst dem Bot schreiben oder selbst fragen. |
| `Keine Netze gefunden. Hotspot an? Nur 2,4 GHz.` | Scan leer: Hotspot einschalten, 2,4 GHz wählen, näher heran. |
| `Verbindung fehlgeschlagen. Passwort pruefen.` | Passwort falsch, Netz außer Reichweite oder ein Captive Portal. |
| `Verbunden. Nicht gespeichert (Speicher voll).` | Es sind schon 5 eigene Netze gespeichert. Ein altes mit Links vergessen. |
| `Fest eingetragen (secrets.h), nicht loeschbar.` | Netze aus `secrets.h` ändert man in der Datei und flasht neu. |
