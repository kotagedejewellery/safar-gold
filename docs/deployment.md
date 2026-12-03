# Deployment Safar Gold

Status: konfigurasi disiapkan untuk ditinjau; sistem belum siap production dan workflow belum diuji pada VPS. Pemeriksaan berjalan pada push ke `main` dan pull request. Job deploy hanya berjalan saat workflow dijalankan secara manual dari `main` dan setelah job check berhasil. Atur GitHub environment `production` dengan reviewer yang berwenang jika approval pada GitHub diperlukan. Jangan jalankan deploy sampai fitur, keamanan, perangkat, migrasi, backup/restore, dan cutover disetujui.

Tinjau [peta akses saat ini](access-matrix.md), putuskan akses data sensitif dan selesaikan implementasi pengalihan CS yang telah disetujui sebelum penggunaan produksi.
Jalankan dan catat hasil [uji perangkat toko](device-acceptance.md) setelah perangkat dipilih.

## Kebutuhan VPS

- Script menggunakan checkout `/opt/apps/sistem-safar-gold` dan memverifikasi origin repository Safar. Akun deploy memerlukan izin menulis di `/opt/apps` dan akses Git read-only untuk clone/fetch. Jika sistem baru sudah berjalan di `/opt/apps/safar-system`, pindahkan checkout beserta `.env.production`-nya ke lokasi ini sebelum menjalankan workflow; pertahankan nama project Compose `safar-system` dan volume yang ada.
- Docker Compose dan reverse proxy Traefik dengan external network `proxy`, entrypoint `websecure`, serta certificate resolver `letsencrypt`. Untuk penggantian live yang dipilih pemilik, siapkan cutover agar router Safar lama dan baru tidak bersamaan melayani hostname yang sama; pertahankan pengalihan `www` dan jangan mengubah router project lain.
- Compose menyiapkan PostgreSQL 17 khusus Safar, volume `safar_postgres_data` dan jaringan `safar_internal`; database tidak mempunyai port yang dipublikasikan ke host. Volume harus dipertahankan antar-deployment. Migrasi memakai `safar_migrator`; aplikasi memakai `safar_app` tanpa hak superuser atau akses tabel riwayat migrasi.
- Pada deployment pertama, script membuat `.env.production` jika belum ada menggunakan `openssl`, izin privat dan tiga secret acak yang berbeda. File yang sudah ada tidak ditimpa; pastikan berisi `SAFAR_HOST=safargold.com`, `ORIGIN`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `SAFAR_POSTGRES_PASSWORD` dan `SAFAR_APP_PASSWORD`. Kedua password PostgreSQL wajib 32–128 karakter huruf ASCII, angka, `_` atau `-`. Jangan commit atau mencatat nilai rahasia di log. `DATABASE_URL` dibentuk oleh Compose dan menunjuk database Safar internal.
- Postgres hanya memakai `POSTGRES_PASSWORD` saat volume baru diinisialisasi; mengubah nilai di file setelah database dibuat tidak mengubah password yang tersimpan. Perubahan password memerlukan prosedur rotasi database tersendiri.
- Backup database dan file di luar VPS, dengan uji restore, serta prosedur rollback sebelum cutover. Ikuti dan lengkapi [panduan backup dan restore](backup-restore.md) untuk lingkungan produksi.
- `node scripts/backup-restore-drill.mjs` dapat menguji skema, data, dan arsip video sintetis di container terisolasi; hasilnya tidak menggantikan uji backup produksi atau volume video sebenarnya.
- Foto barang disimpan di PostgreSQL dan termasuk dalam backup database. Pastikan kapasitas, retensi, perlindungan metadata foto, dan restore telah ditetapkan sebelum penggunaan produksi. Aplikasi membatasi foto JPEG/PNG hingga 1 MiB.
- Salinan nota sementara juga disimpan dalam PostgreSQL dan termasuk backup database; tentukan hak akses, retensi, perlindungan metadata, kapasitas dan uji restore sebelum produksi. Berkas JPEG/PNG/PDF dibatasi 1 MiB; pemeriksaan tanda awal tidak memindai malware.
- Video TV disimpan dalam volume `safar_video_data` dan metadata/publikasi dalam PostgreSQL. Backup dan restore keduanya secara terkoordinasi ke lingkungan terisolasi; volume bukan backup. Siapkan pemantauan ruang, retensi dan penanganan file yatim sebelum produksi. Batas unggahan MP4 saat ini 50 MiB, dan `BODY_SIZE_LIMIT=51M` berlaku untuk aplikasi secara keseluruhan; tinjau perlindungan request serta kapasitas server/reverse proxy sebelum deploy.

## GitHub

Konfigurasikan secrets pada environment `production`: `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, dan `VPS_SSH_KNOWN_HOSTS`. Pastikan fingerprint SSH diverifikasi melalui kanal tepercaya. Pemeriksaan CI membuat PostgreSQL khusus test pada runner dan menjalankan migrasi hanya pada database sementara tersebut.

## Migrasi dan deploy

Sebelum memulai deployment manual, ingatkan pemilik sistem untuk memberikan rumus pembelian dan penjualan emas serta contoh BAST, akad, invoice pelanggan, dan invoice internal yang sebelumnya ditunda. Verifikasi bahwa aturan dan dokumen tersebut sudah diimplementasikan dan disetujui sebelum penggunaan transaksi produksi; catatan ini bukan pengingat otomatis terjadwal.

1. Verifikasi lingkungan, database, hostname, backup, dan rencana cutover. Saat Compose dijalankan, layanan `migrate` menunggu PostgreSQL sehat, memeriksa target khusus Safar dan menjalankan migrasi yang belum diterapkan sebelum aplikasi dimulai. Riwayat dan checksum disimpan di `safar_schema_migrations`; jika database sudah berisi objek tanpa riwayat, atau riwayat berubah, proses berhenti untuk pemeriksaan manual. Jangan menghapus volume atau reset database untuk melewati pemeriksaan.
2. Pastikan commit berada di `main` dan job check berhasil, lalu jalankan workflow secara manual. Jika container lama yang identitas Compose-nya cocok masih berjalan, workflow memulai Safar baru dengan router dinonaktifkan dan menunggu health check, lalu menghentikan hanya container Safar lama dan mengaktifkan router baru. Jika cutover atau pemeriksaan publik gagal, workflow mencoba menghentikan aplikasi baru dan memulai kembali container lama; hasilnya tetap harus diperiksa. Deployment berikutnya tidak memiliki rollback otomatis ke image baru sebelumnya.
3. Uji hostname, autentikasi, transaksi yang relevan, dan integrasi secara terpisah; catat hasil. Health check memeriksa database dan tabel dasar, tetapi tidak membuktikan login, printer, atau transaksi berfungsi.

## Membuat admin pertama

Setelah database dan migrasi berhasil, dari checkout VPS yang benar, jalankan perintah berikut melalui terminal privat. Script menolak jika admin sudah ada. Jangan menaruh password dalam command line, shell history, file atau chat.

```bash
read -r -s -p 'Password admin (minimal 12 karakter): ' SAFAR_ADMIN_PASSWORD
printf '\n'
printf '%s' "$SAFAR_ADMIN_PASSWORD" | docker compose --env-file .env.production -f compose.production.yml run --rm -T --no-deps app node scripts/create-first-admin.mjs 'Nama Admin' 'admin@example.com'
unset SAFAR_ADMIN_PASSWORD
```

Ganti nama dan email dengan identitas admin yang benar. Perintah memerlukan akses ke terminal VPS dan konfigurasi runtime yang sudah siap; akun belum dibuat otomatis.

## Rollback

Sebelum cutover, catat commit dan image versi sebelumnya. Jika rollback diperlukan, hentikan perubahan, periksa dampak data baru, dan deploy kembali commit sebelumnya dari checkout yang sama setelah pemilik sistem menyetujui prosedurnya. Migrasi database tidak otomatis dibatalkan; gunakan forward-fix atau restore terisolasi sesuai rencana pemulihan. Jangan melakukan reset database atau menghapus volume sebagai bagian dari rollback.
