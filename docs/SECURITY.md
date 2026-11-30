# GuraNeza security and configuration notes

This document records the local security posture and the manual steps that must be completed before this project is exposed beyond localhost.

## Local integration state

- API: `http://localhost:5000`
- Client: `http://localhost:5173`
- MongoDB: the database configured by `server/.env`
- Email: Resend is configured in the local `server/.env`
- Image uploads: local `server/uploads`; Cloudinary is not configured
- Payments: no provider credentials are configured. Admin/manual verification only.
- Delivery: no third-party provider; GuraNeza-owned riders/staff model only.

`server/.env` is ignored by Git. Only `server/.env.example` should be committed.

## Manual credential rotation required

A local QA artifact contained a valid-looking administrator JWT and environment values. The artifact has been moved out of the repository, but any credential that may have been exposed must be rotated outside this codebase:

1. Generate a new `JWT_SECRET` and replace the value in `server/.env`.
2. Rotate the Resend API key and update `RESEND_API_KEY` in `server/.env`.
3. Set a strong, unique `ADMIN_PASSWORD` in `server/.env`. Do not reuse the old demo value.
4. If the demo account was seeded, rotate its password or delete the account from the local database.
5. Sign out every existing browser session. New JWTs include a token version claim, so rotating the password or signing out invalidates older tokens.
6. Do not commit screenshots, Postman exports, browser payload files, or debug pages that contain tokens or credentials.

## Backend enforcement rules

- Authentication and RBAC are enforced on the server; client guards are only presentation.
- Public catalogue endpoints only return `published` products.
- Sellers can manage only their own products and see only their own order line items.
- Checkout re-reads prices and stock from the database and rejects unpublished products.
- Admin/manual payment verification must be audited; the client cannot set payment status.
- All mutating admin and sensitive seller actions should produce audit log entries.

## Safe local admin setup

```bash
# Edit server/.env first: set ADMIN_EMAIL and a strong ADMIN_PASSWORD.
npm run seed
```

The seed script never runs in production and no longer clears existing data. It creates only missing demo records and prints a generated demo password only when it creates that account for the first time.
