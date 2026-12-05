import { DEFAULT_MODEL, type Env } from "./config";

export type Mode = "device" | "telegram";
export interface ImageInput {
  mimeType: string;
  base64: string;
}
export type Ask = (question: string, mode: Mode, image?: ImageInput) => Promise<string>;

export class LlmUnavailableError extends Error {
  constructor(readonly rateLimited: boolean) {
    super(rateLimited ? "LLM rate limited" : "LLM unavailable");
  }
}

export const REFUSAL_TEXT = "Dazu kann ich nichts sagen.";
export const EMPTY_TEXT = "Keine Antwort erhalten.";

export const SYSTEM_DEVICE =
  "Du bist ein Taschen-Assistent mit winzigem Display. Antworte in der Sprache der Frage, " +
  "in höchstens 150 Zeichen, ohne Markdown, ohne Listen, ohne Emoji. Nur die Antwort, kein Vorgeplänkel.";

export const SYSTEM_TELEGRAM =
  "Du bist ein hilfreicher Alltags-Assistent. Antworte in der Sprache der Frage, knapp und korrekt, " +
  "höchstens etwa 800 Zeichen. Schreibe Klartext ohne Markdown-Formatierung. Ist ein Bild beigefügt, beziehe dich darauf.";

const MAX_OUTPUT_TOKENS = 1024;

interface GeminiResponse {
  promptFeedback?: { blockReason?: string };
  candidates?: {
    finishReason?: string;
    content?: { parts?: { text?: string; thought?: boolean }[] };
  }[];
}

export async function askGemini(
  f: typeof fetch,
  apiKey: string,
  model: string,
  question: string,
  mode: Mode,
  image?: ImageInput,
): Promise<string> {
  const generationConfig: Record<string, unknown> = { maxOutputTokens: MAX_OUTPUT_TOKENS };
  if (model.startsWith("gemini-3")) generationConfig.thinkingConfig = { thinkingLevel: "MINIMAL" };

  let res: Response;
  try {
    res = await f(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: mode === "device" ? SYSTEM_DEVICE : SYSTEM_TELEGRAM }] },
        contents: [
          {
            role: "user",
            parts: image
              ? [{ inlineData: { mimeType: image.mimeType, data: image.base64 } }, { text: question }]
              : [{ text: question }],
          },
        ],
        generationConfig,
      }),
    });
  } catch {
    throw new LlmUnavailableError(false);
  }
  if (!res.ok) throw new LlmUnavailableError(res.status === 429);

  let data: GeminiResponse;
  try {
    data = (await res.json()) as GeminiResponse;
  } catch {
    throw new LlmUnavailableError(false);
  }

  const candidate = data.candidates?.[0];
  if (data.promptFeedback?.blockReason || candidate?.finishReason === "SAFETY") return REFUSAL_TEXT;
  const text = (candidate?.content?.parts ?? [])
    .filter((p) => !p.thought && typeof p.text === "string")
    .map((p) => p.text)
    .join("")
    .trim();
  return text === "" ? EMPTY_TEXT : text;
}

export function makeAsk(env: Env, f: typeof fetch): Ask {
  const model = env.MODEL ?? DEFAULT_MODEL;
  return (question, mode, image) => askGemini(f, env.GEMINI_API_KEY, model, question, mode, image);
}
