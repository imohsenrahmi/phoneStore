# AFSHAR REPAIR STUDIO — Precision Lab

## Creative direction

The customer portal now uses an independent visual identity rather than extending the previous Forest/Onyx treatments:

- Warm mineral canvas with ink-black structural sections.
- Electric cobalt for primary actions and navigation signals.
- Restrained acid-lime accent for process and confirmation moments.
- Locally hosted Afshar Arabic font files retained for Persian/RTL rendering.
- Editorial, asymmetric hero composition using the existing repair-workbench photograph.
- Service discovery organized by repair issue, followed by process clarity and repair tracking.
- Mobile-first compact navigation with an app-like bottom bar and a dedicated expandable top menu.

## Reference research distilled

- uBreakiFix: make device categories and repair entry points immediately discoverable; keep trust and tracking/service actions accessible.
- URPhone Store: organize repairs both by issue and device; explain diagnostic/quote/repair/collection sequence before the booking CTA.
- FixitHub case study: use a real multi-page service architecture with responsive phone layouts and enquiry paths.

The new interface uses these principles as benchmarks, not as copied layouts, wording, brand assets, or testimonials.

## Functionality preserved

- Existing React Router customer routes.
- Existing booking and tracking page components and API calls.
- Existing customer login, registration, account protection, and staff login route.
- Existing review query and review submission destination.
- Existing pricing, FAQ, about, contact, legal, and organization request pages.
- Existing theme preference state and toggle.
- Existing API/server/database files are untouched.

## Implementation notes

- `src/precision.css` is loaded after the previous global stylesheet and defines the new token system plus customer-facing page composition.
- `CustomerHomePage.tsx` and `PublicPortalLayout.tsx` are rebuilt for the new visual identity.
- No dependencies, database migrations, endpoints, or business rules were added or changed.
