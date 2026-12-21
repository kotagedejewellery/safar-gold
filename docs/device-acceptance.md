# Uji perangkat toko Safar Gold

Status: skenario disiapkan; belum ada hasil uji perangkat fisik. Lakukan pada lingkungan uji terpisah dengan data contoh, setelah perangkat dan browser dipilih. Jangan menganggap dialog cetak browser sebagai bukti tiket benar-benar tercetak.

Catat tanggal, petugas, lingkungan, model dan OS tiap perangkat, versi browser, jenis koneksi, langkah yang dijalankan, hasil aktual, kendala, dan bukti yang tidak memuat data pelanggan nyata.

Untuk penerimaan kios, TV dan printer:

1. Pada tablet kios, periksa logo, font, header, kedua kartu, modal Petugas, dan tombol sentuh dalam orientasi yang digunakan toko. Ambil nomor contoh dari setiap layanan dan periksa halaman konfirmasi.
2. Di TV, periksa seluruh panel dan harga tanpa scroll atau konten terpotong, termasuk saat antrean penuh dan harga panjang. Aktifkan suara, lakukan panggilan dan panggilan ulang dari CS, lalu dengarkan melalui speaker yang digunakan di toko.
3. Pada printer yang dipilih, tentukan ukuran kertas sesuai printer di dialog atau driver; aplikasi mengikuti ukuran halaman yang diberikan browser dan tidak dapat mendeteksi lebar cetak fisik secara otomatis. Cetak tiket contoh, ukur kecocokan dengan kertas dan periksa nomor, logo, keterbacaan, potongan serta header/footer browser. Nonaktifkan header/footer di pengaturan browser jika muncul. Catat model printer, ukuran kertas dan pengaturan yang berhasil.
4. Batalkan atau gagalkan cetak, lalu coba cetak ulang dan pastikan nomor tetap sama. Catat hasil aktual serta setiap perbedaan pada perangkat sebelum digunakan di toko.

Untuk halaman login pada tablet dan perangkat petugas, catat model dan browser lalu periksa tampilan saat layar diputar, keyboard virtual muncul, dan ukuran teks diperbesar. Coba autofill atau password manager yang digunakan toko, periksa agar kontrol kata sandi tidak tertutup, serta pastikan tombol dan pesan kesalahan tetap dapat dijangkau. Jika menggunakan screen reader, periksa pembacaan label, tombol tampilkan/sembunyikan dan pesan kesalahan. Gunakan akun uji dan catat hasil aktual; pemeriksaan ini belum dilakukan pada perangkat fisik.

| Skenario | Hasil yang diharapkan | Hasil aktual |
| --- | --- | --- |
| Pilih masing-masing jalur pada kios touchscreen | Satu nomor pada jalur yang dipilih muncul dan sesuai dengan tiket fisik. | Belum diuji |
| Isi nama panggilan di kios dengan papan ketik bawaan tablet | Papan ketik muncul dan tidak menutupi kolom maupun tombol "Ambil nomor"; nama kosong atau berisi angka ditolak; nama tidak tercetak di tiket dan tidak tampil di TV, tetapi tampil di meja CS. Catat model tablet dan browser. | Belum diuji |
| Cetak gagal atau dibatalkan | Petugas dapat mencetak ulang nomor yang sama; tidak tercipta nomor baru tanpa permintaan baru. Catat apa yang dapat dan tidak dapat dideteksi browser/printer. | Belum diuji |
| Kios kehilangan koneksi saat permintaan nomor | Kios menampilkan gangguan; setelah pulih, percobaan ulang atas permintaan yang sama tidak menggandakan nomor. | Belum diuji |
| CS yang sudah memilih meja memanggil lalu memanggil ulang nomor | TV menampilkan nomor beserta meja CS, dan speaker membacakan satu panggilan "silakan menuju" meja tersebut sesuai perangkat dan suara yang dipilih. Memulai sesi di meja yang sama tidak menambah pengumuman. | Belum diuji |
| TV/speaker kehilangan koneksi atau direstart | Gangguan terlihat; setelah pemulihan, panggilan ulang oleh CS terlihat dan terdengar. Jangan menganggap panggilan yang terlewat diputar ulang otomatis. | Belum diuji |
| TV portrait memutar video | Video terbit dimuat otomatis setelah restart, berubah setelah admin menerbitkan video baru, dan gangguan maupun permintaan memulai manual terlihat. Catat dukungan format dan suara perangkat. | Belum diuji |
| Dua meja dengan tablet CS dan pelanggan | Setiap tablet pelanggan hanya menampilkan nomor dan hasil untuk meja yang dipasangkan; pelepasan meja mengakhiri akses. | Belum diuji |
| Tablet pelanggan kehilangan koneksi, tertidur, lalu aktif kembali | Informasi disembunyikan ketika keadaan sesi tidak dapat dipastikan dan diperiksa ulang saat perangkat aktif; catat perilaku model dan browser aktual. | Belum diuji |
| Pemeriksaan barang dan langkah tertunda | CS dapat mencatat dan melanjutkan hasil untuk barang yang benar; tablet menampilkan hasil yang ditujukan kepada pelanggan tanpa catatan internal. | Belum diuji |
| Kamera 2 XRF dan 2 timbangan air: area layar dan pencahayaan | Langkah C2 di `docs/uji-coba-kamera-alat.md`: angka setiap alat terbaca diperbesar di tablet dan di foto bukti pada jam terang dan redup. | Belum diuji |
| Antrean alat dengan 4 meja bersamaan | Langkah C3 di `docs/uji-coba-kamera-alat.md`: unit tidak pernah dipakai dua meja, tawaran sesuai urutan paling lambat 10 detik, tawaran 60 detik berpindah, tablet menampilkan urutan yang sama. | Belum diuji |
| Timbangan, timbangan air dan XRF | Catat pembacaan dan ketelitian alat, lalu cocokkan dengan input manual dan tampilan tanpa pembulatan. Integrasi otomatis hanya diuji jika sudah disepakati dan dibuat. | Belum diuji |

Syarat kelulusan dan tindakan untuk setiap kegagalan ditetapkan bersama pengelola toko setelah model perangkat, browser, jaringan dan SOP dipilih. Jangan menggunakan hasil simulasi browser sebagai bukti perangkat fisik lulus.
