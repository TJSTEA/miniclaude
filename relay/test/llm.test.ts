import { describe, expect, test } from "vitest";
import { DEFAULT_MODEL } from "../src/config";
import {
  askGemini,
  EMPTY_TEXT,
  LlmUnavailableError,
  makeAsk,
  REFUSAL_TEXT,
  SYSTEM_DEVICE,
  SYSTEM_TELEGRAM,
} from "../src/llm";
import { fakeFetch, makeEnv } from "./helpers";

const KEY = "SECRETKEY";

function gemini(body: unknown, status = 200) {
  return fakeFetch(() => new Response(JSON.stringify(body), { status }));
}

function textReply(text: string, extra: Record<string, unknown> = {}) {
  return { candidates: [{ content: { parts: [{ text }] }, finishReason: "STOP", ...extra }] };
}

function sentBody(f: ReturnType<typeof fakeFetch>) {
  return JSON.parse(f.calls[0].init.body as string);
}

describe("askGemini", () => {
  test("POST auf .../v1beta/models/<model>:generateContent, Key nur im Header x-goog-api-key", async () => {
    const f = gemini(textReply("Lima."));
    await askGemini(f, KEY, "gemini-3.1-flash-lite", "Hauptstadt von Peru?", "device");
    const call = f.calls[0];
    expect(call.url).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent",
    );
    expect(call.init.method).toBe("POST");
    expect((call.init.headers as Record<string, string>)["x-goog-api-key"]).toBe(KEY);
    expect(call.url).not.toContain(KEY);
  });

  test("Body: systemInstruction, genau eine user-Nachricht mit der Frage, maxOutputTokens 1024", async () => {
    const f = gemini(textReply("ok"));
    await askGemini(f, KEY, "gemini-3.1-flash-lite", "Frage?", "device");
    const body = sentBody(f);
    expect(body.systemInstruction.parts[0].text).toBe(SYSTEM_DEVICE);
    expect(body.contents).toEqual([{ role: "user", parts: [{ text: "Frage?" }] }]);
    expect(body.generationConfig.maxOutputTokens).toBe(1024);
  });

  test("gemini-3*-Modell sendet thinkingConfig.thinkingLevel MINIMAL, gemini-2.5-* sendet kein thinkingConfig", async () => {
    const f3 = gemini(textReply("ok"));
    await askGemini(f3, KEY, "gemini-3.1-flash-lite", "q", "device");
    expect(sentBody(f3).generationConfig.thinkingConfig).toEqual({ thinkingLevel: "MINIMAL" });
    const f25 = gemini(textReply("ok"));
    await askGemini(f25, KEY, "gemini-2.5-flash-lite", "q", "device");
    expect(sentBody(f25).generationConfig.thinkingConfig).toBeUndefined();
  });

  test("device-Modus: Systemprompt verlangt max. 150 Zeichen, kein Markdown, Sprache der Frage", () => {
    expect(SYSTEM_DEVICE).toContain("150");
    expect(SYSTEM_DEVICE).toContain("Markdown");
    expect(SYSTEM_DEVICE).toContain("Sprache der Frage");
  });

  test("telegram-Modus: Systemprompt verlangt knappe Antwort (max. ca. 800 Zeichen), Klartext", async () => {
    expect(SYSTEM_TELEGRAM).toContain("800");
    expect(SYSTEM_TELEGRAM).toContain("Klartext");
    const f = gemini(textReply("ok"));
    await askGemini(f, KEY, "gemini-3.1-flash-lite", "q", "telegram");
    expect(sentBody(f).systemInstruction.parts[0].text).toBe(SYSTEM_TELEGRAM);
  });

  test("verbindet text-Parts des ersten Candidates, ignoriert Parts mit thought: true, trimmt", async () => {
    const f = gemini({
      candidates: [
        {
          content: {
            parts: [{ text: "geheim", thought: true }, { text: "  Hallo " }, { text: "Welt  " }],
          },
          finishReason: "STOP",
        },
      ],
    });
    expect(await askGemini(f, KEY, "m", "q", "device")).toBe("Hallo Welt");
  });

  test("promptFeedback.blockReason gesetzt oder finishReason SAFETY → REFUSAL_TEXT", async () => {
    const blocked = gemini({ promptFeedback: { blockReason: "SAFETY" } });
    expect(await askGemini(blocked, KEY, "m", "q", "device")).toBe(REFUSAL_TEXT);
    const safety = gemini({ candidates: [{ finishReason: "SAFETY" }] });
    expect(await askGemini(safety, KEY, "m", "q", "device")).toBe(REFUSAL_TEXT);
  });

  test("keine Candidates/Textparts → EMPTY_TEXT", async () => {
    expect(await askGemini(gemini({}), KEY, "m", "q", "device")).toBe(EMPTY_TEXT);
    const onlyThought = gemini({
      candidates: [{ content: { parts: [{ text: "x", thought: true }] }, finishReason: "STOP" }],
    });
    expect(await askGemini(onlyThought, KEY, "m", "q", "device")).toBe(EMPTY_TEXT);
  });

  test("finishReason MAX_TOKENS → liefert den vorhandenen Text", async () => {
    const f = gemini(textReply("Teilantwort", { finishReason: "MAX_TOKENS" }));
    expect(await askGemini(f, KEY, "m", "q", "device")).toBe("Teilantwort");
  });

  test("HTTP 429 → rateLimited true; HTTP 500 und Netzfehler → rateLimited false", async () => {
    const rate = await askGemini(gemini({}, 429), KEY, "m", "q", "device").catch((e) => e);
    expect(rate).toBeInstanceOf(LlmUnavailableError);
    expect(rate.rateLimited).toBe(true);
    const server = await askGemini(gemini({}, 500), KEY, "m", "q", "device").catch((e) => e);
    expect(server).toBeInstanceOf(LlmUnavailableError);
    expect(server.rateLimited).toBe(false);
    const net = fakeFetch(() => {
      throw new TypeError("network down");
    });
    const netErr = await askGemini(net, KEY, "m", "q", "device").catch((e) => e);
    expect(netErr).toBeInstanceOf(LlmUnavailableError);
    expect(netErr.rateLimited).toBe(false);
  });

  test("Fehlermeldung enthält den API-Key nicht", async () => {
    const failing = fakeFetch(() => new Response(`bad key ${KEY}`, { status: 400 }));
    const err = await askGemini(failing, KEY, "m", "q", "device").catch((e) => e);
    expect(err).toBeInstanceOf(LlmUnavailableError);
    expect(String(err.message)).not.toContain(KEY);
  });
});

describe("makeAsk", () => {
  test("nutzt MODEL aus Env, sonst DEFAULT_MODEL, und den Key aus GEMINI_API_KEY", async () => {
    const f = gemini(textReply("ok"));
    await makeAsk(makeEnv({ GEMINI_API_KEY: KEY }), f)("q", "device");
    expect(f.calls[0].url).toContain(`/models/${DEFAULT_MODEL}:`);
    expect((f.calls[0].init.headers as Record<string, string>)["x-goog-api-key"]).toBe(KEY);
    const f2 = gemini(textReply("ok"));
    await makeAsk(makeEnv({ MODEL: "gemini-x" }), f2)("q", "telegram");
    expect(f2.calls[0].url).toContain("/models/gemini-x:");
  });
});

describe("askGemini mit Bild", () => {
  const image = { mimeType: "image/jpeg", base64: "QUJD" };

  test("mit Bild: contents[0].parts = [{inlineData:{mimeType,data}}, {text: Frage}]", async () => {
    const f = gemini(textReply("Ein Hund."));
    await askGemini(f, KEY, "gemini-3.1-flash-lite", "Was ist das?", "telegram", image);
    expect(sentBody(f).contents).toEqual([
      {
        role: "user",
        parts: [{ inlineData: { mimeType: "image/jpeg", data: "QUJD" } }, { text: "Was ist das?" }],
      },
    ]);
  });

  test("ohne Bild: parts bleibt [{text: Frage}]", async () => {
    const f = gemini(textReply("ok"));
    await askGemini(f, KEY, "gemini-3.1-flash-lite", "Hallo", "telegram");
    expect(sentBody(f).contents[0].parts).toEqual([{ text: "Hallo" }]);
  });

  test("makeAsk reicht das Bild an Gemini durch", async () => {
    const f = gemini(textReply("ok"));
    await makeAsk(makeEnv(), f)("Was ist das?", "telegram", image);
    expect(sentBody(f).contents[0].parts[0]).toEqual({ inlineData: { mimeType: "image/jpeg", data: "QUJD" } });
  });

  test("SYSTEM_TELEGRAM verweist auf ein beigefügtes Bild", () => {
    expect(SYSTEM_TELEGRAM).toContain("Bild");
  });
});
