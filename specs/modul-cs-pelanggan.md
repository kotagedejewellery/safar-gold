# Modul pelayanan CS dan tablet pelanggan: kebutuhan V1

Status: kebutuhan disusun 18 Desember 2026 dari catatan tangan pemilik, keputusan pemilik, nota pembelian toko emas lain (referensi struktur) dan contoh layar akad di tablet (referensi). Tahap A (UI/UX) dan Tahap B (server dan data, migrasi 075–081) selesai 18 Desember 2026 dengan usulan bawaan P1–P14 (bagian 10). Alamat pelanggan (opsional, diisi CS, dicetak pada invoice) ditambahkan dengan migrasi 081; foto bukti kamera alat menyimpan gambar penuh beserta area layar alat saat diambil (migrasi 082), tablet menampilkan potongannya. Akad pelanggan membeli dipisahkan dari akad pelanggan menjual (migrasi 083). Harga beli logam mulia wajib mengikuti Harga acuan, dan pelanggan dapat memilih lewat kalkulator di tablet (migrasi 084, bagian 9a). Rekening Safar untuk pembelian dengan transfer diisi admin (migrasi 085, bagian 9b). Barang dapat dihapus sebelum persetujuan pelanggan, dengan alasan saat pelanggan menjual (migrasi 086–087, bagian 9c). Keputusan pemilik 18 Desember 2026 untuk P2, P11, P13, cara bayar dan alamat tercatat di bagian 8 dan 10; teks resmi memakai redaksi rekomendasi yang disediakan di halaman Naskah (tombol "Pakai teks rekomendasi"). Tahap C: panduan kamera, konfigurasi `deploy/kamera` dan daftar uji di toko sudah disiapkan; uji area layar, pencahayaan dan antrean 4 meja di toko belum dilakukan.

Dokumen ini melengkapi [inspection-consent.md](inspection-consent.md) dan [safar-gold-rebuild-v1.md](safar-gold-rebuild-v1.md). Bila bertentangan, dokumen ini yang berlaku untuk alur jual perhiasan.

## 1. Keputusan yang sudah ditetapkan pemilik

| No | Pertanyaan | Keputusan |
|---|---|---|
| K1 | Rumus preview harga | Memakai Harga acuan yang berlaku. |
| K2 | Setelah barang dipotong | CS mengulang checklist dan mengisi **kadar final**. |
| K3 | Foto hasil berat, XRF dan timbangan air | Semula opsional. Diubah pemilik 25 Desember 2026: **kamera alat diutamakan**; foto manual layar alat boleh bila alat tidak tersedia atau bermasalah (bagian 3). |
| K4 | Pernyataan asal barang dan e-meterai | Pernyataan asal barang tetap seperti sekarang. Nanti ada **satu e-meterai untuk keseluruhan dokumen**, belum sekarang. Diubah 18 Desember 2026: tanpa e-meterai; invoice dicetak dan ditempeli meterai fisik (P11). |
| K5 | "Gelang (checklist)" | Hanya contoh barang. Nama barang tetap diisi bebas. |
| K6 | Pengisian data | Semua data diisi CS. Tablet pelanggan menampilkan pertanyaan dan pilihannya agar pelanggan ikut melihat. |

## 2. Alur pelayanan jual perhiasan

| Urutan | Langkah | Tahap sistem (stepper) | Status sekarang |
|---|---|---|---|
| 1 | Sambutan, identitas, pertanyaan pilihan (sumber tahu, kepemilikan) | Sambutan | Ada; daftar sumber tahu diganti (bagian 6) dan tampil di tablet (baru) |
| 2 | Catat barang (contoh: gelang) | Pemeriksaan | Ada |
| 3 | Checklist pemeriksaan awal per barang | Pemeriksaan | Berubah (bagian 3) |
| 4 | **Estimasi kadar awal** per barang, sebelum dipotong | Pemeriksaan | Baru |
| 5 | **Preview harga** tiap barang dan total (berat × harga acuan sesuai estimasi kadar) | Pemeriksaan | Baru (bagian 4) |
| 6 | Pelanggan batal → **pilih alasan** | — | Baru (bagian 7) |
| 7 | Kesediaan potong, tanpa meterai | Persetujuan | Ada (tablet: setuju/tidak). Revisi pemilik (2026-12-24): "Tindakan yang akan dijelaskan" terisi "Pemotongan kecil untuk uji kadar" (tetap dapat diubah); bila hanya ada satu barang, barang itu langsung terpilih |
| 8 | Barang dipotong, checklist diulang, **kadar final** | Validasi ulang | Berubah: kadar final per barang |
| 9 | Harga final, invoice dan pernyataan asal barang | Tinjau informasi | Harga dihitung ulang (baru); invoice ada, isinya disesuaikan (bagian 8) |
| 10 | Pembacaan akad, pelanggan menyatakan setuju dan menandatangani di tablet | Persetujuan (akad) | Ada; naskah menjadi templat terisi otomatis (bagian 9) |
| 11 | Invoice masuk ke Finance, pembayaran dikonfirmasi | Selesai | Ada |

Label stepper di tablet diusulkan mengikuti bahasa pelanggan: Selamat datang · Cek emas · Persetujuan potong · Validasi emas · Tinjau & akad · Selesai. Nama tahap di server tidak berubah. Untuk logam mulia, lihat bagian 3.

### Pembagian antrean otomatis (keputusan pemilik 2026-12-25, migrasi 097)

- CS memilih meja, lalu menekan "Siap menerima antrean". Status berlaku pada hari itu saja; setiap hari CS menekannya lagi.
- Nomor yang paling dulu diambil (LM dan perhiasan dalam satu urutan) dipanggil ke CS siap yang paling lama menunggu, atas akunnya dan ke mejanya. Bila semua CS sibuk, nomor tetap menunggu.
- CS tidak menerima nomor saat pelanggannya masih ditunggu, saat melayani, saat jeda, atau saat dashboardnya tidak terbuka (lebih dari 45 detik). "Selesai di meja" membebaskan CS; menunggu Finance tidak.
- Setelah pelayanan selesai, dibatalkan, tidak hadir, atau meja dilepas, nomor berikutnya dipanggil setelah 30 detik; "Siap sekarang" mempercepatnya. Setelah selesai atau batal CS kembali ke dashboard dan sesi yang ditutup tidak terbuka lagi.
- "Mulai sesi", "Panggil ulang" dan "Tandai tidak hadir" tetap manual. Memanggil nomor tertentu di luar urutan tetap dapat dilakukan dari halaman Antrean, dengan konfirmasi, hanya saat CS tidak melayani. CS wajib punya meja untuk memanggil.
- Riwayat nomor membedakan "Dipanggil otomatis" dari "Dipanggil". Admin melihat status semua meja di dashboard.

## 3. Checklist pemeriksaan per barang

Berlaku untuk pemeriksaan awal dan validasi ulang perhiasan; logam mulia dijelaskan di akhir bagian ini. Satu kartu per barang, berisi empat butir:

| Pemeriksaan | Isian CS | Foto |
|---|---|---|
| Magnet | Centang | Tidak ada |
| Berat (ditimbang kering pada timbangan air) | Isi berat gram dengan **tepat 2 angka di belakang koma** (contoh `3,55`), lalu "Simpan berat" | Utama dari kamera alat ("Pakai …"); foto manual layar alat bila alat tidak tersedia atau bermasalah |
| XRF | Centang | Utama dari kamera alat ("Pakai …"); foto manual layar alat bila alat tidak tersedia atau bermasalah |
| Timbangan air (uji air) | Centang | Utama dari kamera alat ("Pakai …"); foto manual layar alat bila alat tidak tersedia atau bermasalah |

Revisi pemilik setelah UAT (2026-12-25):

- Bila ada beberapa alat sejenis yang siap, alat yang berkamera dipinjamkan lebih dulu.
- Rincian transaksi perhiasan baru dapat disimpan setelah keempat pemeriksaan validasi dan kadar final setiap barang lengkap.
- Hasil pada pemeriksaan awal disebut "Hasil pemeriksaan awal" di tablet dan ditandai belum final; hasil pada tahap validasi disebut "Hasil validasi".
- Setiap langkah pada tab Cek emas, Validasi emas, dan Tinjau & akad berada di kartunya sendiri, seperti tab Pelanggan.
- Bila pelayanan dibatalkan, tablet menampilkan ucapan terima kasih selama 2 menit, lalu kembali ke layar awal.
- Nama tahap di layar CS: Sambutan, Cek emas, Validasi emas, Tinjau & akad, Tanda tangan, Selesai.

Urutan butir mengikuti urutan kerja di meja (keputusan pemilik 2026-12-24): Magnet → Berat → XRF → Timbangan air. Urutan yang sama dipakai pada tablet pelanggan, formulir catatan, draf pesanan, detail transaksi dan dokumen PDF.

Di bawah keempat butir itu CS mengisi **satu kadar per barang**: "Estimasi kadar awal" pada pemeriksaan awal, dan "Kadar final" pada validasi ulang. Estimasi kadar awal (dan kadar logam mulia) diisi dalam persen dengan 2 desimal; sistem menampilkan karatnya (bagian 4). Revisi pemilik (2026-12-24): "Kadar final" perhiasan dipilih langsung sebagai karat dari dropdown (Murni, K24 sampai K6, baris perhiasan Harga acuan) dan disimpan sebagai karat, tanpa persen. Harga memakai karat itu; berat murni untuk olah memakai batas bawah rentang karatnya (Murni 99,99%). Dokumen dan tablet menyebut karatnya, bukan persen. Revisi pemilik (2026-12-24): Safar tidak menerima emas di bawah K6. Dropdown Kadar final memuat pilihan terakhir "Di bawah K6 (tidak diterima)"; barang itu (dan barang yang estimasi kadarnya di bawah 25%) berharga Rp 0 dengan tanda "Tidak diterima" di kartu CS dan tabel tablet, nominalnya tidak dapat diisi manual, dan rincian transaksi tidak dapat disimpan (juga ditolak server) sampai barang dikeluarkan dengan alasan "Kadar di bawah K6" dari kartunya. Bila semua barang dikeluarkan karena itu, CS menutup pelayanan dengan alasan "Kadar di bawah K6".

### Logam mulia yang dijual pelanggan: satu kali cek, XRF dan PMV (keputusan pemilik 2026-12-25, migrasi 096)

Menggantikan keputusan 18 Desember 2026 pada P5. Perhiasan tidak berubah.

- **Satu kali pengecekan, tanpa potong.** Tidak ada persetujuan potong dan validasi ulang. Tab CS: Pelanggan · Cek emas · Tinjau & akad. Tahap di tablet: Selamat datang · Cek emas · Tinjau & akad · Selesai. Sesi lama yang sudah divalidasi tetap terbaca dan tetap berlaku.
- **Pemeriksaan: XRF, lalu PMV.** XRF mencatat kadar dalam persen (2 desimal). PMV mencatat "Sesuai" atau "Tidak sesuai". Keduanya disertai foto layar alat; XRF dapat memakai kamera alat, PMV selalu foto. Magnet dan timbangan air tidak dipakai.
- **Berat wajib, tetapi bukan pemeriksaan.** CS mengisinya dari kemasan atau sertifikat, tanpa foto.
- **Kategori buyback wajib** untuk setiap barang (ditolak server bila kosong), dari baris Buyback LM pada Harga acuan. Harga = berat × harga per gram kategori; kadar XRF dan PMV adalah bukti dan tidak mengubah harga.
- **PMV "Tidak sesuai":** Safar tidak membeli barang itu. Harganya Rp 0 dengan tanda "Tidak diterima", dan rincian tidak dapat disimpan sampai barang dikeluarkan dengan alasan "Hasil PMV tidak sesuai".
- Kategori diatur admin di Harga acuan (paling banyak 12 baris) dan berlaku mulai terbitan berikutnya. Merek di luar RM memakai satu baris "Merek lain"; tidak ada harga per merek.

### Rekening pelanggan di tablet (keputusan pemilik 2026-12-25)

- Layar "Periksa data Anda" menampilkan bank, nomor lengkap dan nama pemilik rekening bila pelanggan menjual dan rekening sudah diisi. Pelanggan dapat memilih "Rekening" sebagai bagian yang perlu diperbaiki.
- Rincian transaksi menampilkan nomor lengkap sampai pelanggan menjawab. Sesudahnya tablet hanya menampilkan empat digit terakhir.
- Rekening tidak ditampilkan bila belum diisi, dan layar persetujuan tidak menampilkannya bila pembayaran tunai.

### Perubahan dari sistem saat kebutuhan disusun

- Saat ini CS mengisi pemeriksaan satu per satu (pilih barang, jenis dan status), dan catatan internal wajib diisi bila tidak ada angka hasil. Pada checklist, centang sudah cukup sebagai hasil. Catatan internal tetap tersedia tetapi tidak wajib.
- Saat ini kadar disimpan pada catatan XRF (`inspection_notes.purity_percent`). Kadar pindah ke tingkat barang per tahap (awal/final). Data lama tidak diubah: kadar XRF lama tetap dibaca sebagai cadangan oleh `inspectionBasis`. Penyimpanan kadar baru memerlukan migrasi yang hanya menambah kolom atau tabel.
- Saat ini berat menerima desimal berapa pun. Berat baru dibatasi 2 desimal; data lama tidak diubah.
- Status "tertunda" (misalnya menunggu alat) tetap ada dan tampil sebagai butir yang sedang berjalan.

## 4. Rumus preview dan harga final

1. Kadar (persen) dicocokkan ke golongan karat pada tabel Harga acuan yang sudah ada (`reference-price-formula.ts`): K24 99,90–99,98%, K23 95,83–99,89% sampai K6 25,00–29,15%; 99,99% memakai baris "K24 99,99%".
2. Harga per gram diambil dari baris "Buyback perhiasan K{n}" pada **terbitan Harga acuan yang berlaku**.
3. Harga barang = berat (2 desimal) × harga per gram, dalam rupiah bulat. Contoh pada nota referensi: 3,55 gr × Rp1.306.000 = Rp4.636.300. Revisi pemilik (2026-12-24): harga setiap barang (perhiasan dan logam mulia) dibulatkan ke ribuan terdekat, Rp500 ke atas: Rp4.636.300 menjadi Rp4.636.000, Rp691.500 menjadi Rp692.000. Nominal yang diubah CS dengan alasan tidak dibulatkan; versi rincian yang sudah tersimpan tidak berubah.
4. Preview memakai berat dan estimasi kadar awal. Harga final memakai berat dan kadar final dari validasi ulang.
5. Tablet menampilkan harga tiap barang (barang, berat, golongan, harga per gram, harga) dan total.

Pertanyaan terbuka untuk bagian ini ada di P1–P4.

## 5. Kamera alat dan pembagian alat antar meja

### Kondisi sekarang (sudah ada)
- Admin mendaftarkan alat (`inspection_devices`): jenis berat, timbangan air atau XRF, serta stream kamera masing-masing.
- CS memesan satu alat untuk satu barang dan satu tahap. Alat yang dipakai CS lain tampil "sedang dipakai" beserta meja dan nama CS-nya. Satu CS hanya memegang satu alat dalam satu waktu.
- Pesanan alat tetap berlaku selama layar CS mengirim tanda aktif (batas 2 menit). Pesanan dilepas otomatis saat hasil dicatat, sesi selesai, dibatalkan atau dialihkan.
- Selama alat dipesan, tablet pelanggan menayangkan kamera alat itu (go2rtc). Saat hasil dicatat, satu foto dari kamera disimpan sebagai bukti.
- Panduan uji coba kamera: [docs/uji-coba-kamera-alat.md](../docs/uji-coba-kamera-alat.md), sudah diperbarui untuk 4 meja, 2 XRF dan 2 timbangan air, termasuk uji di toko (Tahap C).

### Kebutuhan baru: 4 meja, 2 XRF, 2 timbangan air
1. **CS memilih jenis alat, bukan unit alat.** Sistem memberikan unit yang kosong. CS tetap dapat memilih unit tertentu bila perlu.
2. **Antrean alat per jenis.** Bila semua unit sedang dipakai, CS masuk antrean urut kedatangan. Layar CS menampilkan posisinya ("XRF: urutan ke-1, dipakai Meja 2 dan Meja 3"). Tablet pelanggan menampilkan "Menunggu alat XRF".
3. **Penyerahan otomatis.** Saat unit dilepas, unit itu disiapkan untuk CS pertama di antrean selama waktu singkat (usulan 60 detik). CS mendapat pemberitahuan. Bila tidak diambil, unit diberikan ke antrean berikutnya.
4. **Pengingat durasi.** Bila satu CS memegang alat lebih lama dari batas wajar (usulan 3 menit), layar CS memberi pengingat. Admin tetap dapat melepas pesanan, seperti sekarang.
5. **Status alat** tampil ringkas di meja CS: kosong, dipakai (meja), atau ada antrean.

### Pengolahan gambar kamera
Tujuan: tampilan di tablet dan foto bukti menunjukkan layar angka alat dengan jelas.
- **Area layar per kamera:** admin menandai area layar angka (potong dan perbesar) pada setiap kamera. Tablet menampilkan area itu, dengan pilihan melihat gambar penuh. Foto bukti menyimpan gambar penuh dan potongannya.
- Penyesuaian kecerahan dan kontras per kamera, diatur sekali **di pengaturan gambar kamera** (keputusan Tahap C: berlaku sama untuk tayangan dan foto bukti, tanpa pengolahan di aplikasi). Langkahnya ada di panduan uji kamera, bagian C2.
- **Pembacaan angka otomatis (OCR)** dari layar alat tidak dikerjakan pada tahap ini kecuali diputuskan lain (P6). Angka tetap diisi CS.

## 6. Pertanyaan pilihan yang tampil di tablet

Prinsip: CS yang mengisi. Saat CS membuka sebuah pertanyaan, tablet menampilkan pertanyaan dan semua pilihannya. Pilihan yang ditetapkan CS tampil tersorot di tablet. Pelanggan tidak menyentuh pilihan di tablet (lihat P7).

Pertanyaan:
1. **Sumber mengenal Safar** (pengganti daftar sekarang): Organik Instagram, Organik KOL, TikTok, Iklan Meta/Facebook, Google atau Google Maps, Organik offline, Grup WhatsApp, Repeat order, Teman, Lainnya (isi singkat).
   - Nilai lama (Instagram, TikTok, Facebook, WhatsApp, dll.) tidak diubah di database. Nilai itu ditampilkan apa adanya pada data lama. Pemetaan nilai lama ke daftar baru hanya dilakukan bila pemilik menyetujuinya (P8).
2. **Kepemilikan emas** (sudah ada): Milik pribadi, Warisan, Hadiah atau pemberian, Milik keluarga dibawa atas izin, Lainnya.
3. **Asal usul perolehan** (usulan, mengikuti nota referensi): Beli, Warisan, Lainnya; ditambah tempat pembelian dan tahun pembelian (P9).
4. **Alasan batal** (bagian 7).

## 7. Pembatalan setelah estimasi awal

Bila pelanggan batal setelah estimasi awal atau preview harga tampil, CS memilih satu alasan:
- Harga kurang sesuai
- Tidak berkenan perhiasan dipotong
- Hanya cek saja
- Lainnya: isi manual

Alasan disimpan di kolom yang sudah ada (`service_sessions.cancel_reason`) dengan pola yang sama seperti pilihan lain ("Lainnya: …"), sehingga tidak perlu migrasi. Pembatalan sebelum estimasi awal tetap memakai alasan bebas seperti sekarang. Alasan ini dapat dihitung di Ringkasan harian sebagai tindak lanjut (P10).

## 8. Invoice / nota pembelian

Struktur mengikuti nota referensi, disesuaikan dengan Safar:
- Kepala: identitas toko Safar, nomor dan tanggal nota.
- Data pelanggan: nama, nomor identitas, alamat, telepon. Keputusan pemilik (18 Desember 2026): alamat dicatat CS dan tercetak di invoice, tetapi tidak tampil di tablet.
- Tabel barang: No, nama barang dan karat (kolom "Barang dan karat", contoh "Gelang · Perhiasan 17 karat"), berat, harga per gram, total.
- Subtotal, potongan (bila ada, P11), grand total.
- Metode pembayaran (Tunai atau Transfer) beserta rekening tujuan. Keputusan pemilik (18 Desember 2026): tidak ada cara bayar "Lainnya".
- Ketentuan: barang yang dibeli tidak dapat dikembalikan; data pribadi wajib; tanggung jawab hukum atas asal barang; **persetujuan bahwa barang dicek, dipatahkan, dirusak atau dibongkar**; status kepemilikan dan asal usul perolehan. Bagian ini adalah **Pernyataan asal barang** yang sudah ada (K4). Redaksi resminya ditetapkan Safar.
- Tanda tangan: disetujui oleh (pelanggan), dibayar oleh (Safar), diperiksa oleh. Revisi pemilik (2026-12-24): pelanggan cukup menandatangani **sekali per sesi** di tablet, pada dokumen pertama yang memerlukannya (biasanya persetujuan potong, bila tidak ada maka akad). Dokumen berikutnya menampilkan tanda tangan itu dengan tombol "Setuju dengan tanda tangan ini"; pelanggan tetap dapat memilih "Tanda tangan ulang". Tanda tangan hanya dipakai ulang dalam sesi dan tablet yang sama, diambil server sendiri, dan disalin ke setiap keputusan. Persetujuan transaksi, invoice dan BAST mencetaknya di kotak pelanggan dengan keterangan "Ditandatangani di tablet, {waktu}"; kotak Safar tetap ditandatangani manual.
- Meterai fisik (keputusan pemilik 18 Desember 2026, menggantikan rencana e-meterai di K4): invoice dicetak, dan bila totalnya di atas Rp5.000.000 ada kotak "Meterai" pada kotak tanda tangan pelanggan untuk ditempeli meterai Rp10.000. Bea meterai ditanggung Safar, sehingga tidak ada potongan. Teks "belum dibubuhi e-Meterai" dihapus dari semua PDF.
- Tata letak (revisi pemilik 2026-12-24): transaksi dengan **satu barang selalu satu halaman**. Kepala dua kolom (toko dan alamat di kiri; judul, nomor dan tanggal invoice di kanan), data transaksi dan pelanggan berdampingan dengan alamat selebar halaman, ringkasan pembayaran dua kolom, pernyataan asal barang dengan huruf lebih kecil dan kotak tanda tangan yang lebih pendek. Batas yang diuji: NIK, alamat 300 karakter, tempat pembelian 100 karakter, nama barang panjang, pernyataan sampai 1.000 karakter dan kotak meterai. Pernyataan yang lebih panjang berlanjut ke halaman berikutnya.
- Setiap halaman semua PDF (invoice, persetujuan transaksi, laporan hasil uji, BAST, serah terima pengolahan) diberi nomor "Halaman n dari N" di kanan bawah, di samping nomor dokumen.
- Laporan hasil uji untuk Finance (revisi pemilik 2026-12-24): lembar rincian pembayaran buyback di halaman Pembayaran memuat tautan "Laporan hasil uji (PDF)", laporan yang sama dengan milik CS (tanpa catatan internal CS). Finance hanya dapat membuka laporan sesi yang sudah masuk sebagai pengajuan pembayaran buyback; pembelian dari stok tidak punya laporan. Akses CS dan admin tetap seperti sebelumnya.
- Alarm Finance (revisi pemilik 2026-12-24): layout admin role finance memeriksa permintaan pembayaran menunggu setiap 10 detik, juga saat tab tersembunyi. Permintaan baru dikenali dari id-nya (pengajuan ulang = id baru, ikut berbunyi); muatan pertama hanya menjadi acuan. Permintaan baru membunyikan alarm dua nada keras (WebAudio, sekitar 3 detik), diulang tiap 20 detik paling lama 2 menit, sampai Finance membuka permintaan itu di halaman Pembayaran atau menekan "Tandai sudah dilihat" pada banner "N pembayaran baru menunggu konfirmasi Finance". Saat tab tersembunyi muncul notifikasi sistem operasi (bila diizinkan). Judul tab diawali jumlah menunggu, mis. "(2) Pembayaran — Safar Gold". Tombol "Alarm aktif/nonaktif" di header disimpan per perangkat (localStorage `safar-finance-alarm`). Browser baru boleh membunyikan suara setelah satu klik: klik apa pun di halaman mengaktifkannya, dan banner "Aktifkan alarm" tampil sampai itu terjadi. Suara diaktifkan pada event klik (bukan pointerdown), supaya klik pertama tetap mengenai tombol yang dituju walau banner kemudian hilang; diuji `scripts/test-finance-alarm-ui.mjs`. Di tab latar belakang Chrome dapat memperlambat pemeriksaan menjadi sekitar sekali per menit setelah 5 menit.

## 9. Akad yang terisi otomatis

Naskah akad sekarang berupa teks tetap yang ditetapkan admin. Naskah itu diubah menjadi templat dengan isian dari transaksi, mengikuti contoh layar referensi.

Usulan templat untuk satu barang:

> بسم الله الرحمن الرحيم
>
> {Sapaan} menjual {barang} ini kepada Safar Gold, berat bersih {berat} gram, golongan {karat} karat, seharga {total}, dibayar lunas {cara bayar}.
>
> Dan saya, atas nama Safar Gold, menerima dan membeli {barang} {Sapaan} dengan harga tersebut.
>
> {Sapaan} setuju?

- `{cara bayar}`: "secara tunai", atau "ke rekening {bank} atas nama {nama rekening}".
- **Lebih dari satu barang:** "{n} barang perhiasan sebagaimana rincian dalam nota, total berat bersih {berat} gram, seharga {total}". Golongan per barang tampil di rincian.
- Panel samping tablet: "Total dibayarkan ke Anda" beserta terbilangnya, lalu rincian barang, berat bersih dan golongan. Status "Petugas sedang membacakan akad". Petunjuk: "Dengarkan akad dari petugas. Bila setuju, jawab 'Iya', lalu tanda tangan."
- Isian diambil dari versi transaksi yang dikirim ke tablet, sehingga akad yang dibacakan selalu sama dengan rincian yang ditandatangani.
- Admin tetap mengelola redaksi templat melalui Naskah persetujuan, dengan penanda isian. Redaksi akhir perlu disahkan Safar.
- Revisi pemilik (2026-12-24, migrasi 093): {sapaan} dibaca sebagai sapaan diikuti nama lengkap pelanggan sesuai KTP dari tab Pelanggan, misalnya "Bapak Ahmad Fauzi"; tanpa nama, sapaan saja. Nama dicatat pada permintaan saat dikirim ke tablet, sehingga yang dibacakan, ditampilkan, ditandatangani dan dicetak di PDF tetap sama walau data pelanggan diubah kemudian. Permintaan sebelum revisi ini tetap tanpa nama, sesuai yang ditandatangani.
- Revisi pemilik (2026-12-24): CS membacakan akad dari tombol "Bacakan akad" yang membuka dialog besar dengan tampilan yang sama dengan tablet (basmalah, nilai yang disorot, pertanyaan penutup) beserta pernyataan asal barang. Setelah dikirim, dialog menampilkan akad permintaan itu persis seperti di tablet; sebelum dikirim, pratinjaunya.
- Revisi pemilik (2026-12-24): di langkah Rincian tablet, pernyataan asal barang tampil utuh lebih dulu, lalu satu baris centang "Saya menyatakan pernyataan di atas benar." di bawahnya, tepat di atas tombol "Lanjut ke akad".

**Akad pelanggan membeli (migrasi 083, diterapkan 18 Desember 2026).** Pelanggan yang membeli dari Safar menandatangani naskah tersendiri, "Akad pelanggan membeli" di Naskah persetujuan; akad di atas menjadi "Akad pelanggan menjual". CS hanya dapat meminta tanda tangan pembelian dengan naskah pembelian yang berlaku. Usulan templat (redaksi akhir disahkan Safar):

> {sapaan} membeli {barang} dari Safar Gold seharga {harga}, dibayar lunas {pembayaran}.
>
> Dan saya, atas nama Safar Gold, menjual {barang} kepada {sapaan} dengan harga tersebut.
>
> {sapaan} rida dan setuju?

- `{barang}`: nama barang beserta jumlahnya, misalnya "LM 5 gram, 2 keping"; beberapa barang: "{n} barang sebagaimana rincian dalam nota".
- `{pembayaran}`: "secara tunai" atau "melalui transfer ke rekening Safar Gold".
- Tidak ada pernyataan asal barang dan tidak ada {berat}/{golongan} hasil pemeriksaan, karena barang berasal dari stok Safar.

## 9a. Pelanggan membeli logam mulia: harga wajib Harga acuan dan kalkulator di tablet

Keputusan pemilik (18 Desember 2026), diterapkan dengan migrasi 084:

- **Harga wajib.** Nominal logam mulia yang dibeli pelanggan = harga jual per keping pada terbitan Harga acuan sesi × jumlah keping. CS tidak dapat mengisi nominal lain, termasuk dengan alasan. Terbitan sesi ditetapkan saat barang pertama dicatat atau saat pelanggan mengirim pilihan. Bila terbitan sesi tidak memuat harga suatu ukuran, rincian tidak dapat disimpan sampai admin menerbitkan harganya. Barang stok selain logam mulia tetap diisi CS.
- **Kalkulator di tablet.** Selama belum ada barang, tablet menampilkan ukuran logam mulia yang dijual Harga acuan beserta harga per keping. Ukuran yang stoknya habis tidak dapat dipilih, dan jumlah keping dibatasi oleh stok. Pelanggan menekan "Kirim pilihan ke petugas" dan masih dapat mengubah pilihannya.
- **Stok dipegang sesi yang masih terbuka hari ini** (21 Desember 2026). Sisa stok yang dilihat CS dan tablet sudah dikurangi barang yang dipilih di sesi ini dan di sesi lain yang belum selesai atau dibatalkan pada hari layanan yang sama (WIB), sehingga dua pelanggan tidak dijanjikan keping yang sama. Sesi yang tertinggal dari hari sebelumnya tidak memegang stok, kecuali pembayarannya sudah dikonfirmasi: sesi yang sudah dibayar tetap memegang barangnya sampai diselesaikan, dan tercantum di dasbor admin dan Finance sebagai "Dibayar, belum diselesaikan" agar CS pemiliknya membuka sesi dari Riwayat pelayanan dan menyelesaikannya. Di Ringkasan harian, logam mulia yang dijual dari katalog stok tanpa ditimbang dihitung dengan berat katalognya (ukuran keping × jumlah keping), dan Emas murni dengan jumlah gramnya, sehingga "Emas terjual" dan rata-rata per gram tidak kosong. Logam mulia hanya dijual dalam keping utuh. Pengurangan stok tetap terjadi saat pelayanan berbayar diselesaikan.
- **CS memproses pilihan.** Pilihan terbaru tampil di tab Barang ("Pilihan pelanggan dari tablet"). Tombol "Masukkan ke pembelian" mencatat semua barangnya sekaligus. Pilihan yang sudah dimasukkan tidak dapat dimasukkan lagi.

### Diskon pembelian logam mulia (revisi pemilik 2026-12-24, migrasi 095)

- CS dapat memberi **satu diskon untuk seluruh transaksi** pelanggan membeli, diisi di Tinjau & akad di bawah daftar barang: nominal rupiah **kelipatan Rp 1.000** dan **alasan wajib** (paling banyak 200 karakter). Harga per keping tetap mengikuti Harga acuan dan tetap terkunci.
- Diskon harus lebih kecil dari subtotal barang (server: `discount_too_large`). Tidak ada batas maksimal lain; admin memantau diskon. Pelanggan menjual tidak dapat diberi diskon.
- Diskon disimpan pada versi rincian (`transaction_versions.discount_rupiah`, `discount_reason`); `total_rupiah` adalah total **setelah** diskon, sehingga persetujuan, akad ("seharga …"), tanda tangan, permintaan ke Finance, tutup kas dan ringkasan harian memakai harga akhir. Mengubah diskon membuat versi baru; setelah Finance mengonfirmasi, diskon terkunci bersama nominal lain.
- Tampil sebagai Subtotal → Diskon → Total di: rincian CS (riwayat versi juga), tablet pelanggan (baris "Diskon" di tabel rincian dan "sudah termasuk diskon …" di kartu total), PDF persetujuan transaksi (dengan alasan), invoice pelanggan, rincian Finance dan invoice internal (dengan alasan CS).

### Monitoring diskon (admin)

- Halaman **Laporan → Diskon** (`/admin/diskon`) hanya untuk admin. Filternya: Hari ini, 7 hari, Bulan ini (default) atau rentang tanggal (`?dari=&sampai=`, paling lama satu tahun), ditambah pilihan CS (`?cs=`).
- Yang dihitung hanya pembelian LM yang sudah dikonfirmasi Finance, menurut tanggal konfirmasi (Asia/Jakarta). Pengajuan yang masih menunggu Finance ditampilkan terpisah dan belum dihitung. Pengajuan yang dibatalkan, diganti atau berubah tidak dihitung.
- CS yang tercatat adalah CS yang menyimpan versi rincian harga.
- Ringkasan berisi total diskon, transaksi berdiskon dibanding semua pembelian LM, rata-rata % diskon terhadap subtotal, dan porsi diskon dari penjualan LM sebelum diskon. Halaman ini juga menampilkan tabel per CS dan rincian sampai 200 transaksi berdiskon terbaru (waktu, invoice dan antrean, CS, subtotal, diskon, %, alasan, status).
- Nama pelanggan tidak ditampilkan untuk admin, sesuai kebijakan data pelanggan.

### Gambar batangan LM (revisi pemilik 2026-12-24, Opsi A timbul metalik)

- Setiap ukuran logam mulia digambar sebagai batangan emas timbul dengan cap SAFAR GOLD · 999,9 · berat (`LmBar`). Ukuran gambarnya mengikuti berat (`lm-bar.ts`): proporsi batangan cetak, diinterpolasi skala log, dan dibatasi tinggi bingkainya.
- Di tablet:
  - kalkulator menampilkan batangan di setiap kartu ukuran; batangan berkilau setiap kali keping ditambah;
  - nampan pilihan di atas kartu total menerima satu batangan per keping (paling banyak 8, sisanya ditampilkan sebagai +N);
  - daftar "Barang pilihan Anda" bergambar batangan;
  - setelah tanda tangan, layar terima kasih menampilkan nampan batangan yang dibeli. Begitu Finance mengonfirmasi, nampan menjadi hijau, batangan terangkat dan judulnya menjadi "LM Anda siap diserahkan".
- Di modul CS:
  - kartu "Pilihan pelanggan dari tablet" menampilkan batangan pilihan;
  - setiap baris barang logam mulia bergambar batangan, dan baris baru masuk dari kiri;
  - setelah dibayar, kartu "Serahkan LM" tampil di atas tombol "Selesaikan pelayanan".
- Berat batangan diambil dari `stock_items.catalog_key` (`lm:<berat>`). Data barang di tablet (`lm_weight`, `quantity`), `serviceItems.lm_weight` dan `purchasePricing.items.lm_weight` hanya ditambah, tanpa migrasi. Gambar ini hanya hiasan; nama, jumlah dan harga tetap tertulis.
- Bila perangkat meminta gerak dikurangi, kilau, jatuh ke nampan, masuk baris dan terangkat dimatikan; batangan tampil diam di posisi akhirnya.

## 9b. Rekening Safar untuk pembelian dengan transfer

Keputusan pemilik (18 Desember 2026), diterapkan dengan migrasi 085:

- Admin mengisi rekening tujuan di Keuangan → Rekening Safar (bank, nomor, atas nama). Rekening terbaru yang berlaku; rekening sebelumnya tetap tersimpan sebagai riwayat.
- Saat CS mengirim rincian pembelian dengan cara bayar transfer, rekening yang berlaku dicatat pada permintaan itu. Tanpa rekening, transfer tidak dapat dipilih untuk pembelian.
- Rekening tampil di meja CS dan di tablet, baik pada layar persetujuan maupun saat menunggu pembayaran (nomor lengkap dan jumlahnya). Rekening juga tercetak pada PDF persetujuan dan invoice, dan disebut dalam isian akad {pembayaran}. Mengganti rekening tidak mengubah persetujuan yang sudah dikirim.

## 9c. Menghapus barang sebelum persetujuan pelanggan

Keputusan pemilik (18 Desember 2026), diterapkan dengan migrasi 086:

- CS pemilik sesi dapat menghapus barang di tab Barang (Cek emas atau pembelian) dengan konfirmasi dua langkah, selama pelanggan belum menyetujui versi transaksi yang berlaku dan pembayaran belum dikonfirmasi Finance.
- Barang tidak dihapus dari basis data: barang ditandai dihapus beserta CS dan waktunya. Catatan pemeriksaan, foto, dan kesediaan potong tetap tersimpan sebagai riwayat, tetapi daftar barang, tablet, kesiapan Tinjau, versi transaksi, harga pembelian, sisa stok, pengurangan stok, dokumen, dan daftar pemeriksaan tertunda tidak lagi menghitungnya.
- Versi transaksi yang memuat barang itu menjadi tidak berlaku; CS menyimpan versi baru dan mengirimnya lagi untuk disetujui. Permintaan persetujuan yang sedang terbuka ikut tidak berlaku, sama seperti saat barang ditambah.
- Penghapusan ditolak bila barang masih memakai atau mengantre alat uji, atau kesediaan potongnya masih menunggu keputusan pelanggan.
- Jumlah barang pada Data awal tidak berubah sendiri; CS menyesuaikannya bila pelanggan membatalkan sebagian barang.
- Penjelasan pemilik (18 Desember 2026, migrasi 087): saat pelanggan membeli, hapus barang dipakai bila CS salah memasukkan ukuran atau jumlah atau pelanggan berubah pikiran; tanpa alasan dan tanpa riwayat yang ditampilkan. Saat pelanggan menjual, CS wajib memilih alasan: Bukan emas, Kadar di bawah K6 (perhiasan, revisi 2026-12-24), Pelanggan batal menjual barang ini, Salah catat, atau Lainnya (diisi). Barang itu tampil di tab Barang sebagai "Barang dikeluarkan dari transaksi" (alasan, CS, waktu), hanya untuk dibaca, dan tidak tampil di tablet, akad, maupun invoice.

## 9d. Penilaian pelayanan tiga aspek (revisi pemilik 2026-12-24)

- Setelah pelayanan selesai, tablet meja meminta nilai 1–5 untuk tiga aspek berurutan: **Pelayanan** (keramahan dan kejelasan penjelasan petugas), **Kecepatan** (lama pelayanan dari dipanggil sampai selesai) dan **Penampilan** (kerapian petugas dan meja layanan). Ketiganya wajib sebelum "Kirim penilaian"; "Lewati" tetap tersedia dan tidak menyimpan nilai apa pun.
- Kolom komentar berlabel **"Catatan"** tanpa keterangan "tidak wajib"; tetap boleh kosong, paling banyak 500 karakter.
- Data (migrasi 094, hanya menambah): nilai `rating` yang sudah ada menjadi nilai Pelayanan; `speed_rating` dan `appearance_rating` baru. Penilaian sebelum perubahan ini hanya memiliki nilai Pelayanan.
- Penilaian CS (admin): rata-rata Pelayanan beserta rata-rata Kecepatan dan Penampilan (toko dan per CS, 30 hari); sebaran 1–5 tetap untuk Pelayanan; penilaian dihitung rendah bila ada aspek bernilai 1 atau 2; daftar terbaru menampilkan nilai tiap aspek dan filter "Ada catatan".

## 10. Pertanyaan terbuka (dengan usulan bawaan)

UI/UX dapat dikerjakan dengan usulan bawaan ini. Jawaban pemilik akan mengubah perilaku server, bukan tata letaknya.

| No | Pertanyaan | Usulan bawaan |
|---|---|---|
| P1 | Kadar diisi dalam persen atau CS memilih golongan karat? | Persen 2 desimal; karat dihitung sistem. Revisi pemilik (2026-12-24): Kadar final perhiasan dipilih sebagai karat (dropdown); tablet validasi tanpa kolom "Kadar awal → validasi", "Golongan" menjadi "Karat" |
| P2 | Kadar di bawah 25% (di bawah K6), atau bukan emas (magnet menempel)? | Keputusan pemilik (2026-12-18): bila semua barang bukan emas, CS membatalkan pelayanan dengan alasan "Barang bukan emas" (terhitung di Ringkasan harian). Bila hanya sebagian, barang itu dikeluarkan dengan alasan "Bukan emas" (bagian 9c) dan barang lain tetap diproses. Revisi pemilik (2026-12-24): barang di bawah K6 tidak diterima, harga Rp 0, wajib dikeluarkan dengan alasan "Kadar di bawah K6" sebelum rincian disimpan; bila semua, pelayanan ditutup dengan alasan "Kadar di bawah K6" |
| P3 | Bolehkah CS mengubah harga hasil rumus (negosiasi)? | Boleh, dengan alasan wajib; tablet hanya menampilkan harga akhir |
| P4 | Harga acuan mana yang dipakai bila ada terbitan baru di tengah pelayanan? | Terbitan yang dipakai saat preview dikunci untuk sesi itu; CS dapat memperbarui ke terbitan terbaru secara sadar |
| P5 | Apakah jalur Logam mulia (tidak dipotong) memakai checklist yang sama? | Ya. Keputusan pemilik (2026-12-18): semua barang yang dijual pelanggan ke Safar, termasuk logam mulia, tetap melalui checklist, kesediaan potong, dan validasi ulang seperti perhiasan; harga dari baris Buyback LM. **Diganti (2026-12-25):** logam mulia cukup satu kali cek dengan XRF dan PMV, tanpa potong dan validasi ulang (bagian 3) |
| P6 | Apakah perlu pembacaan angka otomatis (OCR) dari kamera alat? | Tidak pada tahap ini; potong area layar dan perbesar saja |
| P7 | Apakah pelanggan boleh memilih sendiri di tablet? | Tidak; tablet hanya menampilkan, CS yang memilih (K6) |
| P8 | Data sumber tahu lama: dipetakan ke daftar baru atau dibiarkan? | Dibiarkan apa adanya |
| P9 | Tambah pertanyaan asal usul perolehan (beli/warisan/lainnya, tempat, tahun)? | Ya, sebagai bagian Pernyataan asal barang |
| P10 | Alasan batal dihitung di Ringkasan harian? | Ya (diterapkan: jumlah per alasan di kartu Pelayanan dibatalkan) |
| P11 | Biaya meterai dipotong dari pembayaran pelanggan (nota referensi: −Rp10.000)? | Keputusan pemilik (2026-12-18): tanpa e-meterai; invoice dicetak dan ditempeli meterai fisik bila total di atas Rp5.000.000; bea meterai ditanggung Safar (tanpa potongan) |
| P12 | Sapaan akad (Bapak/Ibu) | CS memilih sapaan di sesi; bawaan "Bapak/Ibu". Revisi pemilik (2026-12-24): sapaan diikuti nama lengkap sesuai KTP, dicatat saat akad dikirim |
| P13 | Berapa timbangan digital (berat) yang ada, dan apakah masing-masing berkamera? | Keputusan pemilik (2026-12-18): timbangan digital sudah termasuk dalam timbangan air. Jenis alat "Berat" tidak dipesan, diantrekan, atau ditambah lagi (alat lama hanya dapat dinonaktifkan); berat dicatat bersama hasil timbangan air dan disimpan sebagai pemeriksaan berat barang. Tablet dan checklist menampilkan satu baris "Timbangan air (berat dan uji air)". Revisi pemilik (2026-12-24): Berat kembali menjadi butir sendiri (berat kering) dan diukur dengan alat Timbangan air; Timbangan air menjadi butir uji air saja. Memesan timbangan air dipakai untuk Berat lebih dulu, lalu uji air setelah berat tahap itu tercatat; mencatat berat melepas timbangan air seperti hasil lain. Catatan berat lama yang dibuat dari hasil timbangan air tetap terbaca. |
| P14 | Apakah estimasi kadar boleh diisi sebelum keempat butir dicentang? | Tidak; berat wajib terisi dan keempat butir dicentang atau ditandai tertunda dengan alasan |

## 11. Langkah selanjutnya

### Tahap A: UI/UX modul CS dan tablet pelanggan (berikutnya)
Keputusan desain (18 Desember 2026, pemilik menyetujui seluruh rekomendasi):
- Tablet satu tahap per layar dengan label Selamat datang · Cek emas · Persetujuan potong · Validasi emas · Tinjau & akad · Selesai. Desain Bumi Emas dipakai sebagai rujukan alur, tidak disalin; gaya tetap Safar Atelier.
- Panel alat di tablet berupa strip empat pemeriksaan ditambah satu panel besar untuk alat yang sedang dipakai.
- Rekening pembayaran diisi CS; tablet hanya menampilkannya agar dicek pelanggan.
- Tab sesi CS: Pelanggan · Cek emas · Validasi · Tinjau & akad.
- Bagian yang menunggu Tahap B dibuat sebagai prototipe dengan data tiruan di halaman fixture.

Ikuti workflow UI di AGENTS.md: `DESIGN.md`, `impeccable context`, referensi Inspo, lalu validasi di 1440, 1024 (tablet) dan 390.
1. Meja CS, sesi pelayanan:
   - kartu barang berisi checklist empat butir, isian berat 2 desimal dan estimasi/kadar final;
   - preview harga per barang dan total;
   - panel alat dengan status unit dan antrean;
   - dialog batal dengan alasan;
   - pertanyaan pilihan dengan tanda "tampil di tablet".
2. Tablet pelanggan:
   - stepper berlabel pelanggan;
   - kartu cek emas dengan kamera alat (area layar diperbesar);
   - layar pertanyaan pilihan (hanya tampil);
   - preview harga;
   - persetujuan potong;
   - perbandingan awal dan validasi;
   - layar akad dengan panel total dan rincian;
   - status menunggu alat.
3. Prototipe dengan data tiruan sebelum server diubah. Tidak ada perubahan database pada tahap ini.

### Tahap B: server dan data
1. Migrasi yang hanya menambah: kadar per barang per tahap, penguncian terbitan harga per sesi (P4), antrean alat dan area layar kamera.
2. Validasi berat 2 desimal; checklist tanpa catatan wajib.
3. Perhitungan harga dari Harga acuan, dipakai bersama oleh CS, tablet, invoice dan akad.
4. Templat akad dengan isian.
5. Daftar sumber tahu baru, alasan batal, dan asal usul perolehan (P9).
6. Tes untuk perhitungan harga, batas desimal, antrean alat (dua CS berebut unit terakhir) dan pembatalan beralasan.

### Tahap C: perangkat
1. Perbarui panduan kamera ke 2 XRF dan 2 timbangan air.
2. Uji area layar dan pencahayaan di toko.
3. Uji antrean alat dengan 4 meja secara bersamaan.
