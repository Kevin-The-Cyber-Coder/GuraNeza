# GuraNeza upgrade roadmap

This roadmap tracks the marketplace upgrade from the RBAC foundation. Each phase uses its own branch and pull request. No fake data or nonfunctional controls are introduced.

## Phase 1 — Foundation security (complete, PR #14)

- Validate and allowlist product/order/contact writes.
- Keep unpublished products out of public endpoints.
- Enforce order status transitions, stock integrity and checkout ownership.
- Remove temporary-password exposure and seller self-activation.
- Add server-side logout and token-version revocation.
- Harden uploads, CORS, rate limits and production error responses.
- Replace fake UI controls and add accessibility basics.

## Phase 2 — Additive commerce modules (complete, PR #15)

New collections are additive; existing data is never rewritten or deleted.

- Reviews with verified-purchase checks, seller replies and admin moderation.
- Favorites/favorite shops, addresses and customer notification preferences.
- Support tickets with customer/seller submission and admin response.
- Flutterwave-ready payment records with admin/manual verification and audit logs.
- Own-rider delivery records, assignment and tracking.
- Coupons/promotions, announcements and seller subscription plans.

## Phase 3 — Dashboard and storefront completion (in progress, PR pending)

- Replace remaining placeholders with real backend-backed pages.
- Public shop pages and improved product discovery.
- Honest configuration-required states for unconfigured integrations.
- Commission policies, seller earnings, payout requests, disputes, and advertisements backed by real APIs.
- Staff/sub-account provisioning remains honestly unavailable until modeled.

## Explicitly out of scope for now

- Formal seller suborders: the existing single `Order` with seller-item filtering is preserved.
- Cloud-host deployment configuration: localhost remains the default.
- Staff/sub-account provisioning: shown honestly as unavailable until modeled.
