# Afshar Repair Studio — Onyx customer experience update

## Implemented in this revision

- Set the first-visit theme to the warm light palette; explicit light/dark selections remain persisted through the existing UI store.
- Refined shared customer-portal tokens around warm off-white, graphite, soft neutral gray, and a restrained champagne accent.
- Reworked the customer homepage presentation: editorial two-column hero, stronger Persian typography, reduced hero framing, a lighter action strip, borderless service navigation, and a distinct dark repair-process section.
- Removed the empty/review-loading testimonial panel. The testimonial section now appears only when authentic published reviews are returned by the existing public reviews endpoint.
- Simplified customer-facing portal microcopy and footer navigation labels into Persian.
- Hid global customer navigation and footer on customer login/registration screens so authentication remains task-focused.
- Improved FAQ accordion semantics by keeping the controlled answer element in the document and toggling its hidden state, preserving `aria-controls` targets.
- Refined pricing, service, FAQ, booking, and authentication styling using the existing component architecture and existing repair-workbench asset.
- Kept booking, tracking, account, review, authentication, and API behavior intact; no server routes or business rules were changed.

## Existing architecture retained

- React 19, TypeScript, Vite, React Router, TanStack Query, Zustand.
- `src/app.css` remains the single application stylesheet.
- Existing local `Afshar Arabic` font files remain in use; no external font dependency was introduced.
- Existing customer portal routes and staff workspace routes remain unchanged.
- Existing light/dark token architecture remains supported.

## Validation status

- TypeScript/TSX syntax transpilation check passed for all edited TS/TSX files.
- Full typecheck, lint, test suite, and production build could not be completed in this environment: `npm ci` timed out while attempting dependency installation, leaving `vite`, `vitest`, `eslint`, and their type declarations unavailable.
- Browser visual QA could not be run because the application dependencies could not be installed. Run the commands below in an npm-enabled environment and inspect 390px, 768px, 1024px, 1366px, and 1920px viewports.

```bash
npm ci
npm run typecheck
npm run lint
npm test
npm run build
```
