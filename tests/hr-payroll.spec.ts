import { test, expect } from '@playwright/test';
import { bdt, getState, nav, resetToSeed, setState, shot } from './helpers';

test('HR: create/edit, duplicate-code rejection, attendance/status/leave validation', async ({ page }) => {
  await resetToSeed(page);
  const before = await getState(page);
  await nav(page, 'Employees');

  // Open Add Employee modal
  await page.getByRole('button', { name: 'Add Employee', exact: true }).click();
  const nameInput = page.getByLabel('Full Name *');
  const codeInput = page.locator('label:has-text("Employee Code") + input');
  await expect(nameInput).toBeVisible();
  await nameInput.fill('Nadia Rahman');
  await codeInput.fill('EMP-101'); // seeded duplicate code
  await page.getByRole('button', { name: 'Add Employee', exact: true }).last().click();
  await expect(page.getByText('Employee code already exists')).toBeVisible();
  expect((await getState(page)).employees.length).toBe(before.employees.length);

  // Use a unique code and submit
  await codeInput.fill('EMP-109');
  await page.getByRole('button', { name: 'Add Employee', exact: true }).last().click();
  await expect(page.getByText('Nadia Rahman').first()).toBeVisible();
  let state = await getState(page);
  expect(state.employees.length).toBe(before.employees.length + 1);
  const nadia = state.employees.find((e: any) => e.code === 'EMP-109');
  expect(nadia).toBeTruthy();
  expect(nadia.status).toBe('Active');
  expect(nadia.attendanceToday).toBe('Present');
  expect(state.payroll.some((p: any) => p.employeeId === nadia.id && p.period === 'December 2026')).toBe(true);

  // Edit status Inactive -> attendance forced to Absent; On Leave -> Leave
  await page.getByRole('button', { name: 'Edit Nadia Rahman' }).click();
  await page.locator('label:has-text("Status") + select').selectOption('Inactive');
  await page.getByRole('button', { name: 'Save Changes' }).click();
  state = await getState(page);
  let updated = state.employees.find((e: any) => e.id === nadia.id);
  expect(updated.status).toBe('Inactive');
  expect(updated.attendanceToday).toBe('Absent');

  await page.getByRole('button', { name: 'Edit Nadia Rahman' }).click();
  await page.locator('label:has-text("Status") + select').selectOption('On Leave');
  await page.getByRole('button', { name: 'Save Changes' }).click();
  state = await getState(page);
  updated = state.employees.find((e: any) => e.id === nadia.id);
  expect(updated.status).toBe('On Leave');
  expect(updated.attendanceToday).toBe('Leave');

  // Attendance & Hours tab: status guards, leave balance display, work-stats clamping
  await page.getByRole('button', { name: 'Attendance & Hours' }).click();
  const priyaRow = page.locator('tbody tr', { hasText: 'Priya Nair' });
  await expect(priyaRow.getByRole('button', { name: 'Leave', exact: true })).toBeVisible();
  await priyaRow.getByRole('button', { name: 'Leave', exact: true }).click();
  expect((await getState(page)).employees.find((e: any) => e.code === 'EMP-101').attendanceToday).toBe('Leave');
  await priyaRow.getByRole('button', { name: 'Half Day', exact: true }).click();
  expect((await getState(page)).employees.find((e: any) => e.code === 'EMP-101').attendanceToday).toBe('Half Day');

  // Leave balance column renders "—" when absent, and the record value when present
  await expect(page.locator('th', { hasText: 'Leave Balance' })).toBeVisible();
  await expect(priyaRow.locator('td').nth(2)).toHaveText('—');
  const withLeave = await getState(page);
  withLeave.employees.find((e: any) => e.code === 'EMP-101').leaveBalanceDays = 12;
  await setState(page, withLeave);
  await nav(page, 'Employees');
  await page.getByRole('button', { name: 'Attendance & Hours' }).click();
  await expect(page.locator('tbody tr', { hasText: 'Priya Nair' }).locator('td').nth(2)).toHaveText('12');

  // Work-stats inputs clamp to valid UI ranges (days 0..31, hours 0..320; handler additionally caps hours at 400)
  await priyaRow.locator('input[type="number"]').nth(0).fill('99');
  await priyaRow.locator('input[type="number"]').nth(1).fill('999');
  state = await getState(page);
  const priya = state.employees.find((e: any) => e.code === 'EMP-101');
  expect(priya.daysWorkedMonth).toBe(31);
  expect(priya.hoursWorkedMonth).toBe(320);

  // Inactive employee cannot be marked Present via status guard
  const nadiaRow = page.locator('tbody tr', { hasText: 'Nadia Rahman' });
  await nadiaRow.getByRole('button', { name: 'Present', exact: true }).click();
  expect((await getState(page)).employees.find((e: any) => e.id === nadia.id).attendanceToday).toBe('Leave');

  await page.getByRole('button', { name: 'Mark Active Present' }).click();
  state = await getState(page);
  for (const e of state.employees.filter((x: any) => x.status === 'Active')) {
    expect(e.attendanceToday).toBe('Present');
  }
  expect(state.employees.find((e: any) => e.id === nadia.id).attendanceToday).toBe('Leave');
  await shot(page, '09-hr-attendance');
});

test('Payroll: OT/bonus/deductions/net-floor, paid-record lock and identity preservation', async ({ page }) => {
  await resetToSeed(page);
  const before = await getState(page);
  const seeded = before.payroll.find((p: any) => p.employeeId === 'emp-1' && p.period === 'December 2026');
  expect(seeded).toBeTruthy();
  await nav(page, 'Payroll');
  const row = page.locator('tbody tr', { hasText: seeded.employeeName });
  await expect(row.getByText(bdt(seeded.netPay))).toBeVisible();

  // OT hours 10 -> hourlyEq = baseRate/200 = 24, overtimePay = 10*24*1.5 = 360
  const otInput = row.locator('input[type="number"]').nth(0);
  const bonusInput = row.locator('input[type="number"]').nth(1);
  const dedInput = row.locator('input[type="number"]').nth(2);
  await otInput.fill('10');
  let rec = (await getState(page)).payroll.find((p: any) => p.id === seeded.id);
  expect(rec.overtimeHours).toBe(10);
  expect(rec.overtimePay).toBe(360);
  expect(rec.netPay).toBe(Number((seeded.basePay + 360 + seeded.commission + seeded.bonus - seeded.deductions).toFixed(2)));

  // Bonus +200 and huge deductions -> net pay floor at 0
  await bonusInput.fill('200');
  await dedInput.fill('999999');
  rec = (await getState(page)).payroll.find((p: any) => p.id === seeded.id);
  expect(rec.bonus).toBe(200);
  expect(rec.deductions).toBe(999999);
  expect(rec.netPay).toBe(0);

  // Deduction back to 50, OT input clamps at UI max 100
  await dedInput.fill('50');
  await otInput.fill('500');
  rec = (await getState(page)).payroll.find((p: any) => p.id === seeded.id);
  expect(rec.overtimeHours).toBe(100);
  expect(rec.overtimePay).toBe(100 * 24 * 1.5);
  expect(rec.netPay).toBe(Number((rec.basePay + rec.overtimePay + rec.commission + rec.bonus - rec.deductions).toFixed(2)));

  // Mark Paid: inputs locked; sync does not overwrite paid amounts
  await row.getByRole('combobox').selectOption('Paid');
  let paid = (await getState(page)).payroll.find((p: any) => p.id === seeded.id);
  expect(paid.status).toBe('Paid');
  expect(paid.paidAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(otInput).toBeDisabled();
  expect(bonusInput).toBeDisabled();
  expect(dedInput).toBeDisabled();
  await page.getByRole('button', { name: 'Sync from Attendance' }).click();
  const afterSync = (await getState(page)).payroll.find((p: any) => p.id === seeded.id);
  expect(afterSync.netPay).toBe(paid.netPay);
  expect(afterSync.overtimePay).toBe(paid.overtimePay);
  expect(afterSync.bonus).toBe(paid.bonus);
  expect(afterSync.deductions).toBe(paid.deductions);
  expect(afterSync.status).toBe('Paid');
  await shot(page, '10-payroll-paid');

  // Editing employee identity updates the paid record's identity fields, not amounts
  await nav(page, 'Employees');
  await page.getByRole('button', { name: 'Edit Priya Nair' }).click();
  await page.getByLabel('Full Name *').fill('Priya Nair-Updated');
  await page.getByRole('button', { name: 'Save Changes' }).click();
  const afterEdit = (await getState(page)).payroll.find((p: any) => p.id === seeded.id);
  expect(afterEdit.employeeName).toBe('Priya Nair-Updated');
  expect(afterEdit.netPay).toBe(paid.netPay);
  expect(afterEdit.status).toBe('Paid');
});
