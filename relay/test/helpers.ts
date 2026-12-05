import type { Env } from "../src/config";
import type { Ask, ImageInput, Mode } from "../src/llm";

export class FakeKV {
  data = new Map<string, string>();
  puts: { key: string; ttl?: number }[] = [];

  async get(key: string): Promise<string | null> {
    return this.data.get(key) ?? null;
  }

  async put(key: string, value: string, opts?: { expirationTtl?: number }): Promise<void> {
    this.data.set(key, value);
    this.puts.push({ key, ttl: opts?.expirationTtl });
  }

  asKV(): KVNamespace {
    return this as unknown as KVNamespace;
  }
}

export type FetchCall = { url: string; init: RequestInit };

export function fakeFetch(
  handler?: (url: string, init: RequestInit) => Response | Promise<Response>,
) {
  const calls: FetchCall[] = [];
  const fn = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    calls.push({ url, init });
    if (handler) return handler(url, init);
    return new Response('{"ok":true}', { status: 200 });
  }) as typeof fetch & { calls: FetchCall[] };
  fn.calls = calls;
  return fn;
}

export function fakeAsk(reply: string | Error) {
  const calls: { question: string; mode: Mode; image?: ImageInput }[] = [];
  const fn = (async (question: string, mode: Mode, image?: ImageInput) => {
    calls.push({ question, mode, image });
    if (reply instanceof Error) throw reply;
    return reply;
  }) as Ask & { calls: typeof calls };
  fn.calls = calls;
  return fn;
}

export function makeEnv(overrides: Partial<Env> = {}): Env {
  return {
    STORE: new FakeKV().asKV(),
    GEMINI_API_KEY: "test-gemini-key",
    DEVICE_TOKEN: "test-device-token",
    TELEGRAM_BOT_TOKEN: "123:test-bot-token",
    TELEGRAM_WEBHOOK_SECRET: "test-webhook-secret",
    TELEGRAM_ALLOWED_CHAT_ID: "42",
    ...overrides,
  };
}
