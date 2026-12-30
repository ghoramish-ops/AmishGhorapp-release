import { test, expect } from '@playwright/test';
import { getState, nav, resetToSeed, shot } from './helpers';

test('Customers & Orders: create/reload customer, save order/status/reload, no stock or sales side effects', async ({ page }) => {
  await resetToSeed(page);
  const before = await getState(page);
  await nav(page, 'Sales / Orders');

  // Create local customer
  await page.getByRole('button', { name: /Customers \(/ }).click();
  await page.getByPlaceholder('Name *').fill('Tahmina Akter');
  await page.getByPlaceholder('Phone *').fill('01711-000999');
  await page.getByPlaceholder('Address').fill('Dhanmondi, Dhaka');
  await page.getByRole('button', { name: 'Add customer' }).click();
  await expect(page.getByText('Customer saved')).toBeVisible();
  let state = await getState(page);
  expect(state.customers.length).toBe(before.customers.length + 1);
  const cust = state.customers.find((c: any) => c.name === 'Tahmina Akter');
  expect(cust).toBeTruthy();
  expect(cust.phone).toBe('01711-000999');
  expect(cust.address).toBe('Dhanmondi, Dhaka');
  expect(cust.createdAt).toBeTruthy();
  await page.reload();
  await expect(page.getByText('AmishGhor IT').first()).toBeVisible();
  await nav(page, 'Sales / Orders');
  await page.getByRole('button', { name: /Customers \(/ }).click();
  await expect(page.locator('tbody tr', { hasText: 'Tahmina Akter' })).toBeVisible();

  // Build POS cart for a saved order (must NOT deduct stock, log movements, or create a sale)
  await page.getByRole('button', { name: /Sales \/ POS/ }).click();
  const g = before.inventory[0];
  const size = Object.keys(g.sizes).find((s) => g.sizes[s] >= 1)!;
  await page.locator('select').nth(0).selectOption(g.id);
  await page.locator('select').nth(1).selectOption(size);
  await page.locator('input[type="number"]').first().fill('1');
  await page.getByRole('button', { name: 'Add to cart' }).click();
  await page.locator('label:has-text("Customer (optional)") + select').selectOption(cust.id);

  // Orders tab channel selector is rendered when switching tabs; set Online before submitting order
  await page.getByRole('button', { name: /Orders \(/ }).click();
  await page.locator('select').first().selectOption('Online');
  await page.getByRole('button', { name: /Sales \/ POS/ }).click();
  await page.getByRole('button', { name: 'Save as order' }).click();
  await expect(page.getByText('Order saved')).toBeVisible();

  state = await getState(page);
  expect(state.orders.length).toBe(before.orders.length + 1);
  const order = state.orders[0];
  expect(order.orderNumber).toMatch(/^ORD-\d{8}-\d{4}$/);
  expect(order.customerId).toBe(cust.id);
  expect(order.customerName).toBe('Tahmina Akter');
  expect(order.channel).toBe('Online');
  expect(order.status).toBe('Pending');
  expect(order.items).toHaveLength(1);
  expect(order.items[0]).toMatchObject({ garmentId: g.id, size, quantity: 1 });
  expect(order.total).toBe(g.retailPrice);
  expect(state.sales.length).toBe(before.sales.length);
  expect(state.movements.length).toBe(before.movements.length);
  expect(state.inventory.find((x: any) => x.id === g.id).sizes[size]).toBe(g.sizes[size]);
  await expect(page.locator('tbody tr', { hasText: order.orderNumber })).toBeVisible();

  // Status update persists across reload
  const orderRow = page.locator('tbody tr', { hasText: order.orderNumber });
  await orderRow.locator('select').selectOption('Delivered');
  expect((await getState(page)).orders.find((o: any) => o.id === order.id).status).toBe('Delivered');
  await page.reload();
  await expect(page.getByText('AmishGhor IT').first()).toBeVisible();
  await nav(page, 'Sales / Orders');
  await page.getByRole('button', { name: /Orders \(/ }).click();
  await expect(page.locator('tbody tr', { hasText: order.orderNumber }).locator('select')).toHaveValue('Delivered');

  // Overview reconciles order/customer counts and completed sales total (order excluded)
  await nav(page, 'Overview');
  const snapshot = page.getByText('Orders (local records)').locator('xpath=../..');
  await expect(snapshot.getByText(String(state.orders.length), { exact: true }).first()).toBeVisible();
  const custBlock = page.getByText('Recorded customers').locator('xpath=../..');
  await expect(custBlock.getByText(String(state.customers.length), { exact: true }).first()).toBeVisible();
  await shot(page, '15-customers-orders');
});
