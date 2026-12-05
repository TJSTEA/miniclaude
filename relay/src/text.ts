const REPLACEMENTS: Record<string, string> = {
  ä: "ae", ö: "oe", ü: "ue", Ä: "Ae", Ö: "Oe", Ü: "Ue", ß: "ss",
  "‘": "'", "’": "'", "‚": "'", "“": '"', "”": '"', "„": '"',
  "…": "...", "–": "-", "—": "-",
};

export function clip(s: string, max: number): string {
  return s.length <= max ? s : s.slice(0, max - 3) + "...";
}

export function toDeviceText(s: string): string {
  return s
    .replace(/[äöüÄÖÜß‘’‚“”„…–—]/g, (c) => REPLACEMENTS[c])
    .replace(/\s+/g, " ")
    .replace(/[^\x20-\x7e]/g, "")
    .replace(/ {2,}/g, " ")
    .trim();
}

export function safeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const x = enc.encode(a);
  const y = enc.encode(b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
