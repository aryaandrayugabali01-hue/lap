# Backend Pusat Laporan

Cloudflare Worker API for the independent Pusat Laporan portal.

## Routes

- `GET /api/health` — health status
- `POST /api/reports` — submit a report (multipart form, up to 5 images)
- `GET /api/status?ticket=...` — public ticket-only status lookup
- `POST /api/admin/login` — admin secret login, returns an 8-hour signed session token
- `GET /api/admin/reports` — admin report queue
- `GET /api/admin/reports/:id` — full report detail
- `PATCH /api/admin/reports/:id` — update status and/or send a public response
- `GET /api/admin/attachments/:id` — private attachment retrieval, admin token required

## Cloudflare bindings

- `DB`: D1 database dedicated to this project
- `ASSETS`: Worker Static Assets binding
- `ADMIN_API_KEY`: secret text binding; never store this value in GitHub

Apply `schema.sql` to the dedicated D1 database before enabling the API.

## Evidence and metadata

Each image is stored as a separate D1 BLOB row and limited to 1,000,000 bytes. Maximum 5 images per report. The API validates image signatures for JPEG, PNG and WEBP. The D1 attachment storage is a compact initial implementation; monitor database storage as uploads accumulate.

The Worker records the IP presented at the Cloudflare edge and IP-derived location metadata when available. City/region are approximate network geolocation, not a street or home address. Device model depends on User-Agent and browser Client Hints and may be unavailable or not independently verified.

IP address, contact details, device data and attachments are admin-only. Public ticket lookup returns ticket title/category, status, status history, and responses only. A ticket is a bearer lookup key; users should keep it private.

The portal is an independent reporting tool, not an official OJK or government website. A report does not itself freeze an account, stop a transaction or guarantee recovery of funds.
