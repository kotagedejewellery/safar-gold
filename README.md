# Safar Gold — Sistem Operasional Toko

Safar Gold adalah sistem operasional untuk toko emas Safar. Sistem ini menjadi satu alur pelayanan yang tercatat, mulai dari pelanggan mengambil nomor antrean, CS memeriksa barang, pelanggan menyetujui transaksi, Finance mengonfirmasi pembayaran, sampai pelanggan memberi penilaian.

Sistem melayani dua jenis layanan: jual beli logam mulia (LM) dan jual beli atau buyback perhiasan.

## Tujuan

- **Pelayanan yang transparan.** Pelanggan melihat sendiri hasil pemeriksaan, berat dan harga di tablet sebelum menyetujui transaksi.
- **Satu alur yang tercatat.** Antrean, pemeriksaan, persetujuan, dokumen, pembayaran dan stok saling terhubung, sehingga setiap transaksi dapat ditelusuri kembali.
- **Pembagian tugas yang jelas.** CS melayani pelanggan, Finance mengonfirmasi pembayaran, admin mengelola toko. Setiap peran hanya melihat dan mengubah yang menjadi tugasnya.
- **Data pelanggan terlindungi.** Identitas dan rekening pelanggan hanya dapat dibuka oleh petugas yang memerlukannya.

## Siapa yang memakai

| Pengguna | Perangkat | Kegunaan |
| --- | --- | --- |
| Pelanggan | Kios antrean dan tablet di meja layanan | Mengambil nomor, melihat hasil pemeriksaan dan harga, menyetujui dan menandatangani, memberi penilaian |
| Customer Service (CS) | Komputer atau tablet di meja layanan | Memanggil antrean, mencatat data dan pemeriksaan, menyusun transaksi, menyelesaikan pelayanan |
| Finance | Komputer | Mengonfirmasi pembayaran dan menutup kas harian |
| Admin | Komputer | Mengelola harga, stok, pengguna, perangkat, tampilan TV dan laporan |
| Pengunjung | TV toko | Melihat nomor yang dipanggil, harga emas hari ini dan video |

## Modul inti

### 1. Antrean dan panggilan
- Pelanggan memilih layanan di kios layar sentuh, lalu menerima tiket antrean.
- CS memanggil nomor berikutnya. Nomor yang dipanggil muncul di TV dan diumumkan melalui pengeras suara.
- Admin memantau antrean dan pelayanan yang sedang berjalan dari dasbor. Admin juga dapat mengalihkan sesi ke CS lain bila diperlukan.

### 2. Pelayanan di meja CS
- CS membuka sesi untuk setiap pelanggan, mencatat data awal dan identitas, lalu memasangkan tablet pelanggan di mejanya.
- Barang yang dibeli atau dijual pelanggan dicatat satu per satu. Untuk pembelian, stok yang tersedia langsung terlihat.
- Riwayat pelayanan menyimpan semua sesi yang pernah ditangani.

### 3. Pemeriksaan barang
- Hasil cek magnet, foto barang, berat, timbangan air dan kadar emas dicatat untuk setiap barang.
- Pemeriksaan yang belum dapat dilakukan bisa ditandai tertunda, lalu dilanjutkan pada transaksi yang sama.
- Hasil yang boleh dilihat pelanggan ditampilkan di tablet pelanggan.

### 4. Tablet pelanggan, persetujuan dan dokumen
- Tablet menyapa pelanggan sesuai layanannya, lalu menampilkan hasil pemeriksaan, berat dan harga.
- Pelanggan menyetujui akad dan pernyataan, lalu menandatanganinya langsung di tablet.
- Sistem membuat dokumen PDF: akad, berita acara serah terima, laporan pemeriksaan dan invoice. Dokumen dapat dikirim ke pelanggan melalui tautan WhatsApp.

### 5. Harga acuan
- Admin menetapkan harga emas hari ini, termasuk harga yang dihitung dengan rumus dari harga pasar.
- Harga yang diterbitkan dipakai sebagai acuan transaksi dan ditampilkan di TV toko.
- Setiap perubahan harga tersimpan di riwayat.

### 6. Keuangan
- CS mengajukan pembayaran setelah pelanggan setuju. Finance lalu mengonfirmasinya secara manual, tunai atau transfer. Sistem ini tidak memakai payment gateway.
- Untuk pembayaran kepada pelanggan, Finance melihat rekening tujuan yang disetujui pelanggan.
- Finance menutup kas setiap hari. Rekap kas yang sudah ditutup tidak dapat diubah.
- Dasbor Finance menampilkan:
  - pembayaran yang menunggu konfirmasi;
  - pembayaran yang sudah dibayar tetapi pelayanannya belum diselesaikan;
  - tanggal yang kasnya belum ditutup.

### 7. Stok
- Admin mencatat barang, satuannya dan saldonya.
- Ada pencatatan barang masuk, penyesuaian dan koreksi.
- Serah terima barang ke pengolahan dicatat, lalu hasilnya dimasukkan kembali ke stok.
- Penjualan kepada pelanggan otomatis mengurangi stok saat pelayanan diselesaikan. Barang yang sedang dalam transaksi ditahan, sehingga tidak dijanjikan kepada dua pelanggan.

### 8. Layar TV toko
- TV utama menampilkan nomor yang dipanggil dan harga emas hari ini.
- TV portrait memutar video promosi yang diatur admin dari menu Konten TV.

### 9. Laporan, riwayat dan penilaian
- Ringkasan harian menampilkan omzet penjualan, buyback, gramasi, selisih tunai, kinerja per CS dan tren 30 hari.
- Riwayat mencakup pelayanan, transaksi, tutup kas, stok, harga acuan dan pengalihan sesi.
- Riwayat pelayanan, transaksi, tutup kas dan stok dapat diunduh sebagai berkas spreadsheet.
- Setelah pelayanan selesai, pelanggan memberi nilai 1–5 untuk CS di tablet. Hasilnya hanya dapat dilihat admin.

### 10. Pengaturan
- Admin mengelola:
  - akun CS, Finance, kios dan tablet;
  - meja layanan dan pasangan tabletnya;
  - naskah persetujuan;
  - rekening Safar.
- Setiap pengguna dapat mengganti kata sandinya sendiri.

### Halaman publik
- Toko memiliki halaman depan publik yang berisi informasi dan kontak Safar Gold.
- Pendaftaran akun dari luar tidak tersedia. Semua akun dibuat oleh admin.

## Status

Sistem masih dalam tahap pengembangan dan uji coba sebelum dipakai penuh di toko. Persiapan pembukaan dicatat di [daftar periksa grand opening](docs/daftar-periksa-grand-opening.md).

## Dokumen terkait

- [Panduan penggunaan](docs/panduan-penggunaan.md): alur kerja harian dari persiapan toko sampai tutup kas, ringkas untuk petugas.
- [Brief kebutuhan sistem](docs/brief-system-requirement-safar-gold-v1.md): kebutuhan dan alur layanan yang disepakati.
- [Hak akses per peran](docs/access-matrix.md): siapa yang dapat melihat dan melakukan apa.
- [Kebijakan data pelanggan](docs/kebijakan-data-pelanggan.md): perlakuan terhadap data pribadi pelanggan.
- [Status pengembangan](SAFAR-STATUS.md): catatan dan petunjuk untuk tim pengembang.
