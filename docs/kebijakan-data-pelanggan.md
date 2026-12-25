# Kebijakan data pelanggan (CRM)

Status: ditetapkan Desember 2026 berdasarkan jawaban Safar dan rekomendasi tim pengembang.

## Akses

- CS hanya melihat pelanggan dari sesi yang ia layani sendiri. Tidak ada data pelanggan bersama antar-CS.
- Admin dan Finance tidak dapat membaca NIK maupun nomor HP. Finance melihat nama pelanggan pada pengajuan pembayaran; admin tidak. Pengalihan sesi oleh admin memindahkan akses ke CS pengganti.
- NIK di daftar hanya dikirim dalam bentuk tersamar dan dibuka satu per satu oleh CS pemilik sesi.
- Nama panggilan yang diketik pelanggan di kios (mis. "Bu Rina", maks. 30 huruf) hanya untuk sapaan: dilihat CS dan admin di daftar Nomor hari ini, serta CS di meja dan header sesinya. Nama tidak dicetak di tiket, tidak tampil di TV atau suara panggilan, dan tidak dibaca kembali oleh kios. Nama tersimpan bersama nomor antrean dan ikut terhapus saat identitas pelanggan dihapus atas permintaan.
- Detail pelanggan (menu Pelanggan dan nama di header sesi) hanya untuk CS pemilik sesi dan hanya-baca. NIK dikirim tersamar, nomor rekening hanya empat digit terakhir, dan nominal ringkasan hanya dari pembayaran yang sudah dikonfirmasi Finance.

## Data yang dicatat

- **Wajib** saat identitas disimpan: nama dan nomor HP (diperiksa setelah dinormalisasi, 9–15 digit).
- **Opsional**: NIK 16 digit.
- **Rekening pelanggan** (nama bank, nomor rekening, nama pemilik) dicatat CS pemilik sesi bila pelanggan menjual; ketiganya diisi bersamaan. Finance melihatnya hanya pada pengajuan pembayaran kepada pelanggan, untuk mengonfirmasi transfer; admin tidak. Tablet di meja pelanggan menampilkannya lengkap hanya saat pelanggan diminta memeriksa datanya dan rincian transaksi; setelah pelanggan menjawab rincian itu, hanya empat digit terakhir.
- **Sumber mengenal Safar** dan **kepemilikan emas** memakai pilihan baku di `src/lib/intake-options.ts`, ditambah "Lainnya" dengan keterangan.
- **Kepemilikan emas** berarti asal-usul barang (milik pribadi, warisan, hadiah, milik keluarga). Bukti kepemilikan seperti nota atau surat bukan bagian dari isian ini; salinan nota dicatat terpisah sebagai dokumen sementara.

## Izin dihubungi lewat WhatsApp

- CS membacakan kalimat baku berikut, lalu mencatat jawaban pelanggan (Bersedia, Tidak bersedia, atau Belum ditanyakan):

  > Apakah Bapak/Ibu bersedia dihubungi Safar Gold melalui WhatsApp di nomor ini untuk pengiriman nota, informasi transaksi, dan informasi layanan? Izin ini dapat ditarik kapan saja melalui CS Safar Gold.

- Kalimat ini berversi (`2026-12-v1`, di `src/lib/whatsapp-consent.ts`). Mengubah kalimat wajib menaikkan versi.
- Setiap perubahan jawaban dicatat di `whatsapp_consent_events` beserta waktu, CS pencatat dan versi kalimat, termasuk penarikan izin. Riwayat tidak diubah atau dihapus oleh aplikasi.
- Izin dicatat per kunjungan. Jawaban kunjungan sebelumnya ditampilkan sebagai informasi, tetapi CS tetap menanyakan ulang.
- Izin hanya mencakup tujuan yang disebut dalam kalimat. Pesan promosi memerlukan izin terpisah.
- Jawaban dapat dicatat CS dari jawaban lisan, atau dipilih sendiri oleh pelanggan di tablet: CS menekan "Minta konfirmasi di tablet" setelah identitas disimpan. Pelanggan memeriksa nama, nomor HP dan NIK tersamar; bila datanya benar, pelanggan menjawab pertanyaan WhatsApp dengan kalimat versi yang sama. Jawaban dari tablet tercatat di riwayat dengan akun tablet dan identitas permintaannya, lalu menjadi jawaban sesi. Bila pelanggan memilih "Perlu diperbaiki", tidak ada jawaban WhatsApp yang dicatat karena pertanyaannya menyebut nomor yang salah; CS memperbaiki data lalu meminta konfirmasi ulang.
- Konfirmasi identitas berlaku untuk versi data yang ditampilkan. Setiap perubahan identitas sesudahnya, termasuk penghapusan atas permintaan, membuat konfirmasi tidak berlaku dan CS perlu meminta ulang. Permintaan dan jawaban konfirmasi tidak menyimpan data pribadi.

## Hak pelanggan atas datanya (UU 27/2022 tentang Pelindungan Data Pribadi)

- **Melihat dan memperbaiki**: CS membuka sesi pelanggan dan memperbarui identitasnya.
- **Menarik izin WhatsApp**: CS mengubah jawaban menjadi "Tidak bersedia"; perubahan tercatat di riwayat.
- **Menghapus identitas**: di menu Pelanggan, CS membuka "Lihat detail" lalu memilih "Hapus identitas atas permintaan pelanggan", mengisi alasan, lalu mengonfirmasi. Nama, nama panggilan dari kios, nomor HP, NIK, izin WhatsApp dan rekening dihapus permanen dari semua sesi pelanggan tersebut yang ditangani CS itu. Permintaan dicatat di `identity_erasure_events` tanpa data pribadi. Data barang, pemeriksaan, foto dan dokumen tidak ikut terhapus.
- Setelah transaksi tersedia, penghapusan harus mempertahankan data yang wajib disimpan menurut aturan; alur ini perlu ditinjau ulang saat itu.
