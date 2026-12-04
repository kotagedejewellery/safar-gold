# Usulan ikon SVG kios dan TV

## Kondisi

Kartu kios memakai foto yang diberikan pengguna, logo Safar serta panah teks pada tindakan; tombol petugas, cetak, visibilitas kata sandi dan coba lagi masih berbentuk teks. TV sudah memiliki SVG batangan dan cincin, sementara kontrol suara masih teks. Admin menggunakan SVG inline dengan `viewBox` 24 dan `currentColor`; `package.json` belum memuat pustaka ikon. Sumber: [kios](../src/routes/kios/+page.svelte), [TV](../src/routes/tv/+page.svelte), [audio](../src/routes/tv/QueueAudio.svelte), [admin](../src/routes/admin/+layout.svelte), [package](../package.json).

## Usulan

Pilih ikon garis bergaya Lucide, selaras dengan SVG admin, dan simpan hanya SVG yang benar-benar dipakai; pertahankan atribusi dan lisensi yang berlaku. Lucide menyediakan ikon SVG dan lisensi ISC, dengan ketentuan MIT tambahan untuk ikon turunan Feather: [katalog](https://lucide.dev/icons), [lisensi](https://lucide.dev/license/).

| Tempat | Fungsi | Ikon |
| --- | --- | --- |
| Kios | Petugas | user-round |
| Kios | Ambil nomor / Selesai | arrow-right |
| Kios | Cetak nomor | printer |
| Kios | Tampilkan / sembunyikan kata sandi | eye / eye-off, mengikuti tindakan |
| Kios | Coba lagi | rotate-ccw |
| Kios | Koneksi terputus / kesalahan | wifi-off / circle-alert jika sesuai pesan |
| TV | Jalur Logam Mulia / Perhiasan | Pertahankan dan seragamkan SVG batangan / cincin yang ada |
| TV | Aktifkan / nonaktifkan suara | volume-2 / volume-x, mengikuti tindakan |
| TV | Belum ada panggilan | clock opsional, dengan label status |
| TV | Gangguan koneksi | wifi-off, disertai pesan |

Gunakan `currentColor`, garis senada, label teks, ukuran responsif dan target sentuh yang ada. SVG pendamping teks menggunakan `aria-hidden`; status tidak bergantung pada warna atau ikon saja. Jangan menampilkan ikon cek cetak berhasil atau panggilan aktif yang belum diketahui sistem. Foto dan logo tetap dipertahankan.

## Validasi

Uji ikon, ukuran dan kontras pada tablet dan TV, fokus keyboard dan nama aksesibel, seluruh keadaan audio/koneksi, serta layout TV tanpa scroll pada resolusi yang disepakati. Analisis ini tidak mengubah kode atau memverifikasi perangkat fisik.
