# Kebijakan data pelanggan (CRM)

Status: ditetapkan Desember 2026 berdasarkan jawaban Safar dan rekomendasi tim pengembang.

## Akses

- CS hanya melihat pelanggan dari sesi yang ia layani sendiri. Tidak ada data pelanggan bersama antar-CS.
- Admin dan Finance tidak dapat membaca identitas pelanggan. Pengalihan sesi oleh admin memindahkan akses ke CS pengganti.
- NIK di daftar hanya dikirim dalam bentuk tersamar dan dibuka satu per satu oleh CS pemilik sesi.

## Data yang dicatat

- **Wajib** saat identitas disimpan: nama dan nomor HP (diperiksa setelah dinormalisasi, 9–15 digit).
- **Opsional**: NIK 16 digit.
- **Rekening pelanggan** (nama bank, nomor rekening, nama pemilik) dicatat CS pemilik sesi bila pelanggan menjual; ketiganya diisi bersamaan. Finance akan dapat melihatnya bersama fitur konfirmasi pembayaran; admin tidak.
- **Sumber mengenal Safar** dan **kepemilikan emas** memakai pilihan baku di `src/lib/intake-options.ts`, ditambah "Lainnya" dengan keterangan.
- **Kepemilikan emas** berarti asal-usul barang (milik pribadi, warisan, hadiah, milik keluarga). Bukti kepemilikan seperti nota atau surat bukan bagian dari isian ini; salinan nota dicatat terpisah sebagai dokumen sementara.

## Izin dihubungi lewat WhatsApp

- CS membacakan kalimat baku berikut, lalu mencatat jawaban pelanggan (Bersedia, Tidak bersedia, atau Belum ditanyakan):

  > Apakah Bapak/Ibu bersedia dihubungi Safar Gold melalui WhatsApp di nomor ini untuk pengiriman nota, informasi transaksi, dan informasi layanan? Izin ini dapat ditarik kapan saja melalui CS Safar Gold.

- Kalimat ini berversi (`2026-12-v1`, di `src/lib/whatsapp-consent.ts`). Mengubah kalimat wajib menaikkan versi.
- Setiap perubahan jawaban dicatat di `whatsapp_consent_events` beserta waktu, CS pencatat dan versi kalimat, termasuk penarikan izin. Riwayat tidak diubah atau dihapus oleh aplikasi.
- Izin dicatat per kunjungan. Jawaban kunjungan sebelumnya ditampilkan sebagai informasi, tetapi CS tetap menanyakan ulang.
- Izin hanya mencakup tujuan yang disebut dalam kalimat. Pesan promosi memerlukan izin terpisah.
- Jawaban dicatat oleh CS, belum dipilih sendiri oleh pelanggan di tablet. Bila Safar membutuhkan bukti yang lebih kuat, pola persetujuan di tablet (seperti persetujuan pemeriksaan) dapat dipakai.

## Hak pelanggan atas datanya (UU 27/2022 tentang Pelindungan Data Pribadi)

- **Melihat dan memperbaiki**: CS membuka sesi pelanggan dan memperbarui identitasnya.
- **Menarik izin WhatsApp**: CS mengubah jawaban menjadi "Tidak bersedia"; perubahan tercatat di riwayat.
- **Menghapus identitas**: di menu Pelanggan, CS memilih "Hapus identitas atas permintaan pelanggan", mengisi alasan, lalu mengonfirmasi. Nama, nomor HP, NIK, izin WhatsApp dan rekening dihapus permanen dari semua sesi pelanggan tersebut yang ditangani CS itu. Permintaan dicatat di `identity_erasure_events` tanpa data pribadi. Data barang, pemeriksaan, foto dan dokumen tidak ikut terhapus.
- Setelah transaksi tersedia, penghapusan harus mempertahankan data yang wajib disimpan menurut aturan; alur ini perlu ditinjau ulang saat itu.
