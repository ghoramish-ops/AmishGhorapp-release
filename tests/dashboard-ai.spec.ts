import { test, expect } from '@playwright/test';
import { bdt, getState, nav, resetToSeed, shot } from './helpers';

const unitsOf = (g: any) => Object.values(g.sizes).reduce((s: number, q: any) => s + (Number(q) || 0), 0);

test('Dashboard & AI: KPIs and assistant reports reconcile with actual localStorage records (pre/post sale+return)', async ({ page }) => {
  await resetToSeed(page);
  let state = await getState(page);
  const active = state.employees.filter((e: any) => e.status === 'Active').length;
  const payrollNet = state.payroll
    .filter((p: any) => p.period === state.currentPeriod)
    .reduce((s: number, p: any) => s + p.netPay, 0);
  const totalUnits = state.inventory.reduce((s: number, g: any) => s + unitsOf(g), 0);
  const retailValue = state.inventory.reduce((s: number, g: any) => s + unitsOf(g) * g.retailPrice, 0);
  const lowStock = state.inventory.filter((g: any) => unitsOf(g) <= g.reorderLevel || Object.values(g.sizes).some((q: any) => Number(q) <= 0)).length;
  const openPOs = state.purchaseOrders.filter((po: any) => po.status !== 'Received').length;
  const attributed = state.employees.reduce((s: number, e: any) => s + (e.monthlySales || 0), 0);

  const activeKpi = page.getByText('Active Employees', { exact: true }).locator('xpath=..');
  await expect(activeKpi.locator('div.font-mono').first()).toHaveText(`${active} / ${state.employees.length}`);
  const payrollKpi = page.getByText('Payroll (December 2026)', { exact: true }).locator('xpath=..');
  await expect(payrollKpi.locator('div.font-mono').first()).toHaveText(bdt(payrollNet));
  const retailKpi = page.getByText('Inventory Retail Value', { exact: true }).locator('xpath=..');
  await expect(retailKpi.locator('div.font-mono').first()).toHaveText(bdt(retailValue));
  await expect(retailKpi.getByText(`${totalUnits} units`)).toBeVisible();
  const alertsKpi = page.getByText('Stock Alerts', { exact: true }).locator('xpath=..');
  await expect(alertsKpi.locator('div.font-mono').first()).toContainText(`${lowStock} SKUs`);
  await expect(alertsKpi.getByText(`${openPOs} open supplier purchase orders`)).toBeVisible();
  await expect(page.getByText(bdt(attributed))).toBeVisible();
  await shot(page, '17-dashboard-baseline');

  // Assistant payroll summary reconciles with dashboard total payroll net
  await nav(page, 'Business Assistant');
  const ask = page.getByPlaceholder('Ask about stock, attendance, payroll, reports, or tap the mic...');
  await ask.fill('payroll summary');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByText(`Total Net Payout: **${bdt(payrollNet)}**`)).toBeVisible({ timeout: 15000 });

  // Record one sale then return it through POS/UI
  await nav(page, 'Sales / Orders');
  const g = state.inventory[0];
  const size = Object.keys(g.sizes).find((s) => g.sizes[s] >= 1)!;
  await page.locator('select').nth(0).selectOption(g.id);
  await page.locator('select').nth(1).selectOption(size);
  await page.locator('input[type="number"]').first().fill('1');
  await page.getByRole('button', { name: 'Add to cart' }).click();
  await page.getByRole('button', { name: 'Complete sale' }).click();
  await expect(page.getByText('Sale recorded')).toBeVisible();
  state = await getState(page);
  const sale = state.sales[0];
  expect(sale.status).toBe('Completed');
  await page.getByRole('button', { name: /Sales History/ }).click();
  await expect(page.getByText(`Completed sales total: ${bdt(sale.total)}`)).toBeVisible();
  await page.locator('tbody tr', { hasText: sale.invoiceNumber }).getByRole('button', { name: 'Return' }).click();
  await expect(page.getByText('Sale returned and stock restored')).toBeVisible();
  state = await getState(page);

  const grossUnits = state.movements.filter((m: any) => m.type === 'Sale').reduce((s: number, m: any) => s + Math.abs(m.delta), 0);
  const returnedUnits = state.movements.filter((m: any) => m.type === 'Return').reduce((s: number, m: any) => s + Math.abs(m.delta), 0);
  const netUnits = Math.max(0, grossUnits - returnedUnits);
  const completedSalesTotal = state.sales.filter((s: any) => s.status === 'Completed').reduce((s: number, x: any) => s + x.total, 0);

  // Dashboard reconciles post-transaction movements and invoices
  await nav(page, 'Overview');
  const netBlock = page.getByText('Net sold units (movements)').locator('xpath=..');
  await expect(netBlock.getByText(`${netUnits}`, { exact: true })).toBeVisible();
  await expect(netBlock.getByText(`Gross sales ${grossUnits} − Returns ${returnedUnits}`)).toBeVisible();
  const invoiceBlock = page.getByText('Recorded sales invoices').locator('xpath=..');
  await expect(invoiceBlock.locator('div.font-mono').first()).toHaveText(bdt(completedSalesTotal));
  await expect(invoiceBlock.getByText(`${state.sales.filter((s: any) => s.status === 'Completed').length} completed`)).toBeVisible();

  // Assistant sales report reconciles with the same underlying records
  await nav(page, 'Business Assistant');
  await ask.fill('sales movements');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByText(`Net Sold Units (from movements): **${netUnits}** (${state.movements.filter((m: any) => m.type === 'Sale').length} sale, ${state.movements.filter((m: any) => m.type === 'Return').length} return records)`)).toBeVisible({ timeout: 15000 });
  await expect(page.getByText(`Total Attributed Floor Sales: **${bdt(attributed)}**`)).toBeVisible();
  await shot(page, '18-assistant-reconciliation');
});
