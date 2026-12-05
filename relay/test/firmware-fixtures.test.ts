import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { handle } from "../src/index";
import { LlmUnavailableError } from "../src/llm";
import { saveLatest } from "../src/store";
import { fakeAsk, fakeFetch, makeEnv } from "./helpers";

// The firmware's C++ tests read these files (firmware/sim/fixtures) to check that
// they understand what the real relay sends. Regenerate with UPDATE_FIXTURES=1.
// Tests run with the relay folder as working directory (npm test).
const DIR = join(process.cwd(), "..", "firmware", "sim", "fixtures") + "/";

function setup(envOverrides = {}, reply: string | Error = "Lima.") {
  const env = makeEnv(envOverrides);
  const deps = { ask: fakeAsk(reply), fetch: fakeFetch(), now: () => 1_000 };
  const ctx = { waitUntil: (_p: Promise<unknown>) => {} };
  const call = (path: string, init: RequestInit = {}, auth: string | null = "Bearer test-device-token") => {
    const headers: Record<string, string> = {};
    if (auth) headers.authorization = auth;
    return handle(new Request(`https://relay.test${path}`, { ...init, headers }), env, ctx, deps);
  };
  const ask = (body: unknown = { question: "Hauptstadt von Peru?" }) =>
    call("/ask", { method: "POST", body: JSON.stringify(body) });
  return { env, call, ask };
}

const cases: Record<string, () => Promise<Response>> = {
  ask_ok: () => setup().ask(),
  ask_quotes: () => setup({}, 'Er sagte "Hallo" \\ Ende').ask(),
  ask_tricky_key: () => setup({}, 'x","text":"boese').ask(),
  latest_telegram: async () => {
    const { env, call } = setup();
    await saveLatest(env.STORE, { id: "5", source: "telegram", question: "q", text: "Hallo vom Handy", at: 1 });
    return call("/latest");
  },
  latest_empty: () => setup().call("/latest"),
  unauthorized: () => setup().call("/ask", { method: "POST", body: "{}" }, null),
  bad_request: () => setup().ask({}),
  daily_limit: async () => {
    const { ask } = setup({ DAILY_LIMIT: "1" });
    await ask();
    return ask();
  },
  llm_rate_limited: () => setup({}, new LlmUnavailableError(true)).ask(),
  llm_unavailable: () => setup({}, new LlmUnavailableError(false)).ask(),
};

describe("firmware fixtures match the real relay", () => {
  for (const [name, run] of Object.entries(cases)) {
    test(name, async () => {
      const res = await run();
      const actual = `${res.status}\n${await res.text()}`;
      const file = `${DIR}${name}.txt`;
      if (process.env.UPDATE_FIXTURES === "1") {
        mkdirSync(DIR, { recursive: true });
        writeFileSync(file, actual);
        return;
      }
      expect(readFileSync(file, "utf8")).toBe(actual);
    });
  }
});
