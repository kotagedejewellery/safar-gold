<script lang="ts">
	import '#lib/admin-workspace.css';
	import ConsentDrafts from '../ConsentDrafts.svelte';
</script>

<svelte:head><title>Naskah persetujuan — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main>
	<section class="admin-workspace">
		<h1>Naskah persetujuan</h1>
		<p>Siapkan, tinjau, dan tetapkan redaksi persetujuan pemeriksaan barang.</p>
		<div class="tool"><ConsentDrafts /></div>
	</section>
</main>

<style>
	:global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	.tool { margin-top: 24px; }
</style>
