# Afshar product and customer experience update

## Customer device catalogue

The public booking flow and staff-created ticket flow now use dependent, curated device lists. A customer selects the device category, brand, and then model. When the model is not listed, the explicit “model not listed” option reveals a manual model field. The list is a frontend catalogue (`src/lib/device-catalog.ts`) and is intentionally easy to extend; ticket records continue storing plain `brand` and `model` strings, so the existing data/API contract remains compatible.

The catalogue contains common repair models and current flagship families. It is not a complete global SKU registry; `Other` remains available for regional variants and older devices.

## Customer accounts

Customer identity is separated from staff identity:

- Staff accounts remain in `users` and retain `OWNER`, `TECHNICIAN`, and `CASHIER` roles.
- Customer credentials are stored in `customer_accounts`, linked one-to-one to `customers`.
- Passwords are bcrypt hashes. Customer sessions use the same server-side session infrastructure but a separate `customerId` session field and customer-only middleware.
- Customer sessions cannot access staff APIs. Staff sessions cannot access the customer account's private ticket list.
- The account area displays a customer's own repair tickets and pending intake requests.
- A logged-in customer submitting a booking has the intake request linked to their `customer_id` on the server; the customer's name and phone are taken from the account profile rather than trusted from the submitted form.

When a phone number already belongs to an existing customer record, the account is created inactive and placed in the owner's “Customer account connection” queue. A manager must verify the customer's identity before approving the link. This avoids exposing an existing repair history merely because someone knows a phone number.

**Verification limitation:** automatic SMS OTP and email verification are not configured in this source. New customer registrations can sign in immediately; accounts requesting access to an existing customer record require manual owner approval. Add an SMS/email provider before treating phone or email as independently verified identity factors.

## Customer reviews

- A customer can submit one review for a ticket only when its status is `DELIVERED` and the ticket belongs to the signed-in customer account.
- Rating is constrained to 1–5; comment length is constrained to 12–1,200 characters.
- Reviews enter `PENDING` state. They do not appear publicly until an owner publishes them.
- Owners can publish or hide reviews in Settings → Customer reviews.
- The landing page shows only `PUBLISHED` reviews. No sample or synthetic testimonials are seeded.

## Contact and location

The public contact page reads shop name, phone, address, and working hours from the shop profile. The map is embedded from the configured address, and the directions link opens Google Maps directions. There is no hard-coded shop location. Until the owner enters the actual address in Settings → Shop details, the page deliberately shows a setup note instead of an invented map pin.

## Global color palettes

Five theme palettes are available: Afshar Forest, Ocean, Indigo, Terracotta, and Plum. Palette choice is persisted in the visitor's browser and applies to the complete customer portal and staff workspace via shared CSS variables. It is a per-browser preference, not a centrally enforced shop setting.

## Dashboard financial layer

For owner and cashier roles, the dashboard adds:

- cash received in the current month and today;
- outstanding invoice amount and count of unpaid/partially-paid invoices;
- a seven-day received-payment bar chart based on actual `payments` rows;
- the latest recorded payments.

The values represent recorded payments, not revenue inferred from unpaid invoices. Technicians do not receive the financial block. Operating expenses and net profit are not calculated because the project does not yet have an expense ledger.

## Migrations and deployment

Migration `003_customer_accounts_reviews.sql` creates `customer_accounts` and `ticket_reviews`, and adds nullable `customer_id` to `intake_requests`. Existing customers and intake records are preserved. The existing migration runner applies it at server startup.

Back up the SQLite database and `uploads` before deploying. Keep `.env`, `data`, and `uploads` outside the application-code replacement process.

## Configuration needed before public launch

1. Enter the real shop name, phone, street address, and working hours in Settings → Shop details.
2. Verify the map pin/directions produced by Google Maps for the exact address.
3. Connect an SMS/email provider before enabling one-time codes or automated verification.
4. Publish customer reviews only after moderation.
5. Review legal/privacy copy before production publication.
