# MiniClaude Relay

**Bauanleitung für das ganze Projekt im Browser:** https://tjstea.github.io/miniclaude/

Ein kleiner Server (Cloudflare Worker), der Fragen aus **Telegram** und später von deinem **Taschengerät** mit **Gemini** beantwortet. Der API-Key liegt nur bei Cloudflare, nie im Gerät oder im Code.

```
Telegram / Gerät  ──►  Relay (Cloudflare Worker)  ──►  Gemini
```

**Wichtig vorab:** Im kostenlosen Gemini-Tarif darf Google deine Eingaben zur Produktverbesserung nutzen. Stell dem Bot deshalb keine privaten Dinge. Die Limits des Free Tiers (Anfragen pro Minute/Tag) siehst du unter https://aistudio.google.com/rate-limit und sie ändern sich gelegentlich.

Alle Befehle unten gibst du im **Terminal** deines Macs ein (`Cmd + Leertaste`, `Terminal` tippen, Enter).

## 0. Voraussetzungen

- **Node.js** installiert: `node -v` muss eine Version anzeigen (sonst von https://nodejs.org installieren).
- Ein **Cloudflare-Konto** (kostenlos).
- Ein **Telegram-Bot-Token** von `@BotFather` (`/newbot`).
- Ein **Gemini-API-Key** aus https://aistudio.google.com ("Get API key").

Teile diese Werte mit niemandem: nicht im Chat, nicht in Screenshots, nicht in Dateien im Projekt. Sie kommen nur in die Cloudflare-Secrets (Schritt 3).

## 1. Projekt holen

```bash
git clone -b claude/eloquent-ramanujan-ot1wmk https://github.com/TJSTEA/miniclaude.git
```

```bash
cd miniclaude/relay && npm install
```

Teste, dass alles ok ist (alle Tests müssen bestehen):

```bash
npm test
```

## 2. Bei Cloudflare anmelden und Speicher anlegen

```bash
npx wrangler login
```

Es öffnet sich der Browser, dort bestätigst du die Anmeldung.

```bash
npx wrangler kv namespace create STORE
```

Der Befehl gibt eine `id` aus. Trage sie in `wrangler.jsonc` bei `REPLACE_WITH_KV_ID` ein.

## 3. Geheimnisse setzen

Jeder Befehl fragt nach dem Wert. Beim Einfügen siehst du ihn nicht, das ist normal.

```bash
npx wrangler secret put GEMINI_API_KEY
```

```bash
npx wrangler secret put TELEGRAM_BOT_TOKEN
```

Für diese beiden erzeugst du Zufallswerte (jeweils einmal ausführen und das Ergebnis einfügen):

```bash
openssl rand -hex 24
```

```bash
npx wrangler secret put DEVICE_TOKEN
```

```bash
npx wrangler secret put TELEGRAM_WEBHOOK_SECRET
```

Den `DEVICE_TOKEN` brauchst du später für die Firmware, notier ihn dir (Passwort-Manager). Die Chat-ID kennst du noch nicht, setze erst `0`:

```bash
npx wrangler secret put TELEGRAM_ALLOWED_CHAT_ID
```

## 4. Veröffentlichen

```bash
npm run deploy
```

Die Ausgabe enthält deine Adresse, z. B. `https://miniclaude-relay.<dein-name>.workers.dev`. Das ist `<worker>` in den nächsten Schritten.

## 5. Telegram mit dem Relay verbinden

Ersetze `<TOKEN>` durch dein Bot-Token, `<worker>` durch deine Adresse und `<SECRET>` durch den Wert von `TELEGRAM_WEBHOOK_SECRET`:

```bash
curl "https://api.telegram.org/bot<TOKEN>/setWebhook" -d url=https://<worker>/telegram -d secret_token=<SECRET>
```

Erwartet: `{"ok":true,"result":true,...}`.

## 6. Deine Chat-ID eintragen

Schick deinem Bot in Telegram `/id`. Er antwortet mit `Deine Chat-ID: 123456789`. Trage diese Zahl ein, damit nur du Antworten bekommst:

```bash
npx wrangler secret put TELEGRAM_ALLOWED_CHAT_ID
```

## 7. Testen

Gesund?

```bash
curl https://<worker>/health
```

Erwartet: `ok`.

Schick deinem Bot eine Frage, z. B. "Hauptstadt von Peru?". Nach ein paar Sekunden kommt die Antwort.

Das Gerät-Interface testest du so (ersetze `<DEVICE_TOKEN>`):

```bash
curl -X POST -H "Authorization: Bearer <DEVICE_TOKEN>" -d '{"question":"Hauptstadt von Peru?"}' https://<worker>/ask
```

```bash
curl -H "Authorization: Bearer <DEVICE_TOKEN>" https://<worker>/latest
```

`/ask` gibt `{"text":"..."}` zurück (reines ASCII, kurz, fürs OLED). `/latest` zeigt die letzte Antwort, egal ob sie aus Telegram oder vom Gerät kam. Gibt es noch keine, kommt eine leere Antwort (Status 204).

## Fotos

Schick deinem Bot ein **Foto** (nicht als Datei, also nicht "Als Dokument senden"). Er beschreibt, was darauf zu sehen ist.

- **Ohne Bildunterschrift:** Gemini beschreibt das Bild kurz auf Deutsch.
- **Mit Bildunterschrift:** Der Text unter dem Foto ist deine Frage, z. B. "Welche Pflanze ist das?" oder "Übersetz das Schild".
- Bilder bis 4 MB. Ein Foto zählt wie eine Frage gegen das Tageslimit.

**Datenschutz:** Im kostenlosen Gemini-Tarif darf Google Eingaben zur Produktverbesserung nutzen, also auch deine Fotos. Schick keine Bilder von Personen, Ausweisen, Briefen oder anderen privaten Dingen.

Nach einer Änderung am Code veröffentlichst du die neue Version wieder mit `npm run deploy` (die Secrets bleiben erhalten).

## Sicherheit

- **Chat-ID:** Setze `TELEGRAM_ALLOWED_CHAT_ID` auf die ID deines **privaten** Chats mit dem Bot. Bei einer Gruppen-ID dürfte jedes Gruppenmitglied Fragen stellen und dein Limit verbrauchen.
- **Geheimnisse:** Alle Werte liegen nur als Cloudflare-Secrets, nie im Code oder in Dateien. Das Repository ist öffentlich, trage deshalb nichts davon in `wrangler.jsonc` ein. Die KV-`id` ist kein Geheimnis.
- **Verdacht auf Leck:** Bot-Token über `/revoke` bei @BotFather erneuern, Gemini-Key in AI Studio löschen und neu anlegen, `DEVICE_TOKEN` und `TELEGRAM_WEBHOOK_SECRET` mit `openssl rand -hex 24` neu setzen (danach Schritt 5 wiederholen). Anschließend `npm run deploy`.
- **Shell-Verlauf:** Befehle mit eingesetzten Tokens (`curl` in Schritt 5 und 7) landen im Verlauf deines Terminals. Mit `history -c` oder einem Leerzeichen vor dem Befehl (je nach Shell) vermeidest du das.
- **Gespeichert** wird nur die letzte Frage samt Antwort (KV bei Cloudflare). Fotos werden nicht gespeichert, nur an Gemini weitergereicht.

## Fehlersuche

| Problem | Ursache und Lösung |
|---|---|
| Telegram antwortet nicht | Live-Logs ansehen: `npx wrangler tail`. Stimmen `TELEGRAM_BOT_TOKEN` und Webhook-Secret? Kam bei Schritt 5 `ok: true`? |
| "Gemini ist gerade nicht erreichbar" | Key falsch oder Modell nicht verfügbar. Ändere `MODEL` in `wrangler.jsonc` auf ein Modell, das in AI Studio für dich angezeigt wird, dann `npm run deploy`. |
| "Gemini-Limit erreicht" | Du hast das Limit des Free Tiers erreicht. Kurz warten. |
| "Tageslimit erreicht" | Eingebaute Bremse (`DAILY_LIMIT`, Standard 200 pro Tag). Ändere den Wert in `wrangler.jsonc`. |
| "Das Bild konnte ich nicht laden" | Telegram-Download fehlgeschlagen, Foto nochmal senden. |
| "Schick das Bild bitte als Foto" | Du hast das Bild als Datei gesendet. Sende es ohne Haken bei "Als Dokument senden". |
| Bot antwortet jemand anderem nicht | Gewollt: Antworten gibt es nur für die Chat-ID aus Schritt 6. |

## Entwicklung

```bash
npm test
```

```bash
npm run typecheck
```
