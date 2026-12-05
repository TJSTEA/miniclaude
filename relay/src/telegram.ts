import { dailyLimit, TELEGRAM_MAX_QUESTION, type Env } from "./config";
import type { Deps } from "./index";
import { LlmUnavailableError } from "./llm";
import { markSeen, saveLatest, takeDailySlot } from "./store";

const TELEGRAM_LIMIT = 4096;

export interface ParsedUpdate {
  updateId: number;
  chatId: string;
  text: string;
}

export function parseUpdate(body: unknown): ParsedUpdate | null {
  if (typeof body !== "object" || body === null) return null;
  const u = body as { update_id?: unknown; message?: { chat?: { id?: unknown }; text?: unknown } };
  const chatId = u.message?.chat?.id;
  const text = u.message?.text;
  if (typeof u.update_id !== "number" || (typeof chatId !== "number" && typeof chatId !== "string")) return null;
  if (typeof text !== "string") return null;
  return { updateId: u.update_id, chatId: String(chatId), text };
}

export async function sendMessage(f: typeof fetch, token: string, chatId: string, text: string): Promise<void> {
  for (let i = 0; i < Math.max(text.length, 1); i += TELEGRAM_LIMIT) {
    const res = await f(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: text.slice(i, i + TELEGRAM_LIMIT) }),
    });
    // Status only: never put the URL (it contains the bot token) into an error.
    if (!res.ok) throw new Error(`telegram sendMessage failed: ${res.status}`);
  }
}

export async function handleTelegramUpdate(update: unknown, env: Env, deps: Deps): Promise<void> {
  const parsed = parseUpdate(update);
  if (!parsed) return;
  const { updateId, chatId, text } = parsed;
  if (!(await markSeen(env.STORE, `tg:${updateId}`))) return;

  const reply = (t: string) => sendMessage(deps.fetch, env.TELEGRAM_BOT_TOKEN, chatId, t);
  const command = text.match(/^\/(\w+)/)?.[1];

  if (command === "id") return reply(`Deine Chat-ID: ${chatId}`);
  if (chatId !== env.TELEGRAM_ALLOWED_CHAT_ID) return;
  if (command === "start") return reply("Hallo! Schick mir einfach eine Frage, ich antworte kurz.");
  if (text.length > TELEGRAM_MAX_QUESTION) return reply(`Frage zu lang (max. ${TELEGRAM_MAX_QUESTION} Zeichen).`);

  if (!(await takeDailySlot(env.STORE, deps.now(), dailyLimit(env)))) {
    return reply("Tageslimit erreicht.");
  }

  let answer: string;
  try {
    answer = await deps.ask(text, "telegram");
  } catch (err) {
    if (err instanceof LlmUnavailableError) {
      return reply(
        err.rateLimited
          ? "Gemini-Limit erreicht, versuch es in ein paar Minuten nochmal."
          : "Gemini ist gerade nicht erreichbar, versuch es gleich nochmal.",
      );
    }
    throw err;
  }

  const at = deps.now();
  await saveLatest(env.STORE, { id: String(at), source: "telegram", question: text, text: answer, at });
  await reply(answer);
}
