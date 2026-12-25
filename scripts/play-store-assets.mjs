// Makes the pictures the Google Play listing asks for, into brand/play-store/:
//   screenshot-1…7.jpg   phone screenshots, 1080 x 1920
//   feature-graphic.jpg  the banner at the top of the listing, 1024 x 500
//   icon-512.png         the store icon (a copy of public/icons/icon-512.png)
// The screenshots are taken from demo mode, so they show the sample data and no real customer.
//   npm run store-assets
import { spawn } from 'node:child_process';
import { copyFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'brand', 'play-store');
const PORT = 4192;
const base = `http://localhost:${PORT}`;

/** [who, address, file name, what to do before the picture is taken] */
const SHOTS = [
  [null, '/', 'screenshot-1-welcome', null],
  ['customer', '/dashboard', 'screenshot-2-my-projects', null],
  ['customer', '/dashboard/projects/p1', 'screenshot-3-compare-quotations', (page) => toTop(page, /quotations received/)],
  ['customer', '/dashboard/projects/p2', 'screenshot-4-track-your-order', null],
  ['customer', '/dashboard?new=1', 'screenshot-5-start-a-project', (page) => page.getByRole('heading', { name: 'What are you making?' }).waitFor()],
  ['customer', '/dashboard/designs/d2', 'screenshot-6-hire-a-designer', (page) => toTop(page, /proposals received/)],
  ['partner', '/partner/opportunities', 'screenshot-7-for-printing-partners', null],
];

/** Scrolls so this heading sits just under the app's top bar. */
async function toTop(page, name) {
  // Twice: parts of the page above the heading can still arrive and push it down after the first go.
  for (let i = 0; i < 2; i++) {
    await page.getByRole('heading', { name }).evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 84));
    await page.waitForTimeout(600);
  }
}

await mkdir(out, { recursive: true });

const server = spawn('npx', ['vite', '--mode', 'demo', '--port', String(PORT), '--strictPort'], { cwd: root, shell: true, stdio: 'ignore' });
const stopServer = () => {
  // On Windows the server is a grandchild of the shell, so the whole tree is ended by process id.
  if (process.platform === 'win32') spawn('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' });
  else server.kill();
};

try {
  for (let i = 0; ; i++) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {
      /* not up yet */
    }
    if (i > 120) throw new Error('The demo server did not start.');
    await new Promise((r) => setTimeout(r, 500));
  }

  const browser = await chromium.launch();
  for (const [role, address, name, before] of SHOTS) {
    const context = await browser.newContext({
      viewport: { width: 360, height: 640 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
      locale: 'en-PH',
      timezoneId: 'Asia/Manila',
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
      storageState: { cookies: [], origins: role ? [{ origin: base, localStorage: [{ name: 'printair.demo.role', value: role }] }] : [] },
    });
    const page = await context.newPage();
    await page.goto(base + address);
    await page.getByRole('heading').first().waitFor();
    // Wait for the placeholders and loaders to go, as the end-to-end tests do.
    await page.waitForFunction(() => !document.querySelector('.skeleton, span[role="status"][aria-label]'));
    // Not part of the real app: the demo switcher, and the "install" strip the Play app never shows.
    const dismiss = page.getByRole('button', { name: 'Dismiss' });
    // When a sheet is open over the page the strip is covered anyway, so a blocked click is fine.
    if (await dismiss.count()) await dismiss.first().click({ timeout: 1500 }).catch(() => {});
    await page.evaluate(() => {
      const demo = document.querySelector('button[aria-label^="Demo"]');
      if (demo?.parentElement) demo.parentElement.style.display = 'none';
      window.scrollTo(0, 0);
    });
    if (before) await before(page);
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(out, `${name}.jpg`), type: 'jpeg', quality: 92 });
    console.log(`${name}.jpg`);
    await context.close();
  }

  const context = await browser.newContext({ viewport: { width: 1024, height: 500 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.goto(`${base}/brand/play-feature-graphic.html`);
  await page.evaluate(() => document.fonts.ready);
  await page.locator('img').evaluate((img) => img.decode());
  await page.screenshot({ path: path.join(out, 'feature-graphic.jpg'), type: 'jpeg', quality: 95 });
  console.log('feature-graphic.jpg');
  await browser.close();

  await copyFile(path.join(root, 'public', 'icons', 'icon-512.png'), path.join(out, 'icon-512.png'));
  console.log('icon-512.png');
} finally {
  stopServer();
}
