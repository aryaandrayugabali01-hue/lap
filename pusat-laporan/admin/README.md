# Dashboard Admin

Dashboard pengelolaan laporan pada rute `/admin`.

File aktif:
- `index.html`
- `css/admin.css`
- `js/admin.js`

Dashboard menggunakan CSS dan JavaScript bersama dari folder root untuk navigasi dan library UI. Data pribadi dan lampiran hanya diminta melalui endpoint API admin setelah sesi valid.

Autentikasi memakai ID admin tunggal melalui Worker Secret `ADMIN_ACCESS_ID_HASH`. Tidak ada password admin di halaman maupun repository. Sesi disimpan oleh server melalui cookie HttpOnly, Secure, SameSite=Strict.
