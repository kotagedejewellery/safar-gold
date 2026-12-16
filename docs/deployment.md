# Deployment Safar Gold

Pemeriksaan berjalan pada push ke `main` dan pull request. Push ke `main` memulai deployment setelah job check berhasil; workflow juga dapat dijalankan secara manual dari `main`. Jika GitHub environment `production` memiliki aturan reviewer, deployment tetap menunggu persetujuan tersebut. Sistem belum siap untuk transaksi produksi sampai fitur dan aturan Safar disetujui.

Tinjau [peta akses saat ini](access-matrix.md) dan putuskan akses data sensitif sebelum penggunaan produksi.
Jalankan dan catat hasil [uji perangkat toko](device-acceptance.md) setelah perangkat dipilih.

## Kebutuhan VPS

- Script menggunakan checkout `/opt/apps/sistem-safar-gold` dan memverifikasi origin repository Safar. Akun deploy memerlukan izin menulis di `/opt/apps` dan akses Git read-only untuk clone/fetch. Jika sistem baru sudah berjalan di `/opt/apps/safar-system`, pindahkan checkout beserta `.env.production`-nya ke lokasi ini sebelum menjalankan workflow; pertahankan nama project Compose `safar-system` dan volume yang ada.
- Docker Compose dan reverse proxy Traefik dengan external network `proxy`, entrypoint `websecure`, serta certificate resolver `letsencrypt`. Untuk penggantian live yang dipilih pemilik, siapkan cutover agar router Safar lama dan baru tidak bersamaan melayani hostname yang sama; pertahankan pengalihan `www` dan jangan mengubah router project lain.
- Compose menyiapkan PostgreSQL 17 khusus Safar, volume `safar_postgres_data` dan jaringan `safar_internal`; database tidak mempunyai port yang dipublikasikan ke host. Volume harus dipertahankan antar-deployment. Migrasi memakai `safar_migrator`; aplikasi memakai `safar_app` tanpa hak superuser atau akses tabel riwayat migrasi.
- Pada deployment pertama, script membuat `.env.production` jika belum ada menggunakan `openssl`, izin privat dan tiga secret acak yang berbeda. File yang sudah ada tidak ditimpa; pastikan berisi `SAFAR_HOST=safargold.com`, `ORIGIN`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `SAFAR_POSTGRES_PASSWORD` dan `SAFAR_APP_PASSWORD`. Kedua password PostgreSQL wajib 32–128 karakter huruf ASCII, angka, `_` atau `-`. Jangan commit atau mencatat nilai rahasia di log. `DATABASE_URL` dibentuk oleh Compose dan menunjuk database Safar internal.
- Postgres hanya memakai `POSTGRES_PASSWORD` saat volume baru diinisialisasi; mengubah nilai di file setelah database dibuat tidak mengubah password yang tersimpan. Perubahan password memerlukan prosedur rotasi database tersendiri.
- Backup database dan file di luar VPS, dengan uji restore, serta prosedur rollback sebelum cutover. Ikuti dan lengkapi [panduan backup dan restore](backup-restore.md) untuk lingkungan produksi.
- `node scripts/backup-restore-drill.mjs` menguji backup dan restore di container terisolasi dengan data sintetis: seluruh migrasi dan skema, berat dan stok, foto, nota, arsip video, serta setiap baris data transaksi dan bukti (pembayaran beserta riwayatnya, persetujuan dan akad beserta tanda tangan, riwayat izin WhatsApp, foto bukti pemeriksaan, pemakaian alat). Hasilnya tidak menggantikan uji backup produksi atau volume video sebenarnya.
- Foto barang disimpan di PostgreSQL dan termasuk dalam backup database. Pastikan kapasitas, retensi, perlindungan metadata foto, dan restore telah ditetapkan sebelum penggunaan produksi. Aplikasi membatasi foto JPEG/PNG hingga 1 MiB.
- Salinan nota sementara juga disimpan dalam PostgreSQL dan termasuk backup database; tentukan hak akses, retensi, perlindungan metadata, kapasitas dan uji restore sebelum produksi. Berkas JPEG/PNG/PDF dibatasi 1 MiB; pemeriksaan tanda awal tidak memindai malware.
- Video TV disimpan dalam volume `safar_video_data` dan metadata/publikasi dalam PostgreSQL. Backup dan restore keduanya secara terkoordinasi ke lingkungan terisolasi; volume bukan backup. Siapkan pemantauan ruang, retensi dan penanganan file yatim sebelum produksi. Batas unggahan MP4 saat ini 50 MiB, dan `BODY_SIZE_LIMIT=51M` berlaku untuk aplikasi secara keseluruhan; tinjau perlindungan request serta kapasitas server/reverse proxy sebelum deploy.
- Data pasar di halaman Harga admin memerlukan `METALPRICE_API_KEY` (emas dunia) dan `FIRECRAWL_API_KEY` (harga Antam dari logammulia.com) di `.env.production`; tanpa kunci, sumber itu tidak diambil dan panel menyatakannya. Penjadwal di dalam aplikasi mengambil emas dunia setiap jam 09.00–17.00 WIB dan Antam pukul 08.30, 12.00 dan 15.00 WIB, Senin–Sabtu (sekitar 234 dan 78 permintaan per bulan); pastikan kuota paket MetalpriceAPI dan kredit Firecrawl mencukupi. Jadwal yang gagal dicoba ulang sekali, paling cepat 15 menit kemudian. Pengambilan manual dibatasi sekali per lima menit per sumber. Jadwal hanya berjalan di build produksi; `MARKET_PRICES_SCHEDULE=off` mematikannya pada server tertentu dan `=on` menyalakannya di dev server. Bila MetalpriceAPI tidak mengirim kurs IDR, kurs diambil dari Frankfurter (kurs acuan ECB, harian). Setiap pengambilan terjadwal tercatat di log aplikasi: `[market] schedule ok { source }` bila berhasil, atau `[market] schedule { source, errorType }` bila gagal (`source_blocked` berarti Firecrawl berjalan tetapi logammulia.com menolak aksesnya, `parse_failed` berarti tampilan halaman berubah); harga dan kunci tidak pernah ditulis ke log. Setelah kunci diisi, membuat ulang container `app` pada Senin–Sabtu 09.00–17.59 WIB langsung menjalankan jadwal hari itu dalam sekitar 15 detik, sehingga dapat dipakai sebagai uji pertama (`logs app | grep '\[market\]'`).

## GitHub

Konfigurasikan secrets pada environment `production`: `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, dan `VPS_SSH_KNOWN_HOSTS`. Pastikan fingerprint SSH diverifikasi melalui kanal tepercaya. Pemeriksaan CI membuat PostgreSQL khusus test pada runner dan menjalankan migrasi hanya pada database sementara tersebut.

## Migrasi dan deploy

Sebelum penggunaan transaksi produksi, ingatkan pemilik sistem untuk memberikan rumus pembelian dan penjualan emas serta contoh BAST, akad, invoice pelanggan, dan invoice internal yang sebelumnya ditunda. Verifikasi bahwa aturan dan dokumen tersebut sudah diimplementasikan dan disetujui; catatan ini bukan pengingat otomatis terjadwal.

1. Verifikasi lingkungan, database, hostname, backup, dan rencana cutover. Saat Compose dijalankan, layanan `migrate` menunggu PostgreSQL sehat, memeriksa target khusus Safar dan menjalankan migrasi yang belum diterapkan sebelum aplikasi dimulai. Riwayat dan checksum disimpan di `safar_schema_migrations`; jika database sudah berisi objek tanpa riwayat, atau riwayat berubah, proses berhenti untuk pemeriksaan manual. Jangan menghapus volume atau reset database untuk melewati pemeriksaan.
2. Push commit ke `main`; workflow menjalankan deploy setelah job check berhasil. Alternatifnya, jalankan workflow secara manual dari `main`. Jika container lama yang identitas Compose-nya cocok masih berjalan, workflow memulai Safar baru dengan router dinonaktifkan dan menunggu health check, lalu menghentikan hanya container Safar lama dan mengaktifkan router baru. Jika cutover atau pemeriksaan publik gagal, workflow mencoba menghentikan aplikasi baru dan memulai kembali container lama; hasilnya tetap harus diperiksa. Deployment berikutnya tidak memiliki rollback otomatis ke image baru sebelumnya.
3. Sejak migrasi 053, CS hanya dapat mengajukan rincian ke Finance setelah pelanggan menyetujui dan menandatanganinya di tablet, dan permintaan itu memerlukan naskah akad jual beli (serta pernyataan asal barang untuk pelanggan yang menjual) yang sudah ditetapkan admin di halaman Naskah persetujuan. Sebelum deploy, pastikan redaksi resmi dari Safar sudah siap ditetapkan segera setelah aplikasi berjalan; tanpa naskah itu pengajuan ke Finance tertahan.
4. Uji hostname, autentikasi, transaksi yang relevan, dan integrasi secara terpisah; catat hasil. Health check memeriksa database dan tabel dasar, tetapi tidak membuktikan login, printer, atau transaksi berfungsi.

## Membuat admin pertama

Setelah database dan migrasi berhasil, dari checkout VPS yang benar, jalankan perintah berikut melalui terminal privat. Script menolak jika admin sudah ada. Jangan menaruh password dalam command line, shell history, file atau chat.

```bash
read -r -s -p 'Password admin (minimal 12 karakter): ' SAFAR_ADMIN_PASSWORD
printf '\n'
printf '%s' "$SAFAR_ADMIN_PASSWORD" | docker compose --env-file .env.production -f compose.production.yml run --rm -T --no-deps app node scripts/create-first-admin.mjs 'Nama Admin' 'admin@example.com'
unset SAFAR_ADMIN_PASSWORD
```

Ganti nama dan email dengan identitas admin yang benar. Perintah memerlukan akses ke terminal VPS dan konfigurasi runtime yang sudah siap; akun belum dibuat otomatis.

## Data awal (seed)

`scripts/seed-production-master.mjs` mengisi data master agar alur dapat diuji end to end tanpa mengetik semuanya di aplikasi: satu terbitan harga acuan manual, barang stok manual beserta saldo awal (mutasi masuk beralasan "Saldo awal"), tiga naskah persetujuan (pemeriksaan, akad jual beli, pernyataan asal barang; draf dan terbitannya), meja pelayanan, dan alat uji tanpa kamera. Pengguna, antrean dan pelanggan tidak ikut di-seed; akun tablet tetap dipasang di meja lewat Meja & tablet.

1. Isi `scripts/seed-data/production-master.json` dengan data resmi Safar: nilai di dalamnya hanya contoh, termasuk harga dan kalimat naskah. Harga acuan yang terbit langsung tampil di landing page publik, dan naskah yang ditetapkan langsung dipakai di tablet pelanggan. Setelah semua nilai diperiksa, ubah `"reviewed"` menjadi `true`, lalu deploy agar file ikut di image.
2. Jalankan tanpa `--apply` untuk melihat rencananya (tidak ada yang disimpan), lalu dengan `--apply`. Email adalah akun admin aktif yang tercatat sebagai penerbit dan pembuat data:

```bash
docker compose --env-file .env.production -f compose.production.yml run --rm -T --no-deps app node scripts/seed-production-master.mjs 'admin@example.com'
docker compose --env-file .env.production -f compose.production.yml run --rm -T --no-deps app node scripts/seed-production-master.mjs 'admin@example.com' --apply
```

Seed hanya menambah: harga dan naskah hanya bila belum ada terbitan, barang stok, meja dan alat uji hanya bila namanya belum ada; data yang ada tidak pernah diubah atau dihapus, dan menjalankannya lagi tidak mengubah apa pun. Semua ditulis dalam satu transaksi. Script menolak target selain database Safar produksi, menolak `--apply` sebelum `"reviewed": true`, dan menolak email yang bukan admin aktif. Saldo awal tercatat permanen di riwayat stok; bila salah, koreksi lewat halaman Stok.

## Setelah deploy pertama

Urutan menyiapkan toko setelah admin pertama dapat masuk. Semua langkah dilakukan admin dari aplikasi kecuali yang disebut lain; daftar hal yang masih ditunggu dari Safar ada di [daftar periksa grand opening](daftar-periksa-grand-opening.md).

1. **Akun.** Di Administrasi → Pengguna, buat akun CS dan Finance untuk setiap petugas, satu akun Kios untuk tablet kios, dan satu akun Tablet pelanggan untuk setiap meja.
2. **Naskah persetujuan.** Di Pengelolaan → Naskah persetujuan, tetapkan tiga naskah resmi dari Safar: persetujuan pemeriksaan barang, akad jual beli, dan pernyataan asal barang. Tanpa akad (dan pernyataan asal barang untuk pelanggan yang menjual), pengajuan rincian ke Finance tertahan.
3. **Meja dan tablet.** Di Administrasi → Meja & tablet, daftarkan setiap meja pelayanan dan pasang akun Tablet pelanggan di mejanya. Tablet masuk sekali dengan akunnya, lalu menunggu di meja tersebut. Setiap CS memilih mejanya di dashboard.
4. **Alat uji dan kamera.** Di Meja & tablet → Alat uji, daftarkan timbangan, timbangan air dan XRF. Alamat server dan nama kamera diisi hanya untuk alat yang berkamera, setelah mini PC kamera dipasang menurut [`deploy/kamera/README.md`](../deploy/kamera/README.md) dan DNS `kamera.safargold.com` disiapkan. Uji tayangan lebih dulu di `/uji-kamera` sesuai [panduan uji coba kamera](uji-coba-kamera-alat.md).
5. **Harga.** Isi `METALPRICE_API_KEY` dan `FIRECRAWL_API_KEY` di `.env.production` di VPS (lihat Kebutuhan VPS di atas), lalu buat ulang container `app`. Harga acuan Safar tetap diterbitkan manual oleh admin di Pengelolaan → Harga acuan.
6. **TV dan video.** Buka `/tv` di browser TV antrean dan aktifkan suara. Unggah dan terbitkan video di Media → Video TV; TV portrait membuka `/tv/video`.
7. **Kios.** Di tablet kios, masuk di `/login` dengan akun Kios; kios terbuka di `/kios`.
8. **Uji perangkat.** Jalankan dan catat [uji perangkat toko](device-acceptance.md) dengan data contoh sebelum melayani pelanggan.

## Rollback

Sebelum cutover, catat commit dan image versi sebelumnya. Jika rollback diperlukan, hentikan perubahan, periksa dampak data baru, dan deploy kembali commit sebelumnya dari checkout yang sama setelah pemilik sistem menyetujui prosedurnya. Migrasi database tidak otomatis dibatalkan; gunakan forward-fix atau restore terisolasi sesuai rencana pemulihan. Jangan melakukan reset database atau menghapus volume sebagai bagian dari rollback.
