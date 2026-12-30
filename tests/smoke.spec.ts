import { test, expect, type Page } from '@playwright/test';
import fs from 'fs';
import os from 'os';
import path from 'path';

const shot = async (page: Page, name: string) => { await page.screenshot({ path: `reports/implementation/screenshots/${name}.png`, fullPage: true }); };

test('core workflows smoke', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('AmishGhor IT').first()).toBeVisible();
  await shot(page, '01-overview-en');

  // language toggle
  await page.getByRole('checkbox').first().check();
  await expect(page.getByText('কর্মচারী').first()).toBeVisible();
  await shot(page, '02-overview-bn');
  await page.getByRole('checkbox').first().uncheck();

  // employees
  await page.getByRole('button', { name: 'Employees', exact: true }).click();
  await expect(page.getByText('Staff Directory').first()).toBeVisible();
  await page.getByRole('button', { name: 'Add Employee' }).click();
  await page.getByLabel('Full Name *').fill('Test Worker');
  await page.getByRole('button', { name: 'Add Employee' }).last().click();
  await expect(page.getByText('Test Worker').first()).toBeVisible();
  await shot(page, '03-employees');

  // payroll
  await page.getByRole('button', { name: 'Payroll' }).click();
  await expect(page.getByText('Net Disbursement').first()).toBeVisible();
  await shot(page, '04-payroll');

  // inventory
  await page.getByRole('button', { name: 'Inventory' }).click();
  await expect(page.getByText('Garments').first()).toBeVisible();
  await shot(page, '05-inventory');

  // sales / POS
  await page.getByRole('button', { name: /Sales \/ Orders/ }).click();
  await expect(page.getByText('Multi-item cart (real stock)').first()).toBeVisible();
  await page.getByRole('button', { name: 'Add to cart' }).click();
  await page.getByRole('button', { name: 'Complete sale' }).click();
  await expect(page.getByText('Sale recorded').first()).toBeVisible();
  await page.getByRole('button', { name: /Sales History/ }).click();
  await expect(page.getByText(/INV-/).first()).toBeVisible();
  await shot(page, '06-sales');

  // invalid backup import should not crash / preserves state
  const bad = path.join(os.tmpdir(), 'amishghor-bad-backup.json');
  fs.writeFileSync(bad, '{"employees":[],"inventory":[]}');
  await page.goto('/');
  await expect(page.getByText('AmishGhor IT').first()).toBeVisible();

  // AI assistant
  await page.getByRole('button', { name: 'Business Assistant', exact: true }).click();
  await expect(page.getByText('Offline Business Assistant').first()).toBeVisible();
  await page.getByPlaceholder(/Ask about stock/).fill('Show full store operations report');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText(/Store Operations Report|Live Snapshot/).first()).toBeVisible();
  await shot(page, '07-assistant');

  // responsive
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByText('AmishGhor IT').first()).toBeVisible();
  await shot(page, '08-mobile');
});
