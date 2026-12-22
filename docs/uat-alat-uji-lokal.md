# UAT alat uji di komputer lokal (sebelum alat tersedia)

Panduan untuk tim Safar yang menjalankan UAT. Bagian Persiapan dikerjakan oleh pengembang. Tujuannya menguji seluruh
alur alat uji tanpa XRF, timbangan air, dan kamera fisik:

- pendaftaran alat;
- pemesanan dan antrean alat oleh beberapa meja;
- pengisian hasil;
- kamera dan foto bukti;
- tampilan di tablet pelanggan.

Semua dijalankan di satu komputer dengan data lokal, bukan di safargold.com.

Sistem tidak menerima data langsung dari alat. CS membaca angka di layar alat lalu mengetiknya, jadi semua logika dapat
diuji dengan angka contoh. Kamera diganti gambar uji yang dibuat komputer.

**Yang tidak dapat diuji di sini** dan menunggu alat tiba (lihat
[Tahap C](uji-coba-kamera-alat.md#tahap-c-uji-di-toko-4-meja-2-xrf-2-timbangan-air)):

- keterbacaan angka di layar alat asli lewat kamera;
- pencahayaan, pantulan, dan penempatan kamera;
- Area layar angka yang sebenarnya;
- format hasil XRF asli;
- jaringan toko dengan `kamera.safargold.com`;
- waktu kerja dengan alat fisik.

Isi kolom **Hasil aktual** dengan yang benar-benar terlihat. Jangan menulis "lulus" dari dugaan. Catat tanggal, nama
penguji, browser, dan ukuran jendela.

## Persiapan (pengembang)

Semua perintah dijalankan di PowerShell dari folder proyek. Perlu Docker Desktop dan Node.js.

1. Nyalakan database lokal bila belum menyala:
   `docker compose -f compose.local.yml up -d postgres`
2. Pastikan akun uji lokal tersedia:
   `npm run seed:local-accounts`. Akun yang sudah ada tidak diubah. Email
   dan kata sandinya ada di `.env.ui-test.local`. Jangan disebarkan, dan jangan dipakai di produksi.
3. Jalankan aplikasi. Kamera alat memerlukan `BETTER_AUTH_SECRET`. Untuk UAT lokal, buat secret acak yang hanya
   berlaku selama jendela PowerShell ini terbuka:
   ```powershell
   $env:BETTER_AUTH_SECRET = [Convert]::ToBase64String((1..32 | ForEach-Object { [byte](Get-Random -Maximum 256) }))
   node --env-file=.env.ui-test.local node_modules/vite/bin/vite.js dev --port 5173 --strictPort
   ```
   Aplikasi terbuka di `http://localhost:5173`. Bila aplikasi dijalankan ulang dengan secret baru, semua akun harus
   masuk lagi.
4. Nyalakan kamera simulasi di jendela PowerShell lain:
   ```powershell
   docker run -d --rm --name safar-uat-camera-tmp -p 127.0.0.1:1984:1984 -p 8555:8555/tcp -p 8555:8555/udp -v "${PWD}\deploy\kamera\go2rtc.uat-lokal.yaml:/config/go2rtc.yaml:ro" alexxit/go2rtc:latest
   ```
   Ada dua kamera: `air2` dan `xrf2`. Periksa dengan membuka
   `http://localhost:1984/api/frame.jpeg?src=air2`, yang harus menampilkan gambar uji. Kamera simulasi hanya dapat
   dibuka dari komputer ini (`http://localhost`), jadi tablet pelanggan juga dibuka sebagai jendela browser di komputer
   ini.
5. Siapkan jendela browser terpisah untuk setiap akun, misalnya beberapa profil Chrome atau jendela Incognito, sebab
   satu jendela hanya dapat memakai satu akun:
   - Admin, ukuran desktop.
   - CS Uji di Meja 1, ukuran desktop.
   - Tablet Meja 1 di `/pelanggan`, ukuran 1280 × 800 lewat DevTools (Ctrl+Shift+M).
   - Untuk skenario D: dua atau tiga jendela CS tambahan.

## Data uji (admin, sekali)

1. **Pengguna**: untuk skenario antrean (D), buat tiga akun CS lokal, yaitu `CS UAT 2`, `CS UAT 3`, dan `CS UAT 4`,
   dengan email berakhiran `@example.test`. Akun ini hanya ada di database lokal. Nonaktifkan setelah UAT bila tidak
   dipakai lagi.
2. **Meja & tablet → Meja**: pastikan ada Meja 1 sampai Meja 4. Hanya Meja 1 yang memiliki tablet; meja lain tidak
   memerlukannya untuk UAT ini.
3. **Meja & tablet → Alat uji**: pastikan ada dua unit setiap jenis. Satu unit memakai kamera simulasi dan satu tanpa
   kamera, sehingga kedua keadaan teruji:

   | Nama alat | Jenis | Alamat server | Nama kamera | Area layar angka |
   |---|---|---|---|---|
   | Timbangan air 1 (sudah ada) | Timbangan air | (kosong) | (kosong) | (kosong) |
   | Timbangan air 2 | Timbangan air | `http://localhost:1984` | `air2` | `30, 30, 40, 40` |
   | XRF 1 (sudah ada) | XRF | (kosong) | (kosong) | (kosong) |
   | XRF 2 | XRF | `http://localhost:1984` | `xrf2` | (kosong) |

4. **Sesi contoh**: CS Uji memilih **Meja saya** = Meja 1, mengambil nomor dari kios (akun kios di
   `.env.ui-test.local`), lalu memanggil dan memulai sesi. Pelanggan **menjual** perhiasan dengan dua barang, misalnya
   "Cincin UAT" dan "Gelang UAT", sampai tahap **Pemeriksaan** (lihat [Panduan bagian 5](panduan-penggunaan.md#5-pelayanan-di-meja-cs)).
   Pakai nama dan nomor HP contoh, bukan data pelanggan nyata.

## Skenario

### A. Pendaftaran alat (admin)

| No | Langkah | Hasil yang diharapkan | Hasil aktual |
|---|---|---|---|
| A1 | Tambah alat dengan Area layar `90, 0, 20, 10` | Ditolak: "Area layar diisi empat angka persen… tidak melewati 100…". Alat tidak tersimpan. | Belum diuji |
| A2 | Tambah alat dengan nama kamera berisi spasi, misalnya `air 2` | Ditolak dengan pesan alamat dan nama kamera. | Belum diuji |
| A3 | Tambah alat dengan nama yang sudah ada | Ditolak: "Nama alat sudah terdaftar." | Belum diuji |
| A4 | Buka Dashboard | Bagian alat uji menampilkan keempat alat berstatus **Siap**. | Belum diuji |

### B. Pemeriksaan di satu meja (CS Uji, Meja 1, dan tablet Meja 1)

| No | Langkah | Hasil yang diharapkan | Hasil aktual |
|---|---|---|---|
| B1 | Pilih "Cincin UAT", lalu **Pakai alat** pada Timbangan air 2 | CS: "Anda memakai Timbangan air 2", pemeriksaan kamera berhasil, dan pratinjau kamera tampil. Formulir otomatis berisi Timbangan air dan status Hasil dicatat. | Belum diuji |
| B2 | Lihat tablet | Panel Timbangan air 2 berlabel **Siaran langsung** dan menampilkan area layar yang diperbesar. Baris pemeriksaan menandai Timbangan air **Berjalan**. **Lihat gambar penuh** menampilkan seluruh gambar, lalu **Perbesar layar alat** kembali. | Belum diuji |
| B3 | Isi berat `3,555`, lalu simpan | Ditolak: "Isi berat dengan dua angka di belakang koma, misalnya 3,55." | Belum diuji |
| B4 | Isi berat `3,55`, isi Hasil untuk pelanggan "Lolos uji air", lalu simpan | CS: "Foto kamera alat tersimpan sebagai foto bukti…". Alat dilepas dan kembali **Siap**. Tablet: siaran berhenti; baris Timbangan air selesai dengan "3,55 gram"; panel **Hasil ditetapkan** menampilkan foto kamera dan "Lolos uji air". Tanpa Hasil untuk pelanggan, panel menampilkan berat "3,55 gram". | Belum diuji |
| B5 | Pilih "Gelang UAT", lalu **Pakai alat** pada XRF 1 (tanpa kamera) | Tablet: "Pemeriksaan ini berjalan tanpa kamera. Hasilnya tetap dicatat petugas." | Belum diuji |
| B6 | Isi kadar `101`, lalu `75,5`, lalu simpan | Nilai 101 ditolak (batas 0–100). Nilai 75,5 tersimpan, ditampilkan di tablet apa adanya tanpa pembulatan, dan alat dilepas. | Belum diuji |
| B7 | Pakai XRF 2, lalu **Lepas alat tanpa hasil** | Alat kembali Siap tanpa catatan baru. Siaran di tablet berhenti. | Belum diuji |
| B8 | Simpan satu pemeriksaan dengan status **Tertunda**, lalu lanjutkan sampai Hasil dicatat | Riwayat catatan menunjukkan Tertunda, lalu hasilnya. Tablet menandai pemeriksaan berjalan, lalu selesai. | Belum diuji |
| B9 | Teruskan sampai **Validasi ulang** (setelah persetujuan potong di tablet), lalu pakai Timbangan air 2 lagi | Formulir dan tablet menyebut tahap validasi ulang. Hasil validasi tersimpan terpisah dari hasil awal. | Belum diuji |

### C. Kamera bermasalah

| No | Langkah | Hasil yang diharapkan | Hasil aktual |
|---|---|---|---|
| C1 | Jalankan `docker pause safar-uat-camera-tmp`, lalu **Pakai alat** pada Timbangan air 2 | Dalam sekitar 3 detik muncul "Kamera tidak menjawab dalam 3 detik." | Belum diuji |
| C2 | Pilih alasan "Jaringan bermasalah", lalu **Lanjut tanpa kamera** | CS: "Tanpa kamera: Jaringan bermasalah". Tablet: "Pemeriksaan ini berjalan tanpa kamera…". Hasil tetap dapat disimpan. | Belum diuji |
| C3 | Jalankan `docker unpause safar-uat-camera-tmp`. Pakai Timbangan air 2 sampai siaran tampil, lalu pause lagi sebelum menyimpan hasil | Hasil tetap tersimpan dan alat dilepas. CS diberi tahu bahwa foto kamera tidak dapat diambil dan perlu ditambahkan foto bukti secara manual. | Belum diuji |
| C4 | Jalankan unpause, lalu ulangi B1 | Kamera kembali normal tanpa memulai ulang aplikasi. | Belum diuji |

### D. Antrean alat dengan beberapa meja

Setiap CS UAT masuk di jendelanya sendiri, memilih mejanya (CS UAT 2 di Meja 2, dan seterusnya), dan membuka satu sesi
contoh sampai tahap Pemeriksaan.

| No | Langkah | Hasil yang diharapkan | Hasil aktual |
|---|---|---|---|
| D1 | CS UAT 2 memakai Timbangan air 1, CS UAT 3 memakai Timbangan air 2 | Daftar alat di setiap meja menunjukkan siapa yang memakai: "Dipakai Meja 2 · CS UAT 2". | Belum diuji |
| D2 | CS Uji (Meja 1) menekan **Minta Timbangan air** | CS: "Menunggu Timbangan air, urutan ke-1". Tablet Meja 1: **Menunggu alat**, urutan 1, "Semua Timbangan air sedang dipakai meja lain." | Belum diuji |
| D3 | CS UAT 4 menekan **Minta Timbangan air** | CS UAT 4 mendapat urutan ke-2. | Belum diuji |
| D4 | CS UAT 2 menyimpan hasil, sehingga alatnya dilepas | Meja 1 mendapat "Timbangan air 1 siap untuk Anda… Ambil dalam 60 detik". Tablet Meja 1: "Timbangan air sudah siap; petugas segera memakainya." CS UAT 4 tetap menunggu. | Belum diuji |
| D5 | CS Uji menekan **Ambil alat** | Meja 1 memakai Timbangan air 1. CS UAT 4 naik ke urutan ke-1. | Belum diuji |
| D6 | Lepas alat di Meja 1. Saat alat ditawarkan ke CS UAT 4, jangan ambil selama 60 detik | Setelah 60 detik muncul "Waktu mengambil… habis; alat ditawarkan ke meja berikutnya." | Belum diuji |
| D7 | Saat ada meja yang menunggu, meja lain menekan **Pakai alat** pada unit yang sedang ditawarkan | Ditolak: alat "sedang ditawarkan ke meja yang lebih dulu mengantre". | Belum diuji |
| D8 | Satu CS yang memegang alat menutup tab browsernya, lalu tunggu lebih dari 2 menit | Alat kembali **Siap**, atau ditawarkan ke meja berikutnya. | Belum diuji |
| D9 | Admin, di Dashboard, menekan **Lepaskan** pada alat yang dipakai, mengisi alasan, lalu **Lepaskan alat** | Alat dilepas dengan alasan tercatat dan kembali **Siap**, atau ditawarkan ke meja yang menunggu. CS yang tadinya memakai alat itu melihat "Timbangan air 2 dilepas admin. Alasan: …" dalam 10 detik. | Belum diuji |
| D10 | Satu CS menekan **Keluar antrean** | Urutan meja berikutnya naik. | Belum diuji |

### E. Hasil akhir

| No | Langkah | Hasil yang diharapkan | Hasil aktual |
|---|---|---|---|
| E1 | Teruskan sesi Meja 1 sampai dokumen dibuat (Panduan bagian 5; pembayaran dikonfirmasi akun Finance lokal) | Laporan pemeriksaan memuat berat 3,55 gram, kadar 75,5%, dan foto berketerangan "Foto kamera alat: Timbangan air". | Belum diuji |
| E2 | Buka tablet Meja 1 di lebar 390 px (DevTools) selama siaran berjalan | Tidak ada geser ke samping; siaran dan tombolnya tetap dapat dipakai. | Belum diuji |

## Selesai UAT

- Matikan kamera simulasi: `docker stop safar-uat-camera-tmp`. Container langsung terhapus.
- Hentikan aplikasi dengan Ctrl+C. Secret UAT hilang bersama jendela PowerShell.
- Data sesi, alat, dan akun UAT tetap ada di database lokal saja. Jangan menghapus database atau volume lokal untuk
  "membersihkan" hasil UAT. Bila alat atau akun UAT tidak dipakai lagi, nonaktifkan dari halaman admin.
- Kirim tabel hasil, beserta kendala dan screenshot tanpa data pelanggan nyata, ke pengembang.

## Uji otomatis yang sudah ada

Pengembang dapat menjalankan pemeriksaan yang sama secara otomatis sebelum UAT:

- `scripts/test-inspection-devices-ui.mjs` (perlu Docker): kamera simulasi dengan pemeriksaan token seperti mini PC
  toko, siaran di tablet, foto bukti, kamera macet, dan admin melepas alat.
- `npm run test:db -- src/lib/server/inspection-devices.test.ts`: aturan pemesanan dan antrean di database uji
  sementara.

Uji otomatis tidak menggantikan UAT ini. Uji otomatis memakai satu CS dan data buatan, sedangkan UAT memeriksa alur
yang dilihat dan dirasakan petugas.
