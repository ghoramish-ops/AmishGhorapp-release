# Changed Files (actual working tree)

## Modified
- package.json
- src/App.tsx
- src/components/EmployeesView.tsx
- src/components/InventoryView.tsx
- src/components/OverviewView.tsx
- src/components/PayrollView.tsx
- src/data/seed.ts
- src/i18n/translations.ts
- src/types.ts
- src/utils/assistantEngine.ts
- src/utils/storage.ts

## Untracked
- AUTONOMOUS_REPAIR_PROGRESS.md
- package-lock.json
- playwright.config.ts
- reports/
- src/components/SalesView.tsx
- test-results/
- tests/

## Notes
- package-lock.json changed from Playwright dev dependency install (user-approved earlier).
- playwright.config.ts and `tests/` added for local browser verification; config points to existing local Chromium 1255 executable and actual server health endpoint (no browser download).
- `tests/` now contains 8 specs (`smoke`, `hr-payroll`, `inventory-po`, `sales-returns`, `customers-orders`, `backup-ui`, `dashboard-ai`, `responsive-localization`) + `helpers.ts`.
- `AUTONOMOUS_REPAIR_PROGRESS.md` added as local progress log.
- `reports/` contains audit/test evidence and 32 screenshots.
- No files committed/pushed/merged/reset/clean.
