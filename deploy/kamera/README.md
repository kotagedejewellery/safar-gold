# Pemasangan server kamera alat

Untuk pemasang perangkat dan pengembang. Isi folder ini menyiapkan mini PC toko agar tayangan kamera alat uji dapat
dibuka dari halaman uji coba `https://safargold.com/uji-kamera` (Tahap 2) dan saat pelayanan, ketika CS memakai alat
untuk pemeriksaan (Tahap 3). Tujuan dan kriteria uji ada di `docs/uji-coba-kamera-alat.md`.

## Cara kerja

```
Kamera IP --RTSP--> go2rtc (mini PC) --WebRTC--> tablet pelanggan / perangkat CS
                       ^
                Caddy (HTTPS kamera.safargold.com): hanya /api/webrtc dan /api/frame.jpeg
```

- Browser membuka aplikasi dari server Safar seperti biasa, lalu mengambil tayangan langsung dari mini PC di jaringan
  toko. Video tidak melewati server Safar dan tidak direkam.
- Kata sandi kamera hanya ada di `go2rtc.yaml` di mini PC.

## Yang perlu disiapkan Safar

1. Mini PC dengan alamat IP tetap di jaringan tablet dan perangkat CS (contoh `192.168.1.50`).
2. Kamera dengan alamat IP tetap, sebaiknya di jaringan terpisah yang hanya dapat dijangkau mini PC.
3. Akses ke pengelola DNS domain safargold.com, untuk:
   - membuat catatan `A` `kamera.safargold.com` yang mengarah ke IP lokal mini PC;
   - membuat token API DNS yang hanya boleh mengubah zona safargold.com (dipakai Caddy untuk membuat sertifikat).
4. Akses admin router toko, bila router menolak jawaban DNS ke alamat lokal (lihat Kendala).

## Pemasangan di mini PC (Ubuntu 24.04, disarankan)

1. Pasang ffmpeg (dipakai go2rtc untuk foto sesaat): `sudo apt install ffmpeg`.
2. Unduh go2rtc (`go2rtc_linux_amd64`) dari https://github.com/AlexxIT/go2rtc/releases, simpan sebagai
   `/usr/local/bin/go2rtc`, lalu `sudo chmod +x /usr/local/bin/go2rtc`.
3. Salin `go2rtc.yaml` ke `/etc/go2rtc/go2rtc.yaml` dan ganti nilai bertanda `GANTI`: IP mini PC dan alamat RTSP kamera.
   Batasi file: `sudo chmod 600 /etc/go2rtc/go2rtc.yaml`.
4. Unduh Caddy dari https://caddyserver.com/download dengan modul DNS penyedia domain safargold.com
   (misalnya `caddy-dns/cloudflare`), simpan sebagai `/usr/local/bin/caddy`.
5. Salin salah satu Caddyfile ke `/etc/caddy/Caddyfile` dan sesuaikan nama modul DNS di blok `tls`:
   - `Caddyfile.uji-coba` selama uji coba di halaman `/uji-kamera` (tanpa pemeriksaan token);
   - `Caddyfile` setelah uji coba lulus dan kamera dipakai saat pelayanan. Setiap tayangan dan foto sesaat diperiksa ke
     `https://safargold.com/api/camera-auth`, sehingga mini PC memerlukan internet; tanpa itu tayangan ditolak dan CS
     melanjutkan pemeriksaan tanpa kamera.
6. Simpan token DNS di `/etc/caddy/caddy.env` dengan isi `DNS_API_TOKEN=...`, lalu `sudo chmod 600 /etc/caddy/caddy.env`.
7. Buat dua layanan systemd agar keduanya menyala sendiri setelah mini PC dinyalakan ulang:

   `/etc/systemd/system/go2rtc.service`
   ```
   [Unit]
   Description=go2rtc kamera alat
   After=network-online.target
   Wants=network-online.target
   [Service]
   ExecStart=/usr/local/bin/go2rtc -config /etc/go2rtc/go2rtc.yaml
   Restart=always
   RestartSec=3
   [Install]
   WantedBy=multi-user.target
   ```

   `/etc/systemd/system/caddy.service`
   ```
   [Unit]
   Description=Caddy kamera.safargold.com
   After=network-online.target
   Wants=network-online.target
   [Service]
   EnvironmentFile=/etc/caddy/caddy.env
   ExecStart=/usr/local/bin/caddy run --config /etc/caddy/Caddyfile
   Restart=always
   RestartSec=3
   AmbientCapabilities=CAP_NET_BIND_SERVICE
   [Install]
   WantedBy=multi-user.target
   ```

   Lalu `sudo systemctl daemon-reload && sudo systemctl enable --now go2rtc caddy`.
8. Firewall mini PC (`ufw`): buka 443/tcp dan 8555/tcp+udp hanya untuk jaringan tablet dan CS. Port 1984 dan 8554 tidak
   perlu dibuka karena hanya mendengarkan di mini PC itu sendiri.

Windows dapat dipakai dengan program yang sama (`go2rtc_win64.zip`, Caddy versi Windows, ffmpeg di PATH). Kedua program
dijalankan sebagai layanan, misalnya dengan Penjadwal Tugas saat komputer menyala.

## Pengamanan kamera

- Ganti kata sandi bawaan kamera dan buat akun khusus yang hanya dapat melihat tayangan.
- Matikan fitur cloud, P2P, dan aplikasi merek kamera; matikan mikrofon.
- Perbarui firmware kamera sebelum dipasang.
- Atur interval I-frame (GOP) kamera sekitar 1 detik, misalnya 25 bila kamera 25 fps. Penonton baru menunggu I-frame
  berikutnya sebelum gambar pertama tampil; interval panjang membuat pemeriksaan kamera saat CS memesan alat gagal.
- Setiap kamera alat ditulis di `streams` dan di `preload` pada `go2rtc.yaml`. Nama yang dipakai: `xrf1`, `xrf2`,
  `air1`, `air2` (dan `timbangan` untuk kamera uji coba). Tempel label nama itu pada kamera dan alatnya.
- Atur pencahayaan gambar **di kamera** (halaman web kamera), bukan di aplikasi: eksposur manual atau terkunci, matikan
  mode malam/IR dan WDR otomatis bila angka layar alat jadi pudar, lalu sesuaikan kecerahan dan kontras sampai angka
  terbaca pada jam toko paling terang dan paling redup. Pengaturan di kamera berlaku sama untuk tayangan dan foto bukti.
- Empat kamera 1080p pada 2–4 Mbps memakai sekitar 16 Mbps di jaringan kamera; mini PC hanya meneruskan video
  (tanpa mengubah format), sehingga mini PC uji coba cukup untuk keempatnya.

## Memeriksa hasil pemasangan

1. Dari perangkat CS di jaringan toko, buka `https://kamera.safargold.com/api/frame.jpeg?src=xrf1`, lalu ulangi untuk
   `xrf2`, `air1` dan `air2` (masih memakai `Caddyfile.uji-coba`). Hasilnya harus foto dari kamera yang benar tanpa
   peringatan sertifikat.
2. Buka `https://safargold.com/uji-kamera` (masuk sebagai CS, admin, atau akun tablet meja), isi alamat
   `https://kamera.safargold.com` dan nama kamera `timbangan`, lalu pilih **Sambungkan**.
3. Bila Chrome menanyakan izin mengakses perangkat di jaringan lokal, pilih **Izinkan**. Ini dilakukan sekali per
   perangkat oleh petugas.
4. Lanjutkan langkah uji di `docs/uji-coba-kamera-alat.md`.

## Mendaftarkan alat di aplikasi

Admin membuka **Meja & tablet → Alat uji**, lalu menambah setiap alat (nama, jenis pemeriksaan). Untuk alat berkamera,
isi alamat server kamera `https://kamera.safargold.com` dan nama kamera sesuai `streams` di `go2rtc.yaml`. Alat tanpa
kamera tetap dapat dipesan CS; pemeriksaannya dicatat tanpa siaran langsung.

| Nama alat | Jenis | Nama kamera |
|---|---|---|
| XRF 1 | XRF | `xrf1` |
| XRF 2 | XRF | `xrf2` |
| Timbangan air 1 | Timbangan air | `air1` |
| Timbangan air 2 | Timbangan air | `air2` |

Isi juga **Area layar angka** setiap alat (lihat `docs/uji-coba-kamera-alat.md`, bagian Area layar dan pencahayaan),
agar tablet memperbesar layar alat.

## Kendala yang mungkin muncul

| Gejala | Penyebab dan penanganan |
|---|---|
| `kamera.safargold.com` tidak ditemukan dari tablet | Router atau DNS penyedia internet menolak jawaban ke alamat lokal. Tambahkan nama ini di DNS lokal router (static DNS / host entry) ke IP mini PC. |
| Halaman uji: "Server kamera tidak dapat dijangkau" | Periksa izin akses jaringan lokal di pengaturan situs Chrome, jaringan tablet (bukan Wi-Fi tamu), dan firewall mini PC. |
| Status "Menyambungkan…" lama, lalu terhenti | Port 8555 tertutup atau IP di `candidates` salah. |
| Foto sesaat gagal tetapi tayangan berjalan | ffmpeg belum terpasang di mini PC. |
| Saat pelayanan, tayangan ditolak (403) padahal `/uji-kamera` berjalan | Caddy memakai `Caddyfile` dengan pemeriksaan token: buka tayangan dari alat yang dipesan CS, bukan dari halaman uji. Bila tetap ditolak, periksa apakah mini PC dapat membuka `https://safargold.com`. |
| Pemeriksaan kamera gagal tetapi tayangan muncul beberapa detik kemudian | Interval I-frame kamera terlalu panjang; atur sekitar 1 detik, dan pastikan kamera ada di `preload`. |
| Tayangan patah-patah | Turunkan bitrate kamera (misalnya 2–4 Mbps), pastikan kamera memakai H.264, bukan H.265. |

## Uji di komputer pengembang

Tanpa kamera asli, go2rtc dapat memutar gambar uji dari Docker (sementara, dihapus saat dihentikan):

```
# go2rtc.yaml uji: api listen ":1984" dengan origin "*", rtsp listen "127.0.0.1:8554",
# webrtc candidates [127.0.0.1:8555], streams: uji: ffmpeg:virtual?video=testsrc2&size=1080#video=h264
docker run -d --rm --name safar-camera-pilot-test -p 127.0.0.1:1984:1984 -p 8555:8555/tcp -p 8555:8555/udp \
  -v <folder berisi go2rtc.yaml uji>:/config alexxit/go2rtc:latest
SAFAR_UI_CAMERA_CONTAINER=safar-camera-pilot-test node --env-file=.env.ui-test.local scripts/test-camera-pilot-ui.mjs
docker stop safar-camera-pilot-test
```

Alur pelayanan lengkap (pemesanan alat, pemeriksaan token oleh Caddy, siaran di tablet, foto bukti kamera, kamera
macet, pelepasan alat oleh admin) diuji dengan go2rtc dan Caddy sementara yang dinyalakan dan dihapus oleh skripnya
sendiri. Server pengembang harus berjalan di `SAFAR_UI_TEST_URL` dan port 8555 tidak sedang dipakai:

```
node --env-file=.env.ui-test.local scripts/test-inspection-devices-ui.mjs
```

`origin "*"` hanya untuk uji lokal. Di mini PC toko, header CORS diatur Caddy dan hanya mengizinkan `https://safargold.com`.
