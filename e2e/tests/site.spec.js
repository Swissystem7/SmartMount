// First visit and navigation through the SmartMount static site (CT-014).
// Runs on desktop and a 360px-wide mobile viewport (see ../playwright.config.js).
// Hebrew RTL site: assertions use roles, accessible names, ids and text, not CSS.

const { test, expect } = require('./fixtures');

const PAGES = [
  '/',
  '/about.html',
  '/case/',
  '/lab/',
  '/spec/',
  '/geometry/',
  '/protocol/',
  '/fsm/',
  '/runtime/',
  '/hil/',
  '/power/',
  '/alts/',
  '/dashboard/'
];

test('home: the room, with the honest line on the first screen', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/SmartMount/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('המסך בורח מהשמש');
  await expect(page.getByText('הדמיה. הקושחה לא רצה על לוח, הבוהק לא כויל.')).toBeInViewport();
});

test('home: a low sun tilts the screen, and LED stops at its own limit', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('slider').fill('10');
  await expect(page.locator('#ratioT')).toContainText('מעל פי 3 המסך נוטה', { timeout: 10000 });
  await page.getByRole('button', { name: /^LED/ }).click();
  await expect(page.locator('#ratioT')).toContainText('נעצר בגבול של LED');
  await expect(page.locator('#tagDeg')).toHaveText('20°', { timeout: 15000 });
});

test('home: a dead sensor holds the screen, and the arm view answers for each size', async ({ page }) => {
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'ניווט ראשי' });
  await nav.getByRole('link', { name: 'תקלות' }).click();
  await page.getByRole('button', { name: 'לנתק חיישן' }).click();
  await expect(page.getByRole('heading', { name: 'מחזיק מקום' })).toBeVisible();
  await expect(page.locator('#tagBot')).toHaveText('מנותק');

  await nav.getByRole('link', { name: 'הזרוע' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('נופל');
  await page.getByRole('slider').fill('10');
  await page.getByRole('button', { name: /^43/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('מחזיק');
});

test('home -> the file in short: the honest badge, the panel limits, and the way back', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'התיק בקצרה' }).click();
  await expect(page).toHaveURL(/\/about\.html$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('שני חיישני אור');
  await expect(page.getByText('תיק עבודות — הקושחה לא רצה על לוח')).toBeVisible();
  await expect(page.getByLabel('מגבלות זווית לפי סוג פאנל')).toHaveText('OLED 40°, QLED 30°, LED 20°');
  await page.getByRole('link', { name: 'חזרה לחדר' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('המסך בורח מהשמש');
});

test('the file in short -> engineering case via the main call to action', async ({ page }) => {
  await page.goto('/about.html');
  await page.getByRole('link', { name: 'מקרה הנדסי — 90 שניות למגייסים' }).click();
  await expect(page).toHaveURL(/\/case\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('מקרה הנדסי');
});

test('home: the footer reaches the API contract page, "more" reaches the older pages', async ({ page }) => {
  await page.goto('/');
  const footer = page.getByRole('contentinfo');
  await footer.getByText('עוד', { exact: true }).click();
  await expect(footer.getByRole('link', { name: 'לוח בקרה' })).toBeVisible();
  await footer.getByRole('link', { name: 'חוזה API' }).click();
  await expect(page).toHaveURL(/\/protocol\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('main navigation: the "more" menu reaches the API contract page', async ({ page }) => {
  await page.goto('/case/');
  const nav = page.getByRole('navigation', { name: 'ניווט ראשי' });
  await nav.getByText('עוד', { exact: true }).click();
  await nav.getByRole('link', { name: 'חוזה API' }).click();
  await expect(page).toHaveURL(/\/protocol\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('an unknown path shows the site 404 page with a way home', async ({ page }) => {
  // The fixture fails a test on any 4xx, so this one checks the 404 page itself.
  const res = await page.request.get('/no-such-page/');
  expect(res.status()).toBe(404);
  expect(await res.text()).toContain('SmartMount');
});

for (const path of PAGES) {
  test(path + ' is Hebrew RTL and does not scroll sideways', async ({ page }) => {
    await page.goto(path);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const widths = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth
    }));
    expect(widths.scroll).toBeLessThanOrEqual(widths.client);
  });
}
