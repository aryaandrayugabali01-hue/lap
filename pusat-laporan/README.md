# Pusat Laporan

Aplikasi independen untuk menerima laporan, menanggapi laporan melalui petugas, dan memungkinkan pelapor memantau status dengan nomor tiket.

## Rute aplikasi

| Rute | Fungsi |
|---|---|
| `/` | Beranda publik |
| `/form` | Formulir laporan |
| `/status` | Pelacakan nomor tiket |
| `/admin` | Dashboard admin |
| `/api/health` | Pemeriksaan API dan binding database |

Alamat lama `/user`, `/user/`, dan `/user/index.html` diarahkan ke beranda utama agar tidak menampilkan halaman versi lama.

## Portal pengguna

- Formulir mewajibkan nama lengkap, nomor WhatsApp, email, kategori yang tersedia, nama platform, tanggal/waktu kejadian, kronologi, sumber asal dana, data rekening pengirim, pilihan total kerugian atau rincian transaksi, status akses akun, dan dua jawaban refleksi wajib.
- Mode total kerugian wajib mencatat bank/PJP dan identitas rekening, merchant, atau QRIS tujuan. Mode rincian transaksi mewajibkan bank/PJP dan rekening/akun tujuan pada setiap transaksi.
- Laporan perwakilan wajib memuat identitas korban dan surat kuasa/bukti kewenangan mewakili. Versi kebijakan persetujuan dan waktu persetujuan dicatat pada setiap laporan.
- Nomor WhatsApp menerima angka dan pemisah umum; server memeriksa minimal 7 dan maksimal 20 digit.
- Tanggal kejadian diperiksa sebagai tanggal kalender ISO yang valid.
- Formulir Judi & Trading menggunakan kategori terstruktur, identitas pelapor/korban, rekening pengirim, 1–10 transaksi, kalkulasi total otomatis, status akses akun, serta dua jawaban refleksi. Satu laporan difokuskan pada satu platform atau kelompok rekening penampung dari sumber yang sama.
- Lampiran: JPG, PNG, PDF; maksimal 1 MB per file, 20 file dan 10 MB total. Server memeriksa signature file. Lampiran diberi label jenis dokumen dan indeks transaksi.
- Setelah laporan disimpan, tiket acak diterbitkan dengan format `RPT-YYYY-[32 karakter heksadesimal]`.
- Cek status hanya meminta nomor tiket. Data IP, kontak, perangkat, dan lampiran tidak dikirim melalui endpoint publik.

## Dashboard admin

- Login saat ini menggunakan satu ID admin bersama. Nilai SHA-256 disimpan pada Worker Secret `ADMIN_ACCESS_ID_HASH`; ID asli tidak disimpan di repository. MFA dan akun individual petugas belum dikonfigurasi dan tetap menjadi syarat sebelum penanganan data korban skala operasional.
- Sesi menggunakan cookie `__Host-pl_admin_session` dengan atribut HttpOnly, Secure, SameSite=Strict dan masa berlaku 8 jam.
- Login dibatasi 5 kegagalan per IP dalam jendela 15 menit, kemudian jeda 15 menit.
- `POST /api/reports`, login admin, dan endpoint admin mutatif memeriksa Origin dan Fetch Metadata; pengiriman laporan harus berasal dari origin Worker yang sama.
- Daftar laporan menampilkan maksimal 200 hasil terbaru untuk satu permintaan; pencarian dan filter diterapkan di sisi database.
- Detail meliputi identitas pelapor/korban, rincian kategori dan platform, rekening pengirim, daftar transaksi, total kerugian, status akses akun, jawaban refleksi, lampiran berlabel, metadata jaringan/perangkat, riwayat status, dan tanggapan petugas.

## API

- `POST /api/reports` — menerima laporan multipart.
- `GET /api/status?ticket=...` — ringkasan status publik berdasarkan tiket.
- `POST /api/admin/login` — menerima `{ "id": "..." }` dan membuat cookie sesi.
- `POST /api/admin/logout` — mencabut sesi dan menghapus cookie.
- `GET /api/admin/session` — memeriksa sesi.
- `GET /api/admin/reports` dan `GET /api/admin/reports/:id` — daftar/detail admin.
- `GET /api/admin/attachments/:id` — lampiran khusus admin.
- `PATCH /api/admin/reports/:id` — perubahan status, tanggapan, dan pengaturan penahanan penghapusan otomatis (`retention_hold`).

Saat admin mengubah status sekaligus menulis tanggapan, riwayat status mencatat perubahan status dan tanggapan ditampilkan satu kali pada bagian tanggapan petugas.

## Infrastruktur dan sumber kode

- Worker: `pusat-laporan`
- D1: `pusat-laporan-db`
- Binding D1: `DB`
- Worker Secret: `ADMIN_ACCESS_ID_HASH`
- Backend aktif bersumber dari `_worker.js`. File `worker/src/index.js` hanya meneruskan ekspor agar tidak ada dua implementasi yang berbeda.
- Worker menyajikan halaman dan aset dari repository pada commit yang dipatok melalui jsDelivr, dengan fallback GitHub Raw pada commit yang sama.
- Halaman root memakai aset pada `css/`, `js/`, `fonts/`, dan `media/`. Form/status menggunakan aset bersama tersebut dan file khusus di `user/`.

## Database

Jalankan `worker/schema.sql` pada database baru. Untuk instalasi lama, jalankan migrasi secara berurutan: `migrations/0002_report_submission_attempts.sql`, `migrations/0003_remove_legacy_admin_settings.sql`, `migrations/0004_expanded_judi_trading_report.sql`, `migrations/0005_report_consent_audit.sql`, `migrations/0006_report_retention_hold.sql`, dan `migrations/0007_report_retention_events.sql` hanya jika perubahan terkait belum diterapkan. Migrasi 0003 menghapus tabel pengaturan password lama yang sudah tidak digunakan; pada database produksi tabel tersebut telah dipastikan kosong sebelum migrasi. Migrasi 0004 menambahkan `reports.report_details_json` serta metadata `document_type` dan `transaction_index` pada lampiran. Database produksi saat ini sudah memiliki kolom-kolom `report_details_json`, `document_type`, `transaction_index`, `consent_version`, `consent_at`, dan `retention_hold`; jangan menjalankan ulang migrasi ALTER TABLE pada database yang sudah memilikinya.

Lampiran JPG, PNG, dan PDF saat ini disimpan sebagai BLOB di D1, termasuk dokumen identitas dan bukti transaksi. Metadata jenis dokumen serta indeks transaksi dicatat agar bukti dapat ditautkan ke bagian laporan yang tepat. R2 belum dikonfigurasi pada infrastruktur yang tersedia; pantau kapasitas database sebelum volume lampiran meningkat. Retensi operasional ditetapkan 24 bulan setelah laporan berstatus `Selesai` atau `Ditolak`. Worker menjalankan pembersihan otomatis setiap hari pukul 01.00 WIB. Lampiran, rincian laporan, riwayat, dan tanggapan terhapus melalui foreign-key cascade saat laporan kedaluwarsa. Administrator dapat mengaktifkan `retention_hold` untuk menahan penghapusan pada laporan yang masih terkait sengketa, pemeriksaan, atau kewajiban hukum. Setiap perubahan status penahanan wajib disertai alasan minimal 10 karakter dan dicatat pada `report_retention_events` bersama waktu serta aktor admin.

## Privasi dan batas layanan

- Data teknis yang dicatat meliputi IP koneksi dari Cloudflare, waktu, perkiraan geolokasi jaringan, User-Agent, serta metadata browser/perangkat bila tersedia.
- Lokasi IP adalah perkiraan jaringan, bukan alamat jalan/rumah. Model perangkat bergantung pada Client Hints/User-Agent.
- Nomor tiket merupakan kunci akses ringkasan status dan harus dijaga pribadi.
- Pengelola dan pihak yang bertindak sebagai Pengendali Data Pribadi ditampilkan sebagai `Pengelola IASC-J&T`. Bentuk badan hukum, alamat korespondensi, dan kanal kontak resmi untuk permintaan hak subjek data belum diberikan kepada tim teknis maupun dipublikasikan pada portal; kanal tersebut masih perlu ditetapkan oleh pengelola sebelum penerimaan laporan publik. Rekaman persetujuan menyimpan versi kebijakan dan waktu persetujuan pada kolom `consent_version` dan `consent_at`.
- Verifikasi manusia Turnstile belum diaktifkan; pembatasan dasar per IP sudah tersedia.
- Portal ini independen, bukan situs resmi OJK atau instansi pemerintah. Pengiriman laporan tidak otomatis membekukan rekening/transaksi atau menjamin pengembalian dana.

Hostname `iasc-jt.my.id` sudah aktif pada Worker `pusat-laporan`. Sertifikat Universal SSL berstatus aktif; Always Use HTTPS aktif, minimum TLS 1.2, dan mode SSL `strict`. Pengujian HTTP publik dan browser end-to-end belum berhasil diverifikasi dari sesi audit ini dan harus dituntaskan melalui browser pengguna.
