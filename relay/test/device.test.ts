import { describe, expect, test } from "vitest";
import { DEFAULT_DAILY_LIMIT } from "../src/config";
import { handle } from "../src/index";
import { LlmUnavailableError } from "../src/llm";
import { getLatest, saveLatest } from "../src/store";
import { fakeAsk, fakeFetch, makeEnv } from "./helpers";

function setup(envOverrides = {}, reply: string | Error = "Lima.") {
  const env = makeEnv(envOverrides);
  const ask = fakeAsk(reply);
  const deps = { ask, fetch: fakeFetch(), now: () => 1_000 };
  const ctx = { waitUntil: (_p: Promise<unknown>) => {} };
  const call = (path: string, init: RequestInit & { auth?: string | null } = {}) => {
    const { auth = "Bearer test-device-token", ...rest } = init;
    const headers: Record<string, string> = {};
    if (auth) headers.authorization = auth;
    return handle(new Request(`https://relay.test${path}`, { ...rest, headers }), env, ctx, deps);
  };
  const ask$ = (question: unknown, auth?: string | null) =>
    call("/ask", { method: "POST", body: JSON.stringify({ question }), auth });
  return { env, ask, call, ask$ };
}

describe("device endpoints", () => {
  test("GET /health → 200 ohne Auth", async () => {
    const { call } = setup();
    const res = await call("/health", { auth: null });
    expect(res.status).toBe(200);
  });

  test("POST /ask ohne oder mit falschem Bearer → 401 und ask wird nicht aufgerufen", async () => {
    const { ask, ask$ } = setup();
    expect((await ask$("Hallo", null)).status).toBe(401);
    expect((await ask$("Hallo", "Bearer falsch")).status).toBe(401);
    expect(ask.calls).toHaveLength(0);
  });

  test("POST /ask gültig → 200 {text}, ask im device-Modus, Latest gespeichert", async () => {
    const { env, ask, ask$ } = setup();
    const res = await ask$("Hauptstadt von Peru?");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ text: "Lima." });
    expect(ask.calls).toEqual([{ question: "Hauptstadt von Peru?", mode: "device" }]);
    expect(await getLatest(env.STORE)).toEqual({
      id: "1000",
      source: "device",
      question: "Hauptstadt von Peru?",
      text: "Lima.",
      at: 1_000,
    });
  });

  test("POST /ask mit leerer Frage, Frage > 300 Zeichen oder kaputtem JSON → 400, kein ask-Aufruf", async () => {
    const { ask, ask$, call } = setup();
    expect((await ask$("   ")).status).toBe(400);
    expect((await ask$("x".repeat(301))).status).toBe(400);
    expect((await ask$(42)).status).toBe(400);
    expect((await call("/ask", { method: "POST", body: "{kaputt" })).status).toBe(400);
    expect(ask.calls).toHaveLength(0);
  });

  test("POST /ask bei LlmUnavailableError(false) → 502, bei LlmUnavailableError(true) → 429, kein Key im Body", async () => {
    const down = setup({}, new LlmUnavailableError(false));
    const r1 = await down.ask$("q");
    expect(r1.status).toBe(502);
    expect(await r1.json()).toEqual({ error: "llm_unavailable" });
    const limited = setup({}, new LlmUnavailableError(true));
    const r2 = await limited.ask$("q");
    expect(r2.status).toBe(429);
    expect(await r2.json()).toEqual({ error: "llm_rate_limited" });
    expect(JSON.stringify(await (await down.ask$("q")).json())).not.toContain("test-gemini-key");
  });

  test("POST /ask über Tageslimit (DAILY_LIMIT=1, zweiter Aufruf) → 429 {error:'daily_limit'}", async () => {
    const { ask, ask$ } = setup({ DAILY_LIMIT: "1" });
    expect((await ask$("eins")).status).toBe(200);
    const res = await ask$("zwei");
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: "daily_limit" });
    expect(ask.calls).toHaveLength(1);
  });

  test("ungültiges DAILY_LIMIT fällt auf den Standard zurück", async () => {
    const { ask$ } = setup({ DAILY_LIMIT: "viel" });
    expect(DEFAULT_DAILY_LIMIT).toBeGreaterThan(1);
    expect((await ask$("eins")).status).toBe(200);
    expect((await ask$("zwei")).status).toBe(200);
  });

  test("GET /latest ohne gespeicherte Antwort → 204; ohne Bearer → 401", async () => {
    const { call } = setup();
    expect((await call("/latest")).status).toBe(204);
    expect((await call("/latest", { auth: null })).status).toBe(401);
  });

  test("GET /latest zählt nicht gegen das Tageslimit und bleibt nach erreichtem Limit lesbar", async () => {
    const { ask$, call } = setup({ DAILY_LIMIT: "1" });
    await ask$("eins");
    expect((await ask$("zwei")).status).toBe(429);
    for (let i = 0; i < 3; i++) expect((await call("/latest")).status).toBe(200);
  });

  test("GET /latest nach Telegram-Antwort mit Umlauten und 1000 Zeichen → Text ASCII und höchstens 400 Zeichen", async () => {
    const { env, call } = setup();
    await saveLatest(env.STORE, {
      id: "7",
      source: "telegram",
      question: "q",
      text: "ä".repeat(1000),
      at: 1,
    });
    const body = (await (await call("/latest")).json()) as { id: string; source: string; text: string };
    expect(body.id).toBe("7");
    expect(body.source).toBe("telegram");
    expect(body.text.length).toBeLessThanOrEqual(400);
    expect(body.text).toMatch(/^[\x20-\x7e]+$/);
  });

  test("POST /ask liefert dem Gerät ASCII höchstens 400 Zeichen", async () => {
    const { ask$ } = setup({}, "ü".repeat(500));
    const { text } = (await (await ask$("q")).json()) as { text: string };
    expect(text.length).toBeLessThanOrEqual(400);
    expect(text).toMatch(/^[\x20-\x7e]+$/);
  });

  test("fehlt DEVICE_TOKEN (leer oder nicht gesetzt), lässt auch 'Bearer ' ohne Token niemanden durch", async () => {
    const empty = setup({ DEVICE_TOKEN: "" });
    expect((await empty.ask$("q", "Bearer ")).status).toBe(401);
    expect((await empty.call("/latest", { auth: "Bearer " })).status).toBe(401);
    const unset = setup({ DEVICE_TOKEN: undefined as unknown as string });
    expect((await unset.ask$("q", "Bearer ")).status).toBe(401);
    expect(empty.ask.calls).toHaveLength(0);
    expect(unset.ask.calls).toHaveLength(0);
  });

  test("unbekannte Route → 404", async () => {
    const { call } = setup();
    expect((await call("/nirgendwo")).status).toBe(404);
  });
});
