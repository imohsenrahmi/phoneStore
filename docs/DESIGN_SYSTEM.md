# Afshar Repair Studio — Design and styling audit (2026-11-22)

## Current styling architecture
- Single global entry: `src/app.css`.
- Tailwind CSS 3.4 is enabled through `tailwind.config.js` and `postcss.config.js`.
- Local Persian/Arabic-script font family `Afshar Arabic` is bundled in `public/fonts` (weights 400, 500, 600, 700, 800, 900).
- Shared design tokens use `--af-*` CSS variables for surfaces, text, borders, semantic colors, radii, spacing, elevation, motion, and safe areas.

## Responsive application modes
- Mobile (<768px): app-like full-height shell, touch-first controls, internal scroll, safe-area-aware bottom navigation and full-screen sheets.
- Tablet (768–1099px): compact navigation rail with a full workspace canvas.
- Desktop (>=1100px): persistent right sidebar, global top bar, independently scrolling content canvas, multi-column dashboard/analytics, and a full desktop customer portal header/footer.

## Styling audit
The previous mobile-only width cap and hidden desktop navigation behavior were replaced. Previously unstyled feature-specific fragments received component rules. All old multi-file CSS imports were removed from the runtime entry; `src/app.css` is the only application stylesheet. The public Google Fonts dependency was removed and font files are precached by the service worker.

## Run checks
```bash
npm install
npm run typecheck
npm run lint
npm test
npm run build
```

Browser-level QA is still required after installing dependencies, especially at 390px, 768px, 1024px, 1366px, and 1920px widths and in installed standalone PWA mode.
