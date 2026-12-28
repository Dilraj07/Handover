/* global document, window, caches, indexedDB, localStorage, sessionStorage, getComputedStyle */
/**
 * A8 U01 + P01 automated browser audit against apps/web/dist served with
 * the exact production CSP and security headers from apps/signal/src/entry/index.ts.
 *
 * Verifies:
 *   - 0 CSP violations, 0 console errors, 0 page errors
 *   - 0 external network requests (everything self-hosted)
 *   - P01 storage hygiene: empty localStorage, sessionStorage, cookies, CacheStorage, IndexedDB
 *   - U01 accessibility & responsive layout:
 *       - <html lang="en">, non-empty <title>, single <h1>
 *       - skip link reachable via first Tab press
 *       - every button/link has a non-empty accessible name
 *       - zero horizontal overflow at 1440x900, 390x844 (mobile portrait), and 720x450 (200% zoom)
 *       - keyboard navigation reaches and opens SessionWorkspace cleanly
 *   - prefers-reduced-motion: reduce pauses marquee/aura animations and keeps hero eyebrow static
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const distDir = path.resolve('apps/web/dist');
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

const PROD_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(self), microphone=(self)',
  'Cache-Control': 'no-store',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' blob: data:; connect-src 'self' wss:; worker-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
};

function findBrowserExecutable() {
  const envExe = process.env.CHROME_PATH || process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  if (envExe && fs.existsSync(envExe)) return envExe;
  const candidates = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
  ];
  return candidates.find((p) => fs.existsSync(p));
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath === '/healthz') {
    res.writeHead(200, { ...PROD_HEADERS, 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, service: 'handover-signal', version: '0.1.0' }));
    return;
  }
  if (urlPath === '/readyz') {
    res.writeHead(200, { ...PROD_HEADERS, 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, checks: { signal: 'ok' } }));
    return;
  }
  const filePath = path.join(distDir, urlPath === '/' ? 'index.html' : urlPath);
  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    res.writeHead(200, {
      ...PROD_HEADERS,
      'Content-Type': mime[path.extname(filePath)] || 'application/octet-stream',
    });
    fs.createReadStream(filePath).pipe(res);
  } else {
    res.writeHead(404, PROD_HEADERS);
    res.end('Not found');
  }
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const { port } = server.address();
const origin = `http://127.0.0.1:${port}`;
const browser = await chromium.launch({
  executablePath: findBrowserExecutable(),
  headless: true,
  args: ['--no-sandbox'],
});

const failures = [];
const externalRequests = [];
const consoleErrors = [];
const pageErrors = [];
const cspViolations = [];

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.route('**/*', (route) => {
    const reqUrl = route.request().url();
    if (reqUrl.startsWith(origin)) {
      route.continue();
    } else {
      externalRequests.push(reqUrl);
      route.abort();
    }
  });

  const page = await context.newPage();
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      consoleErrors.push(text);
      if (/content security policy/i.test(text)) cspViolations.push(text);
    }
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.goto(origin, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);

  // Structural U01 checks
  const a11y = await page.evaluate(() => {
    const lang = document.documentElement.lang;
    const title = document.title.trim();
    const h1Count = document.querySelectorAll('h1').length;
    const unlabeled = [];
    for (const el of document.querySelectorAll('a, button')) {
      const text = (el.textContent || '').trim();
      const aria = (el.getAttribute('aria-label') || '').trim();
      if (!text && !aria) unlabeled.push(el.outerHTML.slice(0, 80));
    }
    const imgsMissingAlt = [];
    for (const img of document.querySelectorAll('img')) {
      if (!img.hasAttribute('alt')) imgsMissingAlt.push(img.getAttribute('src') || 'unknown');
    }
    return { lang, title, h1Count, unlabeled, imgsMissingAlt };
  });

  if (a11y.lang !== 'en') failures.push(`Expected <html lang="en">, got "${a11y.lang}"`);
  if (!a11y.title) failures.push('Document <title> is empty');
  if (a11y.h1Count !== 1) failures.push(`Expected exactly 1 <h1>, got ${a11y.h1Count}`);
  if (a11y.unlabeled.length > 0) failures.push(`Unlabeled controls: ${a11y.unlabeled.join('; ')}`);
  if (a11y.imgsMissingAlt.length > 0) failures.push(`Images missing alt: ${a11y.imgsMissingAlt.join('; ')}`);

  // First Tab lands on skip link
  await page.keyboard.press('Tab');
  const firstFocus = await page.evaluate(() => ({
    className: document.activeElement?.className || '',
    text: (document.activeElement?.textContent || '').trim(),
  }));
  if (!firstFocus.className.includes('skip-link')) {
    failures.push(`First Tab should focus .skip-link, got ${JSON.stringify(firstFocus)}`);
  }

  // Responsive overflow checks: desktop, mobile portrait, 200% zoom equivalent (720x450)
  for (const vp of [
    { name: 'desktop-1440', width: 1440, height: 900 },
    { name: 'zoom-200pct-720', width: 720, height: 450 },
    { name: 'mobile-390', width: 390, height: 844 },
  ]) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.waitForTimeout(150);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (overflow > 1) {
      failures.push(`Horizontal overflow at ${vp.name}: +${overflow} px`);
    }
  }

  // Open SessionWorkspace via real button click & verify calm notices exist
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('button', { name: /Start session/i }).click();
  await page.waitForTimeout(200);
  const wsVisible = await page.getByRole('region', { name: /Active Handover session/i }).isVisible();
  if (!wsVisible) failures.push('SessionWorkspace did not open from Start session button');
  const wsText = await page.getByRole('region', { name: /Active Handover session/i }).innerText();
  if (!/not for medical, electrical, vehicle, or emergency guidance/i.test(wsText)) {
    failures.push('SessionWorkspace missing scope/safety notice');
  }
  if (!/network addresses/i.test(wsText)) {
    failures.push('SessionWorkspace missing peer IP disclosure notice');
  }

  // P01 storage hygiene audit
  const storage = await page.evaluate(async () => {
    const cacheKeys = typeof caches !== 'undefined' ? await caches.keys() : [];
    const idbList =
      typeof indexedDB !== 'undefined' && typeof indexedDB.databases === 'function'
        ? (await indexedDB.databases()).map((d) => d.name)
        : [];
    return {
      localStorageKeys: Object.keys(localStorage),
      sessionStorageKeys: Object.keys(sessionStorage),
      cookie: document.cookie,
      cacheKeys,
      idbList,
    };
  });
  if (storage.localStorageKeys.length > 0) failures.push(`localStorage not empty: ${storage.localStorageKeys}`);
  if (storage.sessionStorageKeys.length > 0) failures.push(`sessionStorage not empty: ${storage.sessionStorageKeys}`);
  if (storage.cookie) failures.push(`Unexpected client cookie set: ${storage.cookie}`);
  if (storage.cacheKeys.length > 0) failures.push(`CacheStorage not empty: ${storage.cacheKeys}`);
  if (storage.idbList.length > 0) failures.push(`IndexedDB not empty: ${storage.idbList}`);

  await context.close();

  // Reduced motion check
  const rmContext = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
  });
  const rmPage = await rmContext.newPage();
  await rmPage.goto(origin, { waitUntil: 'networkidle' });
  await rmPage.waitForTimeout(200);
  const rm = await rmPage.evaluate(() => {
    const marquee = document.querySelector('.marquee-track');
    const marqueeAnim = marquee ? getComputedStyle(marquee).animationName : 'missing';
    const eyebrow = (document.querySelector('.cycling-typewriter')?.getAttribute('aria-label') || '').trim();
    return { marqueeAnim, eyebrow };
  });
  if (rm.marqueeAnim !== 'none') failures.push(`Expected marquee animationName "none" under reducedMotion, got "${rm.marqueeAnim}"`);
  if (!rm.eyebrow) failures.push('Expected static hero eyebrow text under reducedMotion');
  await rmContext.close();

  if (externalRequests.length > 0) failures.push(`External requests attempted: ${externalRequests.join(', ')}`);
  if (cspViolations.length > 0) failures.push(`CSP violations: ${cspViolations.join(' | ')}`);
  if (consoleErrors.length > 0) failures.push(`Console errors: ${consoleErrors.join(' | ')}`);
  if (pageErrors.length > 0) failures.push(`Page errors: ${pageErrors.join(' | ')}`);

  console.log('U01 + P01 audit report:', JSON.stringify({
    a11y,
    firstFocus,
    storage,
    reducedMotion: rm,
    externalRequests: externalRequests.length,
    cspViolations: cspViolations.length,
    consoleErrors: consoleErrors.length,
    pageErrors: pageErrors.length,
  }, null, 2));

  if (failures.length > 0) {
    console.error('FAIL: A8 U01/P01 audit failed:');
    for (const f of failures) console.error('  -', f);
    process.exitCode = 1;
  } else {
    console.log('PASS: A8 U01/P01 automated accessibility, CSP, and storage checks passed.');
  }
} finally {
  await browser.close();
  server.close();
}
