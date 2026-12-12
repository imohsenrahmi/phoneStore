# Release readiness — 2026-11-23

## Included in this source package

- React/Vite frontend and Express APIs for Store, SIM and Repair.
- Shared platform services for customer identity linking, RBAC, wholesale, SIM reservations/transfers, finance ledger, loyalty, notifications/outbox, shipments and audit.
- SQLite schema initialization/migrations, `.env.example`, PWA assets and automated tests.
- No production database, customer records, sessions, WAL files or sample product catalog is included.

## Operational prerequisites before production

1. Install the locked dependencies with `npm ci` in an environment with npm registry access.
2. Configure separate strong `SESSION_SECRET` and `STORE_SESSION_SECRET` values, production `APP_ORIGIN`, database paths and upload storage.
3. Create the repair owner and store/platform administrator using the documented scripts.
4. Enter verified products, prices, stock, shipping methods, financial accounts and business policies. The application deliberately does not seed demo products or fictitious prices.
5. Configure and verify payment, SMS and carrier adapters before enabling those channels. Until then, no external success is simulated.
6. Run `npm run typecheck`, `npm run lint`, `npm test` and `npm run build`; then perform browser QA at mobile, tablet and desktop breakpoints.
7. Verify backups, restore procedures, TLS, reverse-proxy/session settings, upload permissions, retention and operational monitoring.

## Verification in the packaging environment

The source archive was inspected, but dependency installation could not be completed in this environment: npm registry access timed out and the required `zustand@5.1.0` tarball was not available in the local npm cache. Therefore typecheck, lint, automated tests and production build have **not** been re-run for this package revision. No passing result is claimed here.

## Known external integration limits

- Online payment gateway: adapter/configuration required; do not mark payments successful without provider verification.
- SMS: configure `SMS_WEBHOOK_URL` and `SMS_WEBHOOK_TOKEN`; otherwise outbox entries are not reported as sent.
- Carrier tracking: shipment status is internally managed until a real carrier adapter is configured.

## Visual refinement (2026-11-23)

A second design-only refinement was applied after reviewing the latest supplied desktop/mobile screenshots:

- Shared, full-width public header and unified footer are now used by Store, Wholesale, SIM, Repairs, and the standalone About/Contact/FAQ/Legal/Services pages.
- The three-section selector has been removed from inside the header and moved into a separate sticky bar directly below it.
- Wholesale routes now render inside the Store shell, reinforcing that Wholesale is an environment within Store.
- SIM landing now follows the same editorial hero + benefits + catalog hierarchy as Store/Repairs, with an original blue/amber image asset and a clear in-person transaction notice.
- Repair uses orange as its section accent with neutral/charcoal surfaces in dark mode; the previous brown full-screen background and residual teal/green/blue presentation have been replaced.
- The portal dashboard uses three image-led service cards, including a dedicated SIM photograph. Its compact phone layout is composed to keep the full gateway content visible without page scrolling on common smartphone heights.
- The Afshar logo mark and PWA icons have been redesigned. The SIM hero image is added to the service-worker shell cache.
- Customer login/registration layouts are module-neutral and omit the public section selector/header/footer.

The changes are confined to presentation, public navigation, route composition, and PWA presentation metadata/assets. No API contract, database schema, or business workflow was intentionally changed. Source-level TypeScript/TSX syntax parsing, CSS parsing, manifest JSON, SVG, and service-worker syntax checks passed. Full TypeScript typechecking, lint, tests, and production build remain unverified because this environment has no complete npm dependency installation (`vite/client` and `vitest/globals` are missing).
