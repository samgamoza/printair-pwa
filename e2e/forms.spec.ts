import { test, expect, attach, cardWith, daysFromNow, openAccount, openCreate, startNew, switchRole, BAD_FILE, PDF } from './fixtures';

// Every form, one at a time: what it refuses, and what it saves. A saved value is read back after a
// reload where the form allows it, so "Saved" on screen is not taken at its word.

test.describe('Logging in and signing up', () => {
  test('log in checks the address and password, then opens the right dashboard', async ({ page }) => {
    await page.goto('/partners');
    await page.getByRole('button', { name: 'Account' }).click();
    await page.getByRole('dialog').getByRole('button', { name: /^Log in/ }).click();
    const sheet = page.getByRole('dialog', { name: /./ }).last();
    await sheet.getByLabel('Email address').fill('ramon@manilaoffset.ph');
    await sheet.getByRole('button', { name: 'Continue' }).click();
    await expect(sheet.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
    await sheet.getByRole('button', { name: 'Log in', exact: true }).click();
    await expect(sheet.getByText('Enter your password.')).toBeVisible();
    await sheet.getByLabel('Password', { exact: true }).fill('demo-password');
    await sheet.getByRole('button', { name: 'Show password' }).click();
    await expect(sheet.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text');
    await sheet.getByRole('button', { name: 'Log in', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'What should I work on next?' })).toBeVisible();
  });

  test('log in offers sign-up for an unknown address and a reset link for a forgotten password', async ({ page }) => {
    await page.goto('/designers');
    await page.getByRole('button', { name: 'Account' }).click();
    await page.getByRole('dialog').getByRole('button', { name: /^Log in/ }).click();
    const sheet = page.getByRole('dialog').last();
    await sheet.getByLabel('Email address').fill('nobody@example.com');
    await sheet.getByRole('button', { name: 'Continue' }).click();
    await expect(sheet.getByRole('heading', { name: 'No account yet' })).toBeVisible();
    await sheet.getByRole('button', { name: 'Try a different email' }).click();
    await sheet.getByLabel('Email address').fill('maria@kapekalye.ph');
    await sheet.getByRole('button', { name: 'Continue' }).click();
    await sheet.getByRole('button', { name: 'Forgot password?' }).click();
    await sheet.getByRole('button', { name: 'Send reset link' }).click();
    await expect(sheet.getByRole('heading', { name: 'Check your email' })).toBeVisible();
    await sheet.getByRole('button', { name: 'Done' }).click();
    await expect(sheet).toBeHidden();
  });

  test('customer sign-up explains each mistake, then creates the account', async ({ page }) => {
    await page.goto('/signup');
    await page.getByRole('button', { name: /^I need something printed/ }).click();
    await page.getByLabel('Email address').fill('maria@kapekalye.ph');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('heading', { name: "You're already with us" })).toBeVisible();
    await page.getByRole('button', { name: 'Use a different email' }).click();
    await page.getByLabel('Email address').fill('new.customer@example.com');
    await page.getByRole('button', { name: 'Continue' }).click();

    const create = page.getByRole('button', { name: 'Create account' });
    await create.click();
    await expect(page.getByText('Enter your first and last name.')).toBeVisible();
    await page.getByLabel('First name').fill('Test');
    await page.getByLabel('Last name').fill('Customer');
    await page.getByLabel('Password', { exact: true }).fill('short');
    await create.click();
    await expect(page.getByText('Use a password with at least 8 characters.')).toBeVisible();
    await page.getByLabel('Password', { exact: true }).fill('demo-password');
    await page.getByLabel('Mobile number (optional)').fill('12345');
    await create.click();
    await expect(page.getByText(/Enter a valid Philippine mobile number/)).toBeVisible();
    await page.getByLabel('Mobile number (optional)').fill('0917 123 4567');
    await create.click();
    await expect(page).toHaveURL(/\/dashboard/);
    await page.goto('/dashboard/profile');
    await expect(page.getByLabel('Full name')).toHaveValue('Test Customer');
  });

  test('partner and designer sign-up refuse missing details at each step', async ({ page }) => {
    await page.goto('/signup');
    await page.getByRole('button', { name: /^I run a printing business/ }).click();
    await page.getByLabel('Email address').fill('p@example.com');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('Enter your name.')).toBeVisible();
    await page.getByLabel('Your name').fill('Test Partner');
    await page.getByLabel('Password', { exact: true }).fill('demo-password');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Create partner account' }).click();
    await expect(page.getByText('Enter your printing business name.')).toBeVisible();
    await page.getByLabel('Printing business name').fill('Test Press');
    await page.getByRole('button', { name: 'Create partner account' }).click();
    await expect(page.getByText('Enter your city.')).toBeVisible();

    await page.goto('/signup');
    await page.getByRole('button', { name: /^I design for print/ }).click();
    await page.getByLabel('Email address').fill('d@example.com');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('Enter the name customers will see.')).toBeVisible();
  });

  test.describe('with a reset link', () => {
    test.use({ role: 'customer' });
    test('a new password must be long enough and match', async ({ page }) => {
      await page.goto('/reset-password?type=recovery');
      const save = page.getByRole('button', { name: 'Update password' });
      await page.getByLabel('New password', { exact: true }).fill('short');
      await page.getByLabel('Confirm new password').fill('short');
      await save.click();
      await expect(page.getByText('Use a password with at least 8 characters.')).toBeVisible();
      await page.getByLabel('New password', { exact: true }).fill('demo-password');
      await save.click();
      await expect(page.getByText('Passwords do not match.')).toBeVisible();
      await page.getByLabel('Confirm new password').fill('demo-password');
      await save.click();
      await expect(page.getByRole('heading', { name: 'Password updated' })).toBeVisible();
    });
  });
});

test.describe('Customer forms', () => {
  test.use({ role: 'customer' });

  test('project builder keeps answers on Back, checks files and saves a draft', async ({ page, isMobile }) => {
    await page.goto('/dashboard');
    await startNew(page, isMobile, 'project');
    const builder = page.getByRole('dialog', { name: 'Project builder' });
    await builder.getByRole('button', { name: /^Food Packaging/ }).click();
    await builder.getByRole('button', { name: /^Food Trays/ }).click();
    await builder.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(builder.getByRole('button', { name: /^Food Trays/ })).toHaveAttribute('aria-pressed', 'true');
    await builder.getByRole('button', { name: /^Food Trays/ }).click();
    await builder.getByRole('button', { name: /^Kraft/ }).click();
    await builder.getByRole('button', { name: /^100–500/ }).click();
    await builder.getByRole('button', { name: /^Flexible/ }).click();

    const send = builder.getByRole('button', { name: 'Send to printing partners' });
    await expect(send).toBeEnabled();
    await builder.getByLabel('Delivery city').fill('');
    await expect(send).toBeDisabled();
    await builder.getByLabel('Delivery city').fill('Taguig');
    await attach(page, builder.getByRole('button', { name: /Add your artwork/ }), BAD_FILE);
    await expect(builder.getByText(/That file type isn't supported/)).toBeVisible();
    await attach(page, builder.getByRole('button', { name: /Add your artwork/ }), PDF);
    await builder.getByRole('button', { name: 'Remove artwork.pdf' }).click();
    await expect(builder.getByText('artwork.pdf')).toBeHidden();
    await builder.getByRole('button', { name: 'Save and continue later' }).click();
    await page.getByRole('main').getByRole('link', { name: /Food Trays.*Draft/ }).click();
    await expect(page.getByRole('main').getByText('Taguig')).toBeVisible();
  });

  test('a draft can be edited, sent, and cancelled', async ({ page }) => {
    const main = page.getByRole('main');
    await page.goto('/dashboard/projects/p3');
    await main.getByRole('button', { name: 'Edit', exact: true }).click();
    await main.getByLabel('Quantity').fill('2500');
    await main.getByLabel('Delivery city').fill('Marikina City');
    await main.getByLabel('Notes').fill('Match last year.');
    await main.getByRole('button', { name: 'Save changes' }).click();
    await expect(main.getByText('2,500')).toBeVisible();
    await page.reload();
    await expect(main.getByText('Match last year.')).toBeVisible();
    await main.getByRole('button', { name: 'Send to printing partners' }).click();
    await expect(main.getByRole('heading', { name: "We're looking for the right printing partner." })).toBeVisible();

    await main.getByRole('button', { name: 'Cancel project' }).click();
    const sure = page.getByRole('dialog', { name: 'Cancel this project?' });
    await sure.getByRole('button', { name: 'Keep it' }).click();
    await expect(main.getByRole('button', { name: 'Cancel project' })).toBeVisible();
    await main.getByRole('button', { name: 'Cancel project' }).click();
    await sure.getByRole('button', { name: 'Cancel project' }).click();
    await expect(main.getByRole('button', { name: 'Cancel project' })).toBeHidden();
  });

  test('a draft can be deleted', async ({ page }) => {
    await page.goto('/dashboard/projects/p3');
    await page.getByRole('button', { name: 'Delete draft' }).click();
    await page.getByRole('dialog', { name: 'Delete this draft?' }).getByRole('button', { name: 'Delete draft' }).click();
    await expect(page.getByRole('button', { name: 'Delete draft' })).toBeHidden();
    await page.goto('/dashboard');
    await expect(page.getByRole('link', { name: /Cup Sleeves/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /Product Labels.*Draft/ })).toHaveCount(0);
  });

  test('a delivered job can be printed again with its details filled in', async ({ page }) => {
    await page.goto('/dashboard/projects/p4');
    await page.getByRole('button', { name: 'Print this again' }).click();
    const builder = page.getByRole('dialog', { name: 'Project builder' });
    await expect(builder.getByText(/Printing .Loyalty Cards. again/)).toBeVisible();
    await expect(builder.getByLabel('Exact quantity (optional)')).toHaveValue('2000');
  });

  test('design request refuses bad input before posting', async ({ page }) => {
    await page.goto('/dashboard');
    await (await openCreate(page)).getByRole('button', { name: /Get a design first/ }).click();
    const form = page.getByRole('dialog', { name: 'Commission a designer' });
    const post = form.getByRole('button', { name: 'Post to designers' });
    await post.click();
    await expect(form.getByText('Choose at least one design need.')).toBeVisible();
    await form.getByRole('button', { name: /^Something else/ }).click();
    await post.click();
    await expect(form.getByText(/Tell us what else you need designed/)).toBeVisible();
    await form.getByLabel('What else do you need designed?').fill('Event backdrop');
    await form.getByLabel('Budget from (₱)').fill('9000');
    await form.getByLabel('Budget to (₱)').fill('1000');
    await post.click();
    await expect(form.getByText('Your maximum budget cannot be lower than your minimum.')).toBeVisible();
    await attach(page, form.getByRole('button', { name: /Add reference images/ }), BAD_FILE);
    await expect(form.getByText(/That file type isn't supported/)).toBeVisible();
    await form.getByLabel('Budget to (₱)').fill('12000');
    await post.click();
    await expect(form).toBeHidden();
    await page.goto('/dashboard/designs');
    await expect(page.getByRole('heading', { name: 'Event backdrop' })).toBeVisible();
  });

  test('a design request can be edited and cancelled', async ({ page }) => {
    const main = page.getByRole('main');
    await page.goto('/dashboard/designs/d2');
    await main.getByRole('button', { name: 'Edit request details' }).click();
    await main.getByLabel('Budget to (₱)').fill('9500');
    await main.getByRole('button', { name: 'Save changes' }).click();
    await expect(main.getByText('₱3,000 to ₱9,500')).toBeVisible();
    await main.getByRole('button', { name: 'Cancel request' }).click();
    await page.getByRole('dialog', { name: 'Cancel this design request?' }).getByRole('button', { name: 'Cancel request' }).click();
    await expect(main.getByRole('button', { name: 'Cancel request' })).toBeHidden();
  });

  test('profile checks the name and mobile number and remembers changes', async ({ page }) => {
    await page.goto('/dashboard/profile');
    const save = page.getByRole('button', { name: 'Save changes' });
    // The fields fill in when the account arrives; typing before that would be overwritten.
    await expect(page.getByLabel('Full name')).toHaveValue('Maria Santos');
    await expect(save).toBeDisabled();
    await page.getByLabel('Full name').fill(' ');
    await save.click();
    await expect(page.getByText('Enter your name.')).toBeVisible();
    await page.getByLabel('Full name').fill('Maria S. Santos');
    await page.getByLabel('Mobile number').fill('555');
    await save.click();
    await expect(page.getByText(/Enter a valid Philippine mobile number/)).toBeVisible();
    await page.getByLabel('Mobile number').fill('0918 765 4321');
    await page.getByLabel('City').fill('Makati City');
    await save.click();
    await expect(page.getByRole('button', { name: 'Saved' })).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Full name')).toHaveValue('Maria S. Santos');
    await expect(page.getByLabel('City')).toHaveValue('Makati City');
  });

  test('settings send a reset link and sign out', async ({ page }) => {
    await page.goto('/dashboard/settings');
    await page.getByRole('main').getByRole('button', { name: 'Send password reset link' }).click();
    await expect(page.getByRole('main').getByRole('button', { name: 'Reset link sent' })).toBeDisabled();
    await page.getByRole('main').getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByRole('heading', { level: 1, name: /Get your printing done/ })).toBeVisible();
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { level: 1, name: /Get your printing done/ })).toBeVisible();
  });
});

test.describe('Printing partner forms', () => {
  test.use({ role: 'partner' });

  test('quotation checks its numbers, keeps a draft, and can be withdrawn', async ({ page }) => {
    const main = page.getByRole('main');
    await page.goto('/partner/opportunities/op3');
    await main.getByRole('button', { name: 'Submit Quotation' }).click();
    const submit = main.getByRole('button', { name: 'Submit quotation', exact: true });
    await submit.click();
    await expect(main.getByText('Enter a total price greater than zero.')).toBeVisible();
    await main.getByLabel('Total price (₱)').fill('12500');
    await main.getByLabel('Turnaround (days)').fill('0');
    await submit.click();
    await expect(main.getByText('Enter a turnaround of at least one day.')).toBeVisible();
    await main.getByLabel('Turnaround (days)').fill('8');
    await main.getByLabel('Down payment (%)').fill('150');
    await submit.click();
    await expect(main.getByText('Enter a down payment between 0 and 100%.')).toBeVisible();
    await main.getByLabel('Down payment (%)').fill('30');
    await main.getByLabel('Valid until').fill(daysFromNow(-3));
    await submit.click();
    await expect(main.getByText('The validity date has already passed.')).toBeVisible();
    await main.getByLabel('Valid until').fill(daysFromNow(10));
    await main.getByRole('switch', { name: 'Delivery available' }).click();
    await main.getByRole('button', { name: 'Save draft' }).click();
    await expect(main.getByRole('button', { name: 'Save draft' })).toBeEnabled();
    await page.reload();
    await expect(main.getByLabel('Total price (₱)')).toHaveValue('12500');
    await submit.click();
    await expect(main.getByRole('heading', { name: 'Your quotation is with the customer' })).toBeVisible();
    await main.getByRole('button', { name: 'Withdraw and quote again' }).click();
    await page.getByRole('dialog', { name: 'Withdraw this quotation?' }).getByRole('button', { name: 'Withdraw' }).click();
    await expect(main.getByRole('heading', { name: 'Your quotation is with the customer' })).toBeHidden();
  });

  test('an opportunity can be declined', async ({ page }) => {
    const main = page.getByRole('main');
    await page.goto('/partner/opportunities/op4');
    await main.getByRole('button', { name: 'Decline' }).click();
    await page.getByRole('dialog', { name: 'Decline this opportunity?' }).getByRole('button', { name: 'Decline' }).click();
    await expect(main.getByText('Declined')).toBeVisible();
  });

  test('a quotation opens from My Quotations', async ({ page }) => {
    const main = page.getByRole('main');
    await page.goto('/partner/quotes');
    const row = main.getByRole('button', { name: /Cup Sleeves/ });
    await row.click();
    await expect(row).toHaveAttribute('aria-expanded', 'true');
    await expect(main.getByRole('heading', { name: 'Your quotation is with the customer' })).toBeVisible();
  });

  test('a job waiting for payment cannot be moved forward', async ({ page }) => {
    await page.goto('/partner/projects');
    const unpaid = cardWith(page, 'Takeaway Bags');
    await expect(unpaid.getByText(/Waiting for the customer's platform fee payment/)).toBeVisible();
    await expect(unpaid.getByRole('button', { name: /^Mark as/ })).toHaveCount(0);
    const popup = page.waitForEvent('popup');
    await cardWith(page, 'Pastry Boxes').getByRole('button', { name: /pastry-box-artwork.pdf/ }).click();
    await popup;
  });

  test('business profile checks required fields and remembers changes', async ({ page }) => {
    const main = page.getByRole('main');
    await page.goto('/partner/profile');
    const save = main.getByRole('button', { name: 'Save profile' });
    // Wait for the saved details and categories to arrive; they would overwrite anything done sooner.
    await expect(main.getByLabel(/^Printing business name/)).toHaveValue('Manila Offset Press');
    await expect(main.getByRole('button', { name: 'Coffee Shop' })).toHaveAttribute('aria-pressed', 'true');
    await main.getByLabel(/^Printing business name/).fill('');
    await save.click();
    await expect(main.getByText('Enter your printing business name.')).toBeVisible();
    await main.getByLabel(/^Printing business name/).fill('Manila Offset & Co.');
    await main.getByLabel('Typical turnaround (days)').fill('10');
    await main.getByRole('button', { name: 'Marketing Materials' }).click();
    await save.click();
    await expect(page.getByText('Profile saved', { exact: true })).toBeVisible();
    await page.reload();
    await expect(main.getByLabel(/^Printing business name/)).toHaveValue('Manila Offset & Co.');
    await expect(main.getByRole('button', { name: 'Marketing Materials' })).toHaveAttribute('aria-pressed', 'true');
  });
});

test.describe('Designer forms', () => {
  test.use({ role: 'designer' });

  test('proposal checks its numbers, and can be withdrawn', async ({ page }) => {
    const main = page.getByRole('main');
    await page.goto('/designer/opportunities/dop2');
    await main.getByLabel('Your clarification question').fill('Is the inside printed too?');
    await main.getByRole('button', { name: 'Send question' }).click();
    await expect(main.getByText('Waiting for the customer to reply.')).toBeVisible();
    await main.getByRole('button', { name: 'Submit Proposal' }).click();
    const submit = main.getByRole('button', { name: 'Submit proposal', exact: true });
    await submit.click();
    await expect(main.getByText('Enter a price greater than zero.')).toBeVisible();
    await main.getByLabel('Price (₱)').fill('9000');
    await main.getByLabel('Down payment (%)').fill('50');
    await main.getByLabel('Turnaround (days)').fill('7');
    await main.getByLabel('Valid until').fill(daysFromNow(-1));
    await submit.click();
    await expect(main.getByText('The validity date has already passed.')).toBeVisible();
    await main.getByLabel('Valid until').fill(daysFromNow(7));
    await submit.click();
    await expect(main.getByRole('heading', { name: 'Your proposal is with the customer' })).toBeVisible();
    await main.getByRole('button', { name: 'Withdraw and propose again' }).click();
    await page.getByRole('dialog', { name: 'Withdraw this proposal?' }).getByRole('button', { name: 'Withdraw' }).click();
    await expect(main.getByRole('heading', { name: 'Your proposal is with the customer' })).toBeHidden();
  });

  test('a job can be declined', async ({ page }) => {
    await page.goto('/designer/opportunities/dop2');
    await page.getByRole('main').getByRole('button', { name: 'Decline' }).click();
    await page.getByRole('dialog', { name: 'Decline this opportunity?' }).getByRole('button', { name: 'Decline' }).click();
    await expect(page.getByRole('main').getByText('Declined')).toBeVisible();
  });

  test('a customer who has asked for changes can be sent the next revision', async ({ page }) => {
    await page.goto('/designer/orders');
    const job = cardWith(page, 'Hot sauce label system');
    await attach(page, job.getByRole('button', { name: /Upload next revision/ }), BAD_FILE);
    await expect(job.getByText(/That file type isn't supported/)).toBeVisible();
    await attach(page, job.getByRole('button', { name: /Upload next revision/ }), { ...PDF, name: 'hot-sauce-v2.pdf' });
    await expect(job.getByText('Rev 2 — hot-sauce-v2.pdf')).toBeVisible();
  });

  test('profile checks its fields, remembers changes and takes portfolio samples', async ({ page }) => {
    const main = page.getByRole('main');
    await page.goto('/designer/profile');
    const save = main.getByRole('button', { name: 'Save changes' });
    // As above: wait for the saved profile before changing it.
    await expect(main.getByLabel('City')).toHaveValue('Cebu City');
    await expect(main.getByRole('button', { name: 'Label Design' })).toHaveAttribute('aria-pressed', 'true');
    await main.getByLabel('City').fill('');
    await save.click();
    // Shown twice on this page: above the portfolio and beside the Save button.
    await expect(main.getByText('Enter your city.')).toHaveCount(2);
    await main.getByLabel('City').fill('Mandaue City');
    await main.getByLabel('Rate to (₱)').fill('100');
    await save.click();
    await expect(main.getByText('Your maximum rate cannot be lower than your minimum.').first()).toBeVisible();
    await main.getByLabel('Rate to (₱)').fill('20000');
    await save.click();
    await expect(main.getByText('Saved')).toBeVisible();
    await page.reload();
    await expect(main.getByLabel('City')).toHaveValue('Mandaue City');
    await attach(page, main.getByRole('button', { name: /Add samples/ }), BAD_FILE);
    await expect(main.getByText(/Upload a JPG, PNG, WebP, or PDF/).first()).toBeVisible();
    await attach(page, main.getByRole('button', { name: /Add samples/ }), { ...PDF, name: 'sample.pdf' });
    await main.getByRole('button', { name: 'Remove sample.pdf' }).click();
    await expect(main.getByText(/No samples yet/)).toBeVisible();
  });
});

test.describe('Deleting an account', () => {
  test('a visitor is asked to log in, and stays on the page afterwards', async ({ page }) => {
    await page.goto('/delete-account');
    const main = page.getByRole('main');
    await expect(main.getByRole('link', { name: 'hello@printair.ph' })).toHaveAttribute('href', /^mailto:hello@printair\.ph\?subject=/);
    await main.getByRole('button', { name: 'Log in to continue' }).click();
    const sheet = page.getByRole('dialog').last();
    await sheet.getByLabel('Email address').fill('bea@studio.ph');
    await sheet.getByRole('button', { name: 'Continue' }).click();
    await sheet.getByLabel('Password', { exact: true }).fill('demo-password');
    await sheet.getByRole('button', { name: 'Log in', exact: true }).click();
    await expect(main.getByText('bea@studio.ph')).toBeVisible();
    await expect(main.getByRole('button', { name: 'Delete my account' })).toBeVisible();
    await expect(page).toHaveURL(/\/delete-account$/);
  });

  test.describe('signed in', () => {
    test.use({ role: 'customer' });

    test('can be requested from the account menu, cancelled, and completed by an admin', async ({ page, isMobile }) => {
      const main = page.getByRole('main');
      await page.goto('/dashboard/settings');
      await expect(main.getByRole('link', { name: 'Delete my account' })).toHaveAttribute('href', '/delete-account');
      await openAccount(page, isMobile, 'maria@kapekalye.ph');
      await page.getByRole('dialog').getByRole('button', { name: /^Delete my account/ }).click();
      await expect(main.getByRole('heading', { level: 1, name: 'Delete your account' })).toBeVisible();

      const ask = main.getByRole('button', { name: 'Delete my account' });
      const sure = page.getByRole('dialog', { name: 'Ask us to delete this account?' });
      await ask.click();
      await sure.getByRole('button', { name: 'Keep my account' }).click();
      await expect(ask).toBeVisible();

      await main.getByLabel('Why are you leaving? (optional)').fill('Closing the café.');
      await ask.click();
      await sure.getByRole('button', { name: 'Yes, delete my account' }).click();
      await expect(main.getByText(/We received your request on .* within 30 days/)).toBeVisible();
      await page.reload();
      await expect(main.getByText(/We received your request/)).toBeVisible();

      await main.getByRole('button', { name: 'Cancel the request' }).click();
      await expect(page.getByText('Request cancelled. Your account stays.')).toBeVisible();
      await ask.click();
      await sure.getByRole('button', { name: 'Yes, delete my account' }).click();
      await expect(main.getByText(/We received your request/)).toBeVisible();

      await switchRole(page, 'admin');
      await page.goto('/admin/deletion-requests');
      const row = main.getByRole('listitem').filter({ hasText: 'maria@kapekalye.ph' });
      await expect(main.getByRole('listitem').filter({ hasText: 'jun@cebupack.ph' })).toContainText('We have closed the shop.');
      await row.getByRole('button', { name: 'Mark as completed' }).click();
      const done = page.getByRole('dialog', { name: 'Mark this request as completed?' });
      await expect(done.getByRole('button', { name: 'Mark completed' })).toBeDisabled();
      await done.getByLabel(/^What was done/).fill('Details removed.');
      await done.getByRole('button', { name: 'Mark completed' }).click();
      await expect(page.getByText('Request marked completed.')).toBeVisible();
      await expect(row).toHaveCount(0);
      await expect(main.getByRole('listitem')).toHaveCount(1);
    });
  });
});

test.describe('Admin forms', () => {
  test.use({ role: 'admin' });

  test('suspending and reinstating an account needs a reason', async ({ page }) => {
    const main = page.getByRole('main');
    await page.goto('/admin');
    // A table on desktop, cards on phones.
    const row = main.getByRole('row').or(main.getByRole('listitem')).filter({ hasText: 'liza@davaodigital.ph' }).filter({ visible: true });
    await row.getByRole('button', { name: 'Suspend' }).click();
    const suspend = page.getByRole('dialog', { name: 'Suspend this account?' });
    await expect(suspend.getByRole('button', { name: 'Suspend' })).toBeDisabled();
    await suspend.getByLabel(/^Reason/).fill('Test suspension.');
    await suspend.getByRole('button', { name: 'Suspend' }).click();
    await expect(page.getByText('Account suspended.')).toBeVisible();
    await row.getByRole('button', { name: 'Reinstate' }).click();
    const reinstate = page.getByRole('dialog', { name: 'Reinstate this account?' });
    await reinstate.getByLabel(/^Reason/).fill('Cleared.');
    await reinstate.getByRole('button', { name: 'Reinstate' }).click();
    await expect(page.getByText('Account reinstated.')).toBeVisible();
    await expect(row.getByRole('button', { name: 'Suspend' })).toBeVisible();
  });

  for (const [path, comment] of [
    ['/admin/reviews', 'Good quality. Proof took a little longer than expected.'],
    ['/admin/design-reviews', 'Files went straight to the printer with zero fixes.'],
  ]) {
    test(`a review can be hidden and restored on ${path}`, async ({ page }) => {
      await page.goto(path);
      const card = page.getByRole('main').getByRole('listitem').filter({ hasText: comment });
      await card.getByRole('button', { name: 'Hide' }).click();
      const hide = page.getByRole('dialog', { name: 'Hide this review?' });
      await hide.getByLabel(/^Reason/).fill('Off topic.');
      await hide.getByRole('button', { name: 'Hide' }).click();
      await expect(card.getByText('Off topic.')).toBeVisible();
      await card.getByRole('button', { name: 'Restore' }).click();
      const restore = page.getByRole('dialog', { name: 'Restore this review?' });
      await restore.getByLabel(/^Reason/).fill('Fine after all.');
      await restore.getByRole('button', { name: 'Restore' }).click();
      await expect(card.getByRole('button', { name: 'Hide' })).toBeVisible();
    });
  }
});
