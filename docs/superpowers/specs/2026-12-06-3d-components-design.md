# 3D-Modell: Bauteile statt Gehäuse (Design)

Stand: 2026-12-06 · Status: Entwurf, wartet auf Freigabe · Ergänzt `2026-12-05-website-design.md` (Reiter „3D-Gerät“)

## Absicht und Warum
Der Nutzer will im 3D-Reiter **die Bauteile richtig sehen**, nicht eine Gehäuseschale. Das Modell soll zeigen, woraus das Gerät besteht und wie alles verbunden ist, damit es beim Löten als Nachschlagewerk dient. Anordnung: **gestapelt wie im fertigen Gerät**, die Explosionsansicht zieht die Ebenen auseinander (vom Nutzer gewählt, Weg B).

## Ziele (vom Nutzer entschieden)
- **Gehäuse komplett entfernen** (kein Umschalter).
- **Detaillierte Bauteile:** ESP32-C3 SuperMini, 0,96"-OLED-Modul, TP4056-Lademodul, LiPo-Akku, sechs 6×6-Taster.
- **Verkabelung** sichtbar, passend zur Pin-Tabelle der Anleitung (`pins.h`).
- **Beschriftung beim Antippen**: Bauteil oder Kabel antippen (Desktop: darüberfahren) zeigt Name und Aufgabe.
- **Gestapelt**; in der Explosion fahren die Ebenen auseinander und die Kabel **dehnen sich mit**.

## Nicht-Ziele
- Kein Gehäuse, keine Bauteil-Liste neben dem Modell (vom Nutzer nicht gewählt).
- Kein fotorealistisches Rendering: Es bleibt der Voxel-Stil.
- Keine Änderung an Firmware, WASM oder Bedienung (Tasten drücken, Display, Tastatur bleiben wie sie sind).

## Anti-Ziele (wäre ein Fehlschlag, auch wenn es läuft)
- Kabel, die anders verlaufen als die Pin-Tabelle der Anleitung: Das Modell würde zum falschen Löten verleiten.
- Ruckeln oder lange Ladezeit am Handy durch die feinere Auflösung.
- Bauteile, die man in keiner Ansicht sieht (z. B. ESP32 dauerhaft verdeckt).

## Ansätze
- **A, flach ausgelegt wie auf dem Steckbrett:** alles sofort sichtbar, aber nicht die Form des Endgeräts. *Nicht gewählt.*
- **B, gestapelt wie im Endgerät, mit Explosion:** zeigt, wie es am Ende zusammenpasst; verdeckte Teile werden in Explosion und Schrägansicht sichtbar. **Gewählt vom Nutzer.**
- Durchsichtiges oder zuschaltbares Gehäuse: vom Nutzer verworfen („komplett entfernen“).

## Aufbau (Ebenen von unten nach oben, Maße in mm, Grundfläche ca. 40 × 60)
1. **LiPo-Akku** (Pouch, ca. 34 × 50 × 6, silbergrau) mit kurzer Schutzplatine an einer Stirnseite; rotes und schwarzes Kabel.
2. **Elektronik-Ebene:** **TP4056** (ca. 17 × 28, blau, USB-C-Buchse, zwei LEDs, Lötpunkte B+, B−, OUT+, OUT−) und **ESP32-C3 SuperMini** (ca. 18 × 22,5, schwarz, Chip mit Schirmblech, Keramikantenne, USB-C, je 8 Lötpunkte links und rechts in der üblichen Reihenfolge: links 5V, GND, 3V3, GPIO4, 3, 2, 1, 0; rechts GPIO5, 6, 7, 8, 9, 10, 20, 21). Beide USB-C-Buchsen zeigen zur Displaykante.
3. **Lochrasterplatine** (ca. 40 × 60, grün oder braun, Lochraster 2,54 mm sichtbar) mit den **sechs 6×6-Tastern** (Metallkörper, runder Stößel mit farbiger Kappe: Steuerkreuz orange, OK grün, Zurück grau) und einer **GND-Sammelleitung**.
4. **OLED-Modul** (Platine ca. 27 × 28, Glas ca. 27 × 19, aktive Fläche 2:1, 4-Pin-Leiste VCC, GND, SCL, SDA) auf Abstandshaltern über der Platine; das Display zeigt weiter die laufende Firmware.

Die Tastenpositionen (Steuerkreuz unter dem Display, Zurück rechts daneben) und die Displaylage bleiben wie heute, damit die Bedienung gleich bleibt.

## Verkabelung (aus `pins.h` und der Anleitung)
- Akku Plus und Minus an TP4056 B+ und B− (rot, schwarz).
- TP4056 OUT+ an ESP32 **5V** (rot), OUT− an **GND** (schwarz).
- ESP32 3V3 an OLED VCC (rot), GND an OLED GND (schwarz), GPIO5 an SDA (blau), GPIO6 an SCL (gelb).
- GPIO0, 1, 3, 4, 7, 10 an die Tasten Hoch, Runter, Links, Rechts, OK, Zurück (je eine eigene Farbe); das andere Tastenbein an die GND-Sammelleitung, die mit ESP32 GND verbunden ist.
- Kabel sind 1 mm dick (2 × 2 Voxel), damit man sie am Handy antippen kann.

## Verhalten
- **Ansichten:** Vorne (von oben: OLED und Tasten), Schräg (Start), Explosion (Ebenen 1–4 auseinander, Kabel wachsen mit).
- **Kabel in der Explosion:** waagerechte Stücke fahren mit ihrer Ebene, senkrechte Stücke werden länger, Voxel für Voxel (keine gestreckten Würfel).
- **Beschriftung:** Antippen oder Darüberfahren eines Bauteils oder Kabels zeigt ein kleines Schild mit Name und Aufgabe, z. B. „TP4056: lädt den Akku über USB-C und schützt ihn“ oder „GPIO7 → Taste OK“. Eine Taste antippen drückt sie wie bisher und zeigt zusätzlich ihr Schild. Das Schild steht auch in einer `aria-live`-Zeile für Screenreader.
- Das Display und das Drücken der Tasten funktionieren wie bisher.

## Anleitung anpassen
- In der Teileliste fehlt bisher etwas, worauf die Taster im Endgerät sitzen. Neu: **Lochrasterplatine** (z. B. 5 × 7 cm, auf ca. 4 × 6 cm zuschneiden) für den Endaufbau.
- Texte im 3D-Reiter von „fertiges Gerät“ auf „Elektronik des Geräts“ anpassen.

## Randbedingungen
- Gleicher Technikstapel wie bisher (three.js, eigene Voxel-Geometrie, keine neuen Abhängigkeiten).
- Feinere Auflösung: **1 Voxel = 0,5 mm**.
- **Leistungsbudget:** Aufbau des Modells unter 150 ms auf dem Desktop, kein Einbruch der Bildrate am Handy; Lighthouse-Wert des 3D-Reiters nicht schlechter als heute (85).
- CSP, Barrierefreiheit (44-px-Ziele, Tastatur) und die bestehenden e2e-Prüfungen bleiben gültig.

## Tests (Kern)
- Modell: keine Gehäuseteile mehr; alle Bauteile vorhanden; keine Überschneidungen; Tasten und Display an den bisherigen Stellen.
- **Kabel gegen `pins.h`:** jede Taste und SDA/SCL hängen an genau dem GPIO aus `pins.h`; jedes Kabelende berührt seine beiden Bauteile; OUT+ geht an 5V, nie an 3V3.
- Jedes Bauteil und Kabel hat einen Schildtext.
- e2e: ganzes Modell in allen drei Ansichten im Bild (Handy, Tablet, Desktop); Antippen zeigt ein Schild; Tasten am Modell drücken funktioniert weiter.

## Dem Bauenden überlassen
Genaue Farbtöne, Details wie Lötpunkte und Bauteilaufdrucke, die Kabelführung im Einzelnen (solange sie zur Tabelle passt), die Form des Schilds und wie die Geometrie für das Budget erzeugt wird (z. B. Bauteile als Quader statt Einzelvoxel).
