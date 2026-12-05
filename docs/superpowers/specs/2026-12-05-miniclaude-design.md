# MiniClaude – Taschen-Frage-Beantworter (Design)

Stand: 2026-12-05 · Status: Entwurf, wartet auf Freigabe

## Absicht und Warum

Ein kleines Lötprojekt: ein Taschengerät (ca. Streichholzschachtel-Größe), das
Alltagsfragen mit der Claude API beantwortet. Inspiriert von einem Video
("pocket gpt mini v3": ESP-Board, 0,96"-OLED, ca. 6 Tasten, LiPo, Antworten per
Telegram-Bot/Gemini). Der Nutzer will es als Mini-Projekt für den Alltag, nicht
heimlich und nicht für Prüfungen. Er kann löten.

## Ziele

- Frage stellen **am Gerät (Tasten)** oder **am Handy (Telegram)**; beide Wege
  landen im selben Backend.
- Antwort erscheint auf dem OLED (kurz, scrollbar). Wer per Handy fragt, bekommt
  die volle Antwort zusätzlich im Telegram-Chat.
- Akkubetrieb, USB-C-Laden, ein Ein/Aus-Schalter.
- API-Key bleibt serverseitig.
- Hardware-Kosten ca. 15–25 €.

## Nicht-Ziele (v1)

- Kein Gesprächsgedächtnis (jede Frage steht für sich).
- Keine Kamera am Gerät, keine Bildfragen.
- Keine Sprache (Mikrofon wird nur vorgesehen, nicht angeschlossen/programmiert).
- Kein eigenes Gehäuse-Design, kein Custom-PCB.

## Anti-Ziele

- Key im Firmware-Image (auslesbar).
- Eingabe-Frust: wenn eine Alltagsfrage am Gerät länger als ~30 s dauert,
  ist das Design gescheitert, dann zählt der Handy-Weg als Hauptweg.
- Funktionen, die auf heimliches Beantworten von Prüfungs-/Testfragen
  zugeschnitten sind (bewusst nicht gebaut).

## Architektur

```
 Handy (Telegram)  ──►  Relay (Cloudflare Worker)  ──►  Claude API (Haiku 5.5)
 Gerät (ESP32-C3)  ──►  Relay                      ◄──  Antwort
        ▲                  │ speichert letzte Antwort
        └── holt Antwort ──┘ (Poll, kein Dauer-WLAN)
```

- **Relay:** nimmt Fragen aus Telegram-Webhook (`POST /telegram`) und vom Gerät
  (`POST /ask`, Geräte-Token im Header), ruft Claude auf, legt die letzte Antwort
  pro Gerät ab (`GET /latest`). Antwort für das Gerät auf ~150 Zeichen begrenzt
  (Systemprompt + `max_tokens`), für Telegram ausführlich.
- **Gerät:** WLAN, HTTPS zum Relay, SSD1306-OLED, Tasten-Menü.
- **Zugriffsschutz:** Telegram nur für eine erlaubte Chat-ID; Gerät mit eigenem
  Token; Rate-Limit im Relay gegen Kostenexplosion.

## Bedienung am Gerät

Hauptmenü (Skizze, 128×64, ~5 Zeilen × 21 Zeichen):

```
 MINICLAUDE
 > Frage tippen
   Schnellfragen
   Inbox (Handy)
   WLAN
   Status
```

(Stand Firmware: "Einstellungen" wurde zu **WLAN** (Netz wählen, Hotspot) und **Status**
(nur Anzeige), siehe `2026-12-05-firmware-design.md`.)

- **Schnellfragen:** feste Prompts ("Übersetze ins Englische…", "Erkläre in 2
  Sätzen…", "Wie viel ist…") plus zuletzt gestellte Fragen zum Wiederholen.
- **Frage tippen:** Buchstaben-Auswahl mit 6 Tasten (hoch/runter/links/rechts/
  OK/Zurück), Wortvorschläge nur falls billig machbar.
- **Inbox:** zeigt die letzte Antwort, egal ob am Handy oder am Gerät gefragt.
- Antwort scrollt per hoch/runter.

## Hardware (v1)

ESP32-C3 SuperMini · SSD1306 0,96" I2C · 6 Taster · Schiebeschalter ·
LiPo 400–500 mAh · TP4056-Ladeboard (USB-C) · Lochraster/Draht ·
(optional, nur kaufen) INMP441-I2S-Mikrofon für spätere Sprachversion.

## Phasen

1. **Relay + Claude** (hier baubar und mit Tests prüfbar): `/ask`, `/latest`,
   Telegram-Webhook, Limits, Token.
2. **Breadboard:** Display und Tasten, Menügerüst, Scrollen.
3. **Netz:** WLAN + HTTPS, Schnellfragen und Inbox gegen das Relay.
4. **Buchstaben-Editor** für Freitext am Gerät.
5. **Akku, Schalter, Lochraster-Aufbau**, Strom sparen (Poll nur auf Tastendruck
   und ~30 s nach einer Frage, sonst Light-Sleep).
6. *(später, optional)* Sprache über Mikrofon + externen Speech-to-Text.

## Ansätze, die ich abgewogen habe

| Ansatz | Ergebnis |
|---|---|
| A: Handy-Eingabe + Gerät als Anzeige | Basis, einfachster Start |
| B: Eingabe nur am Gerät | als Ergänzung zu A gewählt (Nutzerwunsch: beides) |
| C: Sprache | später, braucht zusätzlichen STT-Dienst |

Gewählt vom Nutzer: **A + B**. Mein Aufwand-Urteil: B kostet nur Firmware-Zeit,
keine zusätzliche Hardware.

## Meine Entscheidungen (bitte prüfen)

- Cloudflare Worker als Relay (kostenlos, öffentlich erreichbar) – **vom Nutzer
  bestätigt**. "Letzte Antwort" liegt im Cloudflare-KV-Speicher (Gratis-Tarif).
- **Geändert am 2026-12-05 (Nutzerwunsch, kostenlos):** erster Anbieter ist
  Gemini (Free Tier, Modell `gemini-3.1-flash-lite`, per `MODEL` wechselbar).
  Das Sprachmodell liegt hinter einer kleinen Schnittstelle, Claude (Haiku 5.5)
  ist später als zweiter Anbieter nachrüstbar. Der Free Tier darf Eingaben zur
  Produktverbesserung nutzen.
- Stateless in v1.
- Firmware mit PlatformIO/Arduino-Framework und U8g2 für das OLED.
- Poll statt Push, um den Akku zu schonen.

## Dem Bauenden überlassen

Pinbelegung (Strapping-Pins des C3 beachten), Entprellung, genaue
Schnellfragen-Liste, Fehleranzeigen bei WLAN-Ausfall, Datenformat zwischen
Relay und Gerät.

## Offene Voraussetzungen vom Nutzer

- Telegram-Bot per BotFather anlegen (Token geht in ein Worker-Secret).
- Anthropic-API-Key besorgen (ebenfalls als Secret, nie in den Code).
- Cloudflare-Konto für das Deployment (oder alternativ eigener Server).
