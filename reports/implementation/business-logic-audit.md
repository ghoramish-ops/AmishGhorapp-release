# Business Logic Audit — AmishGhor (`C:\Users\MRIDUL\AmishGhorapp`)

Date: 2026-04-04 (local audit)
Scope: local-only SPA business logic audit/fixes. No packages installed. No Playwright run. No git commit/push/merge/reset.

## Chromium/Playwright status (not touched)
- Checked only: `Test-Path $env:LOCALAPPDATA\ms-playwright\chromium_headless_shell-1193\chrome-headless-shell-win64\chrome-headless-shell.exe` => `False`.
- Chromium install process was not interrupted; no browser troubleshooting/retry performed.
- Playwright browser execution: **NOT TESTED**.

## Audited workflows

### 1) Inventory
- **Files/functions inspected:** `src/App.tsx` (`handleAdjustStock`, `handleRecordSale`, `handleReturnSale`, `handleReceivePO`); `src/components/InventoryView.tsx` (stock matrix +/- controls, adjust modal, movement filters/table, low-stock summary); `src/utils/storage.ts` (`getGarmentTotalUnits`, `getZeroStockSizes`, `isLowStockGarment`).
- **Findings:** Stock adjustments clamp at zero and record `actualDelta`/`balanceAfter` (`handleAdjustStock`). Low-stock/out-of-size calculations use total units and per-size zero checks (`storage.ts`, `InventoryView.tsx`). Movement history records sale/restock/return/adjustment with SKU/size/balance.
- **Confirmed defect fixed:** None in this pass beyond sales/PO fixes below that also affect inventory movement consistency.
- **Residual risk:** Quick Floor Sale (`QuickSaleModal` -> `handleAdjustStock` type Sale) deducts stock and logs movement but does not create a Sales record/invoice; this is existing behavior and was not changed.

### 2) Purchasing
- **Files/functions inspected:** `src/App.tsx` (`handleCreatePO`, `handleReceivePO`, `handleDeletePO`); `src/components/InventoryView.tsx` (PO table/filter/summary, receive action, supplier totals, PO modal).
- **Confirmed defects fixed:**
  - **Partial-receipt state inconsistency / stale PO lookup:** `handleReceivePO` previously read PO from stale `state` outside functional update and could mis-handle rapid/duplicate actions; it also did not guard missing inventory target. Fixed to precheck, then apply functionally against `prev` PO state, clamp `receiveQty` to remaining, normalize bad `remaining<=0 && status!=Received` records without adding stock, and no-op with toast when target garment is missing. (`src/App.tsx`)
  - **Partially-received POs hidden/miscalculated in UI:** PO status filter/options excluded `Partially Received`; PO summary counted only Draft/Ordered/Received causing wrong totals; supplier totals ignored partial receipts. Fixed filter type/options, summary to use receivedQuantity/outstanding, and supplier totals to split received vs remaining by quantity. (`src/components/InventoryView.tsx`)
  - **Stale UI copy:** PO screen/button text said full receipt/partial receiving not supported; updated to match actual remaining-quantity receive behavior. (`src/components/InventoryView.tsx`)
- **Residual risk:** Receive action has no quantity input (button receives remaining quantity). Handler supports partial qty, but UI does not expose custom partial quantity. No over-receive possible via current UI/handler.

### 3) Sales
- **Files/functions inspected:** `src/App.tsx` (`handleRecordSale`, `handleReturnSale`); `src/components/SalesView.tsx` (cart add/submit, totals, history return action, invoice view); `src/utils/storage.ts` (`formatCurrency`).
- **Confirmed defects fixed:**
  - **Oversell / inconsistent sale records:** `handleRecordSale` previously trusted cart quantities and wrote stock/sale lines from stale state. Fixed to precheck availability, compute sold quantities from actual `prev` inventory, clamp line quantities to available stock, skip unavailable lines, recompute subtotal/discount/total from actually sold lines, and record no sale when nothing can be sold. (`src/App.tsx`)
  - **Cart cleared on failed sale:** `SalesView.submitSale` called `onRecordSale` as void and cleared cart unconditionally. Fixed prop type to return `boolean | void` and only clear cart/discount/note on success. (`src/components/SalesView.tsx`)
  - **Return toast/state misleading on invalid return:** `handleReturnSale` always showed success toast even when sale missing/not completed. Fixed to precheck and show explicit "already returned/cancelled" message; functional state update still guards against duplicate return. (`src/App.tsx`)
- **Evidence (code):** Sale movement delta is `-soldQty`; return movement delta is `+qty`; return only applies when sale status is `Completed`.
- **Residual risk:** Quick Floor Sale remains separate from Sales history. Sale/invoice IDs use `Date.now()` (low collision risk in single-user local use).

### 4) HR and payroll
- **Files/functions inspected:** `src/App.tsx` (`handleSaveEmployee`, handleMarkAllPresent/UpdateAttendance/UpdateWorkStats`, `handleRecalculatePeriod`, `handleUpdatePayrollRecord`, `handleBulkPayrollStatus`); `src/components/PayrollView.tsx` (summary/status display/exports); `src/utils/storage.ts` (`computePayrollEntry`).
- **Findings:** Payroll recompute uses employee pay type, attendance/worked values, commission rate, overtime 1.5x hourly equivalent; existing paid records are not recalculated by bulk/recalc path. Status updates preserve paidAt when marking Paid and do not overwrite Paid when bulk-approving. Attendance/work stat handlers update only targeted employee.
- **Confirmed defect fixed:** None.
- **Residual risk:** Payroll/leave values are stored as entered/calculated local numbers; no server-side validation beyond UI numeric inputs and JS numeric coercion.

### 5) Customers and orders
- **Files/functions inspected:** `src/App.tsx` (`handleSaveCustomer`, `handleSaveOrder`, `handleUpdateOrderStatus`); `src/components/SalesView.tsx` (customer add/list, order save/list/status select).
- **Findings:** Customer save creates local records; order save stores cart snapshot and total without deducting stock. Order status updates are targeted by order id.
- **Confirmed defect fixed:** None.
- **Residual risk:** Orders are local records only (no stock reservation/deduction, no external sync/payment gateway). Deleting/changing customers does not rewrite historical sale/order customerName snapshots (expected for historical records).

### 6) Backup and persistence
- **Files/functions inspected:** `src/utils/storage.ts` (`parseShopStateBackup`, `loadShopState`, `saveShopState`, `resetShopState`, `load/saveAssistantSettings`, `load/saveChatHistory`); `src/App.tsx` (`handleBackupJson`, `handleImportJson`, `handleConfirmResetDemo`).
- **Findings:** Backup import validates required top-level fields/arrays and rejects invalid JSON/shape; it preserves old backups by defaulting missing `customers/sales/orders` to `[]`. Save/load uses localStorage keys with legacy fallback for shop/lang. Reset restores seed and clears chat history.
- **Confirmed defect fixed:** None.
- **Residual risk:** Backup validation is schema-shallow (top-level type/array checks), not deep per-record validation; malformed inner records may still load. This was left unchanged to avoid rejecting older/partial-valid backups.

## Tests executed (actual)
- `npm run lint` (=`tsc --noEmit`) in `C:\Users\MRIDUL\AmishGhorapp` — **PASS** (exit 0).
- `npm run build` in `C:\Users\MRIDUL\AmishGhorapp` — **PASS** (exit 0; Vite chunk-size warning only).
- Targeted `tsx` smoke script (temp file, no repo files added) verifying BDT formatting, Asia/Dhaka datetime formatting, backup invalid rejection + old-backup customers/sales/orders defaulting, and sale total arithmetic — **PASS** (output: `{"subtotal":250,"discount":30,"total":220}`, `৳1,234.50`, `01 Mar 2026, 18:00`, `true true true true`).
- Playwright/browser smoke — **NOT TESTED** (Chromium headless shell still missing; install not touched).

## Unresolved risks / not changed
- Quick Floor Sale does not create Sales history records (existing design; changing would affect workflows).
- No exposed UI for custom partial PO receive quantity (handler clamps safely; full remaining receive is exposed).
- No deep per-record backup schema validation.
- No commit/push/merge performed; working tree remains locally modified/untracked as before.
## Agent-audit addendum (post-fix)

### Agent 1 — HR (ses_d3bacb383ffeHXTrpnHvA3dOjH)
- Inspected: EmployeesView.tsx, PayrollView.tsx (+ read-only App.tsx/types/storage/data).
- Confirmed/fixed in owned files: leave balance typed-field mapping (leaveBalanceDays/leaveTakenDays), duplicate EMP code generation, work-stat/overtime max clamping in code, save-time status/attendance contradiction normalization, commission max clamp.
- Evidence/check: 
px tsc --noEmit exit 0.

### Agent 2 — Inventory/Purchasing (ses_d3bacb375ffeD26CEEVdS1mrhz)
- Inspected: InventoryView.tsx (+ read-only App.tsx/types/storage/data).
- Confirmed/fixed in owned file: AdjustStockModal phantom-size/qty-normalization guard; PurchaseOrderModal phantom-size/stale-supplier-mapping/missing-target guards.
- Evidence/check: 
px tsc --noEmit --pretty false exit 0.

### Agent 3 — Sales/Business Ops (ses_d3bacb36effeAXnitinKZU767B)
- Inspected: SalesView.tsx, OverviewView.tsx (+ read-only App.tsx/types/storage/assistantEngine).
- Confirmed/fixed in owned files: Overview netted Return movements against Sales for units/bestsellers/est value/7-day trend; SalesView blocked stale-cart stock mismatch and preserved cart on failed sale.
- Evidence/check: 
px tsc --noEmit --pretty exit 0.

### Shared risks not changed
- App.tsx handleRecordSale narrow stale-state race/partial contract (SalesView mitigates common case).
- AssistantEngine movement-only sales answers / no return netting / record-sale action not invoice-based.
- Order flow does not reserve stock (by design in local model).

## Final browser-verified audit addendum (2026-12-30)
Supersedes earlier statements that Playwright was not tested and that no custom partial-PO receive quantity UI existed.

- **Partial PO receiving (implemented + browser-verified):** `InventoryView.tsx` per-PO receive qty input defaults to outstanding, validates/clamps, disables Receive for invalid/excess; `App.tsx handleReceivePO` rejects invalid/excess with toast. `inventory-po.spec.ts` verified `PO-2026-118` 8 -> 4/3/1 and new PO 3 -> 1/2 with exact stock, Restock movements (`delta`, `balanceAfter`), `receivedQuantity`, `Partially Received`/`Received`, and disabled over-receive.
- **Sales integrity (hardened + browser-verified):** `handleRecordSale` uses `stateRef` latest-state `every` precheck and all-or-nothing mutation against `prev`; `sales-returns.spec.ts` verified insufficient-stock add blocked, 2-line discount invoice/stock/movements exact, return restoration + Return movement + duplicate-return guard + return-adjusted completed sales total.
- **HR/payroll (browser-verified):** duplicate EMP code rejected with modal kept open; status/attendance guards, leave balance display ("—" / numeric when field present), work-stats clamping, OT/bonus/deductions/net-floor, paid-record lock, identity-only edit sync.
- **Customers/orders (browser-verified):** create/reload customer, save order from POS cart with no stock/sales/movement side effects, status update persists; orders intentionally do not reserve/deduct stock.
- **Backup/persistence (browser-verified):** export JSON equals state, valid import replaces state, malformed JSON + invalid structure rejected with state preserved, older backup without `customers/sales/orders` loads with `[]` defaults.
- **Dashboard/AI (browser-verified):** KPI and assistant payroll/sales-movement reports reconcile with localStorage records; assistant movement unit totals net `Return` against `Sale` (`src/utils/assistantEngine.ts`); manual attributed monthly sales reported separately.
- **Responsive/localization (browser-verified + fix):** 320/360/390/768/1024/1440/1920 × 6 views + employee modal pass with no document overflow after constraining Inventory tab strip (`max-w-full overflow-x-auto`); EN/BN, `৳`, Asia/Dhaka date verified.
- **Verification commands:** `npm.cmd run lint` PASS (exit 0), `npm.cmd run build` PASS (exit 0), `npx.cmd playwright test --reporter=list` **12 passed / 0 failed / 0 skipped (exit 0)**. No commit/push/merge/reset/clean; no browser download.
