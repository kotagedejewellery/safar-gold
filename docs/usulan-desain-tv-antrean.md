# Usulan desain TV antrean Safar Gold

## Tujuan

Pelanggan dapat membaca panggilan dan nomor berikutnya dari jarak jauh pada TV lanskap tanpa scroll vertikal atau horizontal. Asumsi awal: TV 16:9 pada 1280×720 dan 1920×1080; perangkat sebenarnya dan jarak pandang perlu dikonfirmasi.

## Temuan

Pada gambar, header, tombol audio, judul, kartu dan harga disusun ke bawah; harga berada di bagian bawah sehingga terjadi scroll. Kartu dan latar memiliki bobot visual yang mirip, sementara ruang kosong dan judul mengurangi ruang untuk nomor. Implementasi mengatur tinggi minimum layar dan menambah konten setelahnya, sehingga viewport tidak menjadi batas tata letak. Sumber: [halaman TV](../src/routes/tv/+page.svelte), [panduan desain](../DESIGN.md).

## Arah yang diusulkan

Pertahankan identitas Atelier: navy, ivory hangat dan aksen champagne-gold. Gunakan header ringkas; dua panel yang sama penting untuk Logam Mulia dan Perhiasan; nomor panggilan terakhir sebagai elemen terbesar; hingga lima nomor berikutnya sebagai informasi sekunder; dan area harga yang terukur di bagian bawah. Tombol audio dan peringatan tetap jelas dan dapat digunakan. Pastikan pesan kosong menyatakan belum ada panggilan dan kondisi koneksi terputus jelas tanpa menampilkan antrean usang.

Gunakan area setinggi viewport dengan ukuran panel dan tipografi yang menyesuaikan ruang yang tersedia, disertai batas keterbacaan. Jangan sekadar menyembunyikan overflow karena informasi dapat terpotong. Jumlah harga dapat mencapai 20 dan teksnya panjang ([validasi harga](../src/lib/server/reference-prices.ts)); usulan untuk ruang terbatas adalah halaman harga yang berganti otomatis dengan indikator, sehingga setiap nilai utuh dapat terlihat. Periode pergantian, perlakuan nilai ekstrem, ukuran minimum, dan perangkat target harus disepakati dan diuji. Jika seluruh data tidak muat secara terbaca bahkan setelah dibagi, perlu tampilan lanjutan yang dirancang dengan jelas, bukan memotong data.

## Kriteria penerimaan

- Pada ukuran TV yang disepakati, seluruh panel utama, status dan kontrol terlihat tanpa scroll horizontal atau vertikal, termasuk pada keadaan kosong, data penuh dan gagal koneksi.
- Nomor panggilan dan antrean berikutnya tetap dapat dibaca dari jarak operasional; nomor panjang tidak terpotong.
- Semua harga terbit dapat dibaca utuh melalui halaman harga; tidak ada nama, satuan atau angka yang diam-diam hilang.
- Audio tetap bisa diaktifkan dengan keyboard dan memiliki status yang jelas. Jangan mengubah mekanisme pemanggilan, pembaruan atau hak akses tanpa keputusan terpisah.
- Verifikasi di browser pada 720p dan 1080p, termasuk data maksimum, ukuran teks panjang, zoom dan status error; kemudian uji pada TV dan jarak pandang nyata.

## Referensi dan batasan

Inspo menampilkan [Highlight](https://highlight.xyz) sebagai referensi geometri dan hierarki tipografi; gunakan gagasan hierarki saja dan pertahankan warna serta karakter Safar. Referensi ini bukan contoh sistem antrean. Usulan ini belum diimplementasikan atau diuji di TV.
