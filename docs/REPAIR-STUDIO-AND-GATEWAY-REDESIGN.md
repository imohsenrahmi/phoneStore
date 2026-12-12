# Afshar Unified Store & Repair Visual Redesign

## Implemented scope

- Added `PublicSiteHeader`, a shared public header used by both Store and Repair. Both experiences now use the same DOM structure, sizing, navigation geometry, mobile drawer, theme control, and responsive breakpoints; only destination-specific links and actions differ.
- Rebuilt the Repair Studio landing page around the Store landing-page composition: full-fold hero, assurance strip, issue cards, service cards, guided repair steps, tracking CTA, customer reviews, and contact details.
- Removed automatic carousel/slider movement from the Repair landing experience. Repair steps and customer reviews are changed manually with explicit controls.
- Preserved the existing repair booking and tracking routes, review/profile API requests, and the query parameter used to preselect a reported fault.
- Set the Store and Repair landing heroes to occupy the first viewport. Subsequent sections follow in normal document flow and are revealed by scrolling.
- Replaced the prior burgundy and sage directions with an independent petrol-teal repair palette (`#176F80`) and warm copper accent (`#D38A4B`). The Store retains its separate forest-green and gold palette.
- Added light/dark surface rules for public pages, headers, forms, cards, and Store administration. Dark button colors were corrected so white labels remain legible on filled primary actions.
- Added a working theme toggle to the shared header and Gateway. The Store standalone entry point now also initializes from the saved theme preference.

## Current independent palettes

**Store:** forest green `#245A40`, deep green `#17452F`, gold `#C28D42`, canvas `#F5F7F3`.

**Repair:** petrol teal `#176F80`, deep teal `#125364`, warm copper `#D38A4B`, canvas `#F2F7F7`.

Dark Store and Repair surfaces use separate dark backgrounds and borders; action buttons retain dark filled backgrounds with high-contrast text.

## Main files changed

- `src/components/public/PublicSiteHeader.tsx` (new shared header)
- `src/storeApp/components/StoreChrome.tsx`
- `src/features/auth/PublicPortalLayout.tsx`
- `src/features/auth/CustomerHomePage.tsx`
- `src/features/auth/PortalChoicePage.tsx`
- `src/public-redesign.css` (new shared visual layer)
- `src/precision.css`
- `src/main.tsx`
- `src/storeApp/main.tsx`

## Preserved behavior

- Existing React Router destinations remain in place.
- Booking and tracking flows were not rewritten.
- Public profile and review requests remain on their existing endpoints.
- Store cart and wishlist state remain connected to the existing Zustand stores.
- Store category navigation continues to use the existing category API.
- Theme preference continues to be saved through the existing UI store.

## Validation and limitations

- TypeScript/TSX syntax transpilation completed without syntax diagnostics for the changed source files.
- PostCSS parsing completed without parse errors for the project stylesheets.
- Referenced Store and Repair hero/workflow image files were confirmed in `public/images`.
- Full `npm run build` / project typecheck could not be completed: dependency installation did not finish in this environment, and the local `node_modules` tree is incomplete (including missing `vite/client` and `vitest/globals` type definitions).
- Full browser interaction and screenshot verification at each target viewport was not available in this run. A headless browser preview was blocked by the runtime environment, so no device-level visual QA is claimed.
