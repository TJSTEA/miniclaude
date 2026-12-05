import { describe, expect, test } from "vitest";
import { DEFAULT_IMAGE_QUESTION } from "../src/config";
import { handle } from "../src/index";
import { LlmUnavailableError } from "../src/llm";
import { getLatest } from "../src/store";
import { parseUpdate } from "../src/telegram";
import { fakeAsk, fakeFetch, makeEnv } from "./helpers";

const SECRET = "test-webhook-secret";

function msg(updateId: number, chatId: number, text?: string) {
  return { update_id: updateId, message: { chat: { id: chatId }, ...(text === undefined ? {} : { text }) } };
}

function setup(envOverrides = {}, reply: string | Error = "Lima.", fetchHandler?: Parameters<typeof fakeFetch>[0]) {
  const env = makeEnv(envOverrides);
  const ask = fakeAsk(reply);
  const f = fakeFetch(fetchHandler);
  const deps = { ask, fetch: f, now: () => 1_000 };
  const pending: Promise<unknown>[] = [];
  const ctx = { waitUntil: (p: Promise<unknown>) => void pending.push(p) };
  const post = async (update: unknown, secret: string | null = SECRET) => {
    const headers: Record<string, string> = {};
    if (secret !== null) headers["x-telegram-bot-api-secret-token"] = secret;
    const res = await handle(
      new Request("https://relay.test/telegram", { method: "POST", headers, body: JSON.stringify(update) }),
      env,
      ctx,
      deps,
    );
    await Promise.all(pending);
    return res;
  };
  const sent = () =>
    f.calls
      .filter((c) => c.url.endsWith("/sendMessage"))
      .map((c) => ({ url: c.url, body: JSON.parse(c.init.body as string) as { chat_id: string; text: string } }));
  return { env, ask, post, sent, urls: () => f.calls.map((c) => c.url) };
}

function photoMsg(updateId: number, chatId: number, caption?: string) {
  return {
    update_id: updateId,
    message: {
      chat: { id: chatId },
      photo: [
        { file_id: "small", file_size: 10 },
        { file_id: "big", file_size: 300 },
      ],
      ...(caption === undefined ? {} : { caption }),
    },
  };
}

function photoFetch(o: { getFile?: Response; bytes?: Uint8Array; filePath?: string; fileSize?: number; downloadError?: boolean } = {}) {
  return (url: string): Response => {
    if (url.includes("/getFile")) {
      return (
        o.getFile ??
        new Response(JSON.stringify({ ok: true, result: { file_path: o.filePath ?? "photos/file_1.jpg", file_size: o.fileSize ?? 3 } }))
      );
    }
    if (url.includes("/file/bot")) {
      if (o.downloadError) throw new TypeError("network down");
      return new Response(o.bytes ?? new Uint8Array([65, 66, 67]));
    }
    return new Response('{"ok":true}');
  };
}

describe("parseUpdate", () => {
  test("liefert updateId, chatId als String, kind text und Text", () => {
    expect(parseUpdate(msg(5, 42, "Hi"))).toEqual({ updateId: 5, chatId: "42", kind: "text", text: "Hi" });
  });
  test("null ohne message bzw. bei Unsinn", () => {
    expect(parseUpdate({ update_id: 1 })).toBeNull();
    expect(parseUpdate("kaputt")).toBeNull();
    expect(parseUpdate(null)).toBeNull();
  });
  test("Foto → kind photo, fileId = letzte Größe, text = Bildunterschrift (sonst '')", () => {
    expect(parseUpdate(photoMsg(5, 42, "Was ist das?"))).toEqual({
      updateId: 5, chatId: "42", kind: "photo", text: "Was ist das?", photoFileId: "big",
    });
    expect(parseUpdate(photoMsg(6, 42))).toMatchObject({ kind: "photo", text: "", photoFileId: "big" });
  });
  test("Bild als Dokument → image-document; Sticker und Nachricht ohne Inhalt → other", () => {
    const doc = { update_id: 7, message: { chat: { id: 42 }, document: { file_id: "d", mime_type: "image/jpeg" } } };
    expect(parseUpdate(doc)).toMatchObject({ kind: "image-document" });
    const pdf = { update_id: 8, message: { chat: { id: 42 }, document: { file_id: "d", mime_type: "application/pdf" } } };
    expect(parseUpdate(pdf)).toMatchObject({ kind: "other" });
    expect(parseUpdate({ update_id: 9, message: { chat: { id: 42 }, sticker: {} } })).toMatchObject({ kind: "other", text: "" });
    expect(parseUpdate(msg(10, 42))).toMatchObject({ kind: "other" });
  });
});

describe("telegram webhook", () => {
  test("falsches oder fehlendes Secret → 401, nichts verarbeitet", async () => {
    const { ask, post, sent } = setup();
    expect((await post(msg(1, 42, "Hi"), "falsch")).status).toBe(401);
    expect((await post(msg(2, 42, "Hi"), null)).status).toBe(401);
    expect(ask.calls).toHaveLength(0);
    expect(sent()).toHaveLength(0);
  });

  test("fehlt TELEGRAM_WEBHOOK_SECRET (leer oder nicht gesetzt), lässt auch ein fehlender Header niemanden durch", async () => {
    const empty = setup({ TELEGRAM_WEBHOOK_SECRET: "" });
    expect((await empty.post(msg(1, 42, "Hi"), null)).status).toBe(401);
    const unset = setup({ TELEGRAM_WEBHOOK_SECRET: undefined as unknown as string });
    expect((await unset.post(msg(1, 42, "Hi"), null)).status).toBe(401);
    expect(empty.ask.calls).toHaveLength(0);
    expect(unset.ask.calls).toHaveLength(0);
  });

  test("erlaubter Chat: Frage → ask (telegram-Modus), Antwort per sendMessage an die Chat-ID, Latest gespeichert", async () => {
    const { env, ask, post, sent } = setup();
    const res = await post(msg(1, 42, "Hauptstadt von Peru?"));
    expect(res.status).toBe(200);
    expect(ask.calls).toEqual([{ question: "Hauptstadt von Peru?", mode: "telegram" }]);
    expect(sent()).toEqual([
      {
        url: "https://api.telegram.org/bot123:test-bot-token/sendMessage",
        body: { chat_id: "42", text: "Lima." },
      },
    ]);
    expect(await getLatest(env.STORE)).toMatchObject({ source: "telegram", question: "Hauptstadt von Peru?", text: "Lima." });
  });

  test("fremder Chat: kein ask-Aufruf, kein sendMessage", async () => {
    const { ask, post, sent } = setup();
    await post(msg(1, 999, "Hallo?"));
    await post(msg(2, 999, "/start"));
    expect(ask.calls).toHaveLength(0);
    expect(sent()).toHaveLength(0);
  });

  test("fremde Chats schreiben nichts in den KV-Speicher (sonst könnte jeder das Gratis-Schreiblimit aufbrauchen)", async () => {
    const { env, post } = setup();
    await post(msg(1, 999, "Hallo?"));
    await post(photoMsg(2, 999, "Was ist das?"));
    await post(msg(3, 999, "/id"));
    await post(msg(4, 999, "/start"));
    expect((env.STORE as unknown as { puts: unknown[] }).puts).toHaveLength(0);
  });

  test("/id aus fremdem Chat antwortet mit 'Deine Chat-ID: <id>' und ruft ask nicht auf", async () => {
    const { ask, post, sent } = setup();
    await post(msg(1, 999, "/id"));
    expect(sent().map((s) => s.body)).toEqual([{ chat_id: "999", text: "Deine Chat-ID: 999" }]);
    expect(ask.calls).toHaveLength(0);
  });

  test("/start im erlaubten Chat antwortet mit einer Begrüßung ohne ask", async () => {
    const { ask, post, sent } = setup();
    await post(msg(1, 42, "/start"));
    expect(sent()[0].body.text).toContain("Frage");
    expect(ask.calls).toHaveLength(0);
  });

  test("dasselbe update_id zweimal → genau eine Antwort", async () => {
    const { ask, post, sent } = setup();
    await post(msg(7, 42, "Hi"));
    await post(msg(7, 42, "Hi"));
    expect(ask.calls).toHaveLength(1);
    expect(sent()).toHaveLength(1);
  });

  test("Sticker aus erlaubtem Chat → 'Das verstehe ich noch nicht…', kein ask, Webhook 200", async () => {
    const { ask, post, sent } = setup();
    const res = await post({ update_id: 1, message: { chat: { id: 42 }, sticker: {} } });
    expect(res.status).toBe(200);
    expect(ask.calls).toHaveLength(0);
    expect(sent().map((s) => s.body.text)).toEqual(["Das verstehe ich noch nicht, schick mir Text oder ein Foto."]);
  });

  test("LlmUnavailableError → passender Fehlertext als Antwort, Webhook trotzdem 200", async () => {
    const down = setup({}, new LlmUnavailableError(false));
    expect((await down.post(msg(1, 42, "q"))).status).toBe(200);
    expect(down.sent()[0].body.text).toBe("Gemini ist gerade nicht erreichbar, versuch es gleich nochmal.");
    const limited = setup({}, new LlmUnavailableError(true));
    await limited.post(msg(1, 42, "q"));
    expect(limited.sent()[0].body.text).toBe("Gemini-Limit erreicht, versuch es in ein paar Minuten nochmal.");
  });

  test("Antwort mit 5000 Zeichen wird in Nachrichten von höchstens 4096 Zeichen geteilt", async () => {
    const long = "a".repeat(5000);
    const { post, sent } = setup({}, long);
    await post(msg(1, 42, "q"));
    const texts = sent().map((s) => s.body.text);
    expect(texts.length).toBe(2);
    expect(texts.every((t) => t.length <= 4096)).toBe(true);
    expect(texts.join("")).toBe(long);
  });

  test("Tageslimit erreicht → 'Tageslimit erreicht.' und kein ask-Aufruf", async () => {
    const { ask, post, sent } = setup({ DAILY_LIMIT: "1" });
    await post(msg(1, 42, "eins"));
    await post(msg(2, 42, "zwei"));
    expect(ask.calls).toHaveLength(1);
    expect(sent()[1].body.text).toBe("Tageslimit erreicht.");
  });

  test("Frage länger als 2000 Zeichen → 'Frage zu lang (max. 2000 Zeichen).' ohne ask", async () => {
    const { ask, post, sent } = setup();
    await post(msg(1, 42, "x".repeat(2001)));
    expect(ask.calls).toHaveLength(0);
    expect(sent()[0].body.text).toBe("Frage zu lang (max. 2000 Zeichen).");
  });

  test("sendMessage-Fehler wird geschluckt, Webhook trotzdem 200", async () => {
    const { post } = setup({}, "Lima.", () => new Response("boom", { status: 500 }));
    expect((await post(msg(1, 42, "q"))).status).toBe(200);
  });
});

describe("telegram photos", () => {
  test("Foto mit Bildunterschrift: getFile + Download, ask(Frage, telegram, Bild), Antwort, Latest mit '[Foto] '", async () => {
    const { env, ask, post, sent, urls } = setup({}, "Ein Hund.", photoFetch());
    await post(photoMsg(1, 42, "Was ist das?"));
    expect(urls()).toEqual([
      "https://api.telegram.org/bot123:test-bot-token/getFile?file_id=big",
      "https://api.telegram.org/file/bot123:test-bot-token/photos/file_1.jpg",
      "https://api.telegram.org/bot123:test-bot-token/sendMessage",
    ]);
    expect(ask.calls).toEqual([
      { question: "Was ist das?", mode: "telegram", image: { mimeType: "image/jpeg", base64: "QUJD" } },
    ]);
    expect(sent().map((s) => s.body)).toEqual([{ chat_id: "42", text: "Ein Hund." }]);
    expect(await getLatest(env.STORE)).toMatchObject({ question: "[Foto] Was ist das?", text: "Ein Hund." });
  });

  test("Foto ohne Bildunterschrift → DEFAULT_IMAGE_QUESTION; .png → image/png", async () => {
    const { ask, post } = setup({}, "ok", photoFetch({ filePath: "photos/file_2.png" }));
    await post(photoMsg(1, 42));
    expect(ask.calls[0].question).toBe(DEFAULT_IMAGE_QUESTION);
    expect(ask.calls[0].image?.mimeType).toBe("image/png");
  });

  test("Foto aus fremdem Chat: kein getFile, kein ask, keine Antwort", async () => {
    const { ask, post, sent, urls } = setup({}, "x", photoFetch());
    await post(photoMsg(1, 999, "Hallo"));
    expect(urls()).toHaveLength(0);
    expect(ask.calls).toHaveLength(0);
    expect(sent()).toHaveLength(0);
  });

  test("getFile HTTP 500 → Ladefehler-Meldung ohne Token, kein ask, Webhook 200", async () => {
    const { ask, post, sent } = setup({}, "x", photoFetch({ getFile: new Response("boom", { status: 500 }) }));
    const res = await post(photoMsg(1, 42, "q"));
    expect(res.status).toBe(200);
    expect(ask.calls).toHaveLength(0);
    const text = sent()[0].body.text;
    expect(text).toBe("Das Bild konnte ich nicht laden, versuch es nochmal.");
    expect(text).not.toContain("test-bot-token");
  });

  test("Netzfehler beim Download → Ladefehler-Meldung, kein ask", async () => {
    const { ask, post, sent } = setup({}, "x", photoFetch({ downloadError: true }));
    await post(photoMsg(1, 42, "q"));
    expect(ask.calls).toHaveLength(0);
    expect(sent()[0].body.text).toBe("Das Bild konnte ich nicht laden, versuch es nochmal.");
  });

  test("zu groß laut file_size (kein Download) oder tatsächlicher Länge → Meldung, kein ask", async () => {
    const big = setup({}, "x", photoFetch({ fileSize: 5_000_000 }));
    await big.post(photoMsg(1, 42, "q"));
    expect(big.urls().some((u) => u.includes("/file/bot"))).toBe(false);
    expect(big.sent()[0].body.text).toBe("Das Bild ist zu groß (max. 4 MB).");
    const real = setup({}, "x", photoFetch({ bytes: new Uint8Array(4 * 1024 * 1024 + 1) }));
    await real.post(photoMsg(1, 42, "q"));
    expect(real.sent()[0].body.text).toBe("Das Bild ist zu groß (max. 4 MB).");
    expect(big.ask.calls).toHaveLength(0);
    expect(real.ask.calls).toHaveLength(0);
  });

  test("Bild als Dokument → Hinweis 'als Foto'", async () => {
    const { ask, post, sent } = setup();
    await post({ update_id: 1, message: { chat: { id: 42 }, document: { file_id: "d", mime_type: "image/png" } } });
    expect(ask.calls).toHaveLength(0);
    expect(sent()[0].body.text).toBe("Schick das Bild bitte als Foto, nicht als Datei.");
  });

  test("Bildunterschrift > 2000 Zeichen → 'Frage zu lang…', kein Download", async () => {
    const { ask, post, sent, urls } = setup({}, "x", photoFetch());
    await post(photoMsg(1, 42, "x".repeat(2001)));
    expect(ask.calls).toHaveLength(0);
    expect(urls().some((u) => u.includes("getFile"))).toBe(false);
    expect(sent()[0].body.text).toBe("Frage zu lang (max. 2000 Zeichen).");
  });

  test("Tageslimit erreicht → 'Tageslimit erreicht.', kein getFile", async () => {
    const { ask, post, sent, urls } = setup({ DAILY_LIMIT: "1" }, "ok", photoFetch());
    await post(msg(1, 42, "eins"));
    await post(photoMsg(2, 42, "zwei"));
    expect(ask.calls).toHaveLength(1);
    expect(urls().some((u) => u.includes("getFile"))).toBe(false);
    expect(sent()[1].body.text).toBe("Tageslimit erreicht.");
  });
});
