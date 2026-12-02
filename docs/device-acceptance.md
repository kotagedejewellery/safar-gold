# Uji perangkat toko Safar Gold

Status: skenario disiapkan; belum ada hasil uji perangkat fisik. Lakukan pada lingkungan uji terpisah dengan data contoh, setelah perangkat dan browser dipilih. Jangan menganggap dialog cetak browser sebagai bukti tiket benar-benar tercetak.

Catat tanggal, petugas, lingkungan, model dan OS tiap perangkat, versi browser, jenis koneksi, langkah yang dijalankan, hasil aktual, kendala, dan bukti yang tidak memuat data pelanggan nyata.

| Skenario | Hasil yang diharapkan | Hasil aktual |
| --- | --- | --- |
| Pilih masing-masing jalur pada kios touchscreen | Satu nomor pada jalur yang dipilih muncul dan sesuai dengan tiket fisik. | Belum diuji |
| Cetak gagal atau dibatalkan | Petugas dapat mencetak ulang nomor yang sama; tidak tercipta nomor baru tanpa permintaan baru. Catat apa yang dapat dan tidak dapat dideteksi browser/printer. | Belum diuji |
| Kios kehilangan koneksi saat permintaan nomor | Kios menampilkan gangguan; setelah pulih, percobaan ulang atas permintaan yang sama tidak menggandakan nomor. | Belum diuji |
| CS memanggil lalu memanggil ulang nomor | TV menampilkan nomor dan speaker membacakan panggilan sesuai perangkat dan suara yang dipilih. | Belum diuji |
| TV/speaker kehilangan koneksi atau direstart | Gangguan terlihat; setelah pemulihan, panggilan ulang oleh CS terlihat dan terdengar. Jangan menganggap panggilan yang terlewat diputar ulang otomatis. | Belum diuji |
| TV portrait memutar video | Video terbit dimuat otomatis setelah restart, berubah setelah admin menerbitkan video baru, dan gangguan maupun permintaan memulai manual terlihat. Catat dukungan format dan suara perangkat. | Belum diuji |
| Dua meja dengan tablet CS dan pelanggan | Setiap tablet pelanggan hanya menampilkan nomor dan hasil untuk meja yang dipasangkan; pelepasan meja mengakhiri akses. | Belum diuji |
| Tablet pelanggan kehilangan koneksi, tertidur, lalu aktif kembali | Informasi disembunyikan ketika keadaan sesi tidak dapat dipastikan dan diperiksa ulang saat perangkat aktif; catat perilaku model dan browser aktual. | Belum diuji |
| Pemeriksaan barang dan langkah tertunda | CS dapat mencatat dan melanjutkan hasil untuk barang yang benar; tablet menampilkan hasil yang ditujukan kepada pelanggan tanpa catatan internal. | Belum diuji |
| Timbangan, timbangan air dan XRF | Catat pembacaan dan ketelitian alat, lalu cocokkan dengan input manual dan tampilan tanpa pembulatan. Integrasi otomatis hanya diuji jika sudah disepakati dan dibuat. | Belum diuji |

Syarat kelulusan dan tindakan untuk setiap kegagalan ditetapkan bersama pengelola toko setelah model perangkat, browser, jaringan dan SOP dipilih. Jangan menggunakan hasil simulasi browser sebagai bukti perangkat fisik lulus.
