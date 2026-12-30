# AmishGhor

AmishGhor is an offline-first garment-shop operations app for employee management, attendance, payroll, inventory, purchase orders, sales/POS, customers, and a local business assistant. The interface supports English and Bengali and defaults to Bangladeshi Taka (BDT).

## Requirements

- Node.js 22 or later
- npm

## Run locally

```bash
npm ci
npm run dev
```

Open the local URL printed by the development server (normally http://localhost:3000).

## Quality checks

```bash
npm run lint
npm run build
npm run test:e2e
```

The Playwright suite runs the app against Chromium. If Chromium is not installed locally, run `npx playwright install chromium` first. GitHub Actions runs the same lint, build, and end-to-end checks for pushes to `main`/`update/**` and pull requests targeting `main`.

## Data and deployment notes

- Application records are stored in the browser's local storage. Use the built-in JSON backup/export controls regularly.
- The app is intended for controlled, single-device use. It does not currently provide user authentication, multi-user access, cross-device synchronization, or online payment processing.
- Customer orders do not reserve inventory; stock is adjusted when a sale is recorded.
- Do not expose the development server to an untrusted network.

## Interface

The UI uses a navy and cool-neutral workspace theme, responsive navigation, keyboard-visible focus states, and reduced-motion support. Existing business workflows and English/Bengali localization are retained.
