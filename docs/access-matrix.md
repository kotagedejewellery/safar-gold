# Safar Gold — akses yang tersedia saat ini

Status: peta implementasi untuk pengembangan, bukan persetujuan matriks akses produksi. Periksa kembali setiap kali peran atau fitur berubah. `Pemilik` berarti akun admin atau CS yang menjadi penanggung jawab sesi; peran admin tidak memberikan akses otomatis ke sesi milik petugas lain.

| Kemampuan | Admin | CS | Finance | Kios | Pelanggan | Publik |
| --- | --- | --- | --- | --- | --- | --- |
| Halaman operasional | Ya | Ya | Ya | Tidak | Tidak | Tidak |
| Ubah kata sandi sendiri (Akun saya) | Ya | Ya | Ya | Tidak | Tidak | Tidak |
| Ubah nama sendiri, dan email masuk sendiri dengan kata sandi saat ini (Akun saya; mengganti email mengeluarkan perangkat lain) | Ya | Ya | Ya | Tidak | Tidak | Tidak |
| Kelola akun dan status CS, Finance, kios, tablet pelanggan (buat, ubah nama dan email, atur ulang kata sandi, nonaktifkan; peran tetap dan akun admin lain tidak dapat diubah) di Pengguna; daftarkan meja pelayanan di Meja & tablet | Ya | Tidak | Tidak | Tidak | Tidak | Tidak |
| Kelola antrean dan lihat riwayat antrean hari ini | Ya | Ya | Tidak | Tidak | Tidak | Tidak |
| Ambil nomor melalui kios | Tidak melalui operasi kios | Tidak melalui operasi kios | Tidak | Ya | Melalui perangkat kios | Tidak |
| Lihat nama panggilan dari kios: daftar Nomor hari ini (`todayTicketPage`), meja CS (`myQueueDesk`) dan header sesi sendiri (`serviceIntake`). Kios hanya mengirim nama dan tidak membacanya kembali; TV, suara panggilan dan tiket cetak tidak memuatnya | Ya, di daftar antrean | Ya | Tidak | Tidak | Tidak | Tidak |
| Sesi, data awal, barang, catatan pemeriksaan, draf dan meja | Sesi sendiri | Sesi sendiri | Tidak | Tidak | Ringkasan terbatas untuk sesi terpasang | Tidak |
| Identitas pelanggan dalam sesi (nama, HP, NIK) | Tidak | CS pemilik sesi | Tidak | Tidak | Tidak | Tidak |
| Cari sesi berdasarkan nama, nomor HP atau NIK | Tidak | Sesi milik CS sendiri | Tidak | Tidak | Tidak | Tidak |
| Menu Pelanggan dan kunjungan sebelumnya (dikelompokkan dari NIK atau nomor HP yang sama) | Tidak | Sesi milik CS sendiri; NIK disamarkan di daftar dan dibuka per permintaan | Tidak | Tidak | Tidak | Tidak |
| Catat izin dihubungi lewat WhatsApp | Tidak | CS pemilik sesi; jawaban terakhir dan riwayat perubahan dicatat dengan waktu dan CS | Tidak | Tidak | Pelanggan menjawab sendiri di tablet yang terpasang atas permintaan CS; tercatat dengan akun tablet dan permintaannya | Tidak |
| Minta pelanggan memeriksa identitas dan menjawab izin WhatsApp di tablet; lihat hasilnya | Tidak | CS pemilik sesi, setelah identitas disimpan dan sesi tampil di tablet meja | Tidak | Tidak | Tablet yang terpasang: nama, nomor HP dan NIK tersamar selama permintaan terbuka dan masih sesuai data tersimpan | Tidak |
| Rekening pelanggan untuk pembayaran (bank, nomor, nama pemilik) | Tidak | CS pemilik sesi | Ya, hanya pada pengajuan pembayaran kepada pelanggan (halaman Pembayaran) | Tidak | Tablet yang terpasang: lengkap saat pelanggan memeriksa data dan rincian transaksi, lalu empat digit terakhir | Tidak |
| Rincian transaksi: nominal manual per barang disimpan sebagai versi, dengan riwayat versi | Sesi sendiri | Sesi sendiri | Versi yang diajukan, di halaman Pembayaran | Tidak | Tidak | Tidak |
| Kirim rincian versi terbaru beserta akad (dan pernyataan asal barang bila pelanggan menjual) dan cara pembayaran (tunai/transfer) ke tablet untuk disetujui dan ditandatangani, hanya setelah pelanggan mengonfirmasi identitas terkini di tablet; lihat jawaban dan tanda tangannya | Sesi sendiri | Sesi sendiri | Tidak | Tidak | Tidak | Tidak |
| Setujui atau tolak rincian transaksi, centang pernyataan asal barang, dan bubuhkan tanda tangan | Tidak | Tidak | Tidak | Tidak | Tablet yang terpasang, hanya permintaan terbaru sesi untuk versi yang masih berlaku | Tidak |
| Ajukan rincian versi terbaru ke Finance (membuat invoice internal J-/BB-YYYYMMDD-NNN), hanya setelah pelanggan menyetujui dan menandatangani versi itu | Sesi sendiri | Sesi sendiri | Tidak | Tidak | Tidak | Tidak |
| Buka PDF persetujuan transaksi bertanda tangan, PDF invoice pelanggan dan berita acara serah terima (invoice dan berita acara hanya setelah dikonfirmasi Finance) | Sesi sendiri | Sesi sendiri | Tidak | Tidak | Tidak | Tidak |
| Kirim PDF persetujuan atau invoice lewat WhatsApp (membuat tautan privat 24 jam; hanya bila pelanggan mengizinkan WhatsApp dan nomor HP tercatat; tidak untuk sesi yang dibatalkan) | Sesi sendiri | Sesi sendiri | Tidak | Tidak | Tidak | Tidak |
| Buka PDF melalui tautan WhatsApp `/dokumen/<token>` tanpa masuk, selama tautan berlaku (24 jam) dan dokumennya masih ada | Pemegang tautan | Pemegang tautan | Pemegang tautan | Pemegang tautan | Pemegang tautan | Pemegang tautan |
| Beri penilaian pelayanan (nilai 1–5, komentar opsional, atau lewati) setelah CS menyelesaikan pelayanan, dari tablet meja yang melayani, satu kali dalam 15 menit | Tidak | Tidak | Tidak | Tidak | Ya, di tablet meja | Tidak |
| Lihat rekap dan komentar penilaian CS (halaman Penilaian CS) | Ya | Tidak | Tidak | Tidak | Tidak | Tidak |
| Konfirmasi pembayaran (tunai, atau transfer dengan referensi/keterangan; hanya dengan cara yang disetujui pelanggan bila persetujuan mencatatnya) dan batalkan konfirmasi dengan alasan | Tidak | Tidak | Ya | Tidak | Tidak | Tidak |
| Lihat daftar, ringkasan dan invoice internal pembayaran; cari menurut nomor invoice atau antrean | Hanya-baca, tanpa nama dan rekening pelanggan | Status pembayaran sesi sendiri | Ya, dengan nama pelanggan; rekening hanya untuk pembayaran kepada pelanggan | Tidak | Tidak | Tidak |
| Selesaikan pelayanan yang sudah dibayar (sesi menjadi hanya-baca, meja dilepas, konfirmasi tidak dapat dibatalkan lagi) | Sesi sendiri | Sesi sendiri | Tidak | Tidak | Tidak | Tidak |
| Tutup kas harian (rekap tetap, tidak dapat dibuka kembali; setelahnya konfirmasi pada tanggal itu tidak dapat dicatat atau dibatalkan; hari ini selalu dapat ditutup, tanggal lampau hanya bila ada konfirmasi) | Tidak | Tidak | Ya | Tidak | Tidak | Tidak |
| Lihat rekap dan riwayat tutup kas, cetak dan unduh CSV (tanpa data pelanggan) | Hanya-baca | Tidak | Ya | Tidak | Tidak | Tidak |
| Lihat daftar "Dibayar, belum diselesaikan" di dasbor (pembayaran terkonfirmasi yang pelayanannya belum diselesaikan) | Ya, tanpa nama pelanggan | Tidak | Ya | Tidak | Tidak | Tidak |
| Lihat Laporan keuangan (penjualan, buyback, metode, diskon, gramasi, per hari dan per CS; tanpa GP dan data pelanggan) dan Audit penjualan (jejak setiap invoice, tanda yang perlu diperiksa, kas per hari), cetak dan unduh CSV | Hanya-baca, tanpa nama pelanggan | Tidak | Hanya-baca; nama pelanggan hanya di rincian jejak, tidak di CSV | Tidak | Tidak | Tidak |
| Lihat Ringkasan harian: omzet penjualan, buyback, gramasi, rata-rata per gram, selisih tunai, pelayanan, per CS dan tren 30 hari (tanpa data pelanggan) | Ya | Tidak | Tidak | Tidak | Tidak | Tidak |
| Isi dan ubah GP per transaksi yang sudah dibayar, serta melihat GP, margin dan riwayatnya (Ringkasan harian) | Ya | Tidak | Tidak | Tidak | Tidak | Tidak |
| Batalkan pelayanan dengan alasan (sesi menjadi hanya-baca, meja dilepas) | Sesi sendiri | Sesi sendiri | Tidak | Tidak | Tidak | Tidak |
| Hapus identitas pelanggan atas permintaan | Tidak | Sesi milik CS sendiri; dengan alasan, diaudit tanpa data pribadi; ditolak selama ada sesi pelanggan itu yang masih berjalan | Tidak | Tidak | Tidak | Tidak |
| Unggah dan lihat foto barang | Sesi sendiri | Sesi sendiri | Tidak | Tidak | Tidak | Tidak |
| Pilih meja kerja (satu CS per meja; pindah meja mengosongkan tablet meja lama) | Ya | Ya | Tidak | Tidak | Tidak | Tidak |
| Ubah nama meja, lepas atau pasang akun tablet pada meja | Ya | Tidak | Tidak | Tidak | Tidak | Tidak |
| Tampilkan sesi pada tablet pelanggan di meja | Sesi sendiri di meja yang dipilih | Sesi sendiri di meja yang dipilih | Tidak | Tidak | Akun tablet yang terikat ke meja; tanpa kode. Tablet melihat nomor, meja, nama CS pemilik sesi, tahap, keperluan, jumlah barang dibawa, barang dan hasil pemeriksaan | Tidak |
| Cari dan alihkan penanggung jawab sesi (halaman Pengalihan sesi) | Ya | Tidak | Tidak | Tidak | Tidak | Tidak |
| Terbitkan dan lihat riwayat harga acuan | Ya | Tidak | Tidak | Tidak | Tidak | Tidak |
| Ubah pengaturan rumus harga acuan dan terbitkan harga dari empat harga dasar (dihitung ulang di server) | Ya | Tidak | Tidak | Tidak | Tidak | Tidak |
| Lihat tabel lengkap harga acuan hasil rumus (semua karat, jenis dan berat logam mulia) | Ya | Ya, di panel harga sesi | Tidak | Tidak | Tidak | Tidak |
| Lihat dan perbarui data pasar (emas dunia, Antam) | Ya | Tidak | Tidak | Tidak | Tidak | Tidak |
| Lihat harga pasar terakhir (angka dan waktunya saja, maksimal tiga hari) di landing page | Ya | Ya | Ya | Ya | Ya | Ya |
| Lihat harga acuan terbaru | Ya | Ya | Ya, melalui endpoint publik | Ya, melalui endpoint publik | Ya, melalui endpoint publik | Ya |
| Lihat ringkasan antrean admin | Ya | Tidak | Tidak | Tidak | Tidak | Tidak |
| Pelayanan berjalan semua CS (nomor, nama CS, meja, tablet, tahap, durasi; tanpa identitas pelanggan) | Ya | Tidak | Tidak | Tidak | Tidak | Tidak |
| Menerima antrean otomatis (Siap/Jeda) | Tidak | Ya, status sendiri; wajib memilih meja | Tidak | Tidak | Tidak | Tidak |
| Status semua meja (CS, siap/jeda/melayani, nomor; tanpa data pelanggan) | Ya | Tidak | Tidak | Tidak | Tidak | Tidak |
| Meja kerja dashboard: nomor berikutnya per jalur dan pelayanan aktif | Ya, melalui GraphQL (dashboard admin tidak menampilkannya) | Ya; pelayanan aktif hanya milik sendiri | Tidak | Tidak | Tidak | Tidak |
| Kelola stok manual dan lihat riwayat | Ya | Tidak | Tidak | Tidak | Tidak | Tidak |
| Lihat stok logam mulia per ukuran Harga acuan dan emas murni, catat stok masuk dan hitung fisik (opname) sekaligus, catat emas murni keluar atau timbang ulang (`adminStockCatalog`, `saveStockBatch`); barang katalog ditolak oleh tambah/kurangi manual | Ya | Tidak | Tidak | Tidak | Tidak | Tidak |
| Lihat catatan stok terakhir, jumlah di tab Stok dan riwayat stok per jenis (`adminStockBatches`, `adminStockTabCounts`, `adminStockHistory` dengan `kind`) | Ya | Tidak | Tidak | Tidak | Tidak | Tidak |
| Lihat kategori buyback logam mulia dari Harga acuan dan pilih kategorinya saat pelayanan LM (`buybackCategories`, `addServiceItem` dengan `buybackKey`) | Ya | Ya | Tidak | Tidak | Tidak | Tidak |
| Lihat Barang masuk (barang buyback di toko), lengkapi berat/kadar dengan alasan, buat, lihat, cetak PDF, catat hasil dan batalkan serah terima pengolahan | Ya | Tidak | Tidak | Tidak | Tidak | Tidak |
| Lihat nama, satuan dan saldo barang stok bersaldo untuk dipilih saat pelanggan membeli, beserta harga jual acuan per keping untuk ukuran logam mulia (`saleStockItems`) | Ya | Ya | Tidak | Tidak | Tidak | Tidak |
| Simpan, lihat, dan tetapkan naskah persetujuan pemeriksaan, akad jual beli dan pernyataan asal barang (halaman Naskah persetujuan) | Ya | Tidak | Tidak | Tidak | Tidak | Tidak |
| Siapkan penjelasan pemeriksaan untuk tablet | Pemilik sesi | Pemilik sesi | Tidak | Tidak | Tidak | Tidak |
| Lihat keputusan pemeriksaan dan tanda tangan pelanggan | Pemilik sesi | Pemilik sesi | Tidak | Tidak | Tablet yang terpasang (tanpa tanda tangan) | Tidak |
| Lihat riwayat permintaan dan naskah pemeriksaan | Pemilik sesi | Pemilik sesi | Tidak | Tidak | Tidak | Tidak |
| Berikan keputusan pemeriksaan (setuju hanya dengan tanda tangan di tablet) | Tidak | Tidak | Tidak | Tidak | Tablet yang terpasang | Tidak |
| Unggah dan unduh salinan nota sementara | Pemilik sesi | Pemilik sesi | Tidak | Tidak | Tidak | Tidak |
| Konten TV: unggah video/gambar, tambah konten link, susun tata letak (orientasi dan zona bebas), simpan dan terbitkan, jeda tayangan, hapus konten (termasuk yang masih dipakai, setelah konfirmasi) | Ya | Tidak | Tidak | Tidak | Tidak | Tidak |
| Riwayat pelayanan (`serviceHistory`): semua sesi untuk admin; CS hanya sesi miliknya, dengan nama panggilan | Ya | Sesi sendiri | Tidak | Tidak | Tidak | Tidak |
| Riwayat transaksi (`paymentHistory`) dan riwayat tutup kas | Ya | Tidak | Ya | Tidak | Tidak | Tidak |
| Riwayat stok (`stockMovementHistory`), riwayat harga acuan dan riwayat pengalihan sesi (`transferHistoryLog`) | Ya | Tidak | Tidak | Tidak | Tidak | Tidak |
| Lihat tayangan TV yang diterbitkan | Ya | Ya | Ya | Ya | Ya | Ya |
| Lihat ringkasan pemeriksaan tertunda seluruh sesi | Ya | Tidak | Tidak | Tidak | Tidak | Tidak |
| Lihat tampilan dan suara antrean TV | Ya | Ya | Ya | Ya | Ya | Ya |

Ringkasan pelanggan hanya memuat data yang dipilih untuk layar pelanggan, bukan catatan internal CS atau foto. Identitas tampil di tablet hanya selama permintaan konfirmasi terbuka dan masih sesuai data tersimpan, dengan NIK tersamar; setelah dijawab, tablet hanya menampilkan hasil jawaban. Setiap tablet pelanggan masuk sekali dengan akun peran `customer_tablet` yang dibuat admin dan terikat ke satu meja; pelanggan tidak dapat mengeluarkan tablet: tombol "Petugas" meminta kata sandi akun tablet (batas lima percobaan per menit) dan hanya mencabut sesi perangkat itu, sedangkan keluar biasa tanpa kata sandi tetap ditolak. Tablet hanya menampilkan sesi yang ditempatkan di mejanya pada hari layanan yang sama, dan kembali ke layar sambutan saat CS menekan "Selesai di meja", CS pindah atau melepas meja, sesi dialihkan atau dibatalkan, atau tablet dilepas dari meja oleh admin. Token perangkat dihitung di server dari akun tablet dan disimpan sebagai hash. Menonaktifkan akun tablet atau mengatur ulang kata sandi akun mana pun mencabut semua sesi masuknya. Tampilan pelanggan menyembunyikan data ketika pembaruan gagal dan memeriksa ulang saat halaman kembali aktif.

Menonaktifkan akun CS atau Finance mencabut sesi masuk akun tersebut. Sesi pelayanan tetap menjadi tanggung jawab CS sebelumnya hingga dialihkan secara terpisah; sambungan tablet tidak otomatis diputus oleh penonaktifan akun, tetapi diputus ketika admin mengalihkan sesi.

Foto dibatasi pada pemilik sesi dan disimpan di PostgreSQL. Respons foto menggunakan `private, no-store` dan `nosniff`; jenis serta ukuran berkas dibatasi. Pemeriksaan unggah saat ini memeriksa header JPEG/PNG, bukan memvalidasi seluruh struktur gambar atau menghapus metadata. Kebijakan metadata, retensi, kapasitas dan backup foto masih harus ditentukan sebelum penggunaan produksi.

Pada 2 Desember 2026, pengujian lokal dengan data sintetis memeriksa bahwa admin yang bukan pemilik sesi tidak dapat membaca foto maupun nota sementara; kios, Finance dan pengguna anonim juga ditolak. Pengujian stok memeriksa penolakan akses untuk seluruh peran selain admin pada daftar, pembuatan, penyesuaian, pemeriksaan hasil, riwayat dan pratinjau. Pemeriksaan ini tidak menggantikan audit keamanan menyeluruh.

## Belum ditetapkan atau belum diimplementasikan

- Hak akses dan koreksi transaksi, tanda tangan, dokumen final dan konfirmasi pembayaran masih memerlukan keputusan Safar. Nama dan nomor HP wajib saat identitas disimpan, NIK opsional; ketiganya hanya dapat dibaca dan diubah CS pemilik, dan pengalihan sesi memindahkan akses kepada CS pengganti. Keputusan Safar (Desember 2026): CS hanya melihat pelanggan dari sesinya sendiri; data pelanggan bersama antar-CS tidak dibuat.
- Safar telah menyetujui review bernilai 1–5 dengan komentar opsional dan hasil hanya dapat dilihat admin. Review belum diimplementasikan dan menunggu penyelesaian pelayanan yang sah. Hak akses laporan transaksi untuk Finance dan admin ditetapkan pada 25 Desember 2026 (GP tetap hanya admin); hak akses laporan stok belum ditentukan. Fitur Finance (konfirmasi pembayaran, tutup kas, riwayat transaksi) tersedia sesuai baris di tabel atas.
- Stok manual tersedia sebagai fondasi terpisah: sesuai keputusan Safar, admin menetapkan satuan setiap barang dan mencatat penambahan/pengurangan dengan riwayat; saldo tidak boleh negatif. Koreksi manual menyimpan pembalik dan pengganti dengan riwayat dan pratinjau. Pelayanan pelanggan membeli kini mengurangi stok saat pelayanan berbayar diselesaikan (pergerakan "Penjualan" yang tidak dapat dikoreksi dari halaman Stok); hasil pengolahan dari serah terima dapat masuk sebagai pergerakan "Hasil pengolahan" yang juga tidak dapat dikoreksi, secara bawaan ke Emas murni dan hanya ke barang bersatuan gram; menu kini bernama "Stok" dengan tab Stok barang, Barang masuk dan Serah terima (khusus admin); aturan penggunaan, ketelitian per satuan dan kesiapan operasional tetap perlu ditinjau.
- Admin dapat mengalihkan sesi ke CS lain dengan riwayat dan pemasangan tablet ulang; cakupan dan kriteria pengujian dicatat di [spesifikasi pengalihan](../specs/session-transfer.md). Akses umum admin terhadap detail sesi milik orang lain belum tersedia.
- Tinjau ulang autentikasi, pencabutan sesi, pembatasan percobaan dan perlindungan terhadap penyalahgunaan pada lingkungan produksi. Keberadaan pemeriksaan akses di kode bukan bukti audit keamanan menyeluruh.

Rujukan implementasi: `src/lib/server/graphql.ts`, `src/lib/server/service-session.ts`, `src/lib/server/customer-pairing.ts`, `src/lib/server/item-photos.ts`, `src/routes/api/item-photos/+server.ts` dan `src/routes/admin/users/+page.server.ts`. Pengujian terkait tersedia pada `src/routes/admin/access.test.ts`, `src/lib/server/graphql.queue.test.ts` dan `src/routes/api/item-photos/photos.test.ts`.
