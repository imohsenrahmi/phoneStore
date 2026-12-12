# Afshar customer experience — design decisions

## Product structure

The public experience is organized around three operational destinations: Store, SIM services, and Repair. The root route (`/`) is the customer dashboard and the single location for service introduction, benefits, editorial content, and customer trust content.

## Dashboard (`/`)

The first viewport is task-first:
- A short welcome message.
- Three image-backed service cards: Store, SIM, and Repair.
- Two secondary shortcuts: unified request tracking and the customer account.

The lower, scrollable area contains a three-slide service/benefit slider, concise service advantages, a short About Afshar introduction, customer reviews only when real reviews exist, and a contact callout. No fabricated reviews, metrics, inventory, or business claims are introduced.

The three service cards and the two secondary shortcuts are sized to fit the initial mobile viewport on common phone dimensions. The lower editorial content intentionally remains below the first viewport.

## Operational module landing pages

- Store: product search, categories, featured products, cart, wholesale entry, and order tracking.
- SIM: searchable number catalog, operator/category filters, reservation and request tracking.
- Repair: repair booking, repair tracking, and fault-category shortcuts.

Promotional hero sections, repeated company introductions, testimonials, and generic benefit sections have been removed from these module entry pages. The modules share a common page-heading, action, search, and card grammar while retaining their own accents.

## Navigation

- Desktop: the module switcher is a separate bar immediately below the shared header.
- Mobile: the five-destination bottom navigation replaces the module switcher (Dashboard, Store, SIM, Repair, Account).
- Public information pages (About, Contact, FAQ, Services, Legal/Privacy) remain global routes and are linked consistently from the shared header/footer and mobile public-pages menu.

## Account and tracking

The unified customer account remains at `/shop/account` and contains Store, SIM, and Repair activity. The new `/track` hub offers direct no-login entry points to the existing Store order, SIM request, and Repair tracking forms. Existing service-specific tracking APIs and authorization rules are unchanged.

## Visual direction

The overall visual system is shared and restrained: image-backed primary service cards, compact typography, soft surfaces, subtle elevation, and short transitions. Store uses green, SIM uses blue, and Repair uses deep burgundy with soft copper details. Reduced-motion preferences are respected by the dashboard slider and CSS transitions.

## Functional preservation

This UX pass changes customer-facing page composition and navigation only. It does not alter database schemas, reservation rules, payment rules, SIM ownership transfer rules, repair quote approval requirements, inventory behavior, or backend API contracts.
