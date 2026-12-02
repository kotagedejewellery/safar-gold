# Backup dan pemulihan PostgreSQL Safar Gold

Status: prosedur awal untuk ditinjau sebelum produksi. Latihan skema aplikasi dan data sintetis telah dilakukan pada PostgreSQL 17 lokal yang terisolasi; backup sistem Safar, penyimpanan luar VPS, jadwal, dan pemulihan produksi belum diuji.

## Sebelum digunakan

- Tetapkan penanggung jawab, frekuensi backup, masa retensi, lokasi terpisah dari VPS, enkripsi dan pengelolaan kunci, target kehilangan data (RPO), target waktu pemulihan (RTO), serta pemantauan kegagalan. Jangan menganggap volume Docker sebagai backup.
- Pastikan pengguna backup dapat membaca seluruh objek yang diperlukan dan versi `pg_dump` kompatibel dengan server. Backup memuat data sensitif dan foto barang; batasi akses serta hindari menaruhnya di repository atau log.
- `pg_dump` membuat backup konsisten satu database, tetapi tidak mencakup role dan tablespace tingkat cluster. Dokumentasikan dan lindungi konfigurasi, role, hak akses, ekstensi dan backup global secara terpisah. Logical dump saja tidak menyediakan point-in-time recovery; tentukan kebutuhan WAL archiving secara terpisah. Lihat [pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html) dan [pg_dumpall](https://www.postgresql.org/docs/17/app-pg-dumpall.html).

## Backup dan latihan restore

1. Identifikasi dan verifikasi sumber: host, port, nama database, versi PostgreSQL dan pengguna; gunakan koneksi privat/TLS sesuai lingkungan. Sediakan kredensial melalui mekanisme aman seperti `PGPASSFILE`, bukan argumen atau log. Pastikan ruang penyimpanan cukup.
2. Pada mesin tepercaya dengan direktori backup privat dan nama file baru yang unik, jalankan `pg_dump -Fc -f <file-baru.dump> -d <database-sumber>`. Atur koneksi dengan `PGHOST`, `PGPORT`, dan `PGUSER`; jangan menyalin placeholder secara langsung. Periksa exit status dan warning, lalu catat waktu, versi, ukuran dan checksum. Cadangan yang gagal atau kosong tidak boleh dianggap berhasil.
3. Salin backup ke lokasi terpisah yang terlindungi, verifikasi checksum setelah transfer, dan pantau hasilnya. Jangan mencatat isi data, kredensial atau kunci. Pengujian baca daftar `pg_restore --list <file.dump>` membantu mendeteksi masalah arsip, tetapi tidak menggantikan restore.
4. Siapkan server dan database **kosong yang terisolasi**, tidak terhubung ke aplikasi atau database operasional; verifikasi host, port dan nama target secara eksplisit. Pastikan ekstensi dan versi sesuai, serta akses restore memadai. Jangan gunakan `--clean` atau `--create` terhadap target yang belum diverifikasi.
5. Untuk latihan terisolasi, jalankan `pg_restore --exit-on-error --no-owner --no-acl -d <database-target-terisolasi> <file.dump>`. Opsi ini sengaja tidak memulihkan pemilik dan grant asli; untuk pemulihan operasional, rencanakan dan verifikasi role, kepemilikan dan hak akses sesuai lingkungan. Jangan membuka data hasil restore kepada pihak yang tidak berwenang. Rujukan: [pg_restore](https://www.postgresql.org/docs/17/app-pgrestore.html).
6. Cocokkan skema, migrasi, jumlah dan sampel yang relevan, termasuk foto; periksa autentikasi dan alur aplikasi dalam lingkungan terisolasi. Catat tanggal, sumber backup, durasi, hasil dan penyimpangan tanpa data pelanggan. Ulangi latihan berkala dan setelah perubahan penting. Restore operasional dan cutover memerlukan rencana terpisah serta rekonsiliasi data setelah waktu backup.

## Video dan database

Video disimpan terpisah dari PostgreSQL; dump database saja tidak memuat berkasnya. Untuk membuat cadangan yang konsisten, rencanakan jeda unggah dan publikasi video serta pastikan operasi yang sedang berlangsung selesai sebelum mengambil dump database dan arsip direktori video. Simpan dan lindungi keduanya sebagai satu set backup, termasuk checksum masing-masing. Lakukan pemulihan ke database dan direktori kosong yang terisolasi, lalu cocokkan ID video yang dipublikasikan dengan nama berkas `<id>.mp4`, ukuran dan SHA-256 pada metadata jika tersedia. Laporkan berkas yang hilang atau berbeda dan jangan anggap set tersebut siap dipakai. Data dan volume produksi memerlukan prosedur serta akses yang ditetapkan tersendiri.

## Bukti latihan lokal

Pada 1 Desember 2026, `pg_dump -Fc` dan `pg_restore --exit-on-error --no-owner --no-acl` berhasil pada container PostgreSQL 17 sementara, dengan database sumber dan target terpisah. Satu baris data contoh dengan angka desimal dan byte foto contoh dipulihkan dan dibandingkan; container menggunakan penyimpanan sementara dan dihentikan setelah latihan. Database aplikasi tidak digunakan. Latihan ini belum menguji skema lengkap, hak akses, backup di luar VPS, pemulihan aplikasi, atau waktu pemulihan produksi.

Pada 2 Desember 2026, `node scripts/backup-restore-drill.mjs` berhasil pada container PostgreSQL 17 baru tanpa jaringan dan dengan penyimpanan sementara. Latihan menerapkan 34 migrasi, membuat data sintetis, lalu memulihkan dump ke database kosong terpisah. Daftar tabel, kolom, indeks, constraint, berat desimal, byte foto, byte PDF, dan metadata publikasi video cocok. Arsip direktori video sintetis dipulihkan terpisah; ukuran dan SHA-256 sesuai metadata, sementara berkas hilang dan berubah terdeteksi. Contoh video berupa byte uji, bukan video yang dapat diputar. Database aplikasi, data pelanggan, dan volume persisten tidak digunakan. Volume video Docker yang sesungguhnya, hak akses/role asli, backup luar VPS, pemulihan aplikasi, serta waktu pemulihan produksi belum diuji. Latihan dapat diulangi dari root dengan image `postgres:17-alpine` yang sudah tersedia dan akses Docker; container yang dibuat latihan dihentikan secara otomatis.

Pada latihan berikutnya tanggal 2 Desember 2026, skrip yang diperluas berhasil menerapkan 37 migrasi dan membandingkan kembali hasil restore. Selain pemeriksaan sebelumnya, saldo stok desimal sintetis, tiga mutasi, serta hubungan koreksi stok cocok dengan sumber. Latihan tetap menggunakan container dan database sementara yang terisolasi; batasan produksi di atas masih berlaku.
