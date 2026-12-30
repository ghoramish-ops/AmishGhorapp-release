# Deferred Features / Not Implemented

- Real backend/API, authentication, multi-user roles, or external sync.
- Payment gateway / verified bank transaction integration (payroll status is local record only).
- Online store/customer portal, real "Online" order fulfillment pipeline.
- Stock reservation/deduction for orders (orders are local records/snapshots).
- Deep per-record backup schema validation (kept shallow to preserve old/partial backups).
- Quick Floor Sale linkage to Sales history/invoice records (existing behavior).
- Large bundle/code-splitting optimization.
- Cross-tab live `storage` event synchronization; synchronous commit confirmation from `handleRecordSale` (currently boolean + `setState` with precheck/all-or-nothing validation).
- Full leave-approval workflow (leave balance display only) and real Online order fulfillment pipeline.

Resolved since earlier pass (2026-12-30): custom partial-PO receive quantity UI implemented and browser-tested; expanded browser E2E coverage (12 Playwright tests) added for returns, partial PO receiving, backup import UI, customer/order reload, dashboard/AI reconciliation, responsive/localization.
