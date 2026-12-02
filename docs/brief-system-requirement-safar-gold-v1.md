Brief Kebutuhan Sistem Safar Gold

**V1 | 27 November 2026 | Manager Safar, Developer, dan Finance**

Sistem menghubungkan antrean toko, pelayanan di meja CS, dan konfirmasi pembayaran oleh Finance. Tampilan pelanggan mengikuti jenis layanan dan memperlihatkan hasil pemeriksaan serta nilai transaksi sebelum disetujui.

# Peta fitur inti

| **Modul** | **Kebutuhan fungsional** |
| --- | --- |
| **01 Kios antrean** | Pelanggan memilih layanan dan langsung menerima tiket kertas. Tersedia dua jalur, yaitu jual beli logam mulia (LM) dan jual beli/buyback perhiasan. Kios digunakan untuk mengambil nomor dan mencetak tiket. |
| **02 Monitor toko** | CS mengelola dan memanggil antrean. Nomor panggilan muncul di TV dan dibacakan melalui speaker. TV menampilkan harga emas hari ini serta daftar nomor antrean. Catatan juga mencantumkan video KOL di TV portrait terpisah. |
| **03 Tablet CS dan pelanggan** | Tablet CS memuat CRM, pengelolaan antrean, serta input pemeriksaan dan transaksi. Tablet pelanggan menampilkan sambutan sesuai layanan, hasil cek, serta gramasi dan harga untuk dikonfirmasi. Data awal mencakup sumber mengenal Safar, kepemilikan emas, dan jumlah barang yang dibawa sesuai layanan. |
| **04 Pemeriksaan, akad, dan dokumen** | Catat hasil cek magnet, foto barang, berat/gramasi, hasil timbangan air, dan hasil XRF. Fasilitasi persetujuan dan tanda tangan, validasi ulang, tinjau hasil, konfirmasi harga dan gramasi dalam layar/PDF, BAST, akad jual beli, serta pengiriman invoice ke WhatsApp. |
| **05 Finance** | Sediakan invoice internal untuk Finance dan pencatatan konfirmasi pembayaran secara manual. Untuk pembayaran ke pelanggan, catat nama bank dan nomor rekening. V1 berjalan tanpa integrasi payment gateway. |
| **06 Review CS** | Pelanggan dapat memberi penilaian setelah pelayanan, terutama untuk kualitas pelayanan dan keramahan CS. |

# Perangkat yang dicatat

Kios touchscreen dengan stand dan printer struk Bluetooth. Dua tablet untuk meja layanan, masing-masing untuk CS dan pelanggan, dengan stand serta case. TV untuk informasi antrean dan harga, TV portrait untuk video KOL, dan speaker untuk panggilan. Perangkat pemeriksaan mencakup magnet, timbangan berat, timbangan air, dan XRF. Tripod foto masih perlu diputuskan.

# Alur layanan yang perlu dibangun

**Jual beli LM.** Ambil tiket → dipanggil CS → buka tampilan LM → tinjau dan konfirmasi order → akad/invoice → Finance mencatat konfirmasi pembayaran → review CS. Detail pemeriksaan dan arah pembayaran mengikuti jenis transaksi LM yang dikunci di SOP.

**Buyback perhiasan.** Ambil tiket → dipanggil CS → catat data awal dan barang → pemeriksaan awal → persetujuan dan tanda tangan → validasi ulang sesuai SOP → tinjau hasil, gramasi, dan harga → BAST/akad dan data rekening → invoice dan konfirmasi Finance → review CS.

**Persetujuan pelanggan.** Sediakan kolom nomor HP, NIK, dan tanda tangan. Catatan memuat kesediaan emas dipotong bila diperlukan, pernyataan asal barang yang sah, serta ketentuan barang yang sudah dijual tidak dapat diminta kembali. Redaksi dan waktu persetujuan final mengikuti SOP Safar.

**Pemeriksaan tertunda.** Alur tetap bisa dicatat saat ada langkah pemeriksaan yang belum bisa dilakukan. Usulan implementasi adalah simpan status tertunda dan lanjutkan transaksi yang sama setelah tahap tersebut tersedia. Tentukan langkah yang wajib selesai sebelum akad dan pembayaran.

# Keputusan sebelum pengembangan

| **Topik** | **Yang perlu dikunci** |
| --- | --- |
| **Antrean dan panggilan** | Nama tombol dan cakupan tiap jalur, termasuk apakah jual dan beli LM memakai jalur yang sama. Pilih suara panggilan AI atau rekaman Mbak Gita, serta pembagian tampilan antar-TV. |
| **Harga emas** | Sumber harga, cara dan frekuensi pembaruan, penanggung jawab, serta kapan harga transaksi dikunci. |
| **Urutan pemeriksaan** | Catatan memuat urutan timbangan air dan XRF yang berbeda. Kunci posisi cek magnet dan foto, tahap validasi ulang, dokumentasi timbangan air, serta apakah hasil alat diinput manual atau ditarik ke sistem. |
| **Dokumen dan pembayaran** | Kunci template PDF, BAST, akad, invoice pelanggan, dan invoice internal. Tetapkan momen pembuatan/pengiriman, mekanisme WhatsApp, petugas konfirmasi Finance, serta status pembayaran. |
| **CRM dan review** | Tetapkan data CRM yang wajib, hak akses identitas dan rekening, format penilaian pelanggan, serta siapa yang melihat hasilnya. |

# Persiapan grand opening

Usulan prioritas V1 adalah menuntaskan alur tiket hingga konfirmasi pembayaran dan menguji perangkat di toko. SOP Safar dan video tutorial di website Safar menjadi kelengkapan untuk grand opening. Jadwal serta penanggung jawab mengikuti rencana peluncuran.