// Browser checks against the built site (run scripts/build-site.sh first).
// Usage: node site/test/e2e.mjs [screenshot-dir]
import { createRequire } from 'node:module';
import { startServer } from './serve.mjs';

// Playwright is installed globally (not a project dependency); require resolves it, ESM import does not.
const { chromium, devices } = createRequire(import.meta.url)('playwright');

const shots = process.argv[2];
const { server, url } = await startServer('_site');
const browser = await chromium.launch();
let failed = 0;

function check(name, ok, detail = '') {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ` ${detail}`}`);
  if (!ok) failed++;
}

async function openPage(context) {
  const page = await context.newPage();
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP ${e.violatedDirective} ${e.blockedURI}`));
  });
  return { page, problems };
}

try {
  const desktop = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'dark' });
  const { page, problems } = await openPage(desktop);
  await page.goto(url);
  await page.waitForLoadState('networkidle');

  check('guide tab is default', await page.isVisible('#anleitung') && await page.isHidden('#geraet'));
  check('theme follows system (dark)', await page.getAttribute('html', 'data-theme') === 'dark');

  await page.click('#tab-geraet');
  await page.waitForURL(/#geraet$/);
  await page.waitForSelector('#geraet', { state: 'visible', timeout: 2000 }).catch(() => {});
  check('click opens device tab', await page.isVisible('#geraet') && await page.isHidden('#anleitung'));
  check('hash follows tab', new URL(page.url()).hash === '#geraet');
  check('aria-selected follows tab', await page.getAttribute('#tab-geraet', 'aria-selected') === 'true');

  await page.goto(`${url}#anleitung`);
  check('hash opens guide tab', await page.isVisible('#anleitung'));
  await page.goto(`${url}#geraet`);
  check('deep link opens device tab', await page.isVisible('#geraet'));

  await page.click('#theme-toggle');
  check('toggle switches to light', await page.getAttribute('html', 'data-theme') === 'light');
  check('toggle aria-pressed', await page.getAttribute('#theme-toggle', 'aria-pressed') !== null);
  await page.reload();
  check('theme persists after reload', await page.getAttribute('html', 'data-theme') === 'light');

  const swReady = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    return Boolean(reg.active);
  });
  check('service worker active', swReady);

  if (shots) {
    await page.goto(url);
    await page.waitForTimeout(500);  // let the entrance animation finish
    await page.screenshot({ path: `${shots}/desktop-light.png` });
    await page.click('#theme-toggle');
    await page.waitForTimeout(500);  // let the colour transition finish
    await page.screenshot({ path: `${shots}/desktop-dark.png` });
  }
  check('no console errors or CSP violations', problems.length === 0, problems.join(' | '));

  const phone = await browser.newContext({ ...devices['iPhone 13'] });
  const p = await openPage(phone);
  await p.page.goto(url);
  await p.page.waitForLoadState('networkidle');
  const overflow = await p.page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  check('no horizontal overflow on phone', !overflow);
  const header = await p.page.evaluate(() => ['.brand', '.tabs', '#theme-toggle'].map((sel) => {
    const r = document.querySelector(sel).getBoundingClientRect();
    return { sel, left: r.left, right: r.right };
  }));
  const vw = p.page.viewportSize().width;
  const outside = header.filter((h) => h.left < 0 || h.right > vw).map((h) => `${h.sel} ${h.left.toFixed(0)}..${h.right.toFixed(0)} > ${vw}`);
  check('phone: header controls inside viewport', outside.length === 0, outside.join(', '));
  await p.page.waitForTimeout(500);
  if (shots) await p.page.screenshot({ path: `${shots}/phone.png` });
  check('phone: no console errors', p.problems.length === 0, p.problems.join(' | '));
} finally {
  await browser.close();
  server.close();
}

console.log(failed ? `${failed} check(s) failed` : 'all e2e checks passed');
process.exit(failed ? 1 : 0);
