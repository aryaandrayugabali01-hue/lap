# Pusat Laporan

Aplikasi independen untuk menerima laporan, menanggapi laporan melalui petugas, dan memungkinkan pelapor memantau status dengan nomor tiket.

## Portal User

- Beranda: tombol **Buat Laporan** dan **Cek Status Laporan**.
- Formulir: identitas pelapor, pilihan kategori, judul, kronologi, tanggal/lokasi, dan unggah hingga 5 gambar.
- Lampiran: JPG, PNG, WEBP, maksimum 1 MB per gambar.
- Setelah laporan berhasil disimpan, sistem menerbitkan tiket unik dengan format `RPT-YYYY-[32 karakter acak]`.
- Cek status hanya meminta nomor tiket. Halaman publik menampilkan status, riwayat status, dan tanggapan petugas.

## Dashboard Admin

- Login menggunakan secret yang disimpan di Cloudflare Worker.
- Daftar dan filter laporan masuk.
- Detail identitas pelapor, kronologi, lampiran, IP yang diterima server, perkiraan lokasi IP, ISP/ASN, dan informasi perangkat yang tersedia.
- Admin dapat mengubah status dan mengirim tanggapan.
- Setiap tanggapan dan perubahan status tercatat dalam riwayat.
- Informasi IP, kontak pelapor, perangkat, dan bukti hanya tersedia di endpoint admin yang membutuhkan sesi.

## Cloudflare production

- Worker: `pusat-laporan`
- D1: `pusat-laporan-db`
- D1 UUID: `762f457c-5696-40fe-9df2-9888fba921b2`
- Public URL: `https://pusat-laporan.premiumdigital-id.workers.dev`
- Portal: `/`
- Formulir: `/form`
- Cek status: `/status`
- Admin: `/admin`
- Health: `/api/health`

Worker menyajikan beranda dari `pusat-laporan/index.html` dan aset root `css/`, `js/`, `fonts/`, serta `media/` dari commit Git yang dipatok melalui jsDelivr, dengan fallback ke GitHub Raw pada commit yang sama. Beranda HTML divalidasi ulang setiap kunjungan; aset statis memakai cache versi immutable. Rute `/form`, `/status`, dan `/admin` tetap dilayani dari folder masing-masing.

## Pengaturan wajib untuk login admin

Tambahkan Worker Secret pada Cloudflare:

1. Buka Workers & Pages → `pusat-laporan` → Settings → Variables and Secrets.
2. Tambah Secret bernama `ADMIN_PASSWORD_HASH`.
3. Masukkan nilai SHA-256 dari kata sandi admin awal, lalu simpan dan deploy.

Tanpa secret tersebut, endpoint login admin mengembalikan 503. Kata sandi awal dan nilai hash diberikan secara privat kepada pengelola, tidak disimpan dalam GitHub.

## Metadata perangkat dan privasi

Server mencatat IP koneksi yang diterima Cloudflare, waktu laporan, perkiraan negara/region/kota, provider/ASN, User-Agent, browser, sistem operasi, dan model perangkat jika browser menyediakannya. Lokasi IP bukan alamat jalan/rumah. Model ponsel dapat tidak tersedia pada browser tertentu; sistem menampilkan tidak teridentifikasi bila tidak ada bukti.

Formulir memberi tahu pelapor tentang pencatatan metadata ini. Public ticket lookup tidak mengembalikan IP, kontak, User-Agent, atau lampiran. Nomor tiket merupakan kunci akses ringkasan status dan harus dijaga secara pribadi.

## Struktur portal root

Beranda publik memakai struktur aset dari repository secara langsung:

```text
pusat-laporan/
├── index.html
├── css/
│   ├── style_0.css
│   ├── style_1.css
│   ├── style_2.css
│   ├── style_3.css
│   ├── style_4.css
│   ├── style_5.css
│   └── style_6.css
├── js/
│   ├── script_0.js
│   ├── script_1.js
│   ├── script_2.js
│   ├── script_3.js
│   └── script_4.js
├── fonts/
│   ├── font_0.woff2
│   ├── font_1.woff2
│   ├── font_2.eot
│   ├── font_3.woff2
│   ├── font_4.woff
│   └── font_5.ttf
├── media/
│   ├── image_0.ico
│   ├── image_1.png
│   ├── image_2.png
│   ├── image_3.png
│   ├── image_4.png
│   └── image_5.jpg
├── user/
│   ├── form.html
│   ├── status.html
│   ├── js/
│   │   ├── form.js
│   │   └── status.js
│   └── css/
│       └── app.css
├── admin/
│   ├── index.html
│   ├── css/
│   ├── js/
│   ├── fonts/
│   └── media/
└── worker/
    ├── README.md
    ├── schema.sql
    └── src/index.js
```

## Batasan operasional saat ini

- R2 belum diaktifkan pada akun Cloudflare; lampiran saat ini disimpan sebagai BLOB di D1. Pantau kapasitas database dan pindahkan lampiran ke R2 setelah layanan R2 diaktifkan.
- Penetapan merek/model ponsel bergantung pada Client Hints dan User-Agent; hasil dapat tidak lengkap.
- Geolokasi IP hanya perkiraan jaringan.
- Layanan ini independen, bukan situs resmi OJK atau instansi pemerintah. Pengiriman laporan tidak otomatis memblokir rekening/transaksi atau menjamin pemulihan dana.
