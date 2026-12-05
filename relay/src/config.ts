export interface Env {
  STORE: KVNamespace;
  GEMINI_API_KEY: string;
  DEVICE_TOKEN: string;
  TELEGRAM_BOT_TOKEN: string;
  TELEGRAM_WEBHOOK_SECRET: string;
  TELEGRAM_ALLOWED_CHAT_ID: string;
  MODEL?: string;
  DAILY_LIMIT?: string;
}

export const DEFAULT_MODEL = "gemini-3.1-flash-lite";
export const DEFAULT_DAILY_LIMIT = 200;
export const DEVICE_MAX_QUESTION = 300;
export const TELEGRAM_MAX_QUESTION = 2000;
export const DEVICE_TEXT_MAX = 400;
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const DEFAULT_IMAGE_QUESTION = "Beschreibe kurz, was auf dem Bild zu sehen ist.";

export function dailyLimit(env: Env): number {
  const n = Number(env.DAILY_LIMIT);
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_DAILY_LIMIT;
}
