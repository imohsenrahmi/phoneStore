# Change manifest — Tailwind redesign 2026-11-22

## Modified
- `index.html` — local font delivery and app metadata
- `package.json` — Tailwind/PostCSS/Autoprefixer dependencies
- `src/app.css` — complete responsive design layer and component styling
- `src/main.tsx` — single stylesheet entry retained
- `src/App.tsx` — theme-color tokens aligned to new palette
- `src/components/AppShell.tsx` — desktop/mobile shell utility classes
- `src/components/PageHeader.tsx` — shared Tailwind layout utilities
- `src/server/app.ts` — removed obsolete external font hosts from CSP
- `public/manifest.webmanifest` — updated theme/background and orientation
- `public/service-worker.js` — cache version and local fonts
- `public/offline.html`, `public/offline.css` — offline visual language and local font
- `docs/DESIGN_SYSTEM.md`, `docs/AUDIT_REPORT.md`, `docs/DELIVERY_STATUS.md`

## Added
- `tailwind.config.js`
- `postcss.config.js`
- `public/fonts/AfsharArabic-{400,500,600,700,800,900}.woff2`
- `docs/REDESIGN-TAILWIND-2026.md`

## Removed from runtime
- `src/styles.css`
- `src/redesign.css`
- `src/product-enhancements.css`
- `src/final-experience.css`
