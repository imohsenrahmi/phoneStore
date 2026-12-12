# Afshar Unified Platform — Architecture Notes

## Product structure

The root route is a neutral entry gateway. It intentionally does not force either experience into the other's visual identity.

- `/shop/*`: commerce customer experience
- `/repair/*`: repair customer experience
- `/admin/*`: commerce administration
- `/workspace/*`: repair operations workspace
- `/login`: repair staff sign-in

Both customer experiences expose a compact cross-link to switch to the other service without returning to the gateway.

## Color systems

| Surface | Store | Repair |
|---|---|---|
| Main identity | Forest green | Petroleum blue |
| Accent | Soft gold | Ice cyan / warm copper micro-accent |
| Background | Warm off-white | Cool neutral / charcoal in dark mode |
| CSS isolation | `.store-site` | `--ax-*` repair tokens |

The store stylesheet has been scoped under `.store-site` to prevent common selectors such as `.container`, `.page-hero`, `.stats-grid` and form styles from leaking into the repair experience.

## Backend boundaries

The repair API keeps its existing `/api` namespace and database. The store API is mounted under `/api/store-api`, with a separate SQLite database and a separate session cookie. This preserves the two existing data models and prevents similarly named tables (such as `customers`, `sessions`, and `users`) from colliding.

The store's API client has been updated to use the new namespace. The Vite proxy remains a single `/api` proxy to the unified Express server.

## Unified customer identity boundary

The platform uses the Store database customer account as the shared sign-in identity for commerce, SIM and wholesale. Repair records remain in the legacy repair database and are connected through `identity_links`; this is a compatibility bridge, not a destructive database merge. Legacy repair-only customer records require the documented staff approval flow before their history is linked. Staff authentication remains module-specific because the two operational databases and session stores are intentionally isolated.

This preserves existing records while allowing the unified customer portal to read authorized repair history and submit customer quotation decisions. A future physical consolidation of customer tables is not required for the current shared-account behavior and must only be attempted with a verified backup and explicit migration plan.
