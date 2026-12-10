<script lang="ts">
	import '#lib/admin-workspace.css';
	import ConsentDrafts from '../ConsentDrafts.svelte';
</script>

<svelte:head><title>Naskah persetujuan — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main>
	<section class="admin-workspace">
		<h1>Naskah persetujuan</h1>
		<p>Siapkan, tinjau, dan tetapkan redaksi yang dibacakan CS dan tampil di tablet pelanggan. Setiap naskah memiliki riwayat penetapannya sendiri.</p>
		<h2>Persetujuan pemeriksaan barang</h2>
		<div class="tool"><ConsentDrafts /></div>
		<h2>Akad jual beli</h2>
		<div class="tool"><ConsentDrafts kind="akad" /></div>
		<h2>Pernyataan asal barang</h2>
		<div class="tool"><ConsentDrafts kind="declaration" /></div>
	</section>
</main>

<style>
	:global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	h2 { margin: 40px 0 0; font-size: 1.25rem; color: #182332; }
	.tool { margin-top: 16px; }
</style>
