# Feature Status — AmishGhor

Status legend (updated 2026-12-30): **Browser-tested** = exercised by passing Playwright assertions in the 12-test suite; **Code-reviewed/fixed** = inspected and/or logic-fixed without full browser assertion; **Partial** = works locally with limits.

| Area | Status | Notes |
|---|---|---|
| Dashboard / overview | Browser-tested | KPI values reconciled against localStorage in `dashboard-ai.spec.ts` (active staff, payroll net, retail value/units, stock alerts, open POs, attributed sales). |
| Business analytics | Browser-tested | Aggregations from local records; no fabricated external metrics; net sold units and recorded sales invoices verified pre/post sale+return. |
| Employee management | Browser-tested | Add/edit persistence and duplicate-code modal behavior verified in `hr-payroll.spec.ts`. |
| Attendance | Browser-tested | Present/Half Day/Leave, status guards, Mark Active Present, work-stat clamping verified. |
| Leave | Browser-tested (display) | Leave balance renders "—" when absent and record value (`12`) when `leaveBalanceDays` present; no full leave-approval workflow. |
| Payroll | Browser-tested | OT/bonus/deductions/net-floor 0, paid-record lock, Sync from Attendance, identity-only edit sync verified. |
| Inventory/products/variants | Browser-tested | Real size keys, non-XS-XXL `30–38` preset, stock adjust delta/floor clamp verified. |
| Stock adjustments/movements | Browser-tested | handleAdjustStock clamps and logs actual delta/balanceAfter; quick sale logs movement (no sales record, existing design). |
| Low stock | Browser-tested | getGarmentTotalUnits/isLowStockGarment used; KPI alert count verified. |
| Suppliers | Code-reviewed | Local supplier records/totals; no external supplier sync. |
| Purchase orders | Browser-tested | Create/receive/partial status/supplier totals verified in `inventory-po.spec.ts`. |
| PO receiving (partial/complete) | Browser-tested | Per-PO receive qty input defaulting to outstanding; 8 -> 4/3/1 and 3 -> 1/2 multi-receipt, over-receive disabled, exact stock/Restock movements and statuses verified. |
| POS / multi-item cart | Browser-tested | Insufficient-stock add blocked; 2-line discount sale exact invoice/stock/movements verified. |
| Discounts/totals | Browser-tested | Totals recomputed from actual sold lines/discount clamp; invoice modal verified. |
| Sale returns / stock restore | Browser-tested | Return restores stock, logs Return movement, blocks duplicate return, updates completed sales total and dashboard net units. |
| Customers | Browser-tested | Create/persist across reload, timezone-formatted created date verified. |
| Orders | Browser-tested | Save from cart/status update/persist across reload verified; does not deduct/reserve stock (by design). |
| Business assistant / AI | Browser-tested | `payroll summary` and `sales movements` responses reconcile with localStorage; offline-first; no external AI required. |
| Bengali/English | Browser-tested | EN/BN toggle, Bengali nav/heading verified. |
| BDT/currency formatting | Browser-tested | `৳` formatting with exact computed values verified. |
| Bangladesh date/timezone | Browser-tested | `formatDateTime` uses Asia/Dhaka; `2026-12-30T20:00:00Z` displayed as `31 Dec 2026`. |
| Backup export/import | Browser-tested | Export download equals state; valid import restores; malformed/invalid rejected; older backup defaults missing collections to `[]`. |
| Persistence/localStorage | Browser-tested | Load/save/parse with legacy key fallback and old-backup defaults; reload persistence verified. |
| Responsive UI | Browser-tested | 320/360/390/768/1024/1440/1920 × 6 views + employee modal: no document overflow, nav/modal fit; Inventory tab strip overflow fixed. |
