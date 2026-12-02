# Safar Gold

- `src/` — sistem operasional baru berbasis SvelteKit; lihat [status dan petunjuk](SAFAR-STATUS.md).
- `docs/` dan `specs/` — brief, spesifikasi dan rencana implementasi.
- `docs/legacy-reference/` — referensi skema dan formula sistem lama; bukan aplikasi yang dapat dijalankan.
- `assets/brand/` — aset merek yang dipertahankan untuk pengembangan berikutnya.
- `graphify-out/` — knowledge graph proyek.

Aplikasi Next.js lama telah dihapus dari workspace atas permintaan pengguna. Landing page akan dibuat ulang pada tahap akhir. Sistem baru belum siap production; status deployment dan data di VPS tidak berubah oleh perubahan lokal ini.

Pemeriksaan CI berjalan pada push ke `main` dan pull request. Deployment ke VPS hanya dijalankan melalui `workflow_dispatch` pada `main` setelah persiapan dan persetujuan operasional; lihat [panduan deployment](docs/deployment.md). Migrasi tidak dijalankan oleh workflow atau startup.
