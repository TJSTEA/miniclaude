# Bildfragen per Telegram (Design, klein)

Stand: 2026-12-05 · Status: vom Nutzer freigegeben · Ergänzung zu `2026-12-05-miniclaude-design.md`

## Absicht
Der Nutzer will (Hobby, privat) Fotos erkennen/beschreiben lassen: Foto an den Telegram-Bot, Gemini beschreibt es. Ausdrücklich **nicht** gewünscht und nicht gebaut: Lösen von Prüfungs-/Testaufgaben.

## Ablauf
Foto im erlaubten Chat → Relay holt es über Telegram (`getFile`, dann Datei-Download) → sendet es als `inlineData` zusammen mit der Frage an Gemini → Antwort in den Chat und als "letzte Antwort" fürs Gerät (dort wie bisher ASCII, max. 400 Zeichen).

## Festlegungen
- Frage = Bildunterschrift; ohne Bildunterschrift: "Beschreibe kurz, was auf dem Bild zu sehen ist."
- Nur als **Foto** gesendete Bilder. Bild als Datei → Hinweis "Schick das Bild bitte als Foto, nicht als Datei." Alles andere ohne Text/Foto → "Das verstehe ich noch nicht, schick mir Text oder ein Foto."
- Gleiche Regeln wie Text: nur erlaubter Chat, Dedupe, Tageslimit (ein Bild = eine Frage), Frage max. 2000 Zeichen.
- Bild max. 4 MB; Ladefehler → freundliche Meldung.
- Keine neue Bibliothek.

## Nicht-Ziele
Kamera am Gerät, mehrere Bilder pro Frage, Bildfragen über `/ask`.

## Hinweis
Im Free Tier darf Google Eingaben (auch Fotos) zur Produktverbesserung nutzen: keine Bilder von Personen, Ausweisen, Briefen o. Ä. senden (steht in der README).
