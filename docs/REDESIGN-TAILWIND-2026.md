# Afshar Repair Studio — Tailwind redesign (2026-11-22)

## What changed
- Replaced the prior mobile-only app viewport with a responsive desktop workspace: persistent right-side navigation, full-width command header, and a scrollable content canvas.
- Kept a compact touch-first bottom navigation on phones; tablet uses a compact navigation rail; desktop uses a full sidebar and multi-column page layouts.
- Rebuilt the visual token layer around a cool neutral canvas, deep ink, teal primary, and warm amber accent. Light/dark themes and existing palette settings remain supported.
- Added Tailwind CSS 3.4, PostCSS, Autoprefixer, project content scanning, and Tailwind utility classes in shared layout components.
- Added bundled local Persian/Arabic script fonts in `public/fonts`; the interface no longer relies on Google Fonts or network font delivery.
- Added comprehensive page/component styling for dashboard, finance, inventory, invoices, tickets, customer portal, login, settings, reports, dialogs, toasts, empty states, and responsive forms.
- Updated service-worker cache version and precached local font files.

## Font
`Afshar Arabic` is a locally bundled Noto Sans Arabic family with six weights (400–900). It includes Persian Arabic-script glyph coverage and works offline. This is not Vazirmatn; no Vazirmatn font binary was present in the supplied project, and network access was unavailable while preparing this revision.

## Desktop behavior
- 1100px and wider: full desktop workspace with a 276–292px right sidebar, global header, fluid content canvas, 4-column KPI cards, split content panels, and desktop customer-portal navigation/footer.
- 768–1099px: compact icon rail and content workspace.
- Below 768px: phone app shell with bottom navigation, safe-area spacing, stacked panels, and full-width sheets.
- The desktop is intentionally not constrained to a phone-width viewport.

## Tailwind setup
- `tailwind.config.js` scans `index.html` and `src/**/*.{js,ts,jsx,tsx}`.
- `postcss.config.js` enables Tailwind and Autoprefixer.
- `src/app.css` is the single global design layer and imports Tailwind base/components/utilities.

## Install and verify
```bash
npm install
npm run typecheck
npm run lint
npm test
npm run build
```

## Notes
- Application routes, API contracts, server, authentication, permissions, state stores, and business rules were not intentionally changed.
- Dynamic chart widths/values remain data-driven; their inline values are functional visualization inputs, not static presentation overrides.
- A successful production build and browser-level visual QA require installing dependencies and running the app in the target environment.
