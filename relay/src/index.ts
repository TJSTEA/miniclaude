import { dailyLimit, DEVICE_MAX_QUESTION, DEVICE_TEXT_MAX, type Env } from "./config";
import { LlmUnavailableError, makeAsk, type Ask } from "./llm";
import { getLatest, saveLatest, takeDailySlot } from "./store";
import { handleTelegramUpdate } from "./telegram";
import { clip, safeEqual, toDeviceText } from "./text";

export interface Deps {
  ask: Ask;
  fetch: typeof fetch;
  now: () => number;
}

export interface Ctx {
  waitUntil(p: Promise<unknown>): void;
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

// Sanitize first, then clip: umlauts expand ("ä" -> "ae"), so clipping first could exceed the limit.
const forDevice = (text: string) => clip(toDeviceText(text), DEVICE_TEXT_MAX);

// A missing or empty configured secret must never authorize anyone (fail closed).
function deviceAuthorized(req: Request, env: Env): boolean {
  if (!env.DEVICE_TOKEN) return false;
  const header = req.headers.get("authorization") ?? "";
  return header.startsWith("Bearer ") && safeEqual(header.slice(7), env.DEVICE_TOKEN);
}

async function handleAsk(req: Request, env: Env, deps: Deps): Promise<Response> {
  if (!deviceAuthorized(req, env)) return json({ error: "unauthorized" }, 401);

  let question: unknown;
  try {
    question = ((await req.json()) as { question?: unknown }).question;
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  if (typeof question !== "string" || question.trim() === "" || question.length > DEVICE_MAX_QUESTION) {
    return json({ error: "bad_request" }, 400);
  }

  if (!(await takeDailySlot(env.STORE, deps.now(), dailyLimit(env)))) {
    return json({ error: "daily_limit" }, 429);
  }

  let text: string;
  try {
    text = await deps.ask(question, "device");
  } catch (err) {
    if (err instanceof LlmUnavailableError) {
      return err.rateLimited
        ? json({ error: "llm_rate_limited" }, 429)
        : json({ error: "llm_unavailable" }, 502);
    }
    throw err;
  }

  const at = deps.now();
  await saveLatest(env.STORE, { id: String(at), source: "device", question, text, at });
  return json({ text: forDevice(text) });
}

async function handleLatest(req: Request, env: Env): Promise<Response> {
  if (!deviceAuthorized(req, env)) return json({ error: "unauthorized" }, 401);
  const latest = await getLatest(env.STORE);
  if (!latest) return new Response(null, { status: 204 });
  return json({ id: latest.id, source: latest.source, text: forDevice(latest.text) });
}

async function handleTelegramRoute(req: Request, env: Env, ctx: Ctx, deps: Deps): Promise<Response> {
  const secret = req.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (!env.TELEGRAM_WEBHOOK_SECRET || !safeEqual(secret, env.TELEGRAM_WEBHOOK_SECRET)) {
    return json({ error: "unauthorized" }, 401);
  }
  let update: unknown;
  try {
    update = await req.json();
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  // Answer Telegram immediately; the slow model call runs after the response.
  ctx.waitUntil(
    handleTelegramUpdate(update, env, deps).catch((err) => {
      console.error("telegram update failed", err instanceof Error ? err.name : "unknown");
    }),
  );
  return new Response("ok");
}

export async function handle(req: Request, env: Env, ctx: Ctx, deps: Deps): Promise<Response> {
  const { pathname } = new URL(req.url);
  if (req.method === "GET" && pathname === "/health") return new Response("ok");
  if (req.method === "POST" && pathname === "/ask") return handleAsk(req, env, deps);
  if (req.method === "GET" && pathname === "/latest") return handleLatest(req, env);
  if (req.method === "POST" && pathname === "/telegram") return handleTelegramRoute(req, env, ctx, deps);
  return json({ error: "not_found" }, 404);
}

export default {
  fetch(req: Request, env: Env, ctx: Ctx): Promise<Response> {
    // Workers throw "Illegal invocation" if the global fetch is called with a different `this`.
    const f = globalThis.fetch.bind(globalThis);
    return handle(req, env, ctx, { ask: makeAsk(env, f), fetch: f, now: Date.now });
  },
};
