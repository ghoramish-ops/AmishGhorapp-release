import { test, expect } from '@playwright/test';
import * as fs from 'fs';
import { getState, nav, resetToSeed, setState, shot } from './helpers';

test('Backup UI: JSON export/import round-trip, invalid rejection, older-backup compatibility', async ({ page }) => {
  await resetToSeed(page);
  const seed = await getState(page);
  // Distinct live marker so we can prove import actually replaces state
  const modified = { ...seed, shopName: 'AmishGhor Export Check' };
  await setState(page, modified);

  // Export via sidebar "Local Data Backup" -> Save
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Save', exact: true }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^amishghor-backup-\d{4}-\d{2}-\d{2}\.json$/);
  await expect(page.getByText('Downloaded JSON backup')).toBeVisible();
  const backupPath = await download.path();
  expect(backupPath).toBeTruthy();
  const exportedRaw = fs.readFileSync(backupPath!, 'utf8');
  const exported = JSON.parse(exportedRaw);
  expect(exported).toEqual(modified);
  await shot(page, '16-backup-export');

  // Mutate state, then import valid backup via sidebar "Load" hidden file input
  await setState(page, { ...seed, shopName: 'Temporary Local Change' });
  expect((await getState(page)).shopName).toBe('Temporary Local Change');
  const fileInput = page.locator('input[type="file"]');
  await fileInput.setInputFiles(backupPath!);
  await expect(page.getByText('Restored shop backup')).toBeVisible();
  expect(await getState(page)).toEqual(modified);

  // Malformed JSON must be rejected and existing data preserved
  await fileInput.setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{not valid json') });
  await expect(page.getByText('Invalid backup JSON file')).toBeVisible();
  expect(await getState(page)).toEqual(modified);

  // Structurally invalid JSON must be rejected and existing data preserved
  await fileInput.setInputFiles({ name: 'wrong-shape.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ foo: 'bar' })) });
  await expect(page.getByText('Invalid backup JSON file')).toBeVisible();
  expect(await getState(page)).toEqual(modified);

  // Older backup lacking customers/sales/orders loads with safe empty defaults
  const legacy: any = { ...seed };
  delete legacy.customers;
  delete legacy.sales;
  delete legacy.orders;
  legacy.shopName = 'Legacy Backup Shop';
  await fileInput.setInputFiles({ name: 'legacy.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(legacy)) });
  await expect(page.getByText('Restored shop backup')).toBeVisible();
  const restored = await getState(page);
  expect(restored.shopName).toBe('Legacy Backup Shop');
  expect(restored.customers).toEqual([]);
  expect(restored.sales).toEqual([]);
  expect(restored.orders).toEqual([]);
  expect(restored.employees).toEqual(seed.employees);
  expect(restored.inventory).toEqual(seed.inventory);
  expect(restored.payroll).toEqual(seed.payroll);
  await nav(page, 'Sales / Orders');
  await page.getByRole('button', { name: /Customers \(/ }).click();
  await expect(page.getByText('No customers yet.')).toBeVisible();
});
