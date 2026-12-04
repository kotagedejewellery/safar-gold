# Analisis kios dan monitoring antrean

## Mekanisme dan akses saat ini

- **Kios `/kios`:** hanya akun berperan `kiosk`; pengguna tanpa sesi diarahkan ke `/login`. Admin membuat akun kios melalui `/admin/users`. Setelah login dengan akun kios, aplikasi mengarahkannya ke kios. Pelanggan memilih Logam Mulia atau Perhiasan, memperoleh nomor `LM-...` atau `P-...`, mencetak melalui dialog browser jika diperlukan, lalu menekan **Selesai** agar kios siap untuk pelanggan berikutnya. Cetak ulang sebelum selesai menggunakan nomor yang sama. Sumber: [load kios](../src/routes/kios/+page.server.ts), [halaman kios](../src/routes/kios/+page.svelte), [login](../src/routes/login/+page.svelte), [kelola akun](../src/routes/admin/users/+page.server.ts).
- **Petugas `/admin/antrean`:** admin dan CS mengelola antrean, memanggil dan memanggil ulang, serta mencatat tindakan seperti pembatalan atau tidak hadir sesuai hak akses. Sumber: [halaman petugas](../src/routes/admin/antrean/+page.server.ts), [status proyek](../SAFAR-STATUS.md).
- **Monitoring `/tv`:** halaman publik menampilkan panggilan terakhir dan hingga lima nomor menunggu untuk masing-masing jalur, serta harga acuan terbit. Antrean dan harga diperiksa setiap lima detik. Bila pembaruan gagal, nomor disembunyikan dan pesan gangguan ditampilkan. Sumber: [halaman TV](../src/routes/tv/+page.svelte), [query tampilan](../src/lib/server/queue.ts).
- **Audio:** petugas harus mengaktifkan suara panggilan pada halaman TV; browser dan perangkat harus menyediakan suara bahasa Indonesia. Panggilan yang terlewat ketika koneksi putus tidak diputar ulang otomatis; CS perlu memanggil ulang. Sumber: [audio TV](../src/routes/tv/QueueAudio.svelte).

Saat koneksi atau sesi kios tidak dapat dipastikan, pilihan dan nomor disembunyikan. Permintaan yang belum selesai dipertahankan untuk pemulihan tanpa meminta nomor baru. Tombol Petugas mengakhiri sesi kios dengan kata sandi, setelah permintaan selesai dan koneksi aktif. Sumber: [halaman kios](../src/routes/kios/+page.svelte).

Untuk mengaksesnya, gunakan hostname tempat aplikasi berjalan ditambah path di atas; hostname produksi dan status deployment aktual harus diverifikasi. Port 55440 yang disebut dalam dokumentasi adalah port database lokal, bukan alamat halaman web. Sumber: [deployment](deployment.md), [status proyek](../SAFAR-STATUS.md).

## Usulan tahap berikutnya

1. Uji perjalanan lengkap pada lingkungan uji: login kios, ambil kedua jenis nomor, cetak, selesai, panggil dari CS, dan verifikasi tampilan serta suara TV.
2. Tentukan perangkat kios, printer, browser, TV dan speaker; uji ukuran kertas, dialog cetak, keterbacaan, bahasa suara dan pemulihan koneksi pada perangkat nyata.
3. Sepakati SOP: siapa menyiapkan dan mengakhiri sesi kios, menangani tiket gagal cetak, melakukan panggil ulang, dan merespons saat koneksi terputus.
4. Setelah hasil uji, prioritaskan hanya celah yang menghambat operasional; tetapkan apakah monitoring memerlukan informasi tambahan atau akses terbatas sebelum mengubah tampilan publik.

## Batas analisis

Analisis ini berdasarkan pembacaan kode dan dokumentasi, bukan pengujian langsung. Sistem belum dinyatakan siap produksi; printer dan audio fisik belum tervalidasi. Sumber: [status proyek](../SAFAR-STATUS.md).
