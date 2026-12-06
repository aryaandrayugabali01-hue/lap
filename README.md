# Pusat Laporan

Repository aplikasi pelaporan independen dengan portal pengguna, dashboard admin, API Cloudflare Worker, dan database Cloudflare D1.

## Struktur

- `pusat-laporan/index.html`: beranda publik.
- `pusat-laporan/user/`: formulir laporan dan halaman pelacakan tiket.
- `pusat-laporan/admin/`: dashboard pengelola.
- `pusat-laporan/_worker.js`: satu-satunya sumber kode backend Worker.
- `pusat-laporan/worker/src/index.js`: entrypoint kompatibilitas yang meneruskan ekspor ke `../_worker.js`.
- `pusat-laporan/worker/schema.sql`: skema lengkap untuk database baru.
- `pusat-laporan/migrations/`: migrasi tambahan yang idempoten.

Dokumentasi teknis dan aturan operasional berada di [pusat-laporan/README.md](pusat-laporan/README.md).

## Infrastruktur yang sudah ada

- Cloudflare Worker: `pusat-laporan`
- D1: `pusat-laporan-db`
- Repo dan branch: `aryaandrayugabali01-hue/lap`, `main`

Hostname produksi `iasc-jt.my.id` sudah ditautkan ke Worker `pusat-laporan`. Zona Cloudflare masih `pending` karena nameserver yang terdeteksi dari registrar belum berubah; nameserver tujuan adalah `marty.ns.cloudflare.com` dan `sharon.ns.cloudflare.com`. Uji HTTP publik dan browser end-to-end dilakukan setelah zona menjadi `active`.
