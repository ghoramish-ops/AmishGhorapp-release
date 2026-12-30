import { test, expect, Page } from '@playwright/test';
import { bdt, getState, nav, resetToSeed, setState, shot } from './helpers';

const VIEWPORTS = [320, 360, 390, 768, 1024, 1440, 1920];
const VIEWS = ['Overview', 'Employees', 'Payroll', 'Inventory', 'Sales / Orders', 'Business Assistant'];

async function assertNoPageOverflow(page: Page, width: number, context: string) {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(overflow.scrollWidth, `horizontal overflow at ${width}px on ${context}`).toBeLessThanOrEqual(width + 1);
  expect(overflow.innerWidth).toBe(width);
}

async function openView(page: Page, width: number, name: string) {
  if (width < 1024) {
    await page.getByRole('button', { name: 'Open navigation', exact: true }).click();
    await page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('button', { name, exact: true }).click();
  } else {
    await nav(page, name);
  }
  await expect(page.getByRole('heading', { level: 1, name, exact: true })).toBeVisible();
}

test('Responsive: 320/360/390/768/1024/1440/1920 no document overflow, nav/modal fit, screenshots', async ({ page }) => {
  await resetToSeed(page);
  for (const width of VIEWPORTS) {
    await page.setViewportSize({ width, height: 900 });
    for (const view of VIEWS) {
      await openView(page, width, view);
      await assertNoPageOverflow(page, width, view);
      if (view === 'Overview' || (width === 390 && view === 'Sales / Orders') || (width === 1440 && view === 'Business Assistant')) {
        await shot(page, `responsive-${width}-${view.toLowerCase().replace(/[^a-z]+/g, '-')}`);
      }
    }
    if (width >= 1024) {
      await expect(page.getByRole('navigation', { name: 'Primary navigation' })).toBeVisible();
    }
    if (width === 320 || width === 390) {
      await openView(page, width, 'Employees');
      await page.getByRole('button', { name: 'Add Employee', exact: true }).click();
      const modal = page.getByRole('heading', { name: 'Add New Employee' }).locator('xpath=ancestor::div[contains(@class,"max-w-lg")]');
      await expect(modal).toBeVisible();
      const box = await modal.boundingBox();
      expect(box).toBeTruthy();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
      await assertNoPageOverflow(page, width, 'Employee modal');
      await shot(page, `responsive-${width}-employee-modal`);
      await modal.getByRole('button', { name: 'Cancel', exact: true }).click();
    }
  }
});

test('Localization: EN/BN toggle, BDT ৳ formatting, Asia/Dhaka date conversion', async ({ page }) => {
  await resetToSeed(page);
  const state = await getState(page);
  state.customers = [{ id: 'cust-tz', name: 'Timezone Check', phone: '01700-000000', createdAt: '2026-12-30T20:00:00.000Z' }];
  await setState(page, state);
  await page.setViewportSize({ width: 1440, height: 900 });

  // English baseline and BDT symbol from actual seed payroll total
  const payrollNet = state.payroll
    .filter((p: any) => p.period === state.currentPeriod)
    .reduce((s: number, p: any) => s + p.netPay, 0);
  await expect(page.getByRole('heading', { level: 1, name: 'Overview', exact: true })).toBeVisible();
  await expect(page.getByText(bdt(payrollNet)).first()).toBeVisible();
  await expect(page.getByText('৳').first()).toBeVisible();

  // Asia/Dhaka date: 2026-12-30T20:00:00Z = 31 Dec 2026 in UTC+6
  await nav(page, 'Sales / Orders');
  await page.getByRole('button', { name: /Customers \(/ }).click();
  const tzRow = page.locator('tbody tr', { hasText: 'Timezone Check' });
  await expect(tzRow.getByText('31 Dec 2026')).toBeVisible();
  await shot(page, '19-localization-en');

  // Bengali toggle
  await page.locator('header input[type="checkbox"]').check();
  await expect(page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('button', { name: 'পণ্য মজুদ', exact: true })).toBeVisible();
  await page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('button', { name: 'সারসংক্ষেপ', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'সারসংক্ষেপ', exact: true })).toBeVisible();
  await expect(page.getByText(bdt(payrollNet)).first()).toBeVisible();
  await expect(page.getByText('৳').first()).toBeVisible();
  await shot(page, '20-localization-bn');

  // Toggle back to English
  await page.locator('header input[type="checkbox"]').uncheck();
  await expect(page.getByRole('heading', { level: 1, name: 'Overview', exact: true })).toBeVisible();
});
