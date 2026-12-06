# Backend Pusat Laporan

Cloudflare Worker untuk portal Pusat Laporan. Implementasi backend hanya memiliki satu sumber kode: `../_worker.js`. File `src/index.js` meneruskan ekspor default ke sumber tersebut agar entrypoint alternatif tidak tertinggal.

## Resource produksi yang sudah ada

- Worker: `pusat-laporan`
- D1 binding: `DB` → `pusat-laporan-db`
- Admin Worker Secret: `ADMIN_ACCESS_ID_HASH`
- Subdomain `workers.dev` untuk Worker telah diaktifkan. Endpoint API yang ditetapkan proyek: `https://pusat-laporan.premiumdigital-id.workers.dev/`. Hostname/domain khusus terpisah belum dikonfigurasi.

## Autentikasi admin

Login menerima satu field ID (`{ "id": "..." }`) tanpa password. Cloudflare Worker Secret `ADMIN_ACCESS_ID_HASH` harus berisi SHA-256 hex 64 karakter dari ID yang disepakati. Jangan menyimpan ID asli atau hash di Git.

Sesi dibuat acak 256-bit, hanya hash token disimpan di D1 `admin_sessions`, berlaku 8 jam, dan dikirim melalui cookie `__Host-pl_admin_session` dengan `HttpOnly; Secure; SameSite=Strict; Path=/`. Endpoint `POST /api/reports`, login admin, dan API admin mutatif memvalidasi Origin dan Fetch Metadata. Login dibatasi 5 kegagalan per IP dalam 15 menit; setelah itu IP tersebut dijeda 15 menit.

## Routes API

- `GET /api/health`
- `POST /api/reports`
- `GET /api/status?ticket=...`
- `POST /api/admin/login`
- `POST /api/admin/logout`
- `GET /api/admin/session`
- `GET /api/admin/reports`
- `GET /api/admin/reports/:id`
- `PATCH /api/admin/reports/:id`
- `GET /api/admin/attachments/:id`

Pengiriman laporan membatasi maksimal 20 lampiran, 1 MB per file, dan 10 MB total. Format yang didukung hanya JPG, PNG, dan PDF; server memeriksa signature file, bukan hanya ekstensi atau MIME yang dikirim browser. Maksimal lima pengiriman tervalidasi per IP diproses dalam jendela 15 menit; pengiriman berikutnya diblokir sementara dan menerima HTTP 429 dengan jeda 15 menit.

## Database

Untuk database baru, jalankan `schema.sql`. Skema sudah mencakup tabel sesi admin, pembatas laju, dan kolom laporan terstruktur. Pada instalasi lama, jalankan `../migrations/0002_report_submission_attempts.sql`, `../migrations/0003_remove_legacy_admin_settings.sql`, lalu `../migrations/0004_expanded_judi_trading_report.sql` hanya jika kolom `report_details_json`, `document_type`, dan `transaction_index` belum ada. Sebelum 0003 diterapkan di produksi, isi tabel lama telah diperiksa dan kosong. Database produksi saat ini sudah memiliki kolom 0004 sehingga migrasi tersebut tidak perlu dijalankan ulang.

Lampiran disimpan sebagai BLOB di D1 karena R2 belum dikonfigurasi. Jangan menghapus atau mengganti tabel produksi melalui proses pembersihan file repository.

## Aset dan deployment

Worker mematok `ASSET_VERSION` ke commit Git yang berisi aset statis yang akan disajikan. Perubahan file HTML/CSS/JS publik dibuat pada commit aset terlebih dahulu, lalu `ASSET_VERSION` diperbarui pada commit Worker berikutnya. Admin assets menggunakan cache `no-store`; aset statis publik memakai cache versi immutable.

Saat perubahan kode Worker diterapkan, gunakan Worker `pusat-laporan` dan D1 `pusat-laporan-db` yang sudah ada. Worker berjalan melalui subdomain `workers.dev`; domain khusus terpisah belum dikonfigurasi. Pengujian browser end-to-end masih perlu dilakukan pada endpoint produksi.
