import { randomUUID } from 'node:crypto';
import { expect, test, type Browser, type Page } from '@playwright/test';

const GATEWAY = 'http://127.0.0.1:54321';
const run = randomUUID().slice(0, 8);
const password = 'Correct-horse-9';
const student = { name: 'Asha Rai', email: `asha.${run}@student.ku.edu.np` };
const company = { name: `Acme ${run}`, email: `acme.${run}@example.com` };
const jobTitle = `Backend Intern ${run}`;

async function mailText(to: string, matching: RegExp): Promise<string> {
  let text = '';
  await expect
    .poll(async () => {
      const mails = await (await fetch(`${GATEWAY}/_test/mails?to=${encodeURIComponent(to)}`)).json();
      text = mails.map((mail: { text: string }) => mail.text).filter((body: string) => matching.test(body)).at(-1) ?? '';
      return text;
    })
    .not.toBe('');
  return text;
}

/** A separate browser profile, like a second person. Any uncaught page error fails the test. */
async function person(browser: Browser, errors: string[]): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('dialog', (dialog) => void dialog.accept());
  return page;
}

async function signIn(page: Page, email: string, secret = password) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(secret);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

test('from sign-up to a conversation', async ({ browser }) => {
  const errors: string[] = [];
  const [studentPage, companyPage, adminPage] = await Promise.all([1, 2, 3].map(() => person(browser, errors)));

  await test.step('student signs up and confirms the email', async () => {
    await studentPage!.goto('/');
    await studentPage!.getByRole('link', { name: 'Student sign up' }).click();
    await studentPage!.getByLabel('Full name').fill(student.name);
    await studentPage!.getByLabel('KU email').fill(student.email);
    await studentPage!.getByLabel('Password').fill(password);
    await studentPage!.getByRole('button', { name: 'Create account' }).click();
    const code = (await mailText(student.email, /\b\d{6}\b/)).match(/\b\d{6}\b/)![0];
    await studentPage!.getByLabel('Verification code').fill(code);
    await studentPage!.getByRole('button', { name: 'Verify' }).click();
    await expect(studentPage!.getByRole('heading', { name: `Hello, ${student.name}` })).toBeVisible();
  });

  await test.step('company signs up and uploads a document', async () => {
    await companyPage!.goto('/register/company');
    await companyPage!.getByLabel('Company name').fill(company.name);
    await companyPage!.getByLabel('Email').fill(company.email);
    await companyPage!.getByLabel('Password').fill(password);
    await companyPage!.getByRole('button', { name: /create|register/i }).click();
    await signIn(companyPage!, company.email);
    await companyPage!.getByRole('link', { name: 'Upload verification documents' }).click();
    await companyPage!.getByLabel('Document file').setInputFiles({
      name: 'certificate.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4 certificate'),
    });
    await companyPage!.getByRole('button', { name: 'Upload document' }).click();
    await expect(companyPage!.getByText('certificate.pdf')).toBeVisible();
  });

  await test.step('admin approves the company', async () => {
    await adminPage!.goto('/login/admin');
    await adminPage!.getByLabel('Email').fill('admin@kupc.local');
    await adminPage!.getByLabel('Password').fill('local-admin-password');
    await adminPage!.getByRole('button', { name: 'Admin sign in' }).click();
    await adminPage!.getByRole('link', { name: 'Company Requests' }).click();
    const request = adminPage!.getByRole('listitem').filter({ has: adminPage!.getByRole('heading', { name: company.name }) });
    await request.getByRole('button', { name: 'Approve' }).click();
    await expect(request).toHaveCount(0);
  });

  await test.step('company posts and publishes a job', async () => {
    await companyPage!.goto('/app/job-post/new');
    await companyPage!.getByLabel(/title/i).fill(jobTitle);
    await companyPage!.getByLabel(/description/i).fill('Build the placement platform with a small, friendly team.');
    await companyPage!.getByRole('button', { name: 'Save draft' }).click();
    await companyPage!.getByRole('button', { name: 'Publish' }).click();
    await expect(companyPage!.getByRole('button', { name: /publish/i })).toHaveCount(0);
    await companyPage!.goto('/app/dashboard');
    await expect(companyPage!.getByRole('row', { name: new RegExp(jobTitle) })).toContainText('open');
  });

  await test.step('student skips, undoes, then likes the job', async () => {
    await studentPage!.getByRole('link', { name: 'Discover' }).first().click();
    await studentPage!.getByLabel('Search').fill(jobTitle);
    await studentPage!.getByRole('button', { name: 'Apply filters' }).click();
    await expect(studentPage!.getByRole('link', { name: jobTitle })).toBeVisible();
    await studentPage!.getByRole('button', { name: 'Skip' }).click();
    await studentPage!.getByRole('button', { name: `Undo ${jobTitle}` }).click();
    await expect(studentPage!.getByRole('link', { name: jobTitle })).toBeVisible();
    await studentPage!.getByRole('button', { name: 'Like' }).click();
    await expect(studentPage!.getByText('You’re caught up')).toBeVisible();
  });

  await test.step('company matches and both sides talk', async () => {
    await companyPage!.goto('/app/applicants');
    await companyPage!.getByRole('button', { name: 'Match', exact: true }).click();
    await expect(companyPage!.getByText('Matched')).toBeVisible();
    await companyPage!.goto('/app/matches');
    await companyPage!.getByRole('button', { name: 'Message' }).click();
    await companyPage!.getByLabel('Message', { exact: true }).fill('Hello Asha, can you talk on Friday?');
    await companyPage!.getByRole('button', { name: 'Send' }).click();

    await studentPage!.goto('/app/notifications');
    await expect(studentPage!.getByRole('link', { name: 'Notifications, 2 unread' })).toBeVisible();
    await studentPage!.getByRole('button', { name: new RegExp(`New messages from ${company.name}`) }).click();
    await expect(studentPage!.getByRole('listitem').getByText('Hello Asha, can you talk on Friday?').last()).toBeVisible();
    await studentPage!.getByLabel('Message', { exact: true }).fill('Yes, Friday works.');
    await studentPage!.keyboard.press('Enter');

    // Arrives by polling, without a reload.
    await expect(companyPage!.getByRole('log').getByText('Yes, Friday works.')).toBeVisible({ timeout: 10_000 });
    await expect(companyPage!.getByRole('log').getByText(/Read/)).toBeVisible({ timeout: 10_000 });
  });

  await test.step('student reports the company and the admin sees it', async () => {
    await studentPage!.getByRole('button', { name: 'Report' }).click();
    await studentPage!.getByLabel('Reason').fill('They asked for a payment before the interview.');
    await studentPage!.getByRole('button', { name: 'Send report' }).click();
    await expect(studentPage!.getByText('Report sent')).toBeVisible();
    await adminPage!.getByRole('link', { name: 'Reports', exact: true }).click();
    await expect(adminPage!.getByRole('listitem').filter({ hasText: company.email })).toContainText('asked for a payment');
    await adminPage!.getByRole('link', { name: 'Analytics' }).click();
    await expect(adminPage!.getByText('Sign-ups').first()).toBeVisible();
  });

  await test.step('student resets a forgotten password', async () => {
    await studentPage!.getByRole('button', { name: 'Sign out' }).click();
    await studentPage!.goto('/login');
    await studentPage!.getByRole('link', { name: 'Forgot password?' }).click();
    // The sign-in page also has an Email field: wait for the new page before typing.
    await expect(studentPage!.getByRole('heading', { name: 'Reset your password' })).toBeVisible();
    await studentPage!.getByLabel('Email').fill(student.email);
    await studentPage!.getByRole('button', { name: 'Send reset link' }).click();
    const link = (await mailText(student.email, /reset-password/)).match(/https?:\S+/)![0];
    await studentPage!.goto(link);
    await studentPage!.getByLabel('New password').fill('Another-horse-10');
    await studentPage!.getByRole('button', { name: 'Save password' }).click();
    await expect(studentPage!.getByRole('status')).toContainText('password was changed');
    await signIn(studentPage!, student.email, 'Another-horse-10');
    await expect(studentPage!.getByRole('heading', { name: `Hello, ${student.name}` })).toBeVisible();
  });

  expect(errors).toEqual([]);
});

test('works on a phone', async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 375, height: 700 } })).newPage();
  // Its own account, so a failure in the test above cannot break this one.
  const phone = { name: `Phone ${run}`, email: `phone.${run}@example.com` };
  await page.goto('/register/company');
  await page.getByLabel('Company name').fill(phone.name);
  await page.getByLabel('Email').fill(phone.email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: /create|register/i }).click();
  await signIn(page, phone.email);
  await expect(page.getByRole('heading', { name: phone.name })).toBeVisible();
  for (const path of ['dashboard', 'chat', 'matches', 'applicants', 'company-profile', 'settings', 'notifications', 'job-post']) {
    await page.goto(`/app/${path}`);
    await page.waitForLoadState('networkidle');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${path} is wider than the screen`).toBeLessThanOrEqual(0);
  }
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('link', { name: 'Interest' }).click();
  await expect(page.getByRole('heading', { name: 'Interest' })).toBeVisible();
});
