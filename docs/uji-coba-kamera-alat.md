# Uji coba kamera alat uji

Panduan untuk tim Safar dan pemasang perangkat. Bagian pertama (uji coba satu kamera) memastikan satu kamera dapat menampilkan layar timbangan ke tablet pelanggan dengan jelas dan cepat, sebelum kamera untuk alat lain dibeli. Bagian [Tahap C](#tahap-c-uji-di-toko-4-meja-2-xrf-2-timbangan-air) berisi uji di toko dengan seluruh alat dan 4 meja, sebelum kamera dipakai saat pelayanan.

## Latar belakang

- Toko memiliki 4 meja CS. **2 XRF dan 2 timbangan air** di belakang meja pelayanan dipakai bergantian oleh keempat meja; bila semua unit satu jenis sedang dipakai, CS masuk antrean per jenis alat. Tidak ada timbangan digital terpisah: berat dibaca dari timbangan air (keputusan pemilik P13 di `specs/modul-cs-pelanggan.md`).
- Setiap XRF dan timbangan air memiliki satu kamera yang diarahkan ke layar alat. Pelanggan melihat tayangannya di tablet mejanya selama barangnya diperiksa; tablet memperbesar area layar angka yang ditandai admin.
- Saat CS menetapkan hasil, sistem menyimpan satu foto dari kamera sebagai bukti. Video tidak direkam oleh sistem; rekaman keamanan tetap memakai CCTV toko yang terpisah.

Uji coba ini hanya memakai **satu kamera**. Karena berat kini dibaca dari timbangan air (P13), arahkan kamera uji coba ke layar timbangan air.

## Perangkat untuk uji coba

| Perangkat | Jumlah | Persyaratan |
|---|---|---|
| Kamera IP | 1 | Mendukung RTSP; video H.264 (bukan hanya H.265); resolusi 1080p; dapat fokus jarak dekat (sekitar 20–50 cm) atau memiliki lensa yang dapat diatur; tanpa mikrofon atau mikrofon dapat dimatikan; dapat dipakai tanpa akun atau aplikasi cloud merek. Lebih baik PoE. |
| Mini PC | 1 | Prosesor 4 inti, RAM 8 GB, SSD, port Ethernet, alamat IP tetap. Ubuntu 24.04 disarankan (Windows juga bisa). Menjalankan server video go2rtc dan Caddy untuk HTTPS. |
| Switch PoE | 1 | Bila kamera PoE; minimal 8 port (4 kamera XRF dan timbangan air, kamera uji coba, mini PC, cadangan). |
| Kabel LAN dan dudukan | secukupnya | Dudukan kamera yang kokoh dan tidak bergeser saat alat dipakai. |

Tablet pelanggan dan tablet/komputer CS yang sudah ada dipakai untuk melihat hasilnya.

## Penempatan kamera

- Arahkan kamera ke **layar angka timbangan**, dengan piringan timbangan ikut terlihat bila memungkinkan.
- Hindari pantulan lampu pada layar alat; uji pada jam toko yang paling terang dan paling redup.
- Kamera tidak boleh mengarah ke wajah pelanggan, KTP, layar tablet, atau dokumen lain.

## Jaringan

- Mini PC, kamera, tablet pelanggan dan perangkat CS berada di jaringan toko yang sama. Kamera sebaiknya di jaringan terpisah (VLAN atau port khusus) yang hanya dapat diakses oleh mini PC.
- Aplikasi dibuka dari `https://safargold.com`, sehingga browser hanya mau menampilkan video dari alamat **HTTPS** yang sah. Mini PC memerlukan subdomain (misalnya `kamera.safargold.com`) yang mengarah ke alamat lokal mini PC, dengan sertifikat yang dibuat melalui pengelola DNS domain safargold.com. Mohon siapkan siapa yang memegang akses DNS domain.

## Langkah uji

Langkah pemasangan mini PC ada di `deploy/kamera/README.md`. Halaman uji ada di `https://safargold.com/uji-kamera`
dan dapat dibuka dengan akun CS, admin, atau akun tablet meja. Halaman ini tidak menampilkan data pelanggan dan tidak
menyimpan apa pun di sistem.

1. Di tablet pelanggan, buka halaman uji. Isi alamat server `https://kamera.safargold.com` dan nama kamera `timbangan`,
   lalu pilih **Sambungkan**. Bila Chrome meminta izin akses jaringan lokal, pilih **Izinkan**. Alamat ini diingat
   oleh tablet tersebut.
2. Buka halaman yang sama di perangkat CS dan di dua perangkat lain sekaligus, sehingga ada empat penonton.
3. Taruh beberapa benda dengan berat berbeda di timbangan, termasuk benda kecil sekitar 1 gram. Periksa angka di
   tablet pada pencahayaan terang dan redup.
4. Ukur jeda: letakkan satu perangkat yang membuka halaman uji di samping layar timbangan agar jamnya ikut terekam
   kamera. Di tablet pelanggan, ambil screenshot; jeda adalah "Jam pengukur jeda" dikurangi jam yang terlihat di
   tayangan. Ulangi tiga kali.
5. Pilih **Ambil foto sesaat**, lalu **Unduh foto**. Periksa ketajaman angkanya.
6. Biarkan tayangan menyala 30 menit.
7. Cabut kabel kamera. Catat berapa detik sampai halaman menampilkan "Tayangan terhenti". Pasang kembali dan catat
   apakah tayangan kembali sendiri.
8. Nyalakan ulang mini PC. Catat apakah tayangan kembali sendiri tanpa membuka ulang halaman.

## Kriteria lulus

| Yang diuji | Lulus bila |
|---|---|
| Keterbacaan | Angka timbangan, termasuk dua desimal, terbaca jelas di tablet pelanggan pada pencahayaan terang dan redup |
| Jeda tayangan | Perubahan angka di timbangan terlihat di tablet kurang dari 1 detik |
| Foto sesaat | Foto yang tersimpan tajam dan angkanya terbaca |
| Kestabilan | Tayangan tidak terputus selama 30 menit dan tersambung kembali sendiri setelah kamera atau mini PC dinyalakan ulang |
| Kamera terputus | Halaman menampilkan "Tayangan terhenti" paling lambat 3 detik setelah kabel kamera dicabut |
| Banyak penonton | Empat perangkat dapat menonton bersamaan tanpa jeda bertambah atau tayangan patah-patah |
| HTTPS | Tayangan tampil di halaman yang dibuka dari safargold.com tanpa peringatan keamanan |
| Izin jaringan lokal | Izin Chrome cukup diberikan sekali per tablet dan tetap berlaku setelah tablet dinyalakan ulang |
| Privasi | Gambar hanya memperlihatkan alat, tidak memperlihatkan wajah atau dokumen pelanggan |

## Yang dicatat dari uji coba

Isi tabel berikut dan lampirkan screenshot pengukuran jeda serta foto sesaat yang diunduh.

| Data | Hasil |
|---|---|
| Tanggal uji dan petugas | |
| Merek dan tipe kamera, versi firmware | |
| Jarak dan sudut kamera ke layar timbangan | |
| Resolusi, frame rate, bitrate dan interval I-frame kamera | |
| Tipe tablet pelanggan dan versi Chrome | |
| Ukuran tayangan di halaman uji (misalnya 1920 × 1080) | |
| Jeda (tiga pengukuran) | |
| Keterbacaan angka: terang / redup | |
| Foto sesaat: ukuran dan keterbacaan | |
| 30 menit tanpa terputus | |
| Detik sampai "Tayangan terhenti" setelah kabel dicabut | |
| Kembali sendiri setelah kamera dan mini PC dinyalakan ulang | |
| Empat penonton bersamaan | |
| Izin jaringan lokal: diminta? tetap berlaku setelah tablet dinyalakan ulang? | |
| Kendala lain | |

Bila semua kriteria lulus, kamera yang sama dapat dipasang pada timbangan air dan XRF, lalu kamera dipakai saat pelayanan.

## Memakai kamera saat pelayanan

Fitur ini sudah ada di sistem dan aktif untuk alat yang alamat kameranya diisi admin.

1. Pemasang mengganti `Caddyfile.uji-coba` dengan `Caddyfile` di mini PC, menambahkan setiap kamera ke `streams` dan
   `preload` di `go2rtc.yaml` (`xrf1`, `xrf2`, `air1`, `air2`), dan mengatur interval I-frame kamera sekitar 1 detik
   (`deploy/kamera/README.md`).
2. Admin mendaftarkan alat di **Meja & tablet → Alat uji**: nama, jenis pemeriksaan, alamat server kamera, nama kamera
   dan area layar angka. Alat tanpa kamera cukup diisi nama dan jenisnya.
3. Di tab **Cek emas** (atau **Validasi**), CS memilih barang dan tahap, lalu **Minta XRF** atau **Minta Timbangan air**.
   Sistem memberi unit yang kosong. Bila semua unit jenis itu dipakai, CS masuk antrean dan melihat urutannya; tablet
   pelanggan menampilkan "Menunggu alat" dengan urutan yang sama.
4. Saat unit dilepas, unit itu ditawarkan ke CS pertama di antrean selama 60 detik (**Ambil alat**). Bila tidak diambil,
   unit ditawarkan ke antrean berikutnya dan CS yang melewatkan perlu meminta lagi. CS tetap dapat memilih unit tertentu
   dengan **Pakai alat** bila unit itu kosong dan tidak sedang ditawarkan ke meja lain.
5. Sistem memeriksa kamera (paling lama 3 detik). Bila berhasil, CS dan tablet pelanggan melihat siaran langsung. Bila
   gagal, CS dapat mencoba lagi atau memilih **Lanjut tanpa kamera** dengan alasan. Alasan ini terlihat oleh admin dan
   tidak tercantum di laporan pelanggan.
6. Bila CS memegang alat lebih dari 3 menit sementara meja lain menunggu, layar CS memberi pengingat. Pemakaian berakhir
   sendiri 2 menit setelah perangkat CS berhenti tersambung, dan admin dapat melepas alat yang tertahan di panel
   **Pelayanan berjalan**, dengan alasan.
7. Saat CS menyimpan hasil, sistem mengambil satu foto dari kamera sebagai foto bukti (diberi keterangan "Foto kamera
   alat") dan melepas alat. Foto menyimpan gambar penuh beserta area layar alat saat itu; tablet menampilkan potongannya
   dan pelanggan dapat mengetuknya untuk melihat gambar penuh. Foto yang diunggah CS diberi keterangan "Foto unggahan CS".

## Tahap C: uji di toko (4 meja, 2 XRF, 2 timbangan air)

Dilakukan setelah uji coba satu kamera lulus dan keempat kamera terpasang. Pakai akun CS uji dan sesi contoh, bukan data
pelanggan nyata. Catat hasil aktual; jangan mengisi "lulus" dari dugaan atau dari uji di komputer pengembang.

### C1. Pemasangan dan pendaftaran

1. Pasang kamera `xrf1`, `xrf2`, `air1`, `air2` sesuai `deploy/kamera/README.md`, dan tempel label nama kamera pada
   kamera dan alatnya.
2. Buka `https://kamera.safargold.com/api/frame.jpeg?src=<nama>` untuk keempat nama dan pastikan setiap foto menunjukkan
   alat yang sesuai labelnya.
3. Daftarkan keempat alat di **Meja & tablet → Alat uji** (tabel di README).

### C2. Area layar dan pencahayaan

Untuk setiap kamera:

1. Atur pencahayaan di halaman web kamera (bukan di aplikasi): kunci eksposur, matikan mode malam/IR, lalu sesuaikan
   kecerahan dan kontras sampai angka layar alat terbaca tanpa pantulan lampu. Bila ada pantulan, geser sudut kamera
   atau lampu, bukan menaikkan kecerahan.
2. Ambil foto sesaat (`/api/frame.jpeg?src=<nama>` atau **Ambil foto sesaat** di `/uji-kamera`) dan buka di aplikasi
   penampil gambar yang menunjukkan koordinat piksel.
3. Catat sudut kiri atas layar angka (kiri, atas) dan ukurannya (lebar, tinggi) dalam piksel, dengan sedikit tepi.
   Ubah ke persen gambar: x = kiri ÷ lebar foto × 100, y = atas ÷ tinggi foto × 100, lebar = lebar layar ÷ lebar foto
   × 100, tinggi = tinggi layar ÷ tinggi foto × 100, semuanya dibulatkan. Contoh foto 1920 × 1080 dengan layar di
   (384, 216) berukuran 960 × 432 menjadi `20, 20, 50, 40`.
4. Isi angka itu di **Area layar angka** alat tersebut. Lebar dan tinggi minimal 5; x + lebar dan y + tinggi tidak
   melebihi 100.
5. Pesan alat itu dari meja CS untuk sesi contoh dan periksa di tablet pelanggan: layar angka tampil diperbesar dan
   utuh, dan **Lihat gambar penuh** menampilkan seluruh gambar.
6. Simpan satu hasil dengan alat itu, lalu periksa foto bukti di tablet: potongannya menunjukkan layar angka, dan
   ketukan membuka gambar penuh.
7. Ulangi pemeriksaan keterbacaan pada jam toko paling terang dan paling redup.

| Yang diuji | Lulus bila |
|---|---|
| Kamera dan label | Setiap nama kamera menampilkan alat yang sesuai labelnya |
| Area layar | Di tablet, seluruh angka layar alat tampil diperbesar tanpa terpotong, untuk keempat alat |
| Pencahayaan | Angka, termasuk dua desimal, terbaca di tayangan dan foto bukti pada jam terang dan redup, tanpa pantulan yang menutupi angka |
| Foto bukti | Potongan di tablet menunjukkan layar angka; gambar penuh dapat dibuka |
| Privasi | Gambar penuh tidak memperlihatkan wajah, KTP, layar tablet atau dokumen pelanggan |

### C3. Antrean alat dengan 4 meja bersamaan

Siapkan 4 meja, masing-masing dengan perangkat CS (akun CS berbeda), tablet pelanggan dan satu sesi contoh berisi
barang. Jalankan bersamaan dan catat waktu dengan jam yang sama:

1. **Semua meminta sekaligus.** Keempat CS memilih **Minta XRF** dalam selisih beberapa detik. Dua meja langsung
   mendapat XRF; dua meja lain masuk antrean urutan ke-1 dan ke-2 sesuai urutan meminta. Tablet kedua meja yang menunggu
   menampilkan "Menunggu alat" dengan urutan yang sama.
2. **Penyerahan.** Salah satu pemegang menyimpan hasil. Dalam 5–10 detik, meja urutan ke-1 mendapat tawaran
   **Ambil alat** dengan hitung mundur 60 detik, dan meja urutan ke-2 menjadi urutan ke-1.
3. **Tawaran dilewatkan.** Meja yang mendapat tawaran tidak menekan apa pun selama 60 detik. Tawaran berpindah ke meja
   berikutnya, dan meja yang melewatkan melihat pesan bahwa waktu habis.
4. **Keluar antrean.** Satu meja yang menunggu memilih **Keluar antrean**; urutan meja di belakangnya maju.
5. **Pengingat.** Satu pemegang menahan alat lebih dari 3 menit sementara meja lain menunggu; layar pemegang menampilkan
   pengingat jumlah meja yang menunggu.
6. **Perangkat CS terputus.** Matikan Wi-Fi perangkat CS yang sedang menunggu selama lebih dari 2 menit. Tempatnya di
   antrean hilang dan meja di belakangnya maju. Matikan Wi-Fi perangkat CS yang memegang alat lebih dari 2 menit; alat
   dilepas dan ditawarkan ke antrean.
7. **Jenis berbeda.** Selama antrean XRF berjalan, meja lain meminta **Timbangan air**; antrean XRF tidak
   memengaruhinya.
8. **Pelepasan oleh admin.** Admin melepas alat yang tertahan dengan alasan; alat ditawarkan ke antrean.

| Yang diuji | Lulus bila |
|---|---|
| Pembagian unit | Satu unit tidak pernah dipakai dua meja sekaligus; tidak ada meja yang memegang dua alat |
| Urutan | Tawaran diterima meja sesuai urutan meminta |
| Kecepatan | Tawaran tampil di meja berikutnya paling lambat 10 detik setelah alat dilepas |
| Tawaran dilewatkan | Setelah 60 detik tawaran berpindah dan meja yang melewatkan diberi tahu |
| Tablet | Tablet meja yang menunggu menampilkan urutan yang sama dengan layar CS-nya |
| Pemulihan | Antrean dan alat pulih sendiri setelah perangkat CS terputus lebih dari 2 menit |

Tanpa perangkat, logika antrean sudah diuji di basis data uji, termasuk 4 meja yang meminta 2 XRF bersamaan tiga kali
berturut-turut (`src/lib/server/inspection-devices.test.ts`). Uji di toko ini memeriksa hal yang tidak dapat diuji di
sana: jaringan toko, perangkat CS dan tablet, kamera, serta alur kerja CS sebenarnya.

### Yang dicatat dari Tahap C

| Data | Hasil |
|---|---|
| Tanggal uji dan petugas | |
| Merek, tipe dan firmware keempat kamera | |
| Pengaturan gambar kamera (eksposur, kecerahan, kontras, mode malam) | |
| Area layar tiap alat (x, y, lebar, tinggi) | |
| Keterbacaan terang / redup per alat | |
| Perangkat CS dan tablet tiap meja, versi Chrome | |
| Langkah C3 1–8: hasil aktual dan waktu | |
| Kendala lain | |
