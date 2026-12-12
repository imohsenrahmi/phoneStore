# Landing render fix

- Fixed a runtime temporal-dead-zone error in `PublicSiteHeader.tsx`: `useLocation()` was being read before its value was initialized when the global landing route rendered.
- Kept the reference-matched landing composition and page-specific CSS/assets intact.
- Removed a nested main landmark from `PortalChoicePage.tsx`; the public layout already provides the main landmark.
- Hardened the public reviews collection derivation against malformed/non-array API responses.

Validation: all 93 TS/TSX source files parsed with the installed TypeScript parser without syntax diagnostics. A complete TypeScript/Vite build could not be run because React/Vite dependencies are not installed in this environment.
