# Landing reference layout correction

This update changes only the public root landing presentation. Service pages (Store, SIM, Repairs), business flows, APIs, and backend behavior are unchanged.

## Corrections
- Removed the inherited 1640px max-width cap from the landing header container and made the header/content scale to the viewport, targeting the 86% width of the supplied reference.
- Cancelled the legacy Store tile `grid-row: 1 / span 2` behavior. All three service tiles now occupy one equal-height row on desktop.
- Forced the landing route to retain the reference's light surface even when the rest of the application is in dark theme; the navy footer remains intentionally dark.
- Matched the hero's image-left/copy-right split, one-line headline, carousel controls, benefits strip, two-panel editorial row, and wavy footer proportions.
- Preserved a stacked responsive layout for tablet and mobile widths.
- Bumped the service-worker cache version to ensure installed clients refresh the landing bundle.

## Validation
- CSS parsed with no syntax errors (including nested at-rules/declarations).
- The four affected TSX entry/component files passed TypeScript transpile syntax checks.
- Landing image/icon paths were checked for existence.
- Full Vite build/browser test was not run because project dependencies are not installed in this environment.

Install dependencies and build locally:

```bash
npm ci
npm run build
```
