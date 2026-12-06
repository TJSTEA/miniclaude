import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const script = new URL('../../scripts/check-secrets.mjs', import.meta.url).pathname;

function scan(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mc-secrets-'));
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), content);
  }
  const r = spawnSync(process.execPath, [script, dir], { encoding: 'utf8' });
  fs.rmSync(dir, { recursive: true, force: true });
  return { code: r.status, out: r.stdout + r.stderr };
}

const hexToken = 'a3f9c2d4e5b6a7980f1e2d3c4b5a69788796a5b4c3d2e1f0';  // 48 hex, made up
const botToken = '123456789:AAHfakefakefakefakefakefakefakefake';  // shape only, made up

test('clean_dir_passes', () => {
  const r = scan({ 'index.html': '<p>https://miniclaude-relay.<dein-name>.workers.dev</p>' });
  assert.equal(r.code, 0, r.out);
});

test('device_token_blocks_without_echo', () => {
  const r = scan({ 'js/app.js': `const t = "${hexToken}";` });
  assert.equal(r.code, 1);
  assert.match(r.out, /app\.js:1/);
  assert.ok(!r.out.includes(hexToken), 'the secret itself must not be printed');
});

test('telegram_token_blocks', () => {
  const r = scan({ 'a.txt': `token ${botToken}` });
  assert.equal(r.code, 1);
  assert.match(r.out, /a\.txt:1/);
  assert.ok(!r.out.includes(botToken));
});

test('google_key_blocks', () => {
  const r = scan({ 'a.json': '{"k":"AIzaSyFAKEfakeFAKEfakeFAKEfakeFAKEfake12"}' });
  assert.equal(r.code, 1);
  assert.match(r.out, /a\.json:1/);
});

test('real_worker_url_blocks', () => {
  const r = scan({ 'index.html': 'https://miniclaude-relay.someone.workers.dev/ask' });
  assert.equal(r.code, 1);
  assert.match(r.out, /index\.html:1/);
});

test('binary_files_ignored', () => {
  const r = scan({ 'wasm/device.wasm': hexToken });
  assert.equal(r.code, 0, r.out);
});
