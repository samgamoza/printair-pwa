import { test, expect, settled, type Role } from './fixtures';

// Every route in src/App.tsx, for everyone who can open it, at both sizes. A screen passes when its
// own heading shows, nothing reports an error, and the page cannot be dragged sideways.

const ROUTES: { role: Role | null; pages: [path: string, heading: string | RegExp][] }[] = [
  {
    role: null,
    pages: [
      ['/', /Get your printing done/],
      ['/design', /Design work that ends in something printed/],
      ['/offline', "You're offline"],
      ['/privacy', /Privacy/],
      ['/terms', /Terms/],
      ['/delete-account', 'Delete your account'],
      ['/signup', 'Create your account'],
      ['/reset-password', 'This link is invalid or has expired.'],
      ['/partners', 'Manufacturing Partners'],
      ['/partners/pp1', 'Manila Offset Press'],
      ['/designers', 'Designers'],
      ['/designers/dp1', 'Bea Villanueva'],
      ['/nothing-here', /Get your printing done/],
    ],
  },
  {
    role: 'customer',
    pages: [
      ['/app', /what's printing/],
      ['/dashboard', /what's printing/],
      ['/dashboard/projects/p1', 'Cup Sleeves'],
      ['/dashboard/projects/p2', 'Pastry Boxes'],
      ['/dashboard/projects/p3', 'Product Labels'],
      ['/dashboard/projects/p4', 'Loyalty Cards'],
      ['/dashboard/projects/p5', 'Takeaway Bags'],
      ['/dashboard/designs', 'My Designs'],
      ['/dashboard/designs/d1', 'Logo for Kape Kalye'],
      ['/dashboard/designs/d2', 'Cold brew label'],
      ['/dashboard/profile', 'My profile'],
      ['/dashboard/settings', 'Settings'],
    ],
  },
  {
    role: 'partner',
    pages: [
      ['/partner', 'What should I work on next?'],
      ['/partner/opportunities', 'New Opportunities'],
      ['/partner/opportunities/op1', 'Cup Sleeves'],
      ['/partner/opportunities/op3', 'Cake Boxes'],
      ['/partner/quotes', 'My Quotations'],
      ['/partner/projects', 'Active Projects'],
      ['/partner/completed', 'Completed Projects'],
      ['/partner/profile', 'Business Profile'],
      ['/partner/settings', 'Settings'],
    ],
  },
  {
    role: 'designer',
    pages: [
      ['/designer', /Welcome back/],
      ['/designer/opportunities', 'Job Board'],
      ['/designer/opportunities/dop1', 'Cold brew label'],
      ['/designer/opportunities/dop2', 'Mailer box for a candle brand'],
      ['/designer/orders', 'My Orders'],
      ['/designer/profile', 'My Profile'],
    ],
  },
  {
    role: 'admin',
    pages: [
      ['/admin', 'Users'],
      ['/admin/providers', 'Providers'],
      ['/admin/designers', 'Designer applications'],
      ['/admin/projects', 'Projects'],
      ['/admin/quotes', 'Quotes'],
      ['/admin/reviews', 'Reviews'],
      ['/admin/design-reviews', 'Design Reviews'],
      ['/admin/deletion-requests', 'Deletion requests'],
    ],
  },
];

for (const { role, pages } of ROUTES) {
  test.describe(`Screens for ${role ?? 'a visitor'}`, () => {
    test.use({ role });
    for (const [path, heading] of pages) {
      test(path, async ({ page }) => {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
        await settled(page);
        const sideways = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(sideways, 'pixels of sideways scroll').toBeLessThanOrEqual(0);
      });
    }
  });
}

test.describe('Areas are closed to everyone else', () => {
  const HOMES: Record<Role, RegExp> = {
    customer: /\/dashboard$/,
    partner: /\/partner$/,
    designer: /\/designer$/,
    admin: /\/admin$/,
  };
  const AREAS = ['/dashboard', '/partner', '/designer', '/admin'];

  test('a visitor is sent to the front page', async ({ page }) => {
    for (const area of AREAS) {
      await page.goto(area);
      await expect(page, area).toHaveURL(/localhost:\d+\/$/);
    }
  });

  for (const role of Object.keys(HOMES) as Role[]) {
    test.describe(role, () => {
      test.use({ role });
      test(`${role} is sent back to their own area`, async ({ page }) => {
        for (const area of AREAS) {
          await page.goto(area);
          await expect(page, area).toHaveURL(HOMES[role]);
        }
      });
    });
  }
});
