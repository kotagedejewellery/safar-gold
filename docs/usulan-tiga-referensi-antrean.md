# Usulan penerapan tiga referensi antrean Safar Gold

## Arah visual

Adaptasi tiga gambar referensi pengguna ke kios dan TV: navy, ivory dan emas Safar, judul serif yang terukur, nomor dengan sans-serif tebal, bidang kontras dan area sentuh yang besar. Pertahankan logo dan pola watermark proyek. Referensi adalah arah visual, sedangkan angka, waktu, harga dan status di gambar adalah contoh, bukan data aplikasi.

## Kios: pilihan layanan

Gunakan dua kartu setara dengan ruang untuk foto Logam Mulia dan Perhiasan, nama layanan dan tindakan yang jelas. Gambar produk akan disediakan pengguna; sampai tersedia, pertahankan ikon yang ada, tanpa menganggap gambar referensi sebagai aset produk. Teks penjelasan jenis layanan pada referensi perlu dikonfirmasi Safar sebelum dipublikasikan. Seluruh kartu tetap menjadi satu target sentuh dan alur penerbitan serta pemulihan nomor tetap dipertahankan. Sumber: [halaman kios](../src/routes/kios/+page.svelte).

## Kios: tiket

Adaptasi bentuk tiket, ukuran nomor, garis pemisah dan tata letak tindakan. Pertahankan nomor, jalur, tanggal, status dan petunjuk cetak ulang. Referensi menyatakan perintah cetak terkirim, tetapi saat ini sistem hanya membuka dialog cetak browser dan tidak mengetahui apakah kertas tercetak. Gunakan petunjuk netral dan pertahankan tombol cetak serta Selesai tanpa mengklaim keberhasilan cetak. Sumber: [halaman kios](../src/routes/kios/+page.svelte).

## TV antrean

Adaptasi panel dua jalur, warna terang/gelap yang relevan dengan status, angka besar, kotak nomor menunggu, status audio dan strip harga. Pertahankan batas satu viewport tanpa scroll serta rotasi harga saat data banyak. Sistem menampilkan panggilan terakhir, bukan status pemanggilan langsung yang dapat dipastikan sedang berlangsung; gunakan label yang sesuai. Endpoint publik hanya mengirim jalur, nomor dan status, sehingga meja CS pada referensi belum dapat ditampilkan sebagai fakta. Perlu perancangan dan pengujian terpisah jika Safar ingin menambahkan informasi meja. Sumber: [halaman TV](../src/routes/tv/+page.svelte), [query antrean publik](../src/lib/server/queue.ts), [endpoint](../src/routes/api/queue-display/+server.ts).

## Validasi dan urutan

1. Setelah arah disepakati, implementasikan tata letak dan states yang memakai data yang tersedia, tanpa menunggu foto dan tanpa mengubah perilaku transaksi.
2. Uji kedua jalur, retry, koneksi terputus, cetak ulang, akses petugas dan keyboard; pertahankan print CSS untuk tiket fisik.
3. Uji TV pada 720p dan 1080p, jumlah antrean dan harga maksimum, tanpa scroll atau konten terpotong, serta suara dan status koneksi.
4. Saat foto disediakan, sesuaikan crop dan kontras teks, kemudian uji tablet dan perangkat TV/printer/speaker fisik.

Analisis ini berdasarkan gambar dan pembacaan kode; belum ada perubahan aplikasi atau pengujian perangkat untuk usulan ini.
