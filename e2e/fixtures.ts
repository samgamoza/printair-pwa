import { test as base, expect, type Locator, type Page } from '@playwright/test';

export { expect };

export type Role = 'customer' | 'partner' | 'designer' | 'admin';

/** The first heading each account lands on, used to know a role switch has finished. */
const HOME: Record<Role, { option: string; heading: RegExp }> = {
  customer: { option: 'Customer', heading: /what's printing/ },
  partner: { option: 'Printing partner', heading: /What should I work on next/ },
  designer: { option: 'Designer', heading: /Welcome back/ },
  admin: { option: 'Admin', heading: /^Users$/ },
};

type Options = {
  /** Who the test starts as. Set with `test.use({ role: 'partner' })`; null is a visitor. */
  role: Role | null;
};

export const test = base.extend<Options & { health: void }>({
  role: [null, { option: true }],

  // Only the starting state. An init script would run again on every reload and undo a role switch.
  storageState: async ({ role, baseURL }, use) => {
    await use({
      cookies: [],
      origins: role ? [{ origin: baseURL!, localStorage: [{ name: 'printair.demo.role', value: role }] }] : [],
    });
  },

  /** Runs for every test: no outside network, and any crash or console error fails the test. */
  health: [
    async ({ context, page }, use) => {
      await context.route(
        (url) => url.hostname !== 'localhost',
        (route) =>
          route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>' }),
      );
      const problems: string[] = [];
      page.on('pageerror', (e) => problems.push(`crash: ${e.message}`));
      page.on('console', (m) => {
        if (m.type() === 'error') problems.push(`console: ${m.text()}`);
      });
      await use();
      expect(problems, 'crashes and console errors during this test').toEqual([]);
    },
    { auto: true },
  ],
});

/**
 * Waits until nothing on the page is still loading. Headings appear before their data does, so a
 * measurement taken on the heading alone can be of the placeholder, not the screen. These are the
 * kit's two loading marks: grey placeholder rows (`.skeleton`) and the three-dot loader.
 */
export async function settled(page: Page) {
  await expect(page.locator('.skeleton, span[role="status"][aria-label]')).toHaveCount(0);
}

/** Becomes someone else through the demo's own switcher. What was done so far carries over. */
export async function switchRole(page: Page, role: Role) {
  await page.getByRole('button', { name: /^Demo/ }).click();
  await page.getByRole('button', { name: new RegExp(`^${HOME[role].option}\\b`) }).click();
  await expect(page.getByRole('heading', { level: 1, name: HOME[role].heading })).toBeVisible({ timeout: 20_000 });
}

/** Picks a file the way a person does: press the button, then choose from the file window. */
export async function attach(page: Page, button: Locator, file: { name: string; mimeType: string; size?: number }) {
  const chooser = page.waitForEvent('filechooser');
  await button.click();
  await (await chooser).setFiles({ name: file.name, mimeType: file.mimeType, buffer: Buffer.alloc(file.size ?? 2048, 'a') });
}

export const PDF = { name: 'artwork.pdf', mimeType: 'application/pdf' };
export const BAD_FILE = { name: 'notes.exe', mimeType: 'application/x-msdownload' };

/** A yyyy-mm-dd date this many days from today, as date fields expect. */
export function daysFromNow(days: number) {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

/** The white card on a list page that holds this heading. */
export function cardWith(page: Page, title: string) {
  return page
    .getByRole('main')
    .locator('div')
    .filter({ has: page.getByRole('heading', { level: 2, name: title, exact: true }) })
    .filter({ has: page.getByRole('list') })
    .last();
}

/** Opens the "What are we making?" sheet: the + tab on phones, the rail button on desktop. */
export async function openCreate(page: Page) {
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  return page.getByRole('dialog', { name: 'What are we making?' });
}

/**
 * Starts a print project or a design request from a list page. Desktop has a button on the page;
 * phones have only the + tab, so each size is tested through the way in that it really has.
 */
export async function startNew(page: Page, isMobile: boolean, what: 'project' | 'design') {
  if (isMobile) {
    const sheet = await openCreate(page);
    await sheet.getByRole('button', { name: what === 'project' ? /Print something/ : /Get a design first/ }).click();
  } else {
    await page.getByRole('main').getByRole('button', { name: what === 'project' ? 'New project' : 'New design request' }).click();
  }
}

export async function openAccount(page: Page, isMobile: boolean, email: string) {
  await page.getByRole('button', { name: isMobile ? 'Account' : new RegExp(email) }).click();
}
