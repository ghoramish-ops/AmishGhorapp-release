# AmishGhor UX refresh

## Scope
This change is a visual and interaction-foundation refresh of the existing application. It intentionally preserves the current React views, state model, calculations, workflows, local persistence, and English/Bengali translations.

## Design direction
- Calm, premium workspace palette: ink/navy, cool neutral canvas, white surfaces, and restrained blue accents.
- More consistent surface treatment, softer borders, and low-elevation shadows.
- Improved typography hierarchy and numeric legibility.
- Wider desktop workspace and more deliberate sidebar/header proportions.
- Consistent keyboard focus indicators and reduced-motion behavior.
- Responsive spacing adjustments for narrow screens and safe-area padding.

## Files changed
- `src/index.css`: design tokens, global interaction states, surface styling, form focus treatment, accessibility focus rings, reduced-motion handling, and responsive polish.
- `src/App.tsx`: workspace shell proportions, navigation treatment, active-page semantics, and content spacing.

## Preserved behavior
No business logic, storage schema, payroll calculations, inventory movement logic, sales/POS workflows, assistant behavior, backup format, or localization keys were intentionally changed.

## Verification
The existing project scripts are:
- `npm run lint`
- `npm run build`
- `npm run test:e2e`

These commands must be run in CI or a local checkout before considering this refresh fully verified. This document does not claim a new test run.
