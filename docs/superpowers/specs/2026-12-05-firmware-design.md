# Firmware (Design, klein)

Stand: 2026-12-05 · Status: vom Nutzer freigegeben ("ja") · Ergänzung zu `2026-12-05-miniclaude-design.md`

## Absicht und Warum
Der Nutzer hat noch keine Hardware bestellt, will die Firmware aber schon haben und "simuliert" sehen. Die Firmware soll das Taschengerät aus dem Hauptdesign bedienbar machen: Schnellfragen, Inbox (letzte Antwort, auch vom Handy), Buchstaben-Editor, Status (nur Anzeige: WLAN, Relay, Version). Hobby, Alltagsfragen.

## Was hier möglich ist (geprüft)
Hier gesperrt: PlatformIO, Arduino, Wokwi. Verfügbar: g++/cmake/python3/node. Daraus folgt: Die Logik wird am Rechner gebaut, getestet und als PNG des 128×64-Displays ausgegeben. Der ESP32-Teil kann hier **nicht** kompiliert werden und ist bis zur echten Hardware ungetestet.

## Aufteilung
```
firmware/
  core/   reine C++11-Logik ohne Arduino-Abhängigkeit (C++11, damit sie auch mit älteren ESP32-Toolchains baut)
  sim/    Host-Build: Attrappen, Tastenfolgen, PNG-Ausgabe, Tests
  esp32/  PlatformIO-Projekt: dünne Hardware-Schicht über core
```
- **core:** Zustandsautomat der Bildschirme (Menü, Schnellfragen, Inbox, Editor, Antwortansicht, WLAN, Status (nur Anzeige: WLAN, Relay, Version)), Tastenereignisse (hoch, runter, links, rechts, OK, zurück), Textumbruch und Scrollen auf 21×8 Zeichen, Parser für die Relay-Antworten (`{"text":...}`, `{"id","source","text"}`, Fehlercodes), Schnittstellen `Display` (Textraster), `Http` (Relay-Aufrufe) und `WifiService` (Scan, Verbinden, Speichern), WLAN-Auswahllogik.
- **sim:** Attrappen für `Display` (rendert 128×64 mit 5×7-Schrift nach PNG) und `Relay`, Tests mit eigenem Mini-Assert (keine Fremdbibliothek), Szenarien als Tastenfolgen mit Screenshots. Das Protokoll wird gegen die echten Antwortformate des Relays geprüft (Beispiele aus `relay/test`).
- **esp32:** `main.cpp` mit U8g2 (SSD1306), Tasten mit Entprellung, WLAN, HTTPS-Client. Prüfung hier nur mit Attrappen-Headern (`g++ -fsyntax-only`): fängt Syntax- und Typfehler, aber keine API-Abweichungen der echten Bibliotheken.

## Festlegungen
- Hardware wie im Hauptdesign: ESP32-C3 SuperMini, SSD1306 0,96" I2C, 6 Tasten.
- Pins (Vorschlag, mit echtem Board gegenprüfen): I2C SDA=GPIO5, SCL=GPIO6; Tasten GPIO0, 1, 3, 4, 7, 10 gegen GND mit internem Pull-up. Strapping-Pins 2, 8, 9 bleiben frei.
- Text nur ASCII (das Relay liefert so), 21 Zeichen × 8 Zeilen.
- Gerätefragen ≤ 300 Zeichen (Relay-Limit), Antwort ≤ 400 Zeichen.
- Feste WLAN-Netze, `DEVICE_TOKEN` und Relay-URL in `secrets.h` (nicht im Repo, nur `secrets.h.example`).
- HTTPS prüft das Zertifikat über das CA-Bundle des ESP32, **kein** `setInsecure()` (sonst könnte jemand im WLAN den Token abgreifen).
- Abruf nur auf Tastendruck (Inbox öffnen, Frage senden), kein Dauer-Polling.
- **WLAN (Nutzerwunsch: unterwegs per Handy-Hotspot, Auswahl am Gerät):** Menüpunkt `WLAN` sucht Netze, zeigt sie nach Signalstärke (gespeicherte zuerst) und verbindet; unbekannte gesicherte Netze fragen das Passwort mit dem Buchstaben-Editor ab (8–63 ASCII-Zeichen, Anzeige im Klartext), erfolgreiche Netze werden gespeichert (NVS, höchstens 5, offene nie). Zusätzlich fest eingetragene Netze in `secrets.h` (z. B. Zuhause und Hotspot), damit unterwegs nichts getippt werden muss. Auto-Verbinden mit dem stärksten sichtbaren bekannten Netz beim Start und vor jeder Anfrage. Nur 2,4 GHz; kein WPA2-Enterprise, keine Captive Portals, keine versteckten SSIDs.
- Fehleranzeigen: kein WLAN, Relay nicht erreichbar (502), Tageslimit (429), falscher Token (401), jeweils kurz auf dem Display.
- Deutsche Menütexte ohne Umlaute.

## Nicht-Ziele (v1)
Strom sparen, Akku-Anzeige, Wokwi-Projekt, WPA2-Enterprise/Captive Portals/versteckte WLANs, Sprache, Bilder am Gerät, Gesprächsgedächtnis.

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
