import { test, expect, type Page } from './fixtures';

// The shared e2e clock is a July school day. A development-only cookie previews
// December for Wrapped without changing any other test's clock.
const origin = 'http://127.0.0.1:3100';
const previewCookie = { name: 'watercycle_wrapped_preview', value: '2026-12-15T17:00:00Z', url: origin };

async function login(page: Page, username: string, teacher = false) {
  await page.goto('/');
  await page.getByRole('button', { name: teacher ? 'I’m a teacher' : 'I’m a student' }).click();
  await page.getByLabel('Username', { exact: true }).fill(username);
  await page.getByLabel('Password', { exact: true }).fill('1234567890');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sign out', exact: true })).toBeVisible();
}
const banner = (page: Page) => page.getByRole('region', { name: 'Your breaks, Wrapped' });

test.describe.configure({ mode: 'serial' });

test('the Wrapped banner stays hidden outside December', async ({ page }) => {
  const wrapped = page.waitForResponse(response => response.url().endsWith('/api/student/wrapped'));
  await login(page, 'teststudent');
  expect(await (await wrapped).json()).toEqual({ available: false });
  await expect(banner(page)).toHaveCount(0);
});

test('a student taps through the story, and the X hides it for the year', async ({ page, context }) => {
  await context.addCookies([previewCookie]);
  await login(page, 'teststudent');
  await expect(banner(page)).toBeVisible();
  await banner(page).getByRole('button', { name: /Your breaks, Wrapped is here/ }).click();
  const story = page.getByRole('dialog', { name: 'Your breaks, Wrapped' });
  await expect(story).toContainText('Let’s see the receipts.');
  await story.getByRole('button', { name: 'Next slide' }).click();
  await expect(story).toContainText('in the restroom.');
  await expect(story).toContainText(/Top \d+%\./);
  await page.keyboard.press('ArrowRight');
  await expect(story).toContainText('at the water fountain.');
  await page.keyboard.press('ArrowLeft');
  await expect(story).toContainText('in the restroom.');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(story).toContainText('out of class.');
  await story.getByRole('button', { name: 'Next slide' }).click();
  await expect(story).toContainText('That’s a wrap on 2026.');
  await story.getByRole('button', { name: 'Done' }).click();
  await expect(story).toHaveCount(0);
  // Closing the story keeps the banner; only the X dismisses it.
  await expect(banner(page)).toBeVisible();
  await banner(page).getByRole('button', { name: /Your breaks, Wrapped is here/ }).click();
  await page.keyboard.press('Escape');
  await expect(story).toHaveCount(0);
  const dismissed = page.waitForResponse(response => response.url().endsWith('/api/wrapped/dismiss') && response.ok());
  await banner(page).getByRole('button', { name: 'Dismiss Your breaks, Wrapped for this year' }).click();
  await dismissed;
  await expect(banner(page)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Sign out', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'My Classes' })).toBeVisible();
  await expect(banner(page)).toHaveCount(0);
});

test('a teacher sees class totals and the Hall of Fame for each class', async ({ page, context }) => {
  await context.addCookies([previewCookie]);
  await login(page, 'teachertest', true);
  await banner(page).getByRole('button', { name: /class’s breaks, Wrapped/ }).click();
  const story = page.getByRole('dialog', { name: 'Your breaks, Wrapped' });
  await expect(story).toContainText('Your class spent');
  await expect(story).toContainText('hours of ‘can I go real quick?’');
  await story.getByRole('button', { name: 'Next slide' }).click();
  await expect(story.getByRole('heading', { name: 'The Hall of Fame (Hallway Edition)' })).toBeVisible();
  await expect(story.getByRole('list', { name: /Ranking for/ }).getByRole('listitem').first()).toContainText('#1');
  await story.getByRole('button', { name: 'Close Your breaks, Wrapped' }).click();
  await expect(banner(page)).toBeVisible();
});
