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
  // Guide: copy button, table of contents, chapters fade in.
  await desktop.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(url).origin });
  await page.goto(`${url}#relay`);
  const firstCode = page.locator('#relay pre').first();
  await page.locator('#relay .copy').first().click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  check('copy button writes the command', copied === (await firstCode.textContent()) && copied.startsWith('git clone'), copied);
  check('copy button confirms', (await page.locator('#relay .copy').first().textContent()) === 'Kopiert');
  check('announcement for screen readers', (await page.waitForFunction(() => document.getElementById('announce').textContent).then(() => true, () => false)));
  check('every command has a copy button', await page.locator('.chapter pre').count() === await page.locator('.chapter .copy').count());

  await page.click('#toc a[href="#akku"]');
  await page.waitForURL(/#akku$/);
  await page.waitForTimeout(300);
  const top = await page.evaluate(() => document.getElementById('akku').getBoundingClientRect().top);
  check('toc link scrolls to chapter', top >= 0 && top < 200, `top=${top}`);
  check('toc link keeps guide tab', await page.isVisible('#anleitung'));
  check('toc marks current chapter', await page.getAttribute('#toc a[href="#akku"]', 'aria-current') === 'true');
  check('chapter in view is revealed', (await page.getAttribute('#akku', 'class')).includes('is-visible'));

  await page.goto(`${url}#bedienung`);
  await page.locator('#bedienung .screens img').last().scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  const broken = await page.evaluate(() => [...document.querySelectorAll('#anleitung img')]
    .filter((img) => !(img.complete && img.naturalWidth > 0)).map((img) => img.getAttribute('src')));
  check('guide images load', broken.length === 0, broken.join(', '));

  check('no console errors or CSP violations', problems.length === 0, problems.join(' | '));

  const phone = await browser.newContext({ ...devices['iPhone 13'] });
  const p = await openPage(phone);
  await p.page.goto(url);
  await p.page.waitForLoadState('networkidle');
  const overflow = await p.page.evaluate(() => document.documentElement.scrollWidth > screen.width);
  check('no horizontal overflow on phone', !overflow);
  const header = await p.page.evaluate(() => ['.brand', '.tabs', '#theme-toggle'].map((sel) => {
    const r = document.querySelector(sel).getBoundingClientRect();
    return { sel, left: r.left, right: r.right };
  }));
  const vw = 390;  // iPhone 13 screen width; the layout viewport grows with overflowing content
  const outside = header.filter((h) => h.left < 0 || h.right > vw).map((h) => `${h.sel} ${h.left.toFixed(0)}..${h.right.toFixed(0)} > ${vw}`);
  check('phone: header controls inside viewport', outside.length === 0, outside.join(', '));
  // Touch targets: standalone controls at least 44 x 44 CSS px on touch screens.
  const smallTargets = async () => p.page.evaluate(() => [...document.querySelectorAll('.brand, .tab, #theme-toggle, .chip, .key, .copy')]
    .filter((e) => e.offsetParent)
    .map((e) => { const r = e.getBoundingClientRect(); return `${(e.textContent.trim() || e.getAttribute('aria-label') || e.className).slice(0, 20)} ${Math.round(r.width)}x${Math.round(r.height)}`; })
    .filter((s) => { const [w, h] = s.split(' ').pop().split('x').map(Number); return w < 44 || h < 44; }));
  const smallGuide = await smallTargets();
  const cramped = await p.page.evaluate(() => [...document.querySelectorAll('.code')].filter((w) =>
    w.querySelector('pre').getBoundingClientRect().bottom - w.querySelector('.copy').getBoundingClientRect().bottom < 4).length);
  check('phone: copy buttons sit inside their code blocks with a margin', cramped === 0, `${cramped} cramped`);
  await p.page.click('#tab-geraet');
  await p.page.waitForSelector('#device[data-state="ready"]', { timeout: 20000 });
  const smallDevice = await smallTargets();
  check('phone: touch targets at least 44 px', smallGuide.length + smallDevice.length === 0, [...new Set([...smallGuide, ...smallDevice])].join(', '));
  await p.page.click('#tab-anleitung');
  await p.page.waitForTimeout(500);
  if (shots) await p.page.screenshot({ path: `${shots}/phone.png` });
  check('phone: no console errors', p.problems.length === 0, p.problems.join(' | '));

  // ---------- Device tab ----------
  const dctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'dark' });
  const d = await openPage(dctx);
  const requests = [];
  d.page.on('request', (r) => requests.push(r.url()));
  await d.page.goto(`${url}?debug`);
  await d.page.waitForLoadState('networkidle');
  check('3D code not loaded for the guide', !requests.some((u) => /three\.(module|core)\.js|device\.wasm|device3d\.js/.test(u)));
  await d.page.click('#tab-geraet');
  await d.page.waitForSelector('#device[data-state="ready"]', { timeout: 20000 });
  check('3D code loaded when the tab opens', requests.some((u) => u.endsWith('three.core.js')) && requests.some((u) => u.endsWith('device.wasm')));
  const screenText = () => d.page.textContent('[data-display-text]');
  const firstLine = async () => (await screenText()).split('\n')[0];
  check('display shows the menu', (await screenText()).includes('> Frage tippen'));

  await d.page.click('[data-key="1"]');
  await d.page.waitForTimeout(120);
  await d.page.click('[data-key="4"]');
  const quick = await d.page.waitForFunction(() => document.querySelector('[data-display-text]').textContent.startsWith('Schnellfragen'), null, { timeout: 2000 }).then(() => true, () => false);
  check('keypad Down then OK opens Schnellfragen', quick, await screenText());

  await d.page.click('[data-action="reset"]');
  await d.page.waitForTimeout(150);
  check('Neu starten returns to the menu', (await firstLine()).startsWith('MINICLAUDE') && (await screenText()).includes('> Frage tippen'));

  const ok = await d.page.evaluate(() => window.__mcDevice.keyScreenPos('OK'));
  await d.page.mouse.click(ok.x, ok.y);
  const editor = await d.page.waitForFunction(() => document.querySelector('[data-display-text]').textContent.startsWith('Frage'), null, { timeout: 2000 }).then(() => true, () => false);
  check('clicking the 3D OK key opens the editor', editor, await screenText());

  await d.page.click('[data-action="reset"]');
  await d.page.locator('#device h1').click();  // focus outside buttons, like a user would
  await d.page.keyboard.down('ArrowDown');
  await d.page.waitForTimeout(60);
  await d.page.keyboard.up('ArrowDown');
  const moved = await d.page.waitForFunction(() => document.querySelector('[data-display-text]').textContent.includes('> Schnellfragen'), null, { timeout: 2000 }).then(() => true, () => false);
  check('keyboard ArrowDown moves the selection', moved, await screenText());

  const before = await d.page.evaluate(() => window.__mcRenders);
  await d.page.click('[data-camera="explode"]');
  await d.page.waitForTimeout(900);
  check('Explosion is selected and animates', await d.page.getAttribute('[data-camera="explode"]', 'aria-pressed') === 'true'
    && (await d.page.evaluate(() => window.__mcRenders)) > before + 5);
  if (shots) await d.page.screenshot({ path: `${shots}/device-desktop-dark-explode.png` });
  await d.page.click('[data-camera="angle"]');
  await d.page.waitForTimeout(900);
  if (shots) await d.page.screenshot({ path: `${shots}/device-desktop-dark.png` });

  await d.page.click('#tab-anleitung');
  await d.page.waitForURL(/#anleitung$/);
  await d.page.click('#tab-geraet');
  await d.page.waitForURL(/#geraet$/);
  await d.page.waitForSelector('#device canvas', { state: 'visible', timeout: 2000 }).catch(() => {});
  check('device survives switching tabs', (await screenText()).length > 0 && await d.page.isVisible('#device canvas'));
  check('device: no console errors or CSP violations', d.problems.length === 0, d.problems.join(' | '));
  await dctx.close();

  // Idle: with reduced motion nothing is rendered while nobody touches the device.
  const ictx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  const idle = await openPage(ictx);
  await idle.page.goto(`${url}?debug#geraet`);
  await idle.page.waitForSelector('#device[data-state="ready"]', { timeout: 20000 });
  await idle.page.waitForTimeout(500);
  const r0 = await idle.page.evaluate(() => window.__mcRenders);
  await idle.page.waitForTimeout(2000);
  const r1 = await idle.page.evaluate(() => window.__mcRenders);
  check('idle with reduced motion renders nothing for 2 s', r0 > 0 && r1 === r0, `${r0} -> ${r1}`);
  await ictx.close();

  // Direct load of #geraet: the panel paints at once (no entrance animation) and the 3D code
  // is fetched only after the first paint, so it never delays the first content.
  const lctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const direct = await openPage(lctx);
  await direct.page.goto(`${url}#geraet`);
  await direct.page.waitForSelector('#device[data-state="ready"]', { timeout: 20000 });
  check('direct load of #geraet: no entrance animation', !(await direct.page.$eval('#geraet', (p) => p.classList.contains('is-entering'))));
  const order = await direct.page.evaluate(() => {
    const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime;
    const three = performance.getEntriesByType('resource').find((e) => e.name.endsWith('three.core.js'))?.startTime;
    return { fcp, three };
  });
  check('direct load of #geraet: 3D code requested after first paint', order.fcp > 0 && order.three > order.fcp, JSON.stringify(order));
  await lctx.close();

  // The whole device stays inside the canvas in every camera view, on phone, tablet and desktop.
  for (const [label, opts] of [['phone', devices['iPhone 13']], ['tablet', devices['iPad Mini']], ['desktop', { viewport: { width: 1280, height: 800 } }]]) {
    const fctx = await browser.newContext({ ...opts, reducedMotion: 'reduce' });
    const fit = await openPage(fctx);
    await fit.page.goto(`${url}?debug#geraet`);
    await fit.page.waitForSelector('#device[data-state="ready"]', { timeout: 20000 });
    for (const view of ['angle', 'front', 'explode']) {
      await fit.page.click(`[data-camera="${view}"]`);
      await fit.page.waitForTimeout(300);
      const b = await fit.page.evaluate(() => window.__mcDevice.boundsOnScreen());
      const inside = b.left >= 0 && b.top >= 0 && b.right <= b.width && b.bottom <= b.height;
      check(`${label}: whole device visible in view ${view}`, inside, JSON.stringify(b));
    }
    await fctx.close();
  }

  if (shots) {
    for (const [name, opts] of [['device-desktop-light', { viewport: { width: 1280, height: 800 }, colorScheme: 'light' }],
      ['device-phone-dark', { ...devices['iPhone 13'], colorScheme: 'dark' }], ['device-phone-light', { ...devices['iPhone 13'], colorScheme: 'light' }]]) {
      const ctx = await browser.newContext({ ...opts, reducedMotion: 'reduce' });
      const pg = await ctx.newPage();
      await pg.goto(`${url}#geraet`);
      await pg.waitForSelector('#device[data-state="ready"]', { timeout: 20000 });
      await pg.waitForTimeout(300);
      await pg.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
      if (name === 'device-phone-dark') {
        await pg.click('[data-camera="explode"]');
        await pg.waitForTimeout(300);
        await pg.screenshot({ path: `${shots}/${name}-explode.png` });
      }
      await ctx.close();
    }
  }

  if (shots) {
    // Full-page shots of the guide in both themes; reduced motion so nothing is mid-animation.
    for (const [name, opts] of [['guide-desktop', { viewport: { width: 1280, height: 800 } }], ['guide-phone', devices['iPhone 13']]]) {
      for (const theme of ['dark', 'light']) {
        const ctx = await browser.newContext({ ...opts, reducedMotion: 'reduce', colorScheme: theme });
        const pg = await ctx.newPage();
        await pg.goto(url);
        await pg.waitForLoadState('networkidle');
        await pg.evaluate(() => Promise.all([...document.images].map((img) => {
          img.loading = 'eager';
          return img.complete ? null : new Promise((ok) => { img.onload = img.onerror = ok; });
        })));
        await pg.screenshot({ path: `${shots}/${name}-${theme}.png`, fullPage: true });
        await ctx.close();
      }
    }
  }
} finally {
  await browser.close();
  server.close();
}

console.log(failed ? `${failed} check(s) failed` : 'all e2e checks passed');
process.exit(failed ? 1 : 0);
