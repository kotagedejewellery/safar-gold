# Panduan penggunaan Sistem Safar Gold

Panduan singkat untuk petugas toko: siapa melakukan apa, dan urutan kerjanya dari pelanggan datang sampai kas ditutup.

## 1. Peran dan menu

| Peran | Perangkat | Menu utama |
| --- | --- | --- |
| **Admin** | Komputer | Dashboard, Pelayanan, Barang & harga, Laporan, Riwayat, Layar TV, Pengaturan |
| **CS** | Komputer/tablet meja | Dashboard (Meja saya), Antrean, Pelanggan, Riwayat pelayanan |
| **Finance** | Komputer | Dashboard, Pembayaran, Tutup kas, Laporan keuangan, Audit penjualan, Riwayat transaksi dan tutup kas |
| **Pelanggan** | Kios dan tablet meja | Ambil nomor, lihat hasil cek dan harga, setuju, tanda tangan, beri nilai |

Setiap petugas masuk dengan akunnya sendiri. Nama, email dan kata sandi diganti di menu akun (pojok kanan atas) → **Akun saya**. Mengganti email memerlukan kata sandi saat ini; setelah itu masuk dengan email baru.

## 2. Alur besar

```
Kios → Panggil nomor → Sesi di meja CS → Pemeriksaan → Persetujuan & akad di tablet
     → Ajukan ke Finance → Finance konfirmasi → CS selesaikan → Pelanggan memberi nilai
     → (akhir hari) Finance tutup kas → Admin cek Ringkasan harian
```

Tahap sesi yang tampil di layar CS dan tablet: **Sambutan → Cek emas → Validasi emas → Tinjau & akad → Tanda tangan → Selesai**. Pelayanan beli logam mulia tidak melalui pemeriksaan dan potong.

## 3. Persiapan sebelum toko buka (Admin)

1. **Barang & harga → Harga acuan**: terbitkan harga hari ini. Harga ini dipakai untuk transaksi dan tampil di TV.
2. **Barang & harga → Stok**: pastikan stok logam mulia sesuai (Barang masuk bila ada kiriman).
3. **Dashboard**: pastikan alat uji (timbangan air, XRF) berstatus **Siap**.
4. **Layar TV**: atur Tampilan harga dan Konten TV (video) bila perlu.
5. **Pengaturan → Meja & tablet**: setiap meja punya tablet pelanggan. Kios dan TV sudah masuk.

## 4. Pelanggan mengambil nomor (Kios)

Pelanggan memilih layanan **Logam mulia** atau **Perhiasan Buyback**, lalu menerima tiket bernomor (contoh LM-001 atau P-001). Nomor yang dipanggil muncul di TV dan diumumkan lewat pengeras suara.

## 5. Pelayanan di meja (CS)

**Mulai**
1. Di Dashboard pilih **Meja saya**, supaya tablet meja menampilkan pelayanan Anda.
2. Tekan **Siap menerima antrean**. Selama dashboard terbuka dan Anda tidak sedang melayani, nomor berikutnya dipanggil otomatis ke meja Anda dan tampil di TV. Tekan **Mulai sesi** saat pelanggan duduk, atau **Panggil ulang** bila belum datang. Untuk istirahat tekan **Jeda**.
3. **Sambutan**: isi data awal dan identitas pelanggan (nama dan nomor HP wajib, NIK opsional). Pilih jenis transaksi: pelanggan **menjual** atau **membeli**.

**A. Pelanggan menjual perhiasan (buyback)**
1. **Cek emas**: catat setiap barang, isi checklist (magnet, berat 2 desimal, XRF, timbangan air) dan **estimasi kadar**. Sistem menampilkan perkiraan harga dari Harga acuan. Untuk berat, XRF, dan timbangan air tekan **Pakai timbangan air** atau **Pakai XRF**: foto bukti diambil dari kamera alat. Bila alat tidak tersedia atau bermasalah, pakai **Foto manual**. Bila muncul peringatan Harga acuan belum diperbarui hari ini, pastikan harganya ke admin sebelum menyebut harga.
2. **Persetujuan potong** (kartu di tab Cek emas): tekan **Kirim ke tablet**. Pelanggan menyetujui dan menandatangani pemotongan barang di tablet.
3. **Validasi emas**: setelah barang dipotong, ulangi checklist dan isi **kadar final**. Harga dihitung ulang. Rincian baru dapat disimpan setelah keempat pemeriksaan validasi dan kadar final setiap barang lengkap.
4. **Tinjau & akad**: simpan rincian transaksi. Untuk pembayaran transfer, catat rekening pelanggan.
5. Kirim akad ke tablet. Pelanggan membaca, memilih cara bayar (tunai/transfer) dan **menandatangani**.

**B. Pelanggan membeli logam mulia**
1. Pilih barang dari stok (dalam keping). Harga mengikuti Harga acuan. Barang yang dipilih langsung ditahan, sehingga tidak bisa dijual ke pelanggan lain.
2. Simpan rincian, kirim akad ke tablet. Pelanggan memilih cara bayar dan menandatangani.

**Menyelesaikan (A dan B)**
1. Tekan **Ajukan ke Finance**. Pengajuan baru bisa dikirim setelah pelanggan menandatangani versi terakhir.
2. Tunggu status **Dibayar** dari Finance.
3. Tekan **Kirim lewat WhatsApp** untuk invoice, lalu **Selesaikan pelayanan**. Sesi menjadi hanya-baca, meja dilepas, dan stok yang terjual otomatis berkurang. Anda kembali ke dashboard; dokumennya dapat dibuka dari tautan **Buka dokumen**. Nomor berikutnya dipanggil setelah 30 detik, atau langsung bila Anda menekan **Siap sekarang**.
4. Tablet meminta pelanggan memberi **nilai 1–5** dan komentar. Pelanggan boleh melewatinya. Permintaan ini hanya muncul 15 menit setelah pelayanan selesai.

## 6. Konfirmasi pembayaran (Finance)

1. **Pembayaran** atau Dashboard → buka pengajuan yang **Menunggu**.
2. Periksa total dan rinciannya, lalu pilih metode sesuai yang disetujui pelanggan:
   - **Tunai**: langsung konfirmasi.
   - **Transfer**: isi nomor referensi atau keterangan. Untuk pembayaran kepada pelanggan, periksa rekening tujuan yang tampil.
3. Tekan **Konfirmasi**. Bila ternyata salah, gunakan **Batalkan konfirmasi** dengan alasan. Ini hanya bisa dilakukan sebelum CS menyelesaikan pelayanan dan sebelum kas tanggal itu ditutup.
4. Pantau panel **Dibayar, belum diselesaikan** di Dashboard. Minta CS pemilik sesi menyelesaikannya (lihat bagian 8).

## 7. Akhir hari

**Finance: Tutup kas**
1. Buka **Tutup kas** dan cocokkan **Selisih tunai** dengan uang di laci.
2. Isi catatan bila perlu, lalu **Tutup kas tanggal ini**. Rekap tidak dapat diubah lagi.
3. **Cetak** rekap untuk ditandatangani Finance dan Admin/pemilik. Bila perlu, **Unduh CSV**.

Tutup kas setelah pelanggan terakhir dibayar. Sesudah kas hari ini ditutup, pembayaran baru baru dapat dikonfirmasi besok. Tanggal yang terlewat dan masih ada konfirmasinya tampil di Dashboard Finance sebagai **Kas belum ditutup**.

**Finance: Laporan** (Admin juga dapat membukanya)
- **Laporan keuangan**: penjualan, buyback, tunai dan transfer, logam mulia dan perhiasan, per hari dan per CS. Pilih periode, lalu **Unduh CSV** atau **Cetak / simpan PDF**. Selisih uang bukan laba; GP hanya ada di Ringkasan harian Admin.
- **Audit penjualan**: periksa bagian **Perlu diperiksa** lebih dulu, tekan satu tanda untuk menyaring daftar, lalu **Lihat** untuk membuka jejak invoice sampai tutup kas dan stok. Halaman ini tidak mengubah data.

**Admin: Laporan**
- **Ringkasan harian**:
  - isi **GP** setiap transaksi dalam rupiah bulat, negatif untuk rugi;
  - lihat omzet, buyback, gramasi, rata-rata per gram, selisih tunai, kinerja per CS dan tren 30 hari.
- **Penilaian CS**: rekap nilai dan komentar pelanggan per CS. Hanya admin yang dapat melihatnya.

## 8. Situasi khusus

| Situasi | Yang dilakukan |
| --- | --- |
| Pelanggan batal | CS memilih **Batalkan pelayanan** beserta alasannya. Pelayanan yang sudah dibayar tidak dapat dibatalkan. |
| Pemeriksaan belum bisa dilakukan (alat belum siap) | Tandai **tertunda**, lalu lanjutkan pada sesi yang sama. |
| Rincian diubah setelah diajukan | Pengajuan lama menjadi kedaluwarsa. Pelanggan menandatangani lagi, lalu CS mengajukan ulang. |
| CS berganti di tengah pelayanan | Admin memakai **Pelayanan → Pengalihan sesi**. Tablet dipasang ulang ke CS pengganti. |
| Sesi sudah dibayar tetapi belum diselesaikan (tampil di Dashboard) | CS pemilik membuka **Riwayat pelayanan → Buka sesi**, lalu **Selesaikan pelayanan**. Sampai diselesaikan, barangnya tetap ditahan dari stok. |
| Pelanggan menunggu, tetapi kas hari ini sudah ditutup | Pembayaran tidak dapat dikonfirmasi hari itu. Konfirmasi besok, dan pembayaran masuk ke kas tanggal tersebut. |
| Serah terima barang ke pengolahan | Admin mencatatnya di **Stok → Serah terima**. Hasilnya dimasukkan kembali ke stok (bawaan: Emas murni). |

## 9. Aturan penting

- Data pelanggan (identitas dan rekening) hanya untuk petugas yang memerlukannya. Admin melihat transaksi tanpa nama pelanggan.
- Semua angka harian (omzet, kas) dihitung dari **tanggal konfirmasi Finance**, bukan tanggal pengajuan.
- Isian yang belum disimpan memunculkan peringatan sebelum halaman ditinggalkan.
- Rincian hak akses per peran ada di [Hak akses per peran](access-matrix.md).
