# Daftar periksa grand opening Safar Gold

Untuk Manager Safar. Daftar ini merangkum hal yang masih perlu disiapkan Safar sebelum sistem baru dipakai melayani pelanggan. Isinya hanya hal yang sudah tercatat di dokumen proyek; tidak ada aturan atau keputusan baru di sini.

Arti status:

- **Menunggu Safar**: bahan atau keputusan dari Safar belum diterima.
- **Belum diuji**: fitur sudah ada di sistem, tetapi belum dicoba dengan perangkat asli di toko.
- **Perlu keputusan**: pemilik sistem perlu memilih sebelum sistem dipakai.

Centang setiap baris setelah selesai, lalu catat tanggal dan siapa yang memeriksa.

## Bahan resmi dan aturan

| Selesai | Yang disiapkan | Status | Siapa | Di mana di sistem |
| --- | --- | --- | --- | --- |
| [ ] | Rumus resmi harga beli dan jual emas | Menunggu Safar. Sampai rumus disahkan, CS mengisi nominal tiap barang secara manual dan admin menerbitkan harga acuan secara manual. | Pemilik Safar mengesahkan; pengembang menerapkan | Rincian transaksi di sesi CS; Harga acuan |
| [ ] | Naskah resmi persetujuan pemeriksaan barang, akad jual beli, dan pernyataan asal barang | Menunggu Safar. Tanpa akad (dan pernyataan asal barang untuk pelanggan yang menjual), CS tidak dapat mengajukan rincian ke Finance. | Safar menyiapkan redaksi; admin menetapkan | Pengelolaan → Naskah persetujuan |
| [ ] | Contoh invoice pelanggan, invoice internal, berita acara serah terima (BAST) dan akad | Menunggu Safar. Sistem sudah membuat nomor invoice internal sementara dan BAST dalam PDF; bentuk resminya menunggu contoh dari Safar. | Safar menyerahkan contoh; pengembang menyesuaikan | Pembayaran (Finance) dan dokumen sesi CS |
| [ ] | SOP pemeriksaan barang dan SOP di toko | Menunggu Safar. SOP fisik perlu disahkan; syarat lulus uji perangkat juga ditetapkan setelah SOP dipilih. | Manager Safar | Di luar sistem; dipakai saat uji perangkat |

## Perangkat toko

Semua skenario di [uji perangkat toko](device-acceptance.md) masih berstatus belum diuji. Setiap perangkat diuji dengan data contoh, dan hasilnya dicatat di dokumen itu.

| Selesai | Perangkat | Status | Siapa | Di mana di sistem |
| --- | --- | --- | --- | --- |
| [ ] | Tablet kios dan printer tiket antrean | Belum diuji. Ukuran kertas mengikuti pengaturan printer; hasil cetak fisik belum pernah dicoba. | Safar memilih perangkat; petugas menguji | Akun Kios di Administrasi → Pengguna; kios di `/kios` |
| [ ] | TV antrean dan speaker | Belum diuji. Tampilan, panggilan suara ke meja, dan pemulihan setelah koneksi terputus perlu didengar dan dilihat di toko. | Safar memilih perangkat; petugas menguji | TV membuka `/tv` |
| [ ] | TV portrait untuk video | Belum diuji. | Safar memilih perangkat; admin mengunggah video | Media → Video TV; TV membuka `/tv/video` |
| [ ] | Tablet pelanggan di setiap meja dan perangkat CS | Belum diuji. | Safar memilih perangkat; admin memasang akun tablet di meja | Administrasi → Pengguna dan Meja & tablet |
| [ ] | Timbangan, timbangan air dan XRF | Belum diuji. Pembacaan alat perlu dicocokkan dengan angka yang diisi CS. | Safar | Meja & tablet → Alat uji |
| [ ] | Kamera alat dan mini PC kamera | Belum diuji. Perlu mini PC dan kamera dengan alamat IP tetap di jaringan toko. | Safar menyediakan; pemasang perangkat memasang ([panduan pemasangan](../deploy/kamera/README.md)) | Uji di `/uji-kamera`, lalu daftarkan di Alat uji |
| [ ] | Akses DNS `kamera.safargold.com` | Menunggu Safar. Perlu akses pengelola DNS safargold.com dan, bila diperlukan, akses admin router toko. | Pemilik domain safargold.com | Di luar sistem |

## Akun dan layanan

| Selesai | Yang disiapkan | Status | Siapa | Di mana di sistem |
| --- | --- | --- | --- | --- |
| [ ] | Nama dan email admin pertama | Menunggu Safar. Akun admin pertama dibuat sekali dari server. | Safar menentukan; pengembang membuatnya | Server ([panduan deployment](deployment.md)) |
| [ ] | Daftar CS dan Finance yang mendapat akun | Menunggu Safar. | Manager Safar | Administrasi → Pengguna |
| [ ] | Kunci layanan data pasar (MetalpriceAPI untuk emas dunia, Firecrawl untuk harga Antam) dengan kuota yang cukup | Perlu dipastikan. Tanpa kunci, panel data pasar menyatakan sumbernya tidak diambil. | Pemilik akun layanan; pengembang memasang di server | Pengelolaan → Harga acuan, panel Data pasar |

## Keputusan pemilik sistem

| Selesai | Keputusan | Status | Di mana tercatat |
| --- | --- | --- | --- |
| [ ] | Siapa yang boleh mengakses data pelanggan yang sensitif | Perlu keputusan | [Peta akses](access-matrix.md) |
| [ ] | Tempat penyimpanan backup di luar server dan jadwalnya | Perlu keputusan. Backup database dan video di luar server, lengkap dengan uji pemulihan, wajib ada sebelum peralihan. | [Panduan deployment](deployment.md), [backup dan restore](backup-restore.md) |
| [ ] | Migrasi data dari sistem lama | Menunggu Safar. Langkah pertamanya pemeriksaan hanya-baca atas salinan database lama, jadi perlu akses ke database itu atau salinannya. | [Rencana implementasi](../specs/safar-gold-implementation-plan.md), Tahap 6 |
| [ ] | Waktu peralihan dari sistem lama ke sistem baru | Perlu keputusan | [Panduan deployment](deployment.md) |
