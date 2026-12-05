# Backend Pusat Laporan

Cloudflare Worker API for the independent Pusat Laporan portal.

## Production resources

- Worker: `pusat-laporan`
- D1 binding: `DB` → `pusat-laporan-db`
- Admin secret: `ADMIN_PASSWORD_HASH` (SHA-256 hex digest of the admin password)
- Public URL: `https://pusat-laporan.premiumdigital-id.workers.dev`

## Routes

- `GET /api/health` — health status
- `POST /api/reports` — submit a report (multipart form, up to 5 images)
- `GET /api/status?ticket=...` — public ticket-only status lookup
- `POST /api/admin/login` — admin password login, returns a random 8-hour session token
- `POST /api/admin/logout` — revoke the current session
- `GET /api/admin/reports` — admin report queue
- `GET /api/admin/reports/:id` — full report detail
- `PATCH /api/admin/reports/:id` — update status and/or send a public response
- `GET /api/admin/attachments/:id` — private attachment retrieval, admin token required

## Initialize / rotate admin access

In Cloudflare Dashboard, open Workers & Pages → `pusat-laporan` → Settings → Variables and Secrets. Add or update a Worker Secret:

- Variable name: `ADMIN_PASSWORD_HASH`
- Value: SHA-256 digest of the desired password, represented as 64 lowercase hexadecimal characters.

The Worker does not accept a plaintext password secret. It creates random 256-bit session tokens, stores only their SHA-256 digests in `admin_sessions`, and expires sessions after 8 hours. Logout revokes the stored session.

## Evidence and metadata

Each image is stored as a separate D1 BLOB row and limited to 1,000,000 bytes. Maximum 5 images per report. The API validates image signatures for JPEG, PNG and WEBP. R2 is not enabled in the current Cloudflare account, so D1 is used for the initial attachment storage.

The Worker records the IP presented at the Cloudflare edge and IP-derived location metadata when available. City/region are approximate network geolocation, not a street or home address. Device model depends on User-Agent and browser Client Hints and may be unavailable or not independently verified.

IP address, contact details, device data and attachments are admin-only. Public ticket lookup returns ticket title/category, status, status history, and responses only. A ticket is a bearer lookup key; users should keep it private.

## Database

Apply `schema.sql` to the dedicated D1 database before enabling the API. The current production D1 schema has been created and checked.

The portal is an independent reporting tool, not an official OJK or government website. A report does not itself freeze an account, stop a transaction or guarantee recovery of funds.


## Login protection

- Up to five failed login attempts are permitted per source IP within 15 minutes.
- The source IP is SHA-256 hashed before it is stored in `admin_login_attempts`.
- Failed-attempt counters are updated with one atomic D1 upsert to avoid lost increments during concurrent login attempts.
- After the fifth failed attempt, new login attempts from that IP are blocked for 15 minutes.

## Upload filename handling

- Uploaded filenames are reduced to a basename; path separators, control characters, and unsafe filename characters are removed before storage.
- The original filename is encoded for the HTTP `Content-Disposition` response header. Files are stored as private D1 BLOB attachments and are served only through an authenticated admin session.

## Static asset delivery

- The public homepage is `/index.html`; root `/css/`, `/js/`, `/fonts/`, and `/media/` paths use the repository asset structure.
- The portal assets are served through jsDelivr using a pinned Git commit so CSS, JavaScript, fonts, and images have stable content types and deterministic versions.
- GitHub Raw at the same commit is retained as an upstream fallback.
- Homepage HTML is revalidated on every browser visit. Other public static assets use versioned immutable cache keys; admin assets remain private and are not cached.
- The `/form`, `/status`, and `/admin` routes continue to serve their existing page implementations.
- When changing public static assets, update `ASSET_VERSION` in both Worker entrypoints to a commit containing the intended asset files, then update cache-busting query values in HTML and CSS references.
