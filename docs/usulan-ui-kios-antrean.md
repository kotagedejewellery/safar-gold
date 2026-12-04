# Usulan peningkatan desain kios antrean

## Tujuan

Membantu pelanggan memilih jalur dan memahami tindakan setelah nomor diberikan, dengan tampilan yang lebih tegas dan tetap sesuai identitas Safar Gold. Analisis didasarkan pada dua gambar yang diberikan dan [implementasi kios](../src/routes/kios/+page.svelte), bukan pengujian pelanggan atau perangkat fisik.

## Temuan

- Dua kartu pilihan besar dan sama penting, sehingga mudah disentuh. Namun label belum menjelaskan kategori untuk pelanggan yang ragu; teks aksi yang sama pada kedua kartu menambah pengulangan.
- Nomor tiket menonjol, tetapi tombol `Selesai` belum menjelaskan bahwa tindakan ini mengembalikan kios ke layar awal untuk pelanggan berikutnya. Pencetakan menggunakan dialog browser; penekanan tombol tidak membuktikan bahwa tiket tercetak.
- Logo, ivory, navy, emas dan watermark sudah memberikan konsistensi dengan [DESIGN.md](../DESIGN.md). Perbedaan antara permukaan latar dan kartu cukup halus pada gambar, sehingga pilihan bisa dibuat lebih mudah dikenali.
- Instruksi jika cetak gagal berada di bawah tombol dan relatif kecil; perlu lebih mudah ditemukan sebelum pelanggan menekan Selesai.

## Usulan

1. Pada layar pilihan, pertahankan dua kartu yang sama penting, tetapi tingkatkan perbedaan permukaan, tipografi dan affordance sentuh. Gunakan ikon dan elemen Safar yang sudah ada, bukan dekorasi tambahan yang mengganggu.
2. Bila Safar mengonfirmasi perbedaan kategori, tambahkan deskripsi singkat di bawah masing-masing nama layanan. Jangan menebak jenis barang atau cakupan transaksi.
3. Pada tiket, pertahankan nomor sebagai fokus utama dan perjelas instruksi menunggu. Jelaskan di dekat `Selesai` bahwa tombol mengembalikan kios ke layar awal; jangan mengklaim pelayanan selesai atau cetak berhasil.
4. Dekatkan instruksi gagal cetak dengan tindakan cetak, dengan ukuran teks dan kontras yang nyaman dibaca. Pertahankan kemampuan cetak ulang sebelum selesai.
5. Perkuat status sedang memproses dan gangguan dengan pesan yang jelas serta tetap menjaga permintaan yang belum pasti. Tidak mengubah retry, pembuatan tiket, akses petugas, atau logika cetak.

## Kriteria validasi

Uji tampilan landscape dan portrait pada ukuran tablet yang disepakati; seluruh tombol utama mudah dijangkau dan terbaca, fokus keyboard terlihat, dan teks tidak terpotong. Uji dua jalur, layar tiket, Batal dan percobaan ulang, gangguan koneksi, ukuran teks besar, dialog cetak browser serta cetak fisik. Perubahan desain tidak boleh membuat nomor baru saat cetak ulang atau menandai transaksi/layanan selesai.

## Referensi

[Everlane](https://everlane.com), hasil pencarian Inspo, digunakan sebagai referensi ketenangan tipografi dan hierarki warna hangat. Ini bukan referensi sistem antrean; struktur dan perilaku tetap mengikuti kebutuhan kios dan merek Safar.
