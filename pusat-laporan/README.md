# Pusat Laporan

Proyek aplikasi penerimaan dan pemantauan laporan. Struktur dipisahkan menjadi dua area:

- `user/`: portal pelapor.
- `admin/`: dashboard petugas/admin.

## Alur aplikasi

### Portal User
1. Halaman utama menyediakan menu **Buat Laporan** dan **Cek Status Laporan**.
2. Formulir laporan mendukung isian teks, pilihan ganda, tanggal/lokasi kejadian, dan unggah beberapa gambar.
3. Setelah laporan berhasil disimpan, sistem menerbitkan nomor tiket unik.
4. Cek status hanya meminta nomor tiket dan menampilkan status, tanggapan admin, serta riwayat penanganan.

### Dashboard Admin
1. Admin melihat daftar laporan masuk dan membuka detailnya.
2. Admin memeriksa isi laporan serta seluruh lampiran.
3. Admin dapat memberi tanggapan dan memperbarui status.
4. Detail teknis yang direncanakan pada panel admin: IP koneksi yang diterima server, perkiraan lokasi berdasarkan IP, dan informasi merek/model perangkat jika dapat dikenali oleh browser.
5. Setiap perubahan status dan tanggapan tercatat dalam riwayat.

## Struktur folder

```text
pusat-laporan/
├── README.md
├── user/
│   ├── index.html
│   ├── README.md
│   ├── css/
│   │   ├── style_0.css ... style_6.css
│   ├── js/
│   │   ├── script_0.js ... script_4.js
│   ├── fonts/
│   │   └── font_0.woff2 ... font_5.ttf
│   └── media/
│       └── image_0.ico ... image_5.jpg
└── admin/
    ├── README.md
    ├── index.html
    ├── css/
    │   ├── admin.css
    │   └── README.md
    ├── js/
    │   ├── admin.js
    │   └── README.md
    ├── fonts/
    │   └── README.md
    └── media/
        └── README.md
```

## Lokasi unggah file

- File portal pengguna: `pusat-laporan/user/`
- File CSS pengguna: `pusat-laporan/user/css/`
- File JavaScript pengguna: `pusat-laporan/user/js/`
- Font pengguna: `pusat-laporan/user/fonts/`
- Media pengguna: `pusat-laporan/user/media/`
- File dashboard admin: `pusat-laporan/admin/` beserta subfolder asetnya.

File placeholder akan diganti dengan file sumber yang diunggah. Pertahankan nama file dan referensi aset asli ketika menempatkan paket sumber.

## Status

- Struktur direktori sudah disiapkan di branch `main`.
- File sumber asli masih menunggu unggahan.
- Integrasi Cloudflare sudah terhubung pada akun, tetapi Worker/deployment untuk proyek ini belum dibuat atau dipublikasikan.
- Backend, autentikasi admin, database laporan, penyimpanan lampiran, dan API cek tiket akan ditentukan setelah memeriksa file sumber serta kebutuhan implementasi.
