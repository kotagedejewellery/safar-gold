# Layar video TV portrait

Status: implementasi awal tersedia; pengujian perangkat dan kesiapan produksi belum selesai.

## Kebutuhan yang disepakati

Pengelola mengunggah dan mengatur video dari admin. TV portrait menampilkan video yang dipilih secara otomatis, terpisah dari layar antrean. Pengelolaan video di perangkat TV secara manual tidak memenuhi pilihan ini. Perangkat dan konten video belum ditetapkan.

## Rancangan tahap awal

- Admin mengunggah video, memeriksa hasil unggahan, lalu menerbitkan satu video aktif. Video baru tidak mengganti video aktif sebelum diterbitkan. Halaman TV memeriksa perubahan secara berkala dan memuat video aktif; setelah halaman atau perangkat dimulai ulang, video aktif kembali dicari dari server.
- Hanya admin dapat mengunggah dan menerbitkan; endpoint TV hanya menyediakan video yang memang dipublikasikan. Video dan nama file harus diperlakukan sebagai konten publik setelah diterbitkan. Jika tidak ada video atau server tidak dapat diakses, layar menyampaikan keadaan tersebut tanpa mengklaim video sedang diputar.
- Simpan metadata, identitas penerbit, waktu penerbitan, dan versi dalam PostgreSQL; simpan file pada penyimpanan persisten di server yang tidak dapat diakses langsung sebagai direktori publik. Gunakan identifier acak, validasi format dan ukuran di server, batasi kapasitas dan tangani unggahan terputus. Verifikasi video yang telah tersimpan sebelum aktivasi. Perubahan yang hasilnya belum pasti perlu dapat diperiksa tanpa menerbitkan video dua kali.
- Jika file disimpan dalam volume Docker, volume harus dipasang dengan izin yang sesuai dan dicadangkan ke lokasi terpisah bersama metadata; volume bukan backup. Definisikan perlakuan file tak terpakai, kapasitas, dan retensi sebelum menghapus file apa pun. Jangan melakukan penghapusan data atau volume sebagai bagian deploy.
- Gunakan HTTP range untuk mendukung pencarian dan pembacaan video tanpa memuat seluruh file ke memori. Batasi request ke format range yang didukung dan uji respons parsial serta error. Penerbitan bersamaan harus mendeteksi perubahan versi agar admin tidak tanpa sengaja menimpa pilihan terbaru.
- Mulai pemutaran tanpa suara bila browser memerlukan itu untuk autoplay; jangan menyatakan audio didukung sebelum diuji pada TV dan speaker. Tampilkan pilihan pemulihan jika autoplay ditolak. Video contoh Bumi Emas hanya referensi alur dan bukan konten Safar yang boleh dipublikasikan secara otomatis.

## Kriteria verifikasi

1. Admin dapat mengunggah dan menerbitkan video valid, serta mengetahui video yang sedang aktif. CS, Finance, kios dan pengguna anonim tidak dapat mengunggah atau menerbitkan.
2. TV memutar video aktif, beralih ketika versi berubah, dan kembali menampilkan video setelah halaman dimuat ulang. Uji kondisi video belum tersedia, file rusak, koneksi terputus, autoplay ditolak dan unggahan terputus.
3. Uji file terlalu besar atau salah format, request lintas origin, penerbitan bersamaan, respons byte range, dan pemulihan file bersama metadata. Migrasi hanya dijalankan otomatis pada database lokal yang telah diverifikasi.
4. Uji responsivitas dan browser desktop terlebih dahulu, lalu uji pada model TV/player, jaringan dan audio toko yang sebenarnya. Catat keterbatasan dan hasil aktual pada panduan penerimaan perangkat.

Batas awal adalah satu video aktif dan unggahan MP4 maksimum 50 MiB. Server memeriksa header MP4 dan ukuran, bukan keseluruhan codec atau keutuhan video; admin perlu memeriksa pratinjau sebelum menerbitkan. Daftar menampilkan hingga 50 unggahan terbaru. Pemutaran dimulai dengan suara dimatikan dan pengelolaan retensi belum tersedia. Jika hasil unggahan belum pasti, gunakan tab yang sama untuk mencoba ulang dengan file yang sama atau memeriksa dan menghentikan permintaan; identitas permintaan disimpan di sessionStorage dan tidak berpindah ke tab lain. Server memeriksa hash isi dan menolak file yang berbeda. File sementara atau file yatim setelah gangguan server perlu ditangani secara terencana; tidak ada pembersihan otomatis. Kesesuaian format, retensi, kapasitas dan suara harus ditentukan untuk perangkat dan lingkungan produksi.

## Konten TV: tata letak bebas dan penghapusan konten (Desember 2026)

- Menu admin: **Layar TV → Konten TV** (`/admin/video`). Pustaka berisi video MP4, gambar JPG/PNG/WebP, dan link (YouTube, Vimeo, link langsung). Jenis konten lain belum didukung.
- Tata letak punya orientasi **mendatar 16:9** atau **tegak 9:16**. Templat (Penuh, Belah kiri-kanan, Belah atas-bawah, Utama + samping, Utama + 2 samping, Grid 2 × 2, Utama + pita bawah, Tiga baris) menjadi titik awal. Zona bisa dibagi kiri-kanan atau atas-bawah, dihapus, diatur dengan angka (kiri, atas, lebar, tinggi dalam persen), digeser, atau diubah ukurannya dengan menyeret sudut di pratinjau. Setiap perubahan zona menjadikan tata letak **Kustom**.
- Batas: 1–6 zona, setiap zona minimal 5% lebar dan tinggi, berada di dalam layar dan tidak bertumpuk. Setiap zona maksimal 30 konten, video tampil di paling banyak 2 zona, dan paling banyak 10 tata letak tersimpan. Server menolak tata letak yang melanggar batas (`areas`, `overlap`, `orientation`, `zones`).
- Salinan yang terbit menyimpan orientasi dan zonanya sendiri (migrasi `088_tv_free_layouts.sql`, tambahan kolom tanpa mengubah data lama). Tata letak lama tanpa zona sendiri tetap memakai zona templatnya. Layar TV menampilkan tata letak tegak di TV mendatar (dan sebaliknya) di tengah layar dengan bidang kosong di sisinya.
- Konten pustaka selalu dapat dihapus. Konten yang masih dipakai hanya dihapus setelah konfirmasi yang menyebut tata letak dan tayangan yang memakainya. Konten dikeluarkan dari setiap tata letak (versinya naik) dan dari tayangan (versi tayangan naik dan TV berganti dalam 10 detik), lalu file dihapus permanen. Selama ada perubahan tata letak yang belum disimpan, penghapusan konten yang sedang dipakai ditolak sampai perubahan disimpan atau dibatalkan. Pustaka dapat disaring per jenis, nama dan "Hanya yang tidak terpakai", dan beberapa konten dapat dipilih lalu dihapus sekaligus.
