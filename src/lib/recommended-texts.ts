// Recommended wording for the four texts the administrator publishes in Naskah persetujuan (owner decision 2026-12-18:
// "gunakan rekomendasi"). They only fill the draft form; an administrator still reviews and publishes them. The akad
// texts use the placeholders of akad.ts, filled from each transaction.
export type ConsentKind = 'inspection' | 'akad' | 'akad_buy' | 'declaration';

export const recommendedTexts: Record<ConsentKind, string> = {
	inspection: `Saya mengizinkan petugas Safar Gold memeriksa barang yang tercantum di atas untuk memastikan jenis, berat, dan kadarnya.

Untuk memastikan kadar, barang dapat dipotong, dipatahkan, dikikir, atau dibongkar sesuai tindakan yang dijelaskan petugas. Saya memahami bahwa tindakan tersebut dapat mengubah bentuk barang dan barang tidak dapat dikembalikan ke keadaan semula.

Pemeriksaan dilakukan di hadapan saya dan hasilnya ditampilkan pada layar ini. Persetujuan ini hanya untuk pemeriksaan; keputusan menjual tetap saya ambil setelah melihat hasil pemeriksaan dan harga.

Bila saya tidak setuju, barang tidak akan dipotong.`,

	akad: `{sapaan} menjual {barang} kepada Safar Gold dengan berat bersih {berat} dan golongan {golongan}, seharga {harga}, dibayar lunas {pembayaran}.

Dan saya, atas nama Safar Gold, menerima dan membeli {barang} tersebut dari {sapaan} dengan harga tersebut.

Dengan menandatangani, {sapaan} menyatakan telah memeriksa rincian barang, berat, kadar, dan harga yang tercantum, serta memahami bahwa barang yang telah dijual tidak dapat diminta kembali.

{sapaan} rida dan setuju?`,

	akad_buy: `{sapaan} membeli {barang} dari Safar Gold seharga {harga}, dibayar lunas {pembayaran}.

Dan saya, atas nama Safar Gold, menjual {barang} tersebut kepada {sapaan} dengan harga tersebut. Barang diserahkan setelah pembayaran diterima Safar Gold.

Dengan menandatangani, {sapaan} menyatakan telah memeriksa barang, jumlah, dan harga yang tercantum.

{sapaan} rida dan setuju?`,

	declaration: `Saya menyatakan dengan sebenarnya bahwa:

1. Barang yang saya jual adalah milik saya yang sah, atau saya membawanya atas izin pemiliknya, dan bukan hasil kejahatan maupun barang sengketa.

2. Keterangan status kepemilikan dan asal usul perolehan yang saya berikan kepada petugas adalah benar.

3. Data pribadi yang saya berikan adalah benar dan boleh dicatat Safar Gold untuk keperluan transaksi ini.

4. Saya menyetujui bahwa barang telah diperiksa dan dapat dipotong, dipatahkan, dirusak, atau dibongkar untuk keperluan pemeriksaan.

5. Barang yang telah dijual kepada Safar Gold tidak dapat diminta kembali.

6. Segala tuntutan hukum atas asal usul barang menjadi tanggung jawab saya sepenuhnya dan membebaskan Safar Gold dari tuntutan tersebut.`
};
