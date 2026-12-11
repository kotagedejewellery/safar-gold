# Safar Gold — Spesifikasi awal perombakan V1

Status: draf untuk dibahas; bukan persetujuan SOP, implementasi, atau migrasi. Sumber kebutuhan: [brief V1](../docs/brief-system-requirement-safar-gold-v1.md) dan arahan pengguna dalam diskusi. Aturan yang belum ditetapkan ditandai sebagai keputusan terbuka.

## Tujuan dan ruang lingkup

Hubungkan kios antrean, pelayanan CS, tampilan pelanggan, pemeriksaan, dokumen, Finance, dan review dalam satu perjalanan pelayanan. Prioritas grand opening adalah alur tiket sampai konfirmasi pembayaran dan pengujian perangkat di toko. V1 mencatat pembayaran manual, tanpa payment gateway.

Atas arahan terbaru pengguna, aplikasi Next.js lama dihapus dari workspace dan landing page akan dibuat baru pada tahap akhir setelah sistem operasional terimplementasi dan tervalidasi. Deployment yang sudah berjalan tidak berubah sampai ditangani secara terpisah. Video tutorial dan SOP untuk grand opening mengikuti rencana peluncuran dan keputusan bisnis.

## Referensi video dan arahan pengguna

Video Bumi Emas dipakai sebagai referensi pengalaman pelayanan, bukan sumber SOP atau desain yang harus disalin. Pemeriksaan 12 cuplikan visual dari video 5 menit 43 detik memperlihatkan tablet pelanggan dan CS, sambutan dan data awal (sekitar 00:57), tampilan pemeriksaan termasuk berat dan XRF (01:54), perbandingan hasil awal dan validasi (02:51), ringkasan nilai, BAST dan rekening (03:49), serta teks akad (04:46). Urutan persis, narasi audio, dan integrasi otomatis perangkat belum diverifikasi dari video.

Arahan pengguna: alur pelayanan yang telah dijabarkan sesuai; CS yang menangani pelanggan menjadi penanggung jawab sesi; detail harga/persetujuan serta antrean/hak akses menggunakan rekomendasi berikut. Inventarisasi dan migrasi data lama ditunda sampai sistem baru siap; jangan menganggap penundaan sebagai izin membuang data. Brief tetap mensyaratkan konfirmasi pembayaran manual oleh Finance; pernyataan bahwa CS menangani pelanggan tidak dengan sendirinya mengubah kewenangan Finance.

Usulan kerja V1:

- Pelayanan menampilkan tahap sambutan, pemeriksaan, persetujuan, validasi, tinjauan, dan selesai sesuai jenis layanan. Implementasi saat ini memakai empat penanda tahap (sambutan, pemeriksaan, validasi ulang, tinjau informasi) yang maju otomatis dari aktivitas CS (sesi tampil di tablet meja atau permintaan konfirmasi, barang atau pemeriksaan awal pertama, pemeriksaan validasi pertama) serta tinjau informasi setelah jumlah barang tercatat mencapai "Barang dibawa" (bila diisi), setiap barang memiliki hasil validasi ulang dan tidak ada hasil terbaru yang tertunda. Tahap tidak pernah melewati tahap yang dipilih CS; hanya tinjau informasi otomatis yang dapat mundur sendiri bila ada pekerjaan barang baru, tahap pilihan CS tidak dimundurkan otomatis tetapi tetap maju dari pencatatan berikutnya, CS dapat mengoreksi tahap melalui "Koreksi", dan riwayat tahap mencatat sumber otomatis atau manual; persetujuan pemeriksaan (izin potong/uji per barang) dicatat terpisah di tablet. Setelah tinjau informasi, penanda menampilkan tahap persetujuan selama pelanggan telah menyetujui dan menandatangani rincian transaksi versi terbaru yang masih berlaku, dan tahap selesai setelah CS menyelesaikan pelayanan; keduanya dihitung dari data persetujuan dan penyelesaian, tidak dipilih melalui "Koreksi". CS dan tablet pelanggan melihat sesi yang sama, tetapi hanya informasi sesuai perannya. Tampilkan per barang hasil awal dan validasi, status belum selesai, berat, kadar dan nilai saat sudah tersedia.
- Harga acuan dipublikasikan oleh admin berwenang; CS menggunakan harga berlaku dalam sesi. Sebelum akad, tampilkan hasil akhir dan nilai yang dihitung server untuk disetujui pelanggan; simpan versi harga, hasil, waktu, dan persetujuan. Jika nilai atau hasil berubah setelah persetujuan, minta persetujuan baru sebelum melanjutkan. Sumber harga, formula, frekuensi dan pembulatan harus dipastikan dari praktik Safar sebelum diterapkan.
- Dua jalur antrean sesuai brief: LM dan perhiasan; nomor unik per jalur dan hari, CS dapat memanggil ulang serta menandai tidak hadir atau batal dengan jejak tindakan. Aturan antrian dan format nomor merupakan usulan operasional, bukan SOP final.
- CS menangani sesi pelanggan dan input pemeriksaan/dokumen; Finance mencatat konfirmasi pembayaran; admin mengelola harga, pengguna, dan hak akses. Hak spesifik untuk rekening, identitas, pembatalan dan koreksi harus ditetapkan sebelum akses produksi.
- CS menyiapkan dan menjelaskan dokumen kepada pelanggan; waktu penerbitan, redaksi dan mekanisme WhatsApp perlu ditentukan bersama Safar. Penyelesaian pembayaran hanya dicatat setelah konfirmasi petugas yang berwenang, bukan berdasarkan penerbitan invoice saja.

## Aktor dan perangkat

| Aktor/perangkat | Kebutuhan | Batas akses awal |
| --- | --- | --- |
| Pelanggan di kios | Pilih jalur dan terima tiket kertas. | Hanya tindakan pengambilan antrean. |
| CS di tablet | Panggil antrean, CRM, data awal, pemeriksaan, transaksi, dan dokumen. | Hanya data dan tindakan sesuai hak akses yang disepakati. |
| Pelanggan di tablet | Sambutan sesuai layanan, hasil pemeriksaan, gramasi dan harga, persetujuan, tanda tangan, dan review. | Hanya sesi yang sedang dipasangkan; tidak menampilkan data pelanggan lain. |
| Finance di desktop/tablet | Lihat invoice internal dan catat konfirmasi pembayaran manual, termasuk informasi rekening untuk pembayaran kepada pelanggan. | Akses transaksi dan informasi rekening sesuai tugas. |
| Admin/manajer | Kelola harga, pengguna, operasional, dan laporan sesuai keputusan bisnis. | Hak terpisah dari CS dan Finance; rincian perlu disetujui. |
| TV antrean dan speaker | Tampilkan harga dan nomor antrean; tampilkan dan suarakan panggilan. | Hanya data publik yang diperlukan, tanpa identitas atau detail transaksi. |
| TV portrait | Tampilkan video KOL. | Konten yang ditetapkan pengelola. |

Hak akses di atas adalah usulan, bukan matriks final. Sistem saat ini memiliki peran admin dan CS; kebutuhan Finance, pelanggan/perangkat, serta pembatasan data harus ditetapkan sebelum implementasi.

## Alur yang diminta

### Jual beli logam mulia

1. Pelanggan memilih layanan di kios dan menerima tiket.
2. CS memanggil antrean; nomor muncul di TV dan dibacakan melalui speaker.
3. CS membuka pelayanan LM dan mencatat data yang diwajibkan.
4. Pelanggan meninjau dan mengonfirmasi order pada tampilan pelanggan.
5. Sistem menyediakan akad dan invoice sesuai template yang disetujui.
6. Finance mencatat konfirmasi pembayaran manual; pelanggan dapat memberi review CS.

Arah pembayaran dan kebutuhan pemeriksaan untuk setiap jenis transaksi LM mengikuti SOP yang belum dikunci.

### Buyback perhiasan

1. Pelanggan memilih layanan dan menerima tiket; CS memanggil antrean.
2. CS mencatat data awal dan barang, termasuk sumber mengenal Safar, kepemilikan emas, dan jumlah barang sesuai layanan.
3. Catat pemeriksaan awal dan persetujuan/tanda tangan sesuai SOP.
4. Catat validasi ulang; pelanggan meninjau hasil, gramasi, dan harga.
5. Sediakan BAST/akad, data rekening bila pembayaran kepada pelanggan, dan invoice.
6. Finance mencatat konfirmasi pembayaran manual; pelanggan dapat memberi review CS.

Sistem harus mendukung catatan cek magnet, foto, berat, timbangan air, dan XRF. Urutan, kewajiban setiap pemeriksaan, input manual atau integrasi alat, dan posisi validasi ulang belum disepakati.

### Tertunda dan kelanjutan

Jika suatu pemeriksaan belum tersedia, catat tahap tertunda dan lanjutkan pelayanan yang sama setelah tersedia. Jangan menetapkan pemeriksaan yang wajib sebelum akad atau pembayaran tanpa SOP. Penanganan batal, tidak hadir, pemanggilan ulang, dan perubahan CS perlu diputuskan sebelum menetapkan transisi status.

## Perilaku dan kriteria penerimaan awal

Kriteria di bawah adalah target pengujian; detail yang bergantung pada SOP dan perangkat tetap terbuka.

1. **Antrean:** pemilihan tiap jalur menghasilkan satu nomor unik sesuai aturan penomoran yang disetujui; tiket dicetak pada printer yang dipilih. Kegagalan cetak terlihat oleh petugas dan tidak diam-diam membuat nomor baru saat dicoba kembali. Uji pengambilan bersamaan, pemanggilan ulang, dan prosedur printer gagal.
2. **Panggilan:** panggilan CS memperbarui tampilan TV dan menghasilkan suara pada perangkat yang disetujui. Uji mulai ulang, koneksi terputus, penyambungan kembali, dan kegagalan audio; cara mengulang panggilan perlu disepakati.
3. **Sesi:** tablet pelanggan hanya menampilkan sesi yang dipasangkan dengan meja tersebut. Data yang telah disimpan tetap tersedia saat sesi dilanjutkan, termasuk setelah pemeriksaan ditunda. Uji dua meja bersamaan dan perpindahan sesi agar data tidak tertukar.
4. **Pemeriksaan:** hasil dicatat pada barang dan sesi yang benar; hasil tertunda tidak disajikan sebagai selesai. Uji beberapa barang dan kelanjutan sesi. Syarat melanjutkan ke akad/pembayaran menunggu SOP.
5. **Persetujuan:** pelanggan dapat meninjau informasi serta memberikan nomor HP, NIK, dan tanda tangan pada tahap yang disepakati. Simpan bukti persetujuan dan versi redaksi yang benar-benar ditampilkan; redaksi final dan konsekuensi perubahan hasil/harga setelah persetujuan harus disetujui.
6. **Dokumen:** sediakan tampilan/PDF konfirmasi harga dan gramasi, BAST, akad, invoice pelanggan, dan invoice internal sesuai template dan waktu penerbitan yang disetujui. Pengiriman invoice WhatsApp mengikuti mekanisme yang dipilih dan hasilnya tidak diklaim berhasil jika belum terverifikasi.
7. **Finance:** petugas berwenang mencatat konfirmasi manual dan identitas pencatat; status konfirmasi dapat dibedakan dari sekadar pembuatan invoice. Validasi rekening dan aturan perubahan/pembatalan menunggu keputusan Finance. V1 tidak mengasumsikan integrasi bank atau payment gateway.
8. **Review:** pelanggan dapat memberi penilaian pelayanan dan keramahan setelah pelayanan sesuai aturan yang dipilih. Tentukan format, apakah wajib, dan siapa yang dapat melihatnya.
9. **Keamanan:** uji akses tanpa sesi, setiap peran, pemisahan dua sesi pelanggan, dan perlindungan NIK, rekening, foto, dokumen, dan tanda tangan. TV tidak menerima data sensitif yang tidak diperlukan.
10. **Kinerja dan perangkat:** uji desktop, tablet, kios, TV, printer, dan speaker yang dipilih di jaringan toko. Tetapkan target kuantitatif setelah perangkat, volume, dan kondisi jaringan diketahui; catat hasil dan kegagalan aktual.

## Arsitektur yang disepakati sebagai arah awal

- SvelteKit dan Node.js + TypeScript dalam satu aplikasi modular; GraphQL, PostgreSQL dan Docker. GraphQL Yoga dan DataLoader adalah kandidat untuk API dan batching; gunakan DataLoader per request pada pola N+1 yang memerlukannya.
- Pisahkan modul antrean, pelayanan, pemeriksaan, harga/transaksi, dokumen/persetujuan, Finance, CRM/review, dan akses. Aturan bisnis dan validasi berada di server; setiap modul menyediakan operasi yang menjaga invariannya.
- GraphQL subscriptions melalui SSE merupakan kandidat untuk pembaruan antrean dan tablet; pilihan final bergantung pada uji perangkat, hosting, dan konektivitas. Simpan status yang sah di database; saat koneksi kembali, perangkat mengambil keadaan terbaru. Peristiwa realtime bukan satu-satunya sumber data.
- Foto, tanda tangan, dan dokumen disimpan secara privat dengan akses sesuai peran. Tentukan lokasi penyimpanan, retensi, backup, dan pemulihan sebelum produksi.
- Tentukan presisi, satuan, pembulatan, dan saat harga dikunci bersama bisnis. Gunakan representasi desimal yang tepat untuk gramasi dan nilai uang; jangan mengasumsikan perhitungan floating-point aman.
- PostgreSQL dikelola sendiri pada VPS milik pengguna. Tentukan penanggung jawab, operasi backup/restore, pemantauan, dan mekanisme background job sebelum deployment. Volume Docker bukan backup; simpan backup di lokasi terpisah dan uji pemulihannya.
- Untuk V1, pelayanan boleh menunggu saat internet terputus. Tampilkan gangguan koneksi dan pulihkan data yang telah tersimpan ketika koneksi kembali; siapkan prosedur operasional saat gangguan. Transaksi offline dan sinkronisasi perubahan offline tidak termasuk keputusan V1 ini.

## Sistem saat ini dan migrasi

Sistem lama menggunakan Next.js/React, Supabase/PostgreSQL, admin dan CS, order/invoice, pelanggan, stok, harga, laporan, dan fungsi transaksi database. Aplikasi lama telah dihapus dari workspace; skema referensi disimpan di `docs/legacy-reference/supabase-migration.sql`. Periksa database dan environment nyata sebelum menetapkan cakupan migrasi: keberadaan berkas migrasi bukan bukti bahwa seluruh migrasi sudah diterapkan di produksi.

1. Setelah sistem baru siap, inventarisasi skema, data, pengguna, file, kebijakan akses, integrasi, dan fitur yang harus dipertahankan; bandingkan dengan alur baru.
2. Petakan data lama ke model baru, termasuk identitas, histori order/invoice, pelanggan, stok dan pergerakan, harga, laporan, serta hak akses. Tentukan cara menangani data yang tidak lengkap atau tidak cocok.
3. Verifikasi backup dan uji restore; lakukan percobaan pada salinan terisolasi. Cocokkan jumlah, total, saldo stok, dan sampel transaksi/dokumen bersama pemilik data.
4. Rancang jendela cutover, pembekuan/perubahan data selama pemindahan, verifikasi setelah cutover, dan rollback yang mempertimbangkan transaksi baru setelah cutover. Pertahankan data sumber sampai pemilik data menyetujui hasil.
5. Jangan reset, hapus massal, atau ubah migrasi historis yang telah digunakan tanpa persetujuan eksplisit. Tidak ada migrasi atau perubahan database yang diotorisasi oleh spesifikasi ini.

## Uji kelayakan perangkat sebelum implementasi penuh

Uji dengan model aktual: kios membuat tiket unik; printer mencetak atau melaporkan kegagalan; CS memanggil; TV menampilkan nomor; speaker membunyikan panggilan; tablet pelanggan menerima sesi yang benar. Ulangi setelah putus koneksi dan restart. Catat model, OS, browser, jaringan, langkah, hasil aktual, waktu, dan keterbatasan. Jangan menyimpulkan dukungan Bluetooth atau autoplay tanpa uji. Jika perangkat belum tersedia, siapkan skenario tetapi tandai hasil sebagai belum diuji.

## Keputusan terbuka sebelum implementasi yang bergantung padanya

1. Apa prosedur gangguan internet dan toleransi waktu pemulihan untuk pelayanan V1?
2. Perangkat akan dipilih dan diintegrasikan setelah sistem siap. Tetapkan persyaratan kompatibilitas sebelum pembelian, lalu uji model dan OS kios, printer Bluetooth, tablet, TV/player, speaker, timbangan, dan XRF; tentukan koneksi dan pengelolanya.
3. PostgreSQL dikelola sendiri pada VPS; tetapkan spesifikasi dan lokasi VPS, pengelola backup/restore, lokasi backup terpisah, dan target pemulihan.
4. Nama/cakupan dua jalur, penomoran, pemanggilan ulang, tidak hadir, pembatalan, suara AI atau rekaman Mbak Gita, dan pembagian layar TV.
5. Sumber harga, frekuensi, penanggung jawab, satuan/pembulatan, waktu harga dikunci, dan penanganan perubahan setelah persetujuan.
6. Urutan magnet, foto, timbangan air, XRF, validasi ulang, pengukuran yang wajib sebelum akad/pembayaran, serta input manual atau integrasi.
7. Redaksi persetujuan dan waktu tanda tangan, template serta waktu penerbitan BAST/akad/invoice/PDF, dan mekanisme pengiriman WhatsApp.
8. Arah/metode pembayaran tiap layanan, peran Finance, status dan bukti konfirmasi, rekening, koreksi, dan pembatalan.
9. Data CRM wajib, akses NIK/rekening/foto/dokumen, format review, pihak yang melihatnya, serta retensi data.
10. Kebutuhan stok dan laporan lama dalam sistem baru, cabang, jumlah perangkat/pengguna, jam operasional, volume dan target kinerja.

## Tahapan dan kriteria handoff

1. Setujui SOP, keputusan terbuka, dan matriks akses; beri prioritas setiap kebutuhan.
2. Selesaikan uji kelayakan perangkat dan rencana kegagalan; hasil aktual dapat ditinjau.
3. Rancang model data, alur status, dokumen, antarmuka modul, dan rencana migrasi berdasarkan keputusan yang disetujui.
4. Implementasikan dan uji alur tiket hingga Finance, termasuk kasus gagal dan konkurensi; lanjutkan fitur V1 lainnya.
5. Uji perangkat dan keamanan, latihan migrasi/restore, rekonsiliasi data, dan kesiapan operasional sebelum cutover.
6. Setelah sistem operasional terimplementasi dan tervalidasi, sesuaikan landing page dan uji kembali harga serta integrasi publik.
