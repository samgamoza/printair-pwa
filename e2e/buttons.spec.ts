import { test, expect, openAccount, type Role } from './fixtures';

// Navigation and the buttons that live outside any one form.

const MENUS: Record<Role, { email: string; desktop: [string, string][]; phone: [string, string][]; more?: [string, string][] }> = {
  customer: {
    email: 'maria@kapekalye.ph',
    desktop: [['My Designs', 'My Designs'], ['My Profile', 'My profile'], ['Settings', 'Settings'], ['My Projects', "what's printing"]],
    phone: [['Designs', 'My Designs'], ['Profile', 'My profile'], ['Settings', 'Settings'], ['Projects', "what's printing"]],
  },
  partner: {
    email: 'ramon@manilaoffset.ph',
    desktop: [
      ['New Opportunities', 'New Opportunities'],
      ['My Quotations', 'My Quotations'],
      ['Active Projects', 'Active Projects'],
      ['Completed Projects', 'Completed Projects'],
      ['Business Profile', 'Business Profile'],
      ['Settings', 'Settings'],
      ['Home', 'What should I work on next'],
    ],
    phone: [['Quotes', 'My Quotations'], ['Active', 'Active Projects'], ['Home', 'What should I work on next']],
    more: [['Completed Projects', 'Completed Projects'], ['Business Profile', 'Business Profile'], ['Settings', 'Settings']],
  },
  designer: {
    email: 'bea@studio.ph',
    desktop: [['Job Board', 'Job Board'], ['My Orders', 'My Orders'], ['My Profile', 'My Profile'], ['Home', 'Welcome back']],
    phone: [['Jobs', 'Job Board'], ['Orders', 'My Orders'], ['Profile', 'My Profile'], ['Home', 'Welcome back']],
  },
  admin: {
    email: 'admin@printair.ph',
    desktop: [
      ['Providers', 'Providers'],
      ['Designers', 'Designer applications'],
      ['Projects', 'Projects'],
      ['Quotes', 'Quotes'],
      ['Reviews', 'Reviews'],
      ['Design Reviews', 'Design Reviews'],
      ['Deletion requests', 'Deletion requests'],
      ['Users', 'Users'],
    ],
    phone: [['Providers', 'Providers'], ['Designers', 'Designer applications'], ['Projects', 'Projects'], ['Users', 'Users']],
    more: [['Quotes', 'Quotes'], ['Reviews', 'Reviews'], ['Design Reviews', 'Design Reviews'], ['Deletion requests', 'Deletion requests']],
  },
};

for (const [role, menu] of Object.entries(MENUS) as [Role, (typeof MENUS)[Role]][]) {
  test.describe(`Menus for ${role}`, () => {
    test.use({ role });

    test('every menu item opens its screen', async ({ page, isMobile }) => {
      await page.goto('/app');
      const nav = isMobile ? page.getByRole('navigation', { name: 'Main' }) : page.getByRole('complementary').getByRole('navigation');
      const arrives = (heading: string) => expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
      // A waiting-items count may follow the name, so "Designers 2" is still Designers.
      const link = (name: string) => new RegExp(`^(\\d+ ?)?${name}( ?\\d+)?$`);
      for (const [name, heading] of isMobile ? menu.phone : menu.desktop) {
        await nav.getByRole('link', { name: link(name) }).click();
        await arrives(heading);
      }
      for (const [name, heading] of (isMobile && menu.more) || []) {
        await nav.getByRole('button', { name: /More$/ }).click();
        await page.getByRole('dialog', { name: 'More' }).getByRole('link', { name: link(name) }).click();
        await arrives(heading);
      }
    });

    test('the account sheet changes language, sound and theme, and signs out', async ({ page, isMobile }) => {
      await page.goto('/app');
      await openAccount(page, isMobile, menu.email);
      const sheet = page.getByRole('dialog');
      const dark = sheet.getByRole('switch', { name: /Dark mode/ });
      await dark.click();
      await expect(dark).toHaveAttribute('aria-checked', 'true');
      const sounds = sheet.getByRole('switch', { name: /Sounds and vibration/ });
      const before = await sounds.getAttribute('aria-checked');
      await sounds.click();
      await expect(sounds).toHaveAttribute('aria-checked', before === 'true' ? 'false' : 'true');
      await sheet.getByRole('switch', { name: /Taglish/ }).click();
      await sheet.getByRole('button', { name: 'Mag-log out' }).click();
      await expect(page).toHaveURL(/localhost:\d+\/$/);
      await page.goto('/app');
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
      await expect(page).not.toHaveURL(/dashboard|partner|designer|admin/);
    });
  });
}

test.describe('For a visitor', () => {
  test('the front page starts a project, and signing in keeps the answers', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /^Bakery or Cake Business/ }).click();
    const builder = page.getByRole('dialog', { name: 'Project builder' });
    await builder.getByRole('button', { name: /^Cake Boxes/ }).click();
    await builder.getByRole('button', { name: /^Kraft/ }).click();
    await builder.getByRole('button', { name: /^500–2,000/ }).click();
    await builder.getByRole('button', { name: /^2–3 weeks/ }).click();
    await expect(builder.getByRole('heading', { name: 'Almost there' })).toBeVisible();
    await builder.getByRole('button', { name: 'Log in or sign up' }).click();
    const sheet = page.getByRole('dialog', { name: /./ }).last();
    await sheet.getByLabel('Email address').fill('maria@kapekalye.ph');
    await sheet.getByRole('button', { name: 'Continue' }).click();
    await sheet.getByLabel('Password', { exact: true }).fill('demo-password');
    await sheet.getByRole('button', { name: 'Log in', exact: true }).click();
    await expect(builder.getByLabel('Describe what you need')).toHaveValue(/Windowed cake boxes/);
  });

  test('the logo keeps its shape on a narrow phone', async ({ page }) => {
    // 360px is the commonest Android width, and narrower than the phone size the suite runs at.
    await page.setViewportSize({ width: 360, height: 640 });
    for (const path of ['/', '/partners', '/signup']) {
      await page.goto(path);
      const logo = page.locator('img[data-wordmark]').filter({ visible: true }).first();
      await expect(logo).toBeVisible();
      const shape = await logo.evaluate(async (img: HTMLImageElement) => {
        await img.decode();
        const box = img.getBoundingClientRect();
        return { drawn: box.width / box.height, real: img.naturalWidth / img.naturalHeight, fit: getComputedStyle(img).objectFit };
      });
      // Either the box has the artwork's own proportions, or the artwork is fitted inside it whole.
      const squeezed = Math.abs(shape.drawn - shape.real) / shape.real > 0.03 && shape.fit !== 'contain';
      expect(squeezed, `${path}: logo drawn at ${shape.drawn.toFixed(2)}, artwork is ${shape.real.toFixed(2)}`).toBe(false);
    }
  });

  test('the header never squeezes the logo, in English or Taglish, at any desktop width', async ({ page, isMobile }) => {
    test.skip(isMobile, 'a mouse-and-window check; phones are covered by the test above');
    test.setTimeout(60_000);
    for (const voice of ['en', 'taglish']) {
      await page.addInitScript((v) => localStorage.setItem('printair.prefs', JSON.stringify({ voice: v })), voice);
      await page.goto('/');
      const header = page.getByRole('banner');
      await expect(header.getByRole('button', { name: voice === 'en' ? 'Log in' : 'Mag-log in' })).toBeVisible();
      for (const width of [768, 820, 900, 1024, 1100, 1180, 1280, 1366, 1440, 1920]) {
        await page.setViewportSize({ width, height: 800 });
        // The header decides what fits after each resize; give it a frame to do so.
        await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
        const seen = await header.locator('img[data-wordmark]').evaluate(async (img: HTMLImageElement) => {
          await img.decode();
          const box = img.getBoundingClientRect();
          const row = img.closest('a')!.parentElement!;
          return {
            height: Math.round(box.height),
            shape: box.width / box.height / (img.naturalWidth / img.naturalHeight),
            spill: row.scrollWidth - row.clientWidth,
            sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            wrapped: Array.from(row.querySelectorAll('a, button')).filter((el) => el.getBoundingClientRect().height > 48).length,
          };
        });
        const where = `${voice} at ${width}px`;
        expect(seen.height, `${where}: logo height`).toBe(48);
        expect(Math.abs(seen.shape - 1), `${where}: logo is ${Math.round(seen.shape * 100)}% of its proper width`).toBeLessThan(0.02);
        expect(seen.spill, `${where}: header content wider than the header`).toBeLessThanOrEqual(0);
        expect(seen.sideways, `${where}: page scrolls sideways`).toBeLessThanOrEqual(0);
        expect(seen.wrapped, `${where}: header labels broken onto two lines`).toBe(0);
        // The two ways into the directories are the last links to go, and there is room for them from 1024px.
        if (width >= 1024) await expect(header.getByRole('link', { name: 'Designers' }), where).toBeVisible();
      }
    }
  });

  test('partners can be searched, filtered and opened', async ({ page }) => {
    const main = page.getByRole('main');
    await page.goto('/partners');
    await main.getByRole('searchbox').fill('davao');
    await expect(main.getByRole('link', { name: /Davao Digital/ })).toBeVisible();
    await expect(main.getByRole('link', { name: /Manila Offset/ })).toBeHidden();
    await main.getByRole('searchbox').fill('');
    await main.getByRole('button', { name: 'Coffee Shop', exact: true }).click();
    await expect(main.getByRole('link', { name: /Davao Digital/ })).toBeHidden();
    await main.getByRole('link', { name: /Manila Offset/ }).click();
    await expect(main.getByRole('heading', { level: 1, name: 'Manila Offset Press' })).toBeVisible();
  });

  test('designers can be searched, filtered and opened', async ({ page }) => {
    const main = page.getByRole('main');
    await page.goto('/designers');
    await main.getByRole('searchbox').fill('makati');
    await expect(main.getByRole('link', { name: /Marco Reyes/ })).toBeVisible();
    await expect(main.getByRole('link', { name: /Ina Lim/ })).toBeHidden();
    await main.getByRole('searchbox').fill('');
    await main.getByRole('button', { name: 'Label Design', exact: true }).click();
    await expect(main.getByRole('link', { name: /Marco Reyes/ })).toBeHidden();
    await main.getByRole('link', { name: /Bea Villanueva/ }).click();
    await expect(main.getByRole('heading', { level: 1, name: 'Bea Villanueva' })).toBeVisible();
  });

  test('the assistant opens, answers and closes', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Open PrintAir assistant' }).click();
    await page.getByLabel('Message the assistant').fill('How much does it cost?');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    const chat = page.getByRole('dialog', { name: 'PrintAir assistant' });
    await expect(chat.getByText('How much does it cost?')).toBeVisible();
    await expect(chat.getByRole('status')).toHaveCount(0);
    await page.getByRole('button', { name: 'Close assistant' }).click();
    await expect(chat).toBeHidden();
  });

  test('every link on the front page leads somewhere', async ({ page }) => {
    test.setTimeout(90_000); // some twenty full page loads
    await page.goto('/');
    await expect(page.getByRole('contentinfo')).toBeVisible();
    const hrefs = await page.locator('a[href]').evaluateAll((links) => links.map((a) => a.getAttribute('href')!));
    const internal = [...new Set(hrefs.filter((h) => h.startsWith('/')))];
    expect(internal.length).toBeGreaterThan(10);
    for (const href of internal) {
      const [path, hash] = href.split('#');
      // Unknown addresses fall back to the front page, so a wrong link shows up as its heading.
      await page.goto(href);
      const front = page.getByRole('heading', { level: 1, name: /Get your printing done/ });
      if (path === '/') await expect(front, href).toBeVisible();
      else {
        await expect(page.getByRole('heading', { level: 1 }).first(), href).toBeVisible();
        await expect(front, href).toHaveCount(0);
      }
      if (hash) await expect(page.locator(`#${hash}`), href).toBeAttached();
    }
  });
});

test.describe('The language switch', () => {
  test.use({ role: 'customer' });
  test('translates the screen, and is remembered after a reload', async ({ page }) => {
    await page.goto('/dashboard/designs');
    await expect(page.getByRole('heading', { level: 1, name: 'My Designs' })).toBeVisible();
    await page.getByRole('button', { name: 'Taglish' }).filter({ visible: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Mga design ko' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Mga design ko' })).toBeVisible();
    await page.getByRole('button', { name: 'EN', exact: true }).filter({ visible: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'My Designs' })).toBeVisible();
  });
});
