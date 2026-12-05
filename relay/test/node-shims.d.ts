// Minimal typings for the few Node APIs used by test/firmware-fixtures.test.ts.
// (Full @types/node would clash with @cloudflare/workers-types in src/.)
declare module "node:fs" {
  export function readFileSync(path: string, encoding: "utf8"): string;
  export function writeFileSync(path: string, data: string): void;
  export function mkdirSync(path: string, options: { recursive: boolean }): void;
}
declare module "node:path" {
  export function join(...parts: string[]): string;
}
