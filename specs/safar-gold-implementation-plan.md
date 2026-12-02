# Rencana implementasi Safar Gold V1

Rujukan kebutuhan dan keputusan terbuka: [spesifikasi V1](safar-gold-rebuild-v1.md). SvelteKit/Node.js/TypeScript/GraphQL, PostgreSQL pada VPS dan Docker adalah arah yang disepakati. Aplikasi Next.js lama telah dihapus dari workspace; landing page akan dibuat ulang pada tahap akhir.

## Tahap 1 — fondasi terisolasi

- Siapkan SvelteKit, GraphQL dan konfigurasi development terpisah; jangan menunjuk ke database yang ada. Migrasi otomatis hanya diizinkan untuk database lokal terverifikasi.
- Tetapkan autentikasi dan kontrol akses untuk admin, CS dan Finance; akses perangkat pelanggan/kios/TV dibatasi sesuai fungsinya. Tentukan matriks akses sebelum data nyata digunakan.
- Siapkan pengujian otomatis dan lingkungan PostgreSQL uji terisolasi. Uji hak akses, konfigurasi, dan aplikasi dapat berjalan tanpa mengubah sistem lama.

## Tahap 2 — antrean dan sesi

- Nomor unik harian per jalur LM/perhiasan; cetak ulang tidak membuat nomor baru. CS memanggil, memanggil ulang, dan mencatat tidak hadir/batal dengan riwayat.
- Sesi dihubungkan ke CS dan meja; tampilan pelanggan hanya dapat melihat sesi yang dipasangkan. TV menampilkan data antrean dan harga publik saja.
- Uji permintaan bersamaan, dua meja, akses tanpa izin, kegagalan printer, koneksi ulang dan pemulihan status. Pengujian printer/speaker nyata menunggu perangkat.

## Tahap 3 — pemeriksaan dan persetujuan

- Catat barang, foto, cek magnet, berat, timbangan air dan XRF, dengan hasil awal dan validasi ulang. Simpan langkah tertunda dalam sesi yang sama.
- Tablet pelanggan menampilkan data pemeriksaan dan hasil yang tersedia; catat persetujuan dan tanda tangan sesuai redaksi dan tahap yang disetujui. Uji pembatasan akses, beberapa barang, penundaan dan perubahan setelah persetujuan.
- Urutan wajib, toleransi dan integrasi alat perlu SOP sebelum aturan final diterapkan. Jangan membuat hasil atau membayangkan integrasi hardware.

## Tahap 4 — harga, dokumen dan Finance

- Rancangan pemisahan draf, rincian, keputusan, dokumen, pembayaran dan review, termasuk bahan yang masih diperlukan, dicatat di [fondasi transaksi V1](transaction-foundation-v1.md); rancangan tersebut belum merupakan implementasi transaksi final.
- Untuk V1, satu sesi pelayanan memiliki satu order; keputusan ini dikonfirmasi pengguna. Draf mengikuti keperluan pelanggan yang tersimpan pada sesi dan sementara menampilkan seluruh barang sesi secara dinamis; ini belum merupakan rincian transaksi yang disetujui.
- Harga acuan dipublikasikan petugas berwenang; sistem menghitung dan menyimpan hasil/harga yang disetujui; perubahan setelah persetujuan meminta persetujuan ulang. Formula, ketelitian dan pembulatan perlu keputusan bisnis.
- Sediakan dokumen BAST, akad, invoice pelanggan dan internal serta alur pengiriman WhatsApp sesuai template dan mekanisme yang disepakati. CS menangani pelanggan dan dokumen; Finance mencatat konfirmasi manual.
- Uji konsistensi transaksi dan stok, ketepatan nilai, dokumen, perubahan nilai, akses rekening dan perekaman konfirmasi. Hindari menganggap invoice sebagai bukti pembayaran.

## Tahap 5 — review dan kesiapan operasional

- Lengkapi review CS, dashboard dan laporan yang diperlukan, responsivitas desktop/tablet/TV, serta sinkronisasi dan penanganan putus koneksi.
- Stok manual: Safar menyetujui admin mencatat stok per jenis barang dengan satuan yang dipilih saat barang dibuat, riwayat penambahan/pengurangan, dan saldo tidak negatif. Fondasi stok serta koreksi manual tersedia; pengaitan ke transaksi belum ada, dan ketelitian per satuan belum ditetapkan secara terpisah.
- Uji perangkat toko setelah dipilih, termasuk printer dan audio TV. Tetapkan target performa berdasarkan perangkat, jaringan dan volume nyata.
- Layar video portrait dikelola dari admin dan diputar otomatis; rincian rancangan dan kriteria pengujiannya ada di [spesifikasi video](portrait-video.md).
- Dokumentasikan konfigurasi VPS, backup terpisah, pengujian restore, pemantauan dan prosedur gangguan sebelum digunakan dengan data produksi.

## Tahap 6 — transisi dan landing page

- Setelah sistem baru siap, inventarisasi dan rencanakan migrasi data lama pada salinan, lakukan rekonsiliasi, siapkan cutover dan rollback, lalu uji. Penundaan migrasi tidak mengizinkan penghapusan data.
- Setelah sistem operasional terimplementasi dan tervalidasi, sesuaikan landing page dan verifikasi kembali akses harga serta pengaturan publik.

## Hal yang tidak boleh diasumsikan selesai

Redaksi akad, rumus harga, syarat wajib pemeriksaan dan kewenangan koreksi pembayaran masih memerlukan keputusan Safar. Hardware belum dipilih; keberhasilan printer, suara TV dan integrasi alat hanya dapat dinyatakan setelah pengujian fisik. Prototipe atau fondasi belum berarti sistem siap produksi.
