# Backend Pusat Laporan

Cloudflare Worker untuk portal Pusat Laporan. Implementasi backend hanya memiliki satu sumber kode: `../_worker.js`. File `src/index.js` meneruskan ekspor default ke sumber tersebut agar entrypoint alternatif tidak tertinggal.

## Resource produksi yang sudah ada

- Worker: `pusat-laporan`
- D1 binding: `DB` → `pusat-laporan-db`
- Admin Worker Secret: `ADMIN_ACCESS_ID_HASH`
- Hostname khusus belum ditautkan; URL publik final ditetapkan setelah pengujian.

## Autentikasi admin

Login menerima satu field ID (`{ "id": "..." }`) tanpa password. Cloudflare Worker Secret `ADMIN_ACCESS_ID_HASH` harus berisi SHA-256 hex 64 karakter dari ID yang disepakati. Jangan menyimpan ID asli atau hash di Git.

Sesi dibuat acak 256-bit, hanya hash token disimpan di D1 `admin_sessions`, berlaku 8 jam, dan dikirim melalui cookie `__Host-pl_admin_session` dengan `HttpOnly; Secure; SameSite=Strict; Path=/`. API admin mutatif memvalidasi Origin dan Fetch Metadata. Login dibatasi 5 kegagalan per IP dalam 15 menit; setelah itu IP tersebut dijeda 15 menit.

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

Pengiriman laporan membatasi 5 gambar, 1 MB per gambar, dan 5 MB total. Format yang didukung JPG, PNG, dan WEBP; signature file diverifikasi server. Lima kiriman tervalidasi per IP dapat diproses dalam satu jendela 15 menit; kiriman berikutnya menerima HTTP 429 dengan jeda 15 menit.

## Database

Untuk database baru, jalankan `schema.sql`. Skema sudah mencakup tabel sesi admin dan kedua pembatas laju. Pada instalasi lama, jalankan migrasi `../migrations/0002_report_submission_attempts.sql`, kemudian `../migrations/0003_remove_legacy_admin_settings.sql`. Sebelum 0003 diterapkan di produksi, isi tabel lama telah diperiksa dan kosong.

Lampiran disimpan sebagai BLOB di D1 karena R2 belum dikonfigurasi. Jangan menghapus atau mengganti tabel produksi melalui proses pembersihan file repository.

## Aset dan deployment

Worker mematok `ASSET_VERSION` ke commit Git yang berisi aset statis yang akan disajikan. Perubahan file HTML/CSS/JS publik dibuat pada commit aset terlebih dahulu, lalu `ASSET_VERSION` diperbarui pada commit Worker berikutnya. Admin assets menggunakan cache `no-store`; aset statis publik memakai cache versi immutable.

Saat perubahan kode Worker diterapkan, gunakan Worker dan D1 yang sudah ada. Hostname khusus tetap tidak ditautkan sampai alur browser siap diuji.
