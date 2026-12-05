# Firmware (Design, klein)

Stand: 2026-12-05 · Status: vom Nutzer freigegeben ("ja") · Ergänzung zu `2026-12-05-miniclaude-design.md`

## Absicht und Warum
Der Nutzer hat noch keine Hardware bestellt, will die Firmware aber schon haben und "simuliert" sehen. Die Firmware soll das Taschengerät aus dem Hauptdesign bedienbar machen: Schnellfragen, Inbox (letzte Antwort, auch vom Handy), Buchstaben-Editor, Einstellungen. Hobby, Alltagsfragen.

## Was hier möglich ist (geprüft)
Hier gesperrt: PlatformIO, Arduino, Wokwi. Verfügbar: g++/cmake/python3/node. Daraus folgt: Die Logik wird am Rechner gebaut, getestet und als PNG des 128×64-Displays ausgegeben. Der ESP32-Teil kann hier **nicht** kompiliert werden und ist bis zur echten Hardware ungetestet.

## Aufteilung
```
firmware/
  core/   reine C++17-Logik ohne Arduino-Abhängigkeit
  sim/    Host-Build: Attrappen, Tastenfolgen, PNG-Ausgabe, Tests
  esp32/  PlatformIO-Projekt: dünne Hardware-Schicht über core
```
- **core:** Zustandsautomat der Bildschirme (Menü, Schnellfragen, Inbox, Editor, Antwortansicht, Einstellungen), Tastenereignisse (hoch, runter, links, rechts, OK, zurück), Textumbruch und Scrollen auf 21×8 Zeichen, Parser für die Relay-Antworten (`{"text":...}`, `{"id","source","text"}`, Fehlercodes), Schnittstellen `Display` (Textraster) und `Relay` (ask, latest).
- **sim:** Attrappen für `Display` (rendert 128×64 mit 5×7-Schrift nach PNG) und `Relay`, Tests mit eigenem Mini-Assert (keine Fremdbibliothek), Szenarien als Tastenfolgen mit Screenshots. Das Protokoll wird gegen die echten Antwortformate des Relays geprüft (Beispiele aus `relay/test`).
- **esp32:** `main.cpp` mit U8g2 (SSD1306), Tasten mit Entprellung, WLAN, HTTPS-Client. Prüfung hier nur mit Attrappen-Headern (`g++ -fsyntax-only`): fängt Syntax- und Typfehler, aber keine API-Abweichungen der echten Bibliotheken.

## Festlegungen
- Hardware wie im Hauptdesign: ESP32-C3 SuperMini, SSD1306 0,96" I2C, 6 Tasten.
- Pins (Vorschlag, mit echtem Board gegenprüfen): I2C SDA=GPIO5, SCL=GPIO6; Tasten GPIO0, 1, 3, 4, 7, 10 gegen GND mit internem Pull-up. Strapping-Pins 2, 8, 9 bleiben frei.
- Text nur ASCII (das Relay liefert so), 21 Zeichen × 8 Zeilen.
- Gerätefragen ≤ 300 Zeichen (Relay-Limit), Antwort ≤ 400 Zeichen.
- WLAN-Daten und `DEVICE_TOKEN` in `secrets.h` (nicht im Repo, nur `secrets.h.example`).
- HTTPS prüft das Zertifikat über das CA-Bundle des ESP32, **kein** `setInsecure()` (sonst könnte jemand im WLAN den Token abgreifen).
- Abruf nur auf Tastendruck (Inbox öffnen, Frage senden), kein Dauer-Polling.
- Fehleranzeigen: kein WLAN, Relay nicht erreichbar (502), Tageslimit (429), falscher Token (401), jeweils kurz auf dem Display.
- Deutsche Menütexte ohne Umlaute.

## Nicht-Ziele (v1)
Strom sparen, Akku-Anzeige, Wokwi-Projekt, Sprache, Bilder am Gerät, Gesprächsgedächtnis.

## Anti-Ziele
Geheimnisse im Repo; `setInsecure()`; die Behauptung, der ESP32-Teil sei getestet, solange er nicht auf echter Hardware lief.

## Ansätze (abgewogen)
| Ansatz | Ergebnis |
|---|---|
| Alles in einer Arduino-Datei | schwer testbar, hier gar nicht prüfbar |
| core + Host-Simulation + dünne ESP32-Schicht | **gewählt**: Logik verifizierbar, Hardwareteil klein |
| Nur Wokwi-Projekt | hier nicht ausführbar, nicht prüfbar |

## Dem Bauenden überlassen
Genaue Schnellfragen-Liste, Tastenwiederholung und Entprellzeiten, Layout im Detail, Aufbau der Testszenarien.
