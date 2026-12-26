import { test, expect, attach, cardWith, daysFromNow, openCreate, startNew, switchRole, PDF } from './fixtures';

// Whole jobs from first tap to final review, crossing accounts the way real people do.
// Everything is entered through the screens; nothing is seeded beyond the demo's own samples.

test.describe('A print job', () => {
  test.use({ role: 'customer' });

  test('is posted, quoted, chosen, paid, produced, delivered and reviewed', async ({ page }) => {
    test.setTimeout(120_000);
    const title = 'Menus & Signage';
    const main = page.getByRole('main');

    await test.step('customer posts the project with artwork', async () => {
      await page.goto('/dashboard');
      await (await openCreate(page)).getByRole('button', { name: /Print something/ }).click();
      const builder = page.getByRole('dialog', { name: 'Project builder' });
      await builder.getByRole('button', { name: /^Coffee Shop/ }).click();
      await builder.getByRole('button', { name: new RegExp(`^${title}`) }).click();
      await builder.getByRole('button', { name: /^Vinyl Stickers & Decals/ }).click();
      await builder.getByRole('button', { name: /^500–2,000/ }).click();
      await builder.getByRole('button', { name: /^2–3 weeks/ }).click();
      await builder.getByLabel('Describe what you need').fill('Table menus for two branches.');
      await builder.getByLabel('Exact quantity (optional)').fill('750');
      await builder.getByLabel('Target date (optional)').fill(daysFromNow(30));
      await builder.getByLabel('Your budget (optional)').fill('9000');
      await expect(builder.getByLabel('Delivery city')).toHaveValue('Pasig City');
      await attach(page, builder.getByRole('button', { name: /Add your artwork/ }), PDF);
      await expect(builder.getByText('artwork.pdf')).toBeVisible();
      await builder.getByRole('button', { name: 'Send to printing partners' }).click();
      // The finished screen drops the "Project builder" title, so it is found on the page instead.
      await expect(page.getByRole('heading', { name: 'Your project is on its way!' })).toBeVisible();
      await page.getByRole('button', { name: 'View my projects' }).click();
      await expect(main.getByRole('link', { name: new RegExp(`${title}.*Open for quotes`) })).toBeVisible();
    });

    await test.step('printing partner asks a question', async () => {
      await switchRole(page, 'partner');
      await main.getByRole('link', { name: /New opportunities/ }).click();
      await main.getByRole('link', { name: new RegExp(title) }).click();
      await expect(main.getByText('Table menus for two branches.')).toBeVisible();
      await expect(main.getByText('750', { exact: true })).toBeVisible();
      await expect(main.getByText(/9,?000/)).toBeVisible();
      await main.getByLabel('Your clarification question').fill('Laminated or plain?');
      await main.getByRole('button', { name: 'Send question' }).click();
      await expect(main.getByText('Waiting for the customer to reply.')).toBeVisible();
    });

    await test.step('customer answers', async () => {
      await switchRole(page, 'customer');
      await main.getByRole('link', { name: new RegExp(title) }).click();
      await main.getByLabel('Reply to Manila Offset Press').fill('Laminated please.');
      await main.getByRole('button', { name: 'Send reply' }).click();
      // The reply box goes once the answer is saved. The words alone prove nothing: they are
      // already on the page, in the box they were typed into, and the next step reloads.
      await expect(main.getByLabel('Reply to Manila Offset Press')).toBeHidden();
      await expect(main.getByText('Laminated please.')).toBeVisible();
    });

    await test.step('printing partner sees the answer and quotes', async () => {
      await switchRole(page, 'partner');
      await main.getByRole('link', { name: /New opportunities/ }).click();
      await main.getByRole('link', { name: new RegExp(title) }).click();
      await expect(main.getByText('Laminated please.')).toBeVisible();
      await main.getByRole('button', { name: 'Submit Quotation' }).click();
      await main.getByLabel('Total price (₱)').fill('8000');
      await main.getByLabel('Down payment (%)').fill('50');
      await main.getByLabel('Turnaround (days)').fill('9');
      await main.getByLabel('Valid until').fill(daysFromNow(14));
      await main.getByLabel('Note to customer (optional)').fill('Lamination is included.');
      await main.getByRole('button', { name: 'Submit quotation', exact: true }).click();
      await expect(main.getByRole('heading', { name: 'Your quotation is with the customer' })).toBeVisible();
    });

    await test.step('customer chooses the quotation', async () => {
      await switchRole(page, 'customer');
      await main.getByRole('link', { name: new RegExp(title) }).click();
      await expect(main.getByText('₱8,000')).toBeVisible();
      await expect(main.getByText(/Lamination is included/)).toBeVisible();
      // The fee is shown before the choice is final: on the quotation, then in the prompt.
      await expect(main.getByText('+ ₱400.00 PrintAir platform fee (5%)')).toBeVisible();
      await main.getByRole('button', { name: 'Choose this provider' }).click();
      const sure = page.getByRole('dialog', { name: 'Choose this printing partner?' });
      await expect(sure.getByText(/₱400\.00 platform fee \(5%\).*₱8,000 job price is paid directly/)).toBeVisible();
      await sure.getByRole('button', { name: 'Choose this provider' }).click();
      // The platform fee is 5% of the job price.
      await expect(main.getByText('₱400.00')).toBeVisible();
    });

    await test.step('a failed payment can be tried again', async () => {
      await main.getByRole('button', { name: 'Pay now' }).click();
      await page.getByRole('button', { name: 'Simulate failed payment' }).click();
      await expect(page.getByRole('heading', { name: 'Payment cancelled' })).toBeVisible();
      await page.getByRole('button', { name: 'Back to my project' }).click();
      await expect(main.getByText(/last payment attempt didn't go through/)).toBeVisible();
    });

    await test.step('customer pays the platform fee', async () => {
      await main.getByRole('button', { name: 'Pay now' }).click();
      await expect(page.getByText('₱400.00')).toBeVisible();
      await page.getByRole('button', { name: 'Simulate successful payment' }).click();
      await expect(page.getByRole('heading', { name: 'Platform fee received' })).toBeVisible();
      await page.getByRole('button', { name: 'Go to my project' }).click();
      await expect(main.getByRole('heading', { level: 1, name: title })).toBeVisible();
      await expect(main.getByRole('button', { name: 'Pay now' })).toBeHidden();
    });

    await test.step('printing partner produces and delivers', async () => {
      await switchRole(page, 'partner');
      await main.getByRole('link', { name: /Active projects/ }).click();
      const job = cardWith(page, title);
      await expect(job.getByText('artwork.pdf')).toBeVisible();
      await job.getByLabel('Optional note for this update').fill('Plates are ready.');
      await job.getByRole('button', { name: 'Mark as In Production' }).click();
      await expect(job.getByText('Plates are ready.')).toBeVisible();
      await job.getByRole('button', { name: 'Mark as Ready' }).click();
      await job.getByRole('button', { name: 'Mark as Delivered' }).click();
      await expect(main.getByRole('heading', { name: title })).toBeHidden();
      await page.goto('/partner/completed');
      await expect(main.getByRole('heading', { name: title })).toBeVisible();
    });

    await test.step('customer reviews the job', async () => {
      await switchRole(page, 'customer');
      await main.getByRole('link', { name: new RegExp(`${title}.*Leave a review`) }).click();
      await main.getByRole('button', { name: '4 stars' }).click();
      await main.getByLabel('Comment (optional)').fill('Clean lamination, on time.');
      await main.getByRole('button', { name: 'Yes', exact: true }).click();
      await main.getByRole('button', { name: 'Submit review' }).click();
      await expect(main.getByRole('heading', { name: 'Your review' })).toBeVisible();
      await expect(main.getByRole('button', { name: 'Submit review' })).toBeHidden();
    });

    await test.step('printing partner and admin can read the review', async () => {
      await switchRole(page, 'partner');
      await expect(main.getByText('Clean lamination, on time.')).toBeVisible();
      await switchRole(page, 'admin');
      await page.goto('/admin/reviews');
      await expect(main.getByText('Clean lamination, on time.')).toBeVisible();
    });
  });
});

test.describe('A design job', () => {
  test.use({ role: 'customer' });

  test('is requested, proposed, paid, revised, approved, reviewed and sent to print', async ({ page, isMobile }) => {
    test.setTimeout(120_000);
    const main = page.getByRole('main');
    const title = 'Box & Mockup';

    await test.step('customer posts the request', async () => {
      await page.goto('/dashboard/designs');
      await startNew(page, isMobile, 'design');
      const form = page.getByRole('dialog', { name: 'Commission a designer' });
      await form.getByRole('button', { name: /^Box & packaging/ }).click();
      await form.getByRole('button', { name: /^Packaging mockup/ }).click();
      await form.getByLabel('Description (optional)').fill('A mailer for our gift sets.');
      await form.getByLabel('Budget from (₱)').fill('5000');
      await form.getByLabel('Budget to (₱)').fill('12000');
      await attach(page, form.getByRole('button', { name: /Add reference images/ }), { ...PDF, name: 'brand-kit.pdf' });
      await expect(form.getByText('brand-kit.pdf')).toBeVisible();
      await form.getByRole('button', { name: 'Post to designers' }).click();
      await expect(form).toBeHidden();
      await expect(main.getByRole('link', { name: new RegExp(`${title}.*Open for proposals`) })).toBeVisible();
    });

    await test.step('designer sends a proposal', async () => {
      await switchRole(page, 'designer');
      await main.getByRole('link', { name: /Job board/ }).click();
      await main.getByRole('link', { name: new RegExp(title) }).click();
      await expect(main.getByText('A mailer for our gift sets.')).toBeVisible();
      await expect(main.getByText('brand-kit.pdf')).toBeVisible();
      await main.getByRole('button', { name: 'Submit Proposal' }).click();
      await main.getByLabel('Price (₱)').fill('7000');
      await main.getByLabel('Down payment (%)').fill('50');
      await main.getByLabel('Turnaround (days)').fill('6');
      await main.getByLabel('Revision rounds included').fill('2');
      await main.getByRole('button', { name: 'Submit proposal', exact: true }).click();
      await expect(main.getByRole('heading', { name: 'Your proposal is with the customer' })).toBeVisible();
    });

    await test.step('customer chooses and pays', async () => {
      await switchRole(page, 'customer');
      await page.goto('/dashboard/designs');
      await main.getByRole('link', { name: new RegExp(title) }).click();
      await main.getByRole('button', { name: 'Choose this designer' }).click();
      await page.getByRole('dialog', { name: 'Choose this designer?' }).getByRole('button', { name: 'Choose this designer' }).click();
      await expect(main.getByText('₱350.00')).toBeVisible();
      await main.getByRole('button', { name: 'Pay now' }).click();
      await page.getByRole('button', { name: 'Simulate successful payment' }).click();
      await page.getByRole('button', { name: 'Go to my design request' }).click();
      await expect(main.getByRole('heading', { level: 1, name: title })).toBeVisible();
    });

    await test.step('designer uploads a first version', async () => {
      await switchRole(page, 'designer');
      await page.goto('/designer/orders');
      const job = cardWith(page, title);
      await attach(page, job.getByRole('button', { name: /Upload first deliverable/ }), { ...PDF, name: 'mailer-v1.pdf' });
      await expect(job.getByText('Rev 1 — mailer-v1.pdf')).toBeVisible();
      await expect(job.getByText('Waiting for the customer to review the latest revision.')).toBeVisible();
    });

    await test.step('customer asks for a change', async () => {
      await switchRole(page, 'customer');
      await page.goto('/dashboard/designs');
      await main.getByRole('link', { name: new RegExp(title) }).click();
      await expect(main.getByRole('button', { name: 'Request a revision' })).toBeDisabled();
      await main.getByLabel('Need changes?').fill('Bigger logo on the lid.');
      await main.getByRole('button', { name: 'Request a revision' }).click();
      await expect(main.getByText('“Bigger logo on the lid.”')).toBeVisible();
    });

    await test.step('designer sees the feedback and uploads again', async () => {
      await switchRole(page, 'designer');
      await page.goto('/designer/orders');
      const job = cardWith(page, title);
      await expect(job.getByText('Bigger logo on the lid.')).toBeVisible();
      await attach(page, job.getByRole('button', { name: /Upload next revision/ }), { ...PDF, name: 'mailer-v2.pdf' });
      await expect(job.getByText('Rev 2 — mailer-v2.pdf')).toBeVisible();
    });

    await test.step('customer approves and reviews', async () => {
      await switchRole(page, 'customer');
      await page.goto('/dashboard/designs');
      await main.getByRole('link', { name: new RegExp(title) }).click();
      await main.getByRole('button', { name: 'Approve', exact: true }).click();
      await expect(main.getByRole('heading', { name: 'Ready to print' })).toBeVisible();
      await main.getByRole('button', { name: '5 stars' }).click();
      await main.getByRole('button', { name: 'Yes', exact: true }).click();
      await main.getByRole('button', { name: 'Submit review' }).click();
      await expect(main.getByRole('heading', { name: 'Your review' })).toBeVisible();
    });

    await test.step('the approved file becomes a print project', async () => {
      await main.getByRole('button', { name: 'Start a print project from this design' }).click();
      await main.getByRole('button', { name: 'Create print project' }).click();
      await expect(main.getByText('Choose a print category first.')).toBeVisible();
      await main.getByLabel('What is this being printed as?').selectOption({ label: 'Product Packaging' });
      await main.getByRole('button', { name: 'Create print project' }).click();
      await expect(main.getByRole('heading', { level: 1, name: 'Print job from approved design' })).toBeVisible();
      await expect(main.getByText('mailer-v2.pdf')).toBeVisible();
    });
  });
});

test.describe('Joining PrintAir', () => {
  test('a new printing partner waits for approval, then is let in by an admin', async ({ page }) => {
    const main = page.getByRole('main');
    await page.goto('/signup?role=partner');
    await page.getByLabel('Email address').fill('new.printer@example.com');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByLabel('Your name').fill('Test Printer');
    await page.getByLabel('Password', { exact: true }).fill('demo-password');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByLabel('Printing business name').fill('Sample Print House');
    await page.getByLabel('City').fill('Baguio City');
    await page.getByRole('button', { name: 'Coffee Shop', exact: true }).click();
    await page.getByRole('button', { name: 'Create partner account' }).click();
    await expect(page.getByText(/Your business is being reviewed/)).toBeVisible();

    await switchRole(page, 'admin');
    await page.goto('/admin/providers');
    await main.getByRole('button', { name: /Sample Print House/ }).click();
    await main.getByRole('button', { name: 'Approve' }).click();
    await expect(main.getByText(/Add a reason/)).toBeVisible();
    await main.getByLabel(/^Reason/).fill('Business permit checked.');
    await main.getByRole('button', { name: 'Approve' }).click();
    await expect(main.getByRole('button', { name: /Sample Print House/ })).toBeHidden();
    await expect(main.getByText('Sample Print House').filter({ visible: true })).toBeVisible();
  });

  test('a new designer applies and appears in the admin queue', async ({ page }) => {
    const main = page.getByRole('main');
    await page.goto('/signup?role=designer');
    await page.getByLabel('Email address').fill('new.designer@example.com');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByLabel('Name customers will see').fill('Studio Sample');
    await page.getByLabel('Password', { exact: true }).fill('demo-password');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByLabel('City').fill('Iloilo City');
    await page.getByRole('button', { name: 'Submit application' }).click();
    await expect(page.getByText(/Pick at least one kind of design work/)).toBeVisible();
    await page.getByRole('button', { name: 'Labels & stickers' }).click();
    await page.getByRole('button', { name: 'Submit application' }).click();
    await expect(page.getByText(/Your application is being reviewed/)).toBeVisible();

    await switchRole(page, 'admin');
    await page.goto('/admin/designers');
    await main.getByRole('button', { name: /Studio Sample/ }).click();
    await main.getByLabel(/^Reason/).fill('Not enough samples yet.');
    await main.getByRole('button', { name: 'Reject' }).click();
    await expect(main.getByRole('button', { name: /Studio Sample/ })).toBeHidden();
    await expect(main.getByRole('button', { name: /Trina Yu/ })).toBeVisible();
  });
});
