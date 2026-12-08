# Fondasi transaksi dan dokumen Safar Gold V1

Status: rancangan untuk implementasi; konfirmasi pembayaran manual tersedia, sedangkan transaksi final, dokumen final, dan review belum tersedia. Dokumen ini tidak menetapkan rumus, redaksi hukum, atau SOP yang belum diberikan Safar. Rujukan: [brief](../docs/brief-system-requirement-safar-gold-v1.md), [spesifikasi V1](safar-gold-rebuild-v1.md), dan [persetujuan pemeriksaan](inspection-consent.md).

## Dasar yang sudah diputuskan

- Satu sesi memiliki satu order untuk V1; CS penanggung jawab menangani pelanggan, dan Finance mencatat pembayaran manual.
- Harga acuan dimasukkan dan dipublikasikan admin. Berat yang diinput disimpan tanpa pembulatan; rumus, presisi transaksi, pembulatan, dan waktu penguncian harga belum ditetapkan.
- Pelanggan memberikan keputusan pemeriksaan melalui tablet yang terpasang. Keputusan ini terpisah dari persetujuan transaksi.
- Nota akhir ditandatangani basah setelah keputusan jual. Foto atau hasil pindainya disimpan privat; salinan yang sudah dapat diunggah saat ini masih bersifat sementara.
- Keputusan Safar 8 Desember 2026 untuk rincian dan pembayaran: (1) sampai rumus resmi disahkan, CS memasukkan nominal per barang secara manual dan nominal itu ditandai "nominal manual"; (2) Finance mencatat pembayaran tunai atau transfer; (3) transfer wajib disertai nomor referensi atau keterangan, tunai cukup dikonfirmasi, dan petugas serta waktu selalu tercatat; (4) Finance dapat membatalkan konfirmasinya dengan alasan wajib dan riwayat tetap tersimpan, tanpa pembayaran sebagian; (5) rincian untuk pelanggan menjual baru dapat disimpan setelah syarat Tinjau informasi terpenuhi, sedangkan pada jual LM barang dicatat sebagai produk yang dibeli tanpa pemeriksaan wajib.
- Saat koneksi terputus, pelayanan V1 dapat menunggu koneksi pulih. Dokumen ini tidak mengasumsikan transaksi offline.
- Identitas dicatat oleh CS pemilik sesi: nama dan nomor HP wajib, NIK opsional (keputusan Safar yang menggantikan ketentuan opsional sebelumnya), dan hanya dapat diakses CS pemilik saat ini; pengalihan memindahkan akses. Pelanggan memeriksa identitas yang tersimpan dan menjawab izin WhatsApp sendiri di tablet atas permintaan CS; konfirmasi ini bukan persetujuan transaksi. Penilaian CS disepakati bernilai 1–5 dengan komentar opsional dan hasil hanya dapat dilihat admin, setelah penyelesaian pelayanan yang sah tersedia.

## Pemisahan data dan tanggung jawab

| Bagian | Rancangan | Keadaan saat ini |
| --- | --- | --- |
| Sesi dan pemeriksaan | Catat barang, tindakan, hasil, dan persetujuan pemeriksaan per sesi. Data yang dapat berubah tetap dibedakan dari data transaksi yang telah ditinjau. | Ada; tahap dan hasil pemeriksaan bukan bukti transaksi selesai. |
| Draf order | Satu draf per sesi, masih dapat berubah, dan menunjukkan keperluan pelanggan serta barang. | Ada; daftar barang mengikuti sesi secara dinamis dan belum memuat nilai transaksi. |
| Rincian untuk ditinjau | Versi terpisah yang merekam barang, hasil yang digunakan, harga, perhitungan dan ketentuan sesuai rumus Safar. Server membuat versi hanya setelah pemeriksaan dan data yang diwajibkan telah ditetapkan. | Tahap 1 tersedia dengan nominal manual: CS pemilik sesi menyimpan nominal rupiah per barang sebagai versi bernomor yang tidak dapat diubah, berisi salinan barang dan hasil pemeriksaan terbaru; total dihitung server. Versi ditandai tidak sesuai bila barang, hasil pemeriksaan atau keperluan berubah, atau bila sesi tidak lagi siap (misalnya "Barang dibawa" dinaikkan). Rumus resmi, persetujuan pelanggan, invoice dan konfirmasi Finance belum ada. |
| Keputusan transaksi | Simpan keputusan pelanggan, waktu, dan versi rincian serta redaksi yang benar-benar ditampilkan. Perubahan material memerlukan rincian dan keputusan baru sesuai aturan yang akan disepakati. | Belum ada. Keputusan pemeriksaan tidak dapat dipakai sebagai keputusan transaksi. |
| Dokumen | BAST, akad, nota dan invoice mengacu ke versi transaksi yang sesuai, dengan template, waktu penerbitan dan pihak yang berwenang sesuai ketentuan Safar. Salinan nota basah perlu dapat ditautkan ke transaksi yang benar dan tetap privat. | Hanya salinan nota sementara dan persetujuan pemeriksaan yang tersedia; dokumen final belum dibuat. |
| Pembayaran | Finance mencatat konfirmasi manual beserta petugas dan waktunya; pembuatan invoice tidak berarti pembayaran telah dikonfirmasi. Koreksi dan pembatalan mengikuti kewenangan yang disepakati. | Tersedia (8 Desember 2026). CS mengajukan rincian versi terbaru; server membuat invoice internal sementara `J-YYYYMMDD-NNN` (pelanggan membeli, Safar menerima) atau `BB-YYYYMMDD-NNN` (pelanggan menjual, Safar membayar), bernomor urut per awalan dan tanggal WIB. Finance mengonfirmasi seluruh total secara tunai atau transfer (wajib referensi atau keterangan; transfer kepada pelanggan memerlukan rekening tercatat dan ditolak bila rekening berubah saat dikonfirmasi), atau membatalkan konfirmasinya dengan alasan; semua kejadian tersimpan dengan petugas dan waktu. Pengajuan menjadi tidak berlaku bila rincian berubah dan digantikan oleh pengajuan versi berikutnya. Selama berstatus dibayar, nominal tidak dapat disimpan ulang dan pelayanan tidak dapat dibatalkan. Selama dibayar, server juga menolak penambahan barang, perubahan keperluan, catatan pemeriksaan dan perubahan rekening. Setelah dibayar, CS menyelesaikan pelayanan: sesi menjadi hanya-baca seperti sesi batal, meja dilepas, dan konfirmasi tidak dapat dibatalkan lagi. Finance menutup kas harian sekali (rekap tetap per tanggal konfirmasi WIB, tanpa data pelanggan, dapat dicetak dan diunduh CSV, tidak dapat dibuka kembali); setelahnya konfirmasi pada tanggal itu tidak dapat dicatat atau dibatalkan. Admin hanya membaca tanpa nama dan rekening pelanggan. Template invoice resmi belum ada; potret stok tidak termasuk dalam tutup kas. |
| Penutupan dan review | Review terkait sesi yang telah mencapai penyelesaian pelayanan yang sah; tentukan kriteria penyelesaian dan hak akses hasil review. | Belum ada. Penanda tahap pelayanan bukan status penyelesaian. |

## Aturan teknis untuk implementasi berikutnya

1. Jangan menimpa bukti rincian atau keputusan yang telah dicatat. Simpan versi dan hubungan antarcatatan, sehingga riwayat dapat direkonstruksi setelah terjadi perubahan atau pengalihan CS.
2. Gunakan nilai desimal yang tepat dan simpan satuan serta sumber nilai. Jangan menghitung dengan rumus atau pembulatan perkiraan. Batasi akses identitas, rekening dan dokumen sesuai matriks yang disetujui.
3. Pastikan perubahan bersamaan tidak dapat menghasilkan dua hasil yang saling bertentangan; pengiriman ulang yang hasilnya belum pasti harus dapat diperiksa tanpa menggandakan keputusan, dokumen atau konfirmasi pembayaran.
4. Verifikasi bahwa pelanggan masih terhubung ke sesi yang benar saat memutuskan dan bahwa rincian yang diputuskan masih versi yang ditampilkan. Setelah pengalihan atau pemutusan perangkat, keputusan baru memerlukan perangkat dan rincian yang berlaku.
5. Jangan mengubah salinan nota sementara menjadi bukti transaksi final secara otomatis. Rancang pengaitan dan pemeriksaan ulang setelah aturan serta format nota final tersedia.
6. Gunakan migrasi maju yang tidak menghapus data; latih perubahan pada database lokal atau uji terisolasi sebelum lingkungan lain.

## Rancangan rinci untuk implementasi saat bahan tersedia

Bagian ini adalah rancangan, bukan skema atau fitur yang sudah berjalan. Pilihan detail tetap perlu dicocokkan dengan SOP dan contoh Safar sebelum migrasi atau transaksi digunakan.

1. **Draf dan versi tinjauan.** Pertahankan satu draf per sesi sebagai data kerja yang dapat berubah. Buat versi tinjauan terpisah hanya setelah aturan pemeriksaan, input dan rumus tersedia; setiap versi mengacu ke sesi dan draf serta menyimpan pembuat, waktu dan nomor versi. Versi tinjauan merupakan salinan fakta yang ditampilkan, bukan query ulang ke draf saat dokumen dibuka.
2. **Sumber per barang.** Simpan identitas dan deskripsi barang, referensi catatan pemeriksaan yang digunakan, nilai dan satuannya, serta referensi publikasi harga dan nilai yang benar-benar dipakai. Catat juga versi aturan perhitungan dan hasilnya setelah Safar menetapkannya. Catatan internal CS tidak otomatis ditampilkan kepada pelanggan. Catatan yang belum ada tidak dianggap sudah selesai atau sebagai nilai nol.
3. **Konsistensi saat dibuat.** Pemeriksaan kepemilikan, pembacaan sumber dan penyimpanan versi harus dilakukan dalam transaksi database dengan mekanisme konflik yang mencakup perubahan barang, pemeriksaan, harga dan kepemilikan. Tolak atau ulangi pembuatan jika sumber berubah; jangan mengambil sebagian data lama dan sebagian data baru. Rincian mekanisme versi dan penguncian ditetapkan bersama implementasi agar tidak mengubah perilaku modul lain tanpa uji.
4. **Peninjauan dan keputusan.** Tampilkan hanya versi dan redaksi yang berlaku pada tablet yang terpasang. Keputusan merekam identitas versi, waktu dan konteks perangkat/sesi; pengiriman ulang menggunakan identitas permintaan yang sama. Perubahan material setelah peninjauan memerlukan versi baru dan keputusan baru, dengan definisi material mengikuti aturan Safar. Persetujuan pemeriksaan sebelumnya tetap merupakan bukti terpisah.
5. **Dokumen dan pembayaran.** Setiap dokumen final mengacu ke versi yang benar dan template yang disahkan. Pengunggahan nota basah sementara tidak otomatis mengubahnya menjadi nota final. Penerbitan invoice dan konfirmasi pembayaran adalah peristiwa terpisah; Finance hanya mendapat informasi yang diperlukan sesuai matriks akses yang disetujui.
6. **Penyelesaian dan review.** Jangan membuka review hanya berdasarkan tahap di layar. Setelah Safar menetapkan kriteria penyelesaian dan sistem mencatat kejadian yang dibutuhkan, buka review 1–5 dengan komentar opsional; hasilnya hanya untuk admin sesuai keputusan yang sudah diberikan.

Untuk menyiapkan review, pengujian penerimaan harus memastikan bahwa tablet dari sesi lain, perangkat yang dicabut dan sesi yang belum selesai tidak dapat mengirim penilaian; hanya admin yang dapat membaca hasil. Uji nilai di luar 1–5, komentar opsional, percobaan ulang dan pengiriman bersamaan. Kebijakan jumlah penilaian, perubahan atau pembatalan penilaian, dan batas komentar masih perlu ditetapkan sebelum implementasi; persiapan ini tidak membuka fitur review.

Pengujian wajib mencakup dua sesi dan dua CS, pengalihan saat peninjauan, perubahan sumber sebelum keputusan, retry, permintaan bersamaan, versi lama, akses tanpa hak, serta kesesuaian dokumen dan pembayaran terhadap versi yang benar. Kasus numerik harus memakai contoh resmi, termasuk batas presisi dan pembulatan; tidak menggunakan angka perkiraan sebagai dasar penerimaan.

## Bahan dan keputusan yang masih diperlukan

- Rumus pembelian/penjualan LM dan perhiasan, nilai input dan sumbernya, ketelitian/pembulatan, waktu penguncian harga, dan contoh perhitungan yang dapat diuji.
- SOP pemeriksaan yang wajib, termasuk pemotongan, keputusan dan perubahan setelah pelanggan meninjau hasil.
- Naskah resmi dan template BAST, akad, nota/invoice pelanggan, invoice internal, tata cara tanda tangan basah, dan alur WhatsApp.
- Template invoice resmi. Kriteria pelayanan selesai (CS menyelesaikan setelah dibayar) dan tutup kas (Finance, tidak dapat dibuka kembali, tanpa potret stok) diputuskan 8 Desember 2026. Penomoran invoice internal (format lama J-/BB-), data yang dilihat Finance (nama pelanggan; rekening hanya untuk pembayaran kepada pelanggan), metode, bukti dan pembatalan konfirmasi sudah diputuskan dan diimplementasikan.
- Kriteria penyelesaian pelayanan, kebijakan retensi, serta kebutuhan stok dan laporan. Format dan akses review telah diputuskan, namun implementasinya menunggu status penyelesaian yang sah.

Rumus dan contoh dokumen tersebut telah ditunda oleh pengguna dan harus diminta kembali sebelum deployment manual, sebagaimana dicatat di [panduan deployment](../docs/deployment.md). Keputusan pada bagian ini tidak boleh dianggap sudah diambil hanya karena rancangan dibuat.

## Kriteria pengujian saat aturan tersedia

- Gunakan contoh Safar untuk membuktikan nilai, satuan, pembulatan dan versi harga di setiap jalur.
- Uji perubahan barang, hasil, harga dan redaksi sebelum serta setelah keputusan, termasuk pengiriman ganda, konflik bersamaan, gangguan jaringan dan pengalihan sesi.
- Pastikan dokumen mengacu ke versi yang benar dan terpisah dari bukti pembayaran. Uji hak akses dan privasi NIK, rekening, tanda tangan, nota dan foto.
- Uji bahwa hanya Finance yang berwenang mencatat konfirmasi, sesuai matriks final, dan bahwa review tidak muncul sebelum penyelesaian yang sah.
- Jalankan perjalanan tiket hingga pembayaran dan review pada lingkungan uji, lalu uji perangkat toko, VPS, backup/restore dan cutover secara terpisah sebelum penggunaan produksi.

## Verifikasi draf di browser lokal

Pada 2 Desember 2026, pengujian Chrome melalui `agent-browser` menggunakan akun CS, sesi, barang dan hasil pemeriksaan sintetis pada PostgreSQL sementara. Draf menampilkan jenis transaksi sementara, barang dan berat `1.23456789` gram. Saat koneksi browser disimulasikan terputus dan petugas memuat ulang draf, status dan data draf tersembunyi serta pesan kegagalan muncul. Setelah koneksi dipulihkan dan petugas memuat ulang, informasi draf tampil kembali. Pengujian ini tidak mencakup pengalihan CS melalui browser, transaksi final, pembayaran, review atau perangkat fisik.
