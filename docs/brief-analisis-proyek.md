# Brief analisis proyek Safar Gold V1

## Tujuan dan pengguna

Safar Gold adalah sistem operasional toko untuk menghubungkan antrean, pemeriksaan emas, konfirmasi pelanggan, dokumen, dan konfirmasi pembayaran manual dalam alur yang dapat ditelusuri. Penggunanya adalah admin, customer service (CS), Finance, dan pelanggan melalui kios serta tablet; TV menampilkan informasi publik. Sumber: [Product](../PRODUCT.md), [brief kebutuhan](brief-system-requirement-safar-gold-v1.md).

## Alur yang dituju

Pelanggan mengambil antrean jalur logam mulia atau perhiasan; CS memanggil dan membuka sesi, memasangkan tablet, mencatat barang dan pemeriksaan, serta menjelaskan hasil. Selanjutnya pelanggan meninjau rincian dan memutuskan transaksi, dokumen diterbitkan, Finance mencatat pembayaran manual, dan pelayanan ditutup. Persetujuan pemeriksaan berbeda dari persetujuan transaksi. Sumber: [spesifikasi V1](../specs/safar-gold-rebuild-v1.md), [fondasi transaksi](../specs/transaction-foundation-v1.md).

## Kondisi berdasarkan dokumentasi

Fondasi yang sudah tersedia mencakup autentikasi dan pembatasan peran, antrean dan kios, sesi dan pemasangan tablet, pencatatan pemeriksaan manual, persetujuan pemeriksaan, draf order, publikasi harga acuan, stok manual, serta layar TV dan video. Draf order masih berubah mengikuti barang dalam sesi dan harga acuan belum digunakan untuk menghitung transaksi. Sumber: [status sistem](../SAFAR-STATUS.md), [rencana implementasi](../specs/safar-gold-implementation-plan.md).

Rincian dan perhitungan transaksi, persetujuan transaksi, dokumen final, konfirmasi pembayaran Finance, penyelesaian pelayanan dan review belum tersedia. Sistem dinyatakan belum siap produksi. Sumber: [fondasi transaksi](../specs/transaction-foundation-v1.md), [status sistem](../SAFAR-STATUS.md).

## Teknologi dan batasan

Aplikasi menggunakan SvelteKit, Node.js, TypeScript, GraphQL, PostgreSQL dan Docker; autentikasi menggunakan Better Auth. V1 mengandalkan konfirmasi pembayaran manual, tanpa payment gateway, dan pelayanan dapat menunggu pemulihan koneksi. Printer, audio serta alat pemeriksaan memerlukan pemilihan dan pengujian perangkat. Sumber: [package.json](../package.json), [Product](../PRODUCT.md), [status sistem](../SAFAR-STATUS.md).

## Prioritas yang diusulkan

1. Finalisasi aturan bisnis bersama Safar: rumus dan contoh perhitungan, presisi dan pembulatan, SOP pemeriksaan, serta waktu penguncian harga.
2. Selesaikan alur transaksi end-to-end secara bertahap: versi rincian, keputusan pelanggan, dokumen resmi, konfirmasi Finance, dan status penyelesaian; jaga jejak perubahan dan pemisahan bukti pemeriksaan, transaksi, dan pembayaran.
3. Tetapkan matriks akses, kebijakan privasi dan retensi, serta aturan koreksi/pembatalan, lalu uji konflik, koneksi terputus, akses lintas sesi dan pengiriman ulang.
4. Uji perangkat toko dan kesiapan operasional, termasuk backup/restore dan rencana cutover, sebelum penggunaan produksi. Landing page mengikuti setelah sistem operasional tervalidasi.

Prioritas ini adalah usulan berdasarkan ketergantungan yang tercatat pada [rencana implementasi](../specs/safar-gold-implementation-plan.md) dan [fondasi transaksi](../specs/transaction-foundation-v1.md).

## Keputusan yang diperlukan

Safar perlu menyediakan formula dan contoh resmi, SOP serta naskah dan template dokumen, aturan pembayaran dan kewenangan Finance, kriteria penyelesaian, serta kebijakan retensi dan kebutuhan laporan. Perangkat dan kapasitas operasional juga perlu ditetapkan. Sumber: [fondasi transaksi](../specs/transaction-foundation-v1.md).

## Cakupan analisis

Brief ini berbasis dokumentasi dan struktur proyek, bukan audit menyeluruh atau pengujian aplikasi. Dokumen `docs/PRD.md`, `docs/TECH-STACK.md`, dan `docs/ARCHITECTURE.md` yang dirujuk oleh instruksi proyek tidak ditemukan; sumber yang tersedia digunakan sebagai gantinya.
