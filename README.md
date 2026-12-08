# Safar Gold

- `src/` — sistem operasional baru berbasis SvelteKit; lihat [status dan petunjuk](SAFAR-STATUS.md).
- `docs/` dan `specs/` — brief, spesifikasi dan rencana implementasi.
- `docs/legacy-reference/` — referensi skema dan formula sistem lama; bukan aplikasi yang dapat dijalankan.
- `src/lib/assets/` — aset merek; foto landing page di `src/lib/assets/landing/`.
- `graphify-out/` — knowledge graph proyek.

Aplikasi Next.js lama telah dihapus dari workspace atas permintaan pengguna. Landing page publik tersedia di `/`; data kontak toko diisi di `src/lib/landing-contact.ts`. Sistem baru belum siap production; status deployment dan data di VPS tidak berubah oleh perubahan lokal ini.

Pemeriksaan CI berjalan pada push ke `main` dan pull request. Push ke `main` melanjutkan deployment ke VPS setelah pemeriksaan berhasil; deployment juga dapat dijalankan secara manual dari `main`. Migrasi non-destruktif dijalankan oleh layanan Compose sebelum aplikasi dimulai; lihat [panduan deployment](docs/deployment.md).
