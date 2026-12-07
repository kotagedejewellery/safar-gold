# Pengalihan sesi pelayanan

Status: implementasi tersedia untuk pengujian lokal; kesiapan produksi dan perangkat fisik belum diverifikasi. Admin boleh mengalihkan sesi kepada CS lain bila penanggung jawab berhalangan. Catat admin, CS lama, CS baru dan waktu; putuskan akses tablet agar dipasangkan kembali. Data dan riwayat pelayanan tetap pada sesi yang sama.

Persiapan: operasi penulisan barang, pemeriksaan, draf, meja, pemasangan tablet dan foto mengunci kepemilikan sesi selama operasi. Fitur admin, riwayat dan pencabutan akses menggunakan satu transaksi; pengujian alur dan perangkat masih diperlukan.

## Batas implementasi

- Hanya admin yang dapat mencari sesi untuk pengalihan dan melakukan tindakan; penerima harus akun CS aktif. Hasil pencarian hanya menampilkan data yang diperlukan untuk mengenali sesi dan petugas.
- Pengalihan, pencabutan kode dan token tablet, dan pencatatan riwayat harus atomik. Operasi ulang dengan ID permintaan yang sama tidak membuat perubahan ganda; perubahan bersamaan memakai pemilik yang diharapkan agar tidak diam-diam menimpa pengalihan lain.
- Setelah pengalihan, CS baru dapat membuka data dan melanjutkan sesi, termasuk pemeriksaan tertunda, foto dan draf order. CS lama tidak lagi dapat membaca atau mengubah sesi. Riwayat lama mempertahankan identitas pencatat awal.
- Meja CS sebelumnya dilepas dan sambungan tablet sebelumnya tidak berlaku. CS baru menampilkan sesi di tablet mejanya sendiri melalui "Tampilkan di {meja}". Status tahap pelayanan bukan persetujuan atau pembayaran.
- Perubahan tidak memperkenalkan akses umum admin ke seluruh detail sesi dan tidak mengubah aturan pemeriksaan, harga, persetujuan, atau transaksi.

## Dampak yang harus ditangani

Operasi `service-items`, `inspection`, `item-photos`, `order-drafts`, `service-desks`, dan `customer-pairing` membaca pemilik sesi untuk mengizinkan penulisan. Penulisan tersebut mengunci baris sesi untuk diserialisasi dengan pengalihan. Pengujian bersamaan tetap diperlukan untuk memastikan penulisan CS lama tidak lolos setelah perpindahan. Gunakan urutan kunci yang konsisten dengan kunci foto dan antrean; uji tidak ada deadlock dan tidak ada perubahan parsial.

`openDraftOrder` dan `openServiceSession` telah disesuaikan agar CS penerima dapat melanjutkan sesi dan draf yang sudah ada tanpa mengubah identitas pembuat aslinya. Permintaan tertunda dari CS lama perlu memperoleh hasil yang jelas dan tidak boleh diterapkan sebagai CS baru.

## Kriteria pengujian

1. Admin mengalihkan sesi milik CS A ke CS B; data, foto, draf dan pemeriksaan tertunda tetap tersedia untuk B dan tidak tersedia untuk A.
2. Token perangkat dan kode yang dibuat sebelum pengalihan tidak dapat digunakan setelahnya; kode baru dari B berhasil menghubungkan tablet yang benar.
3. Riwayat memuat A, B, admin dan waktu; percobaan ulang dan dua pengalihan bersamaan tidak menggandakan atau menimpa hasil tanpa terdeteksi.
4. CS, Finance, kios dan pengguna tanpa sesi ditolak melakukan pengalihan; akun penerima yang bukan CS atau tidak aktif ditolak.
5. Uji pengalihan bersamaan dengan penambahan barang, catatan, foto, draf, perubahan tahap, penempatan meja dan pemasangan tablet. Verifikasi urutan commit dan penolakan akses lama, termasuk permintaan yang hasilnya belum pasti.
6. Uji halaman admin, kegagalan koneksi, pemuatan ulang, sesi dari hari sebelumnya dan dua meja. Terapkan migrasi hanya pada database lokal yang telah diverifikasi; target lain melalui prosedur deployment terencana.

## Hasil pengujian lokal

Tes integrasi mencakup pencarian khusus admin, penolakan penerima Finance dan CS nonaktif, akses foto dan pemeriksaan tertunda setelah pengalihan, pencabutan token dan kode yang belum digunakan, pemisahan tablet meja lain, percobaan ulang dan pengalihan bersamaan. Tes juga mengirim delapan operasi CS lama ketika perubahan kepemilikan belum selesai dan memeriksa penolakannya setelah perubahan tersimpan. Form admin telah diuji menggunakan respons simulasi; pengujian browser terhadap alur lengkap dan perangkat fisik masih diperlukan.

Pada 2 Desember 2026, pengujian browser dengan akun dan data sintetis pada PostgreSQL sementara mencakup pencarian sesi dan CS penerima, konfirmasi pengalihan, riwayat admin, draf oleh CS penerima, dan penolakan akses sesi untuk CS sebelumnya. Setelah perbaikan, daftar antrean menampilkan tombol mulai sesi untuk CS penerima dan tidak untuk CS sebelumnya. Pengujian ini tidak memasangkan tablet fisik dan tidak menguji transaksi atau pembayaran.

Pada pengujian otomatis berikutnya tanggal 2 Desember 2026, tiket diterbitkan melalui operasi kios, lalu sesi dengan dua barang, XRF tertunda, foto dan nota PDF sintetis dialihkan ke CS lain. Tes memeriksa pencabutan tablet lama dan akses petugas lama, akses berkas oleh CS penerima, kelanjutan XRF, serta tampilan dua barang dan hasil di tablet yang dipasangkan ulang. Tes terpisah memeriksa keputusan pemeriksaan, gangguan koneksi tablet dan batas akses HTTP foto serta nota. Tujuh file pengujian tersebut lulus (36 tes) pada PostgreSQL sementara dengan 37 migrasi. Pengujian browser satu perjalanan terpadu, perangkat fisik, dan audit keamanan menyeluruh belum dilakukan.
