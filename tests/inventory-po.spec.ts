import { test, expect } from '@playwright/test';
import { getState, nav, resetToSeed, shot } from './helpers';

test('Inventory: stock adjust logs real delta, floor clamp, real size keys only', async ({ page }) => {
  await resetToSeed(page);
  const before = await getState(page);
  const item = before.inventory[0];
  expect(item).toBeTruthy();
  await nav(page, 'Inventory');

  const row = page.locator('tbody tr', { hasText: item.sku }).first();
  await row.getByRole('button', { name: 'Stock' }).click();
  const modal = page.getByText('Adjust Stock Level').locator('xpath=ancestor::div[contains(@class,"max-w-md")]');
  const sizeSelect = modal.locator('select').nth(0);
  const typeSelect = modal.locator('select').nth(1);
  const qtyInput = modal.locator('input[type="number"]');

  // Size dropdown uses only real garment size keys (no phantom "Free")
  const options = await sizeSelect.locator('option').evaluateAll((els: any[]) => els.map((e) => e.value));
  expect(options).toEqual(Object.keys(item.sizes));
  expect(options).not.toContain('Free');

  const size = options[0];
  const initialQty = item.sizes[size];
  await sizeSelect.selectOption(size);
  await typeSelect.selectOption('Restock');
  await qtyInput.fill('3');
  await expect(modal.getByText(`New balance for size ${size}: ${initialQty + 3}`)).toBeVisible();
  await modal.getByRole('button', { name: 'Apply Adjustment' }).click();

  let state = await getState(page);
  expect(state.inventory.find((g: any) => g.id === item.id).sizes[size]).toBe(initialQty + 3);
  expect(state.movements[0]).toMatchObject({
    garmentId: item.id,
    size,
    type: 'Restock',
    delta: 3,
    balanceAfter: initialQty + 3,
  });

  // Outgoing adjustment larger than available clamps at 0 and logs actual delta
  await row.getByRole('button', { name: 'Stock' }).click();
  await sizeSelect.selectOption(size);
  await typeSelect.selectOption('Sale');
  await qtyInput.fill('999');
  await modal.getByRole('button', { name: 'Apply Adjustment' }).click();
  state = await getState(page);
  expect(state.inventory.find((g: any) => g.id === item.id).sizes[size]).toBe(0);
  expect(state.movements[0]).toMatchObject({
    size,
    type: 'Sale',
    delta: -(initialQty + 3),
    balanceAfter: 0,
  });

  // Add new garment using a non-XS-XXL size preset; size rows must match preset exactly
  await page.getByRole('button', { name: 'Add Garment' }).click();
  const gModal = page.getByText('Add Garment SKU').locator('xpath=ancestor::div[contains(@class,"max-w-2xl")]');
  await gModal.locator('input[placeholder="e.g., Merino Knit Cardigan"]').fill('Test Waistcoat');
  await gModal.locator('input[placeholder="WMN-KN-030"]').fill('TST-WC-001');
  await gModal.getByRole('button', { name: '30–38', exact: true }).click();
  await expect(gModal.getByText('30', { exact: true })).toBeVisible();
  await gModal.getByRole('button', { name: 'Add Garment SKU', exact: true }).last().click();
  state = await getState(page);
  const added = state.inventory.find((g: any) => g.sku === 'TST-WC-001');
  expect(added).toBeTruthy();
  expect(Object.keys(added.sizes)).toEqual(['30', '32', '34', '36', '38']);
  await shot(page, '11-inventory-sizes');
});

test('PO: create, partial multi-receipt 10->4/6->3/3->3, over-receive blocked, exact stock/movements', async ({ page }) => {
  await resetToSeed(page);
  const before = await getState(page);
  const seedPo = before.purchaseOrders.find((p: any) => p.poNumber === 'PO-2026-118');
  expect(seedPo).toBeTruthy();
  expect(seedPo.quantity).toBe(8);
  await nav(page, 'Inventory');
  await page.getByRole('button', { name: 'Suppliers & POs' }).click();

  const poRow = page.locator('tbody tr', { hasText: 'PO-2026-118' });
  const receiveQty = poRow.getByRole('spinbutton', { name: 'Receive quantity for PO-2026-118' });
  const receiveBtn = poRow.getByRole('button', { name: 'Receive', exact: true });
  const garmentBefore = before.inventory.find((g: any) => g.id === seedPo.garmentId);
  const stock0 = garmentBefore.sizes[seedPo.size];
  await expect(receiveQty).toHaveValue('8');
  await expect(poRow.getByText('Ordered')).toBeVisible();

  // 4 of 8
  await receiveQty.fill('4');
  await receiveBtn.click();
  let state = await getState(page);
  let po = state.purchaseOrders.find((p: any) => p.id === seedPo.id);
  expect(po.status).toBe('Partially Received');
  expect(po.receivedQuantity).toBe(4);
  expect(po.receivedAt).toBeFalsy();
  expect(state.inventory.find((g: any) => g.id === seedPo.garmentId).sizes[seedPo.size]).toBe(stock0 + 4);
  expect(state.movements[0]).toMatchObject({
    garmentId: seedPo.garmentId,
    size: seedPo.size,
    type: 'Restock',
    delta: 4,
    balanceAfter: stock0 + 4,
  });
  await expect(poRow.getByText('Partially Received')).toBeVisible();
  await expect(receiveQty).toHaveValue('4');

  // Over-receive (5 remaining 4) is disabled at UI; state unchanged
  await receiveQty.fill('5');
  await expect(receiveBtn).toBeDisabled();
  expect((await getState(page)).purchaseOrders.find((p: any) => p.id === seedPo.id).receivedQuantity).toBe(4);
  await receiveQty.fill('4');
  await expect(receiveBtn).toBeEnabled();

  // 3 of remaining 4
  await receiveQty.fill('3');
  await receiveBtn.click();
  state = await getState(page);
  po = state.purchaseOrders.find((p: any) => p.id === seedPo.id);
  expect(po.status).toBe('Partially Received');
  expect(po.receivedQuantity).toBe(7);
  expect(state.inventory.find((g: any) => g.id === seedPo.garmentId).sizes[seedPo.size]).toBe(stock0 + 7);
  expect(state.movements[0]).toMatchObject({ delta: 3, balanceAfter: stock0 + 7, type: 'Restock' });
  await expect(receiveQty).toHaveValue('1');

  // Final 1 of 8 -> Received
  await receiveBtn.click();
  state = await getState(page);
  po = state.purchaseOrders.find((p: any) => p.id === seedPo.id);
  expect(po.status).toBe('Received');
  expect(po.receivedQuantity).toBe(8);
  expect(po.receivedAt).toBeTruthy();
  expect(state.inventory.find((g: any) => g.id === seedPo.garmentId).sizes[seedPo.size]).toBe(stock0 + 8);
  expect(state.movements[0]).toMatchObject({ delta: 1, balanceAfter: stock0 + 8, type: 'Restock' });
  await expect(poRow.getByRole('button', { name: 'Receive', exact: true })).toHaveCount(0);

  // Create a new PO for 3 units and receive in 3 x 1 receipts, then verify over-receive rejection
  await page.getByRole('button', { name: 'New Purchase Order' }).click();
  const poModal = page.getByText('Create Purchase Order').locator('xpath=ancestor::div[contains(@class,"max-w-md")]');
  await poModal.locator('select').nth(1).selectOption('M');
  await poModal.locator('input[type="number"]').fill('3');
  await poModal.getByRole('button', { name: 'Issue Purchase Order' }).click();
  state = await getState(page);
  const created = state.purchaseOrders[0];
  expect(created.status).toBe('Ordered');
  expect(created.quantity).toBe(3);
  expect(created.size).toBe('M');
  const createdStock0 = state.inventory.find((g: any) => g.id === created.garmentId).sizes[created.size];

  const newRow = page.locator('tbody tr', { hasText: created.poNumber });
  await newRow.getByRole('spinbutton', { name: `Receive quantity for ${created.poNumber}` }).fill('1');
  await newRow.getByRole('button', { name: 'Receive', exact: true }).click();
  state = await getState(page);
  expect(state.purchaseOrders.find((p: any) => p.id === created.id).status).toBe('Partially Received');
  expect(state.inventory.find((g: any) => g.id === created.garmentId).sizes[created.size]).toBe(createdStock0 + 1);
  await newRow.getByRole('spinbutton', { name: `Receive quantity for ${created.poNumber}` }).fill('3');
  await expect(newRow.getByRole('button', { name: 'Receive', exact: true })).toBeDisabled();
  await newRow.getByRole('spinbutton', { name: `Receive quantity for ${created.poNumber}` }).fill('2');
  await newRow.getByRole('button', { name: 'Receive', exact: true }).click();
  state = await getState(page);
  expect(state.purchaseOrders.find((p: any) => p.id === created.id).status).toBe('Received');
  expect(state.purchaseOrders.find((p: any) => p.id === created.id).receivedQuantity).toBe(3);
  expect(state.inventory.find((g: any) => g.id === created.garmentId).sizes[created.size]).toBe(createdStock0 + 3);
  await shot(page, '12-po-partial-receive');
});
