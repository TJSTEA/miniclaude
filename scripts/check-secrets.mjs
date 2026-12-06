#!/usr/bin/env node
// Blocks a deploy when the built site contains something that looks like a secret.
// Usage: node scripts/check-secrets.mjs <dir>. Prints file:line and the rule, never the match itself.
import fs from 'node:fs';
import path from 'node:path';

const TEXT = new Set(['.html', '.css', '.js', '.mjs', '.json', '.txt', '.svg', '.webmanifest', '.md', '.xml']);
const PLACEHOLDER_HOST = 'miniclaude-relay.<dein-name>.workers.dev';

const RULES = [
  { name: 'device token (48 hex)', re: /\b[0-9a-f]{48}\b/i },
  { name: 'telegram bot token', re: /\b\d{8,10}:[A-Za-z0-9_-]{35}\b/ },
  { name: 'google api key', re: /AIza[0-9A-Za-z_-]{35}/ },
  { name: 'personal workers.dev address', re: /[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev/gi, allow: (line) => line.replaceAll(PLACEHOLDER_HOST, '') },
];

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(p);
    else if (TEXT.has(path.extname(entry.name).toLowerCase())) yield p;
  }
}

const root = process.argv[2];
if (!root || !fs.existsSync(root)) {
  console.error('usage: check-secrets.mjs <dir>');
  process.exit(2);
}

let hits = 0;
for (const file of walk(root)) {
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, i) => {
    for (const rule of RULES) {
      const subject = rule.allow ? rule.allow(line) : line;
      rule.re.lastIndex = 0;
      if (rule.re.test(subject)) {
        hits++;
        console.error(`${path.relative(root, file)}:${i + 1}: possible ${rule.name}`);
      }
    }
  });
}
if (hits) {
  console.error(`check-secrets: ${hits} finding(s); remove them before publishing.`);
  process.exit(1);
}
console.log('check-secrets: clean');
