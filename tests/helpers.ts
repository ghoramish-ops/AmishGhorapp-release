import { expect, Page } from '@playwright/test';

export const SHOT_DIR = 'reports/implementation/screenshots';

export async function shot(page: Page, name: string) {
  await page.screenshot({ path: `${SHOT_DIR}/${name}.png`, fullPage: true });
}

export async function resetToSeed(page: Page) {
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.goto('/');
  await expect(page.getByText('AmishGhor IT').first()).toBeVisible();
}

export async function getState(page: Page): Promise<any> {
  return page.evaluate(() => JSON.parse(localStorage.getItem('amishghor_shop_state_v1') || 'null'));
}

export async function setState(page: Page, state: any) {
  await page.evaluate((s) => localStorage.setItem('amishghor_shop_state_v1', JSON.stringify(s)), state);
  await page.reload();
  await expect(page.getByText('AmishGhor IT').first()).toBeVisible();
}

export async function nav(page: Page, name: string) {
  await page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('button', { name, exact: true }).click();
}

export function bdt(amount: number): string {
  return `৳${new Intl.NumberFormat('en-BD', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount)}`;
}
