# REST API Reference

All endpoints are prefixed with `/api`. JSON is used except for multipart image upload. Mutating requests require the `X-CSRF-Token` header obtained from `GET /api/auth/csrf`. Protected routes require a valid session cookie. Validation errors are returned as `{ error: { code, message, details? } }`.

## Health and authentication

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/health` | Public | Liveness check |
| GET | `/auth/csrf` | Public | Issue CSRF token |
| POST | `/auth/login` | Public, rate limited | Authenticate and rotate session |
| GET | `/auth/me` | Authenticated | Current session user |
| POST | `/auth/logout` | Authenticated | Destroy current session |

## Public customer portal

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | `/public/booking` | Public, rate limited | Create a pending repair intake request |
| POST | `/public/track` | Public, rate limited | Track a request/ticket using reference and phone |
| POST | `/public/organization-requests` | Public, rate limited | Submit an organization repair enquiry |

## Shop workspace

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/dashboard` | All roles | KPI data and recent assigned/open work |
| GET / POST | `/customers` | Owner/Cashier/Technician read; Owner/Cashier write | Search/list and create customers |
| PATCH / DELETE | `/customers/:id` | Owner/Cashier update; Owner archive | Update or archive customer |
| GET | `/intake-requests` | Owner/Cashier | Pending public enquiries |
| POST | `/intake-requests/:id/convert` | Owner/Cashier | Convert one pending enquiry to a ticket atomically |
| POST | `/intake-requests/:id/decline` | Owner/Cashier | Decline and close one pending enquiry |
| GET / POST | `/tickets` | Authenticated read; Owner/Cashier create | List and create tickets |
| GET / PATCH | `/tickets/:id` | Authenticated, technician assignment restricted | Read and update ticket |
| PATCH | `/tickets/:id/status` | Authenticated, technician assignment restricted | Apply a valid lifecycle transition |
| POST | `/tickets/:id/parts` | Owner/Technician | Consume inventory for repair |
| POST | `/tickets/:id/photos` | Owner/Technician/Cashier | Upload verified JPEG/PNG/WebP image (8MB max) |
| GET | `/tickets/:ticketId/photos/:photoId` | Authenticated, technician assignment restricted | Retrieve private ticket image |
| POST | `/tickets/:id/deliver` | Owner/Cashier | Finalize delivery, create invoice and optional warranty |
| GET / POST | `/parts` | Owner/Technician/Cashier read; Owner/Cashier create | List and add stock parts |
| PATCH | `/parts/:id` | Owner/Cashier | Update part details |
| POST | `/inventory/receipts` | Owner/Cashier | Receive purchased stock |
| GET | `/inventory/movements` | Owner/Cashier | Stock movement history |
| GET / POST | `/suppliers` | Owner/Cashier | List and add suppliers |
| GET | `/invoices` | Owner/Cashier | List invoices |
| GET | `/invoices/:id` | Owner/Cashier | Invoice detail, items and payments |
| POST | `/invoices/:id/payments` | Owner/Cashier | Record cash/card/transfer payment |
| GET | `/warranties` | Owner/Cashier | Warranty register |
| GET / POST | `/users` | Owner | List and add Technician/Cashier users |
| PATCH | `/users/:id/active` | Owner | Enable/disable employee |
| GET / PUT | `/settings` | Owner | Read/update shop profile and tax settings |
| GET | `/audit` | Owner | Audit event list |
| GET | `/notifications` | Owner | Notification delivery log and webhook state |
| GET | `/reports` | Owner | Revenue, fault, payment-method and technician aggregates |

The API accepts integer monetary amounts in Rials. The interface can display equivalent values in Rials or Toman (dividing stored Rial amounts by ten for display). It does not connect to a payment gateway; cash/card/transfer are cashier-recorded payment methods.
