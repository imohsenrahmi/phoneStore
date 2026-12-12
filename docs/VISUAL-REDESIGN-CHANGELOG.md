# Visual redesign changelog — 2026-11-23

This revision responds to the supplied desktop and mobile design references. It is a presentation-layer refinement; no API contract, database schema, or business workflow was intentionally changed.

## Unified public shell
- Replaced the three different customer-facing header/footer compositions with a shared header and footer for Store, SIM, Repairs, wholesale, and general information pages.
- Moved the three-section selector out of the header and placed it directly beneath the sticky header as a separate sticky segmented bar.
- Distributed the header into brand, main navigation, and account/search/theme/action groups across the full available width.
- Added global `/about`, `/contact`, `/faq`, `/legal`, and `/services` pages. Their links are available from public navigation and the shared footer.
- Put wholesale pages inside the Store layout so wholesale remains an environment of Store rather than a fourth top-level destination.

## Section identity
- Store retains its green identity.
- SIM now has a dedicated blue/amber editorial hero, a generated SIM/tray image asset, a benefit strip, catalog heading, and the existing live catalog/filter workflow beneath it.
- Repairs now uses orange as its single accent and charcoal/neutral surfaces. The previous full-screen brown hero treatment and residual green/blue accents were replaced.
- The portal dashboard uses three image-led equal cards. The SIM card has a dedicated photographic background.
- Redesigned the Afshar mark as a geometric A/phone monogram and regenerated PWA icon assets.

## Mobile
- Added a compact app-style header, the separate section switch directly underneath, and a persistent bottom navigation for each module.
- Added a compact two-column portal dashboard with all three service cards and the quick-access shortcuts composed to fit common phone heights without page scrolling.
- Kept account login/registration independent of public module navigation; sign-in screens do not disclose the originating module.
- Added the SIM hero image to the PWA application shell cache.

## Validation
- TypeScript/TSX syntax transpilation passed for all changed TSX modules.
- CSS parser validation passed for all project stylesheets, including the new `brand-refresh.css`.
- `manifest.webmanifest` JSON, edited SVG assets, and service-worker JavaScript syntax validated.
- Full TypeScript checking, lint, automated tests, and Vite production build were not run successfully in this packaging environment because the npm dependency installation is incomplete. See `RELEASE_READINESS.md` for the exact limitation.
