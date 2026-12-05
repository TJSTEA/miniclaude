import { describe, expect, test } from "vitest";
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
    f.calls.map((c) => ({ url: c.url, body: JSON.parse(c.init.body as string) as { chat_id: string; text: string } }));
  return { env, ask, post, sent };
}

describe("parseUpdate", () => {
  test("liefert updateId, chatId als String und Text", () => {
    expect(parseUpdate(msg(5, 42, "Hi"))).toEqual({ updateId: 5, chatId: "42", text: "Hi" });
  });
  test("null bei allem ohne message.text", () => {
    expect(parseUpdate(msg(5, 42))).toBeNull();
    expect(parseUpdate({ update_id: 1 })).toBeNull();
    expect(parseUpdate("kaputt")).toBeNull();
    expect(parseUpdate(null)).toBeNull();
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

  test("Update ohne Text (Foto, Sticker) → keine Antwort, kein Absturz", async () => {
    const { ask, post, sent } = setup();
    const res = await post(msg(1, 42));
    expect(res.status).toBe(200);
    expect(ask.calls).toHaveLength(0);
    expect(sent()).toHaveLength(0);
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
