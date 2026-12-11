# Uji coba kamera alat uji

Panduan untuk tim Safar dan pemasang perangkat. Tujuannya memastikan satu kamera dapat menampilkan layar timbangan ke tablet pelanggan dengan jelas dan cepat, sebelum kamera untuk alat lain dibeli dan sebelum kamera dipakai saat pelayanan.

## Latar belakang

- Toko memiliki 3–4 meja CS dan satu set alat uji (timbangan digital, timbangan air, XRF) di belakang meja pelayanan, dipakai bergantian oleh semua CS.
- Setiap alat akan memiliki satu kamera yang diarahkan ke layar alat. Pelanggan melihat tayangannya di tablet mejanya selama barangnya diperiksa.
- Saat CS menetapkan hasil, sistem menyimpan satu foto dari kamera sebagai bukti. Video tidak direkam oleh sistem; rekaman keamanan tetap memakai CCTV toko yang terpisah.

Uji coba ini hanya memakai **satu kamera di timbangan digital**.

## Perangkat untuk uji coba

| Perangkat | Jumlah | Persyaratan |
|---|---|---|
| Kamera IP | 1 | Mendukung RTSP; video H.264 (bukan hanya H.265); resolusi 1080p; dapat fokus jarak dekat (sekitar 20–50 cm) atau memiliki lensa yang dapat diatur; tanpa mikrofon atau mikrofon dapat dimatikan; dapat dipakai tanpa akun atau aplikasi cloud merek. Lebih baik PoE. |
| Mini PC | 1 | Prosesor 4 inti, RAM 8 GB, SSD, port Ethernet, alamat IP tetap. Ubuntu 24.04 disarankan (Windows juga bisa). Menjalankan server video go2rtc dan Caddy untuk HTTPS. |
| Switch PoE | 1 | Bila kamera PoE; minimal 4 port agar cukup untuk kamera alat lainnya nanti. |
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
   `preload` di `go2rtc.yaml`, dan mengatur interval I-frame kamera sekitar 1 detik (`deploy/kamera/README.md`).
2. Admin mendaftarkan alat di **Meja & tablet → Alat uji**: nama, jenis pemeriksaan, alamat server kamera dan nama
   kamera. Alat tanpa kamera cukup diisi nama dan jenisnya.
3. Di tab **Barang & pemeriksaan**, CS memilih **Pakai alat** untuk barang yang diperiksa. Satu alat hanya dipakai satu
   CS; CS lain melihat siapa yang memakainya. Pemakaian berakhir sendiri 2 menit setelah perangkat CS berhenti
   tersambung.
4. Sistem memeriksa kamera (paling lama 3 detik). Bila berhasil, CS dan tablet pelanggan melihat siaran langsung. Bila
   gagal, CS dapat mencoba lagi atau memilih **Lanjut tanpa kamera** dengan alasan. Alasan ini terlihat oleh admin dan
   tidak tercantum di laporan pelanggan.
5. Saat CS menyimpan hasil, sistem mengambil satu foto dari kamera sebagai foto bukti (diberi keterangan "Foto kamera
   alat") dan melepas alat. Foto yang diunggah CS diberi keterangan "Foto unggahan CS".
6. Admin dapat melepas alat yang tertahan di panel **Pelayanan berjalan**, dengan alasan.
