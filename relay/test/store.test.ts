import { describe, expect, test } from "vitest";
import { getLatest, markSeen, saveLatest, takeDailySlot, type Latest } from "../src/store";
import { FakeKV } from "./helpers";

const sample: Latest = {
  id: "1",
  source: "telegram",
  question: "Hauptstadt von Peru?",
  text: "Lima.",
  at: 1000,
};

describe("store", () => {
  test("getLatest gibt null zurück, solange nichts gespeichert ist", async () => {
    expect(await getLatest(new FakeKV().asKV())).toBeNull();
  });

  test("saveLatest dann getLatest liefert dasselbe Objekt", async () => {
    const kv = new FakeKV().asKV();
    await saveLatest(kv, sample);
    expect(await getLatest(kv)).toEqual(sample);
  });

  test("takeDailySlot erlaubt genau `limit` Aufrufe pro UTC-Tag", async () => {
    const kv = new FakeKV().asKV();
    const day1 = Date.UTC(2026, 11, 5, 10);
    expect(await takeDailySlot(kv, day1, 2)).toBe(true);
    expect(await takeDailySlot(kv, day1, 2)).toBe(true);
    expect(await takeDailySlot(kv, day1, 2)).toBe(false);
    const day2 = Date.UTC(2026, 11, 6, 0, 0, 1);
    expect(await takeDailySlot(kv, day2, 2)).toBe(true);
  });

  test("markSeen: erster Aufruf true, zweiter false, Eintrag mit expirationTtl 3600", async () => {
    const fake = new FakeKV();
    const kv = fake.asKV();
    expect(await markSeen(kv, "tg:1")).toBe(true);
    expect(await markSeen(kv, "tg:1")).toBe(false);
    expect(fake.puts.find((p) => p.key === "seen:tg:1")?.ttl).toBe(3600);
  });
});
