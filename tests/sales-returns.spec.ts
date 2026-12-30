import { test, expect } from '@playwright/test';
import { bdt, getState, nav, resetToSeed, shot } from './helpers';

test('POS: multi-item discount sale deducts exact stock and writes exact invoice/movements', async ({ page }) => {
  await resetToSeed(page);
  const before = await getState(page);
  const [g1, g2] = before.inventory;
  const s1 = Object.keys(g1.sizes).find((s) => g1.sizes[s] > 0)!;
  const s2 = Object.keys(g2.sizes).find((s) => g2.sizes[s] >= 2)!;
  const q1 = 1;
  const q2 = 2;
  const subtotal = Number((q1 * g1.retailPrice + q2 * g2.retailPrice).toFixed(2));
  const discount = 25;
  const total = Number((subtotal - discount).toFixed(2));

  await nav(page, 'Sales / Orders');
  const productSelect = page.locator('select').nth(0);
  const sizeSelect = page.locator('select').nth(1);
  const qtyInput = page.locator('input[type="number"]').first();
  const discountInput = page.locator('label:has-text("Discount") + input');

  // Insufficient-stock add attempt must not create a cart line
  await productSelect.selectOption(g1.id);
  await sizeSelect.selectOption(s1);
  await qtyInput.fill(String(g1.sizes[s1] + 5));
  await page.getByRole('button', { name: 'Add to cart' }).click();
  await expect(page.getByText('Cart is empty.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Complete sale' })).toBeDisabled();

  // Build valid 2-line cart
  await qtyInput.fill(String(q1));
  await page.getByRole('button', { name: 'Add to cart' }).click();
  await productSelect.selectOption(g2.id);
  await sizeSelect.selectOption(s2);
  await qtyInput.fill(String(q2));
  await page.getByRole('button', { name: 'Add to cart' }).click();
  await expect(page.getByText(g1.sku).last()).toBeVisible();
  await expect(page.getByText(g2.sku).last()).toBeVisible();
  await discountInput.fill(String(discount));
  await expect(page.getByText(bdt(total)).first()).toBeVisible();

  await page.getByRole('button', { name: 'Complete sale' }).click();
  await expect(page.getByText('Sale recorded')).toBeVisible();
  await expect(page.getByText('Cart is empty.')).toBeVisible();

  const after = await getState(page);
  expect(after.sales.length).toBe(1);
  const sale = after.sales[0];
  expect(sale.status).toBe('Completed');
  expect(sale.invoiceNumber).toMatch(/^INV-\d{8}-\d{4}$/);
  expect(sale.items.length).toBe(2);
  expect(sale.subtotal).toBe(subtotal);
  expect(sale.discountAmount).toBe(discount);
  expect(sale.total).toBe(total);
  expect(after.inventory.find((g: any) => g.id === g1.id).sizes[s1]).toBe(g1.sizes[s1] - q1);
  expect(after.inventory.find((g: any) => g.id === g2.id).sizes[s2]).toBe(g2.sizes[s2] - q2);
  const saleMovements = after.movements.filter((m: any) => m.type === 'Sale' && String(m.note || '').includes(sale.invoiceNumber));
  expect(saleMovements.length).toBe(2);
  expect(saleMovements).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ garmentId: g1.id, size: s1, delta: -q1, balanceAfter: g1.sizes[s1] - q1 }),
      expect.objectContaining({ garmentId: g2.id, size: s2, delta: -q2, balanceAfter: g2.sizes[s2] - q2 }),
    ])
  );

  await page.getByRole('button', { name: /Sales History/ }).click();
  await expect(page.getByText(sale.invoiceNumber)).toBeVisible();
  await expect(page.getByText(bdt(total)).first()).toBeVisible();
  await page.getByRole('button', { name: 'View', exact: true }).click();
  await expect(page.getByText(bdt(subtotal))).toBeVisible();
  await expect(page.getByText(`-${bdt(discount)}`)).toBeVisible();
  const invoiceModal = page.locator('div.fixed.inset-0', { has: page.getByRole('heading', { name: sale.invoiceNumber }) });
  await invoiceModal.locator('button').click();
  await expect(invoiceModal).toHaveCount(0);
  await shot(page, '13-pos-sale');
});

test('Sale return: exact stock restoration, Return movements, duplicate-return guard, return-adjusted totals', async ({ page }) => {
  await resetToSeed(page);
  const before = await getState(page);
  const g = before.inventory[0];
  const size = Object.keys(g.sizes).find((s) => g.sizes[s] >= 2)!;
  const qty = 2;

  await nav(page, 'Sales / Orders');
  await page.locator('select').nth(0).selectOption(g.id);
  await page.locator('select').nth(1).selectOption(size);
  await page.locator('input[type="number"]').first().fill(String(qty));
  await page.getByRole('button', { name: 'Add to cart' }).click();
  await page.getByRole('button', { name: 'Complete sale' }).click();
  await expect(page.getByText('Sale recorded')).toBeVisible();
  let state = await getState(page);
  const sale = state.sales[0];
  expect(state.inventory.find((x: any) => x.id === g.id).sizes[size]).toBe(g.sizes[size] - qty);

  await page.getByRole('button', { name: /Sales History/ }).click();
  const historyRow = page.locator('tbody tr', { hasText: sale.invoiceNumber });
  await expect(page.getByText(`Completed sales total: ${bdt(sale.total)}`)).toBeVisible();
  await historyRow.getByRole('button', { name: 'Return' }).click();
  await expect(page.getByText('Sale returned and stock restored')).toBeVisible();

  state = await getState(page);
  expect(state.sales.find((s: any) => s.id === sale.id).status).toBe('Returned');
  expect(state.inventory.find((x: any) => x.id === g.id).sizes[size]).toBe(g.sizes[size]);
  expect(state.movements[0]).toMatchObject({
    garmentId: g.id,
    size,
    type: 'Return',
    delta: qty,
    balanceAfter: g.sizes[size],
  });
  await expect(historyRow.getByText('Returned')).toBeVisible();
  await expect(historyRow.getByRole('button', { name: 'Return' })).toHaveCount(0);
  await expect(page.getByText(`Completed sales total: ${bdt(0)}`)).toBeVisible();
  await shot(page, '14-sale-return');
});
