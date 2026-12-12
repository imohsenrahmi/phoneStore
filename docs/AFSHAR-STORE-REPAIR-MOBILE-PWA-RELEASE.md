# Afshar Store + Repair — Mobile / Brand / PWA Refinement

## Visual identity

- **Store:** forest green `#245A40`, deep green `#17452F`, gold `#C28D42`, pale canvas `#F5F7F3`.
- **Repair:** petrol teal `#176F80`, deep teal `#125364`, warm copper `#D38A4B`, pale canvas `#F2F7F7`.
- The same Afshar symbol is used across customer-facing and management surfaces. The mark combines a smartphone, a shopping bag and a repair wrench; the full wordmark is displayed as **لرستان موبایل افشار**.

## Shared responsive navigation

- Store and Repair use `PublicSiteHeader`, with matching structure, geometry, brand placement, theme toggle, mobile drawer and responsive breakpoints.
- Mobile header actions are reduced to the theme control and the primary task. Cross-section navigation and less frequent destinations remain in the drawer; five frequent destinations are available in a fixed bottom navigation bar.
- Bottom bars and page spacing account for iOS/Android safe areas. Authentication pages and Store administration do not reserve space for a customer bottom bar they do not render.
- Both sections use the same responsive layout rules while retaining distinct accent colors. The Gateway repair card also uses the Repair petrol/copper palette rather than the Store green palette.

## Store landing hero and contrast

- The Store landing hero has an explicit two-column desktop / stacked mobile layout, controlled image sizing and full-viewport sizing based on the top and bottom navigation heights.
- Primary store actions, cart actions, quick-add controls and badges now have explicit foreground/background colors in light and dark themes. The dark Store primary action uses a deep green fill and white text, rather than inheriting a pale green token.
- Repair buttons use a separate deep petrol palette. White-on-primary contrast ratios were checked against the selected colors: Store light ~8.0:1, Store dark ~7.7:1, Repair ~5.8:1.

## Motion

- Scroll reveal uses `IntersectionObserver` and keeps content visible when reduced motion is requested or the API is unavailable.
- Hero imagery, floating information cards and service/product cards use restrained entrance / hover motion.
- `prefers-reduced-motion` turns off nonessential transitions and animation.

## PWA

- Updated web app manifest with a unified Afshar name, standalone display, root scope, customer-facing shortcuts and separate any-purpose / maskable icons.
- Regenerated `icon.svg`, `afshar-mark.svg`, `icon-maskable.svg`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` and `apple-touch-icon.png` from the refreshed mark.
- Service worker cache version advanced to `afshar-pwa-v12-mobile-store-repair`; the app shell includes the new identity assets, local fonts and landing imagery.
- API paths are deliberately excluded from the service-worker cache. Navigation requests use a network-first strategy and fall back to the cached offline page / app shell.
- The browser install prompt supports Chromium's `beforeinstallprompt` flow and displays iOS Add-to-Home-Screen instructions. It is limited to customer-facing routes.
- On production load, the service worker is registered with `updateViaCache: 'none'`; persistent storage is requested when the browser exposes that API.

## Files updated in this pass

- `src/components/public/PublicSiteHeader.tsx`
- `src/components/public/PWAInstallPrompt.tsx`
- `src/components/public/ScrollRevealObserver.tsx`
- `src/App.tsx`
- `src/main.tsx`
- `src/features/auth/PublicPortalLayout.tsx`
- `src/storeApp/App.tsx`
- `src/storeApp/components/StoreChrome.tsx`
- `src/storeApp/features/StorePages.tsx`
- `src/components/AppShell.tsx`
- `src/public-redesign.css`
- `index.html`
- `public/manifest.webmanifest`
- `public/service-worker.js`
- `public/icons/*`

## Validation

- TypeScript/TSX syntax parse: 85 source files, no syntax diagnostics.
- CSS syntax parse: all four main stylesheets, no parse errors.
- New PWA PNG outputs have the expected 192×192, 512×512, 512×512 maskable and 180×180 dimensions; manifest icon and shortcut asset paths were checked.
- Service worker JavaScript syntax check: passed.
- Web manifest JSON parse: passed.
- Local PWA asset paths and icon dimensions: checked.
- Full typecheck/build was not completed. `npm ci --ignore-scripts --no-audit --no-fund` did not finish in the environment; the partial `node_modules` tree is incomplete and `tsc` stops at missing `vite/client` and `vitest/globals` definitions.
- Browser screenshot preview was attempted, but Chromium navigation is blocked by the runtime environment (`ERR_BLOCKED_BY_ADMINISTRATOR`). Therefore responsive browser screenshots, route interactions and device-level PWA installation are not claimed as verified.
