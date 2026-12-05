import { describe, expect, test } from "vitest";
import { clip, safeEqual, toDeviceText } from "../src/text";

describe("text", () => {
  test("toDeviceText ersetzt Umlaute", () => {
    expect(toDeviceText("Grüße: Äpfel, Öl, Übung")).toBe("Gruesse: Aepfel, Oel, Uebung");
  });

  test("toDeviceText entfernt Emoji und normalisiert Zeichen", () => {
    expect(toDeviceText("Hi 😀 “ok” – fertig…\nZeile 2")).toBe('Hi "ok" - fertig... Zeile 2');
  });

  test("clip kürzt mit '...' und lässt kurze Texte unverändert", () => {
    expect(clip("abcdefghij", 8)).toBe("abcde...");
    expect(clip("abc", 8)).toBe("abc");
  });

  test("safeEqual", () => {
    expect(safeEqual("a", "a")).toBe(true);
    expect(safeEqual("a", "b")).toBe(false);
    expect(safeEqual("a", "ab")).toBe(false);
  });
});
