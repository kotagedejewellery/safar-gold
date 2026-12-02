# Deployment Safar Gold

Status: konfigurasi disiapkan untuk ditinjau; sistem belum siap production dan workflow belum diuji pada VPS. Pemeriksaan berjalan pada push ke `main` dan pull request. Job deploy hanya berjalan saat workflow dijalankan secara manual dari `main` dan setelah job check berhasil. Atur GitHub environment `production` dengan reviewer yang berwenang jika approval pada GitHub diperlukan. Jangan jalankan deploy sampai fitur, keamanan, perangkat, migrasi, backup/restore, dan cutover disetujui.

Tinjau [peta akses saat ini](access-matrix.md), putuskan akses data sensitif dan selesaikan implementasi pengalihan CS yang telah disetujui sebelum penggunaan produksi.
Jalankan dan catat hasil [uji perangkat toko](device-acceptance.md) setelah perangkat dipilih.

## Kebutuhan VPS

- Checkout repository terpisah di `/opt/apps/safar-system`, dengan akses Git read-only untuk fetch commit. Direktori lama `/opt/apps/sistem-safar-gold` tidak digunakan oleh workflow baru.
- Docker Compose dan reverse proxy Traefik dengan external network `proxy`, entrypoint `websecure`, serta certificate resolver `letsencrypt`. Pastikan hostname baru tidak berbenturan dengan router layanan yang sudah aktif; gunakan host staging untuk uji awal.
- PostgreSQL yang dikelola sendiri dan dapat dijangkau aplikasi melalui jaringan privat. Buat database dan akun terbatas secara terpisah sesuai lingkungan; jangan gunakan kredensial `compose.local.yml`.
- `.env.production` pada checkout VPS dengan `SAFAR_HOST`, `ORIGIN`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, dan `DATABASE_URL`. `ORIGIN` dan `BETTER_AUTH_URL` harus sesuai dengan URL HTTPS yang benar. Gunakan secret acak unik sekurangnya 32 karakter. Jangan commit atau mencatat nilainya di log.
- Backup database dan file di luar VPS, dengan uji restore, serta prosedur rollback sebelum cutover. Ikuti dan lengkapi [panduan backup dan restore](backup-restore.md) untuk lingkungan produksi.
- `node scripts/backup-restore-drill.mjs` dapat menguji skema, data, dan arsip video sintetis di container terisolasi; hasilnya tidak menggantikan uji backup produksi atau volume video sebenarnya.
- Foto barang disimpan di PostgreSQL dan termasuk dalam backup database. Pastikan kapasitas, retensi, perlindungan metadata foto, dan restore telah ditetapkan sebelum penggunaan produksi. Aplikasi membatasi foto JPEG/PNG hingga 1 MiB.
- Salinan nota sementara juga disimpan dalam PostgreSQL dan termasuk backup database; tentukan hak akses, retensi, perlindungan metadata, kapasitas dan uji restore sebelum produksi. Berkas JPEG/PNG/PDF dibatasi 1 MiB; pemeriksaan tanda awal tidak memindai malware.
- Video TV disimpan dalam volume `safar_video_data` dan metadata/publikasi dalam PostgreSQL. Backup dan restore keduanya secara terkoordinasi ke lingkungan terisolasi; volume bukan backup. Siapkan pemantauan ruang, retensi dan penanganan file yatim sebelum produksi. Batas unggahan MP4 saat ini 50 MiB, dan `BODY_SIZE_LIMIT=51M` berlaku untuk aplikasi secara keseluruhan; tinjau perlindungan request serta kapasitas server/reverse proxy sebelum deploy.

## GitHub

Konfigurasikan secrets pada environment `production`: `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, dan `VPS_SSH_KNOWN_HOSTS`. Pastikan fingerprint SSH diverifikasi melalui kanal tepercaya. Pemeriksaan CI membuat PostgreSQL khusus test pada runner dan menjalankan migrasi hanya pada database sementara tersebut.

## Migrasi dan deploy

Sebelum memulai deployment manual, ingatkan pemilik sistem untuk memberikan rumus pembelian dan penjualan emas serta contoh BAST, akad, invoice pelanggan, dan invoice internal yang sebelumnya ditunda. Verifikasi bahwa aturan dan dokumen tersebut sudah diimplementasikan dan disetujui sebelum penggunaan transaksi produksi; catatan ini bukan pengingat otomatis terjadwal.

1. Verifikasi lingkungan, database, hostname, backup, dan rencana cutover. Migrasi `021_queue_audio_events.sql` sampai `037_stock_corrections.sql` harus diterapkan sebelum fitur terkait digunakan. Jalankan migrasi yang telah direview secara terpisah pada target yang benar; workflow dan startup tidak menjalankan migrasi.
2. Pastikan commit berada di `main` dan job check berhasil, lalu jalankan workflow secara manual. Workflow checkout commit yang diuji, membangun container, dan menunggu health check HTTP lokal. Health check hanya membuktikan halaman dapat diakses; ia tidak membuktikan database, login, printer, atau transaksi berfungsi.
3. Uji hostname, autentikasi, transaksi yang relevan, dan integrasi secara terpisah; catat hasil. Jika health check gagal, workflow gagal dan menampilkan log, tetapi **tidak melakukan rollback otomatis**.

## Rollback

Sebelum cutover, catat commit dan image versi sebelumnya. Jika rollback diperlukan, hentikan perubahan, periksa dampak data baru, dan deploy kembali commit sebelumnya dari checkout yang sama setelah pemilik sistem menyetujui prosedurnya. Migrasi database tidak otomatis dibatalkan; gunakan forward-fix atau restore terisolasi sesuai rencana pemulihan. Jangan melakukan reset database atau menghapus volume sebagai bagian dari rollback.
