import { DEFAULT_IMAGE_QUESTION, dailyLimit, MAX_IMAGE_BYTES, TELEGRAM_MAX_QUESTION, type Env } from "./config";
import type { Deps } from "./index";
import { LlmUnavailableError, type ImageInput } from "./llm";
import { markSeen, saveLatest, takeDailySlot } from "./store";

const TELEGRAM_LIMIT = 4096;

export type UpdateKind = "text" | "photo" | "image-document" | "other";

export interface ParsedUpdate {
  updateId: number;
  chatId: string;
  kind: UpdateKind;
  /** Message text, or the caption of a photo/document; "" otherwise. */
  text: string;
  photoFileId?: string;
}

interface TelegramMessage {
  chat?: { id?: unknown };
  text?: unknown;
  caption?: unknown;
  photo?: { file_id?: unknown }[];
  document?: { mime_type?: unknown };
}

export function parseUpdate(body: unknown): ParsedUpdate | null {
  if (typeof body !== "object" || body === null) return null;
  const u = body as { update_id?: unknown; message?: TelegramMessage };
  const m = u.message;
  const chatId = m?.chat?.id;
  if (typeof u.update_id !== "number" || !m || (typeof chatId !== "number" && typeof chatId !== "string")) {
    return null;
  }
  const base = { updateId: u.update_id, chatId: String(chatId) };
  if (typeof m.text === "string") return { ...base, kind: "text", text: m.text };

  const caption = typeof m.caption === "string" ? m.caption : "";
  // Telegram lists photo sizes ascending; the last one is the largest.
  const biggest = Array.isArray(m.photo) ? m.photo[m.photo.length - 1] : undefined;
  if (biggest && typeof biggest.file_id === "string") {
    return { ...base, kind: "photo", text: caption, photoFileId: biggest.file_id };
  }
  const mime = m.document?.mime_type;
  if (typeof mime === "string" && mime.startsWith("image/")) return { ...base, kind: "image-document", text: caption };
  return { ...base, kind: "other", text: "" };
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function mimeFromPath(path: string): string {
  const ext = path.split(".").pop()?.toLowerCase();
  return ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
}

// Errors carry only fixed codes: the URLs contain the bot token and must never leak.
export async function downloadPhoto(f: typeof fetch, token: string, fileId: string): Promise<ImageInput> {
  try {
    const meta = await f(`https://api.telegram.org/bot${token}/getFile?file_id=${encodeURIComponent(fileId)}`);
    if (!meta.ok) throw new Error("image_download_failed");
    const info = (await meta.json()) as { result?: { file_path?: string; file_size?: number } };
    const path = info.result?.file_path;
    if (!path) throw new Error("image_download_failed");
    if ((info.result?.file_size ?? 0) > MAX_IMAGE_BYTES) throw new Error("image_too_large");
    const file = await f(`https://api.telegram.org/file/bot${token}/${path}`);
    if (!file.ok) throw new Error("image_download_failed");
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.length > MAX_IMAGE_BYTES) throw new Error("image_too_large");
    return { mimeType: mimeFromPath(path), base64: toBase64(bytes) };
  } catch (err) {
    if (err instanceof Error && err.message === "image_too_large") throw err;
    throw new Error("image_download_failed");
  }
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
  const { updateId, chatId, kind, text } = parsed;

  const reply = (t: string) => sendMessage(deps.fetch, env.TELEGRAM_BOT_TOKEN, chatId, t);
  const command = kind === "text" ? text.match(/^\/(\w+)/)?.[1] : undefined;

  // Anyone can message a public bot. Strangers must not cause KV writes (free tier: 1000 writes/day),
  // so everything that touches KV comes after the allow-list check. /id is stateless, hence harmless.
  if (command === "id") return reply(`Deine Chat-ID: ${chatId}`);
  if (chatId !== env.TELEGRAM_ALLOWED_CHAT_ID) return;
  if (!(await markSeen(env.STORE, `tg:${updateId}`))) return;
  if (command === "start") return reply("Hallo! Schick mir einfach eine Frage, ich antworte kurz.");
  if (kind === "other") return reply("Das verstehe ich noch nicht, schick mir Text oder ein Foto.");
  if (kind === "image-document") return reply("Schick das Bild bitte als Foto, nicht als Datei.");
  if (text.length > TELEGRAM_MAX_QUESTION) return reply(`Frage zu lang (max. ${TELEGRAM_MAX_QUESTION} Zeichen).`);

  if (!(await takeDailySlot(env.STORE, deps.now(), dailyLimit(env)))) {
    return reply("Tageslimit erreicht.");
  }

  let image: ImageInput | undefined;
  let question = text;
  if (kind === "photo") {
    try {
      image = await downloadPhoto(deps.fetch, env.TELEGRAM_BOT_TOKEN, parsed.photoFileId!);
    } catch (err) {
      return reply(
        err instanceof Error && err.message === "image_too_large"
          ? "Das Bild ist zu groß (max. 4 MB)."
          : "Das Bild konnte ich nicht laden, versuch es nochmal.",
      );
    }
    question = text.trim() || DEFAULT_IMAGE_QUESTION;
  }

  let answer: string;
  try {
    answer = await deps.ask(question, "telegram", image);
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
  await saveLatest(env.STORE, { id: String(at), source: "telegram", question: image ? `[Foto] ${question}` : question, text: answer, at });
  await reply(answer);
}
