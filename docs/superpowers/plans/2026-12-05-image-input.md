# Bildfragen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (inline) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Der Relay beantwortet Fotos aus Telegram mit Gemini (Bilderkennung/-beschreibung).

**Architecture:** `Ask` bekommt ein optionales Bild; `askGemini` sendet es als `inlineData`. `telegram.ts` erkennt Foto-Updates, lädt das Bild über die Telegram-Bot-API und ruft `deps.ask` mit Bild auf.

**Tech Stack:** wie `relay/` (TypeScript, Vitest, Fakes), keine neuen Abhängigkeiten.

**Spec:** `docs/superpowers/specs/2026-12-05-image-input-design.md`

## Global Constraints

- Bild max. 4 MB (`MAX_IMAGE_BYTES = 4 * 1024 * 1024`); Standardfrage `DEFAULT_IMAGE_QUESTION = "Beschreibe kurz, was auf dem Bild zu sehen ist."` (beide in `config.ts`).
- Kein Token in Fehlertexten oder Logs (Bot-Token steckt in den Telegram-URLs).
- Base64 ohne `Buffer` (Workers): `btoa` über Blöcke von 0x8000 Bytes.
- Fremde Chats: weder Download noch Antwort.

## Review Focus

- Foto aus fremdem Chat: kein `getFile`, kein Download, keine Antwort.
- Foto zu groß (laut `file_size` oder tatsächlicher Länge): Meldung, kein Gemini-Aufruf.
- Ladefehler (getFile/Download HTTP-Fehler oder Netzfehler): Meldung, kein Absturz, kein Token im Text.
- Foto ohne Bildunterschrift, mit Bildunterschrift > 2000 Zeichen, Bild als Datei, Sticker.
- Tageslimit erreicht: kein Download.

### Task 1: Bild in `Ask`/`askGemini`

**Files:** Modify `relay/src/config.ts`, `relay/src/llm.ts`, `relay/test/helpers.ts`; Test `relay/test/llm.test.ts`

**Interfaces:**
- Produces: `config.ts`: `MAX_IMAGE_BYTES`, `DEFAULT_IMAGE_QUESTION`.
  `llm.ts`: `interface ImageInput { mimeType: string; base64: string }`; `type Ask = (question: string, mode: Mode, image?: ImageInput) => Promise<string>`; `askGemini(f, apiKey, model, question, mode, image?: ImageInput)`.
  `helpers.ts`: `fakeAsk` zeichnet `{question, mode, image}` auf.

- [ ] **Step 1: Failing tests in `llm.test.ts`:**
```ts
test("mit Bild: contents[0].parts = [{inlineData:{mimeType,data}}, {text: Frage}]");
test("ohne Bild: parts bleibt [{text: Frage}]");
test("makeAsk reicht das Bild an Gemini durch");
```
- [ ] **Step 2: Run** `cd relay && npx vitest run test/llm.test.ts` → FAIL.
- [ ] **Step 3: Implement** (Bild vor dem Text in `parts`; `SYSTEM_TELEGRAM` um den Satz "Ist ein Bild beigefügt, beziehe dich darauf." ergänzen).
- [ ] **Step 4: Run** `npm test && npm run typecheck` → PASS. **Commit** `feat(relay): image input for Gemini calls`

### Task 2: Foto-Updates in Telegram

**Files:** Modify `relay/src/telegram.ts`, `relay/README.md`; Test `relay/test/telegram.test.ts`

**Interfaces:**
- Consumes: `ImageInput`, `Ask` (Task 1).
- Produces: `ParsedUpdate` wird zu `{ updateId: number; chatId: string; kind: "text" | "photo" | "image-document" | "other"; text: string; photoFileId?: string }` (`text` = Nachricht bzw. Bildunterschrift, sonst `""`; `null` nur ohne `message`/Chat). Foto: größte Größe = letztes Element von `message.photo`. `image-document`: `message.document.mime_type` beginnt mit `image/`.
  `downloadPhoto(f: typeof fetch, token: string, fileId: string): Promise<ImageInput>` wirft `Error("image_download_failed")` bzw. `Error("image_too_large")` (ohne Token im Text): `getFile?file_id=…`, dann `https://api.telegram.org/file/bot<token>/<file_path>`; `mimeType` aus der Dateiendung (`png`→`image/png`, `webp`→`image/webp`, sonst `image/jpeg`).
- Meldungen: `"Das Bild konnte ich nicht laden, versuch es nochmal."`, `"Das Bild ist zu groß (max. 4 MB)."`, `"Schick das Bild bitte als Foto, nicht als Datei."`, `"Das verstehe ich noch nicht, schick mir Text oder ein Foto."`
- Ablauf: wie Text (Dedupe → fremder Chat endet → Länge → Tageslimit), danach für `photo`: Download → `deps.ask(caption.trim() || DEFAULT_IMAGE_QUESTION, "telegram", image)` → `saveLatest` mit `question: "[Foto] " + Frage` → Antwort. `other` und `image-document` antworten mit den Meldungen (erlaubter Chat).

- [ ] **Step 1: Tests anpassen/ergänzen** (bestehender Test "Update ohne Text → keine Antwort" und der parseUpdate-Test für `msg(5,42)` ändern sich auf die neue Meldung bzw. `kind: "other"`):
```ts
test("parseUpdate: Foto → kind photo, fileId = letzte Größe, text = Bildunterschrift (sonst '')");
test("parseUpdate: Bild als Dokument → image-document; Sticker → other");
test("Foto mit Bildunterschrift: getFile + Download mit Token-URL, ask(Frage, telegram, {image/jpeg, base64}), Antwort gesendet, Latest 'question' beginnt mit '[Foto] '");
test("Foto ohne Bildunterschrift → DEFAULT_IMAGE_QUESTION");
test("Foto aus fremdem Chat: kein getFile, kein ask, keine Antwort");
test("getFile HTTP 500 → 'Das Bild konnte ich nicht laden…', kein ask, Fehlertext ohne Token");
test("file_size > 4 MB (laut getFile) oder tatsächliche Länge > 4 MB → 'Das Bild ist zu groß (max. 4 MB).', kein ask");
test("Bild als Dokument → Hinweis 'als Foto'; Sticker → 'Das verstehe ich noch nicht…'");
test("Bildunterschrift > 2000 Zeichen → 'Frage zu lang…', kein Download");
test("Tageslimit erreicht → 'Tageslimit erreicht.', kein getFile");
```
- [ ] **Step 2: Run** `npx vitest run test/telegram.test.ts` → FAIL.
- [ ] **Step 3: Implement** in `telegram.ts`. README: Abschnitt "Fotos" (so schickst du Fotos, Bildunterschrift als Frage, nur als Foto, Datenschutzhinweis).
- [ ] **Step 4: Run** `npm test && npm run typecheck && npx wrangler deploy --dry-run --outdir <scratch>` → PASS. **Commit** `feat(relay): answer photos from Telegram`
