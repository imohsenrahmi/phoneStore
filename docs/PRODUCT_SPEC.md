# Phase 2 — Product and Business Specification

## Personas

| Persona | Main jobs | Access boundary |
|---|---|---|
| Shop Owner | Monitor shop, manage staff, pricing, inventory, financials and settings | Full access |
| Technician | Diagnose devices, update assigned jobs, record parts and work notes | Assigned tickets; no financial administration |
| Receptionist / Cashier | Register customers and devices, accept jobs, issue invoices and record payments | Customer, intake and finance operations allowed to cashier |
| Customer (portal) | Submit a repair enquiry and track its progress | Only their own enquiry/ticket, verified by ticket reference and phone |

## Core workflows

1. Customer booking creates a pending intake request with a recorded privacy-consent timestamp; staff reviews it and either converts it to a ticket or records a decline.
2. Staff intake creates/updates a customer, records device identifiers and condition, creates a repair ticket and optionally assigns a technician.
3. A technician diagnoses, records work, and changes status through the permitted lifecycle.
4. Recording part usage deducts stock and writes a stock movement in the same database transaction.
5. A Ready ticket can be delivered by the cashier/owner. Delivery creates an invoice exactly once and creates a warranty when the configured duration is greater than zero.
6. Cashier records one or more payments. Invoice balance is total less successful recorded payments.
7. Owner reviews dashboard, reports, users, settings and audit activity.

## Status transition policy

- `RECEIVED → DIAGNOSING | CANCELED`
- `DIAGNOSING → AWAITING_PARTS | IN_REPAIR | CANCELED`
- `AWAITING_PARTS → IN_REPAIR | CANCELED`
- `IN_REPAIR → AWAITING_PARTS | READY | CANCELED`
- `READY → IN_REPAIR | DELIVERED` (return to repair is a quality-control correction)
- `DELIVERED` and `CANCELED` are terminal.

A transition not in this graph is rejected server-side. Only Owner/Cashier can finalize delivery. Technicians can update their assigned tickets and move those tickets through repair statuses.

## Business invariants

- Customer phone numbers are normalized before storage and unique per customer account.
- A ticket always references a customer and a device.
- A technician can only view and operate on tickets assigned to them.
- Part usage is recorded as a single transaction: verify ticket permission and stock, decrease stock, insert ticket-part row, insert stock movement, write audit event. A failure rolls the entire operation back.
- Stock cannot be negative. Purchases increase stock through a receipt operation.
- Invoice creation is idempotent per ticket (one invoice per ticket).
- All stored monetary amounts use integer Rials (no floating-point money storage); the UI can display Rials or Toman (10 Rials = 1 Toman), and tax is snapshotted at invoice creation.
- Payments must be positive and cannot exceed the outstanding balance. Partial payments are supported.
- Invoice status is Unpaid / Partial / Paid based on accumulated payment amounts.
- Warranty is created on delivery only when its duration is greater than zero; its dates and duration are retained as a record.
- Sensitive writes produce an audit-log entry.
- Notifications are attempted only when a webhook is configured; absence of a provider is recorded as skipped, not as delivered.
- Public tracking requires both a request/ticket reference and the associated mobile number.

## MVP and expansion map

### Implemented in this rewrite

Authentication and role gates; customer list and creation; repair ticket intake, listing, details and status changes; photo upload and protected retrieval; parts and suppliers; receipts and consumption; invoice creation on delivery; payments; warranty records; dashboard/report API; user management API; settings; audit records; notification webhook hook; customer booking and tracking portal; PWA shell.

### Deployment-dependent / follow-on work

SMS/WhatsApp/email requires a real provider account and approved sender; payment gateway integration requires merchant credentials; cloud photo storage requires an object-storage account; multi-branch / high-concurrency operation requires a PostgreSQL migration and branch-level tenancy; offline write synchronization needs a conflict and replay design; printer/POS hardware integration requires device-specific validation. These are not represented as completed functionality.
