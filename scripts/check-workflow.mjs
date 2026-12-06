#!/usr/bin/env node
// Checks the Pages workflow for the properties a public deploy depends on:
// every action pinned to a full commit SHA, least-privilege permissions,
// tests and the secret scan running before the site is uploaded.
// Text-based on purpose (no YAML dependency); the workflow keeps a simple layout.
import { readFileSync, existsSync } from 'node:fs';

const file = process.argv[2] ?? '.github/workflows/pages.yml';
const BRANCH = 'claude/eloquent-ramanujan-ot1wmk';
const problems = [];

if (!existsSync(file)) {
  console.error(`check-workflow: ${file} missing`);
  process.exit(1);
}
const text = readFileSync(file, 'utf8');
const lines = text.split('\n');

// 1. Every action pinned to owner/repo[/path]@<40 hex>.
const uses = lines.filter((l) => /^\s*(-\s+)?uses:/.test(l));
if (uses.length === 0) problems.push('no actions used (expected checkout, setup-node, upload and deploy)');
for (const l of uses) {
  if (!/uses:\s+[\w.-]+\/[\w./-]+@[0-9a-f]{40}(\s+#.*)?\s*$/.test(l)) problems.push(`not pinned to a commit SHA: ${l.trim()}`);
}

// 2. Top-level permissions exactly contents: read, pages: write, id-token: write.
const start = lines.findIndex((l) => /^permissions:\s*$/.test(l));
if (start < 0) problems.push('no top-level permissions block');
else {
  const perms = {};
  for (let i = start + 1; i < lines.length && /^\s+\S/.test(lines[i]); i++) {
    const m = lines[i].match(/^\s+([\w-]+):\s*(\w+)/);
    if (m) perms[m[1]] = m[2];
  }
  const want = { contents: 'read', pages: 'write', 'id-token': 'write' };
  if (JSON.stringify(Object.entries(perms).sort()) !== JSON.stringify(Object.entries(want).sort())) {
    problems.push(`permissions must be exactly ${JSON.stringify(want)}, got ${JSON.stringify(perms)}`);
  }
}
if (/^[ \t]+permissions:/m.test(text)) problems.push('job-level permissions widen or change the top-level block');

// 3. Triggers: the working branch and manual runs only.
if (!text.includes(BRANCH)) problems.push(`push trigger for ${BRANCH} missing`);
if (!/^[ \t]+workflow_dispatch:/m.test(text)) problems.push('workflow_dispatch trigger missing');
if (/pull_request_target|pull_request:/.test(text)) problems.push('pull request triggers are not allowed (deploys from untrusted code)');

// 4. Order: tests and the secret scan before the upload.
const at = (needle) => text.indexOf(needle);
const upload = at('actions/upload-pages-artifact');
if (upload < 0) problems.push('upload-pages-artifact step missing');
for (const step of ['make -C firmware/sim test', 'npm test', 'make -C firmware/web', 'node --test site/test',
  'node scripts/check-contrast.mjs', 'bash scripts/build-site.sh', 'node scripts/check-secrets.mjs _site']) {
  const i = at(step);
  if (i < 0) problems.push(`step missing: ${step}`);
  else if (upload >= 0 && i > upload) problems.push(`runs after the upload: ${step}`);
}
if (at('node scripts/check-secrets.mjs _site') < at('bash scripts/build-site.sh')) problems.push('secret scan must run after the site build');
if (!/needs:\s*build/.test(text) || !text.includes('actions/deploy-pages')) problems.push('deploy job must need build and use deploy-pages');

if (problems.length) {
  for (const p of problems) console.error(`check-workflow: ${p}`);
  process.exit(1);
}
console.log(`check-workflow: ${file} ok (${uses.length} pinned actions)`);
