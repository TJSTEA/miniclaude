export interface Latest {
  id: string;
  source: "device" | "telegram";
  question: string;
  text: string;
  at: number;
}

const LATEST_KEY = "latest";
const DAY_TTL_SECONDS = 2 * 24 * 60 * 60;
const SEEN_TTL_SECONDS = 3600;

export async function saveLatest(kv: KVNamespace, latest: Latest): Promise<void> {
  await kv.put(LATEST_KEY, JSON.stringify(latest));
}

export async function getLatest(kv: KVNamespace): Promise<Latest | null> {
  const raw = await kv.get(LATEST_KEY);
  return raw === null ? null : (JSON.parse(raw) as Latest);
}

// Not atomic (KV has no transactions); good enough as a cost brake for one device.
export async function takeDailySlot(kv: KVNamespace, now: number, limit: number): Promise<boolean> {
  const key = `daily:${new Date(now).toISOString().slice(0, 10)}`;
  const used = Number((await kv.get(key)) ?? "0");
  if (used >= limit) return false;
  await kv.put(key, String(used + 1), { expirationTtl: DAY_TTL_SECONDS });
  return true;
}

export async function markSeen(kv: KVNamespace, key: string): Promise<boolean> {
  const full = `seen:${key}`;
  if ((await kv.get(full)) !== null) return false;
  await kv.put(full, "1", { expirationTtl: SEEN_TTL_SECONDS });
  return true;
}
