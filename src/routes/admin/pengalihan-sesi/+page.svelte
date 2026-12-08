<script lang="ts">
	import '#lib/admin-workspace.css';
	import { page } from '$app/state';
	import SessionTransfer from '../SessionTransfer.svelte';
	// "Alihkan" on the dashboard links here with the session to look up.
	let request = $derived.by(() => {
		const date = page.url.searchParams.get('tanggal') ?? '', lane = page.url.searchParams.get('jalur'), number = Number(page.url.searchParams.get('nomor'));
		return /^\d{4}-\d{2}-\d{2}$/.test(date) && (lane === 'lm' || lane === 'perhiasan') && Number.isInteger(number) && number > 0 ? { key: 1, date, lane, number } as const : null;
	});
</script>

<svelte:head><title>Pengalihan sesi — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main>
	<section class="admin-workspace">
		<h1>Pengalihan sesi</h1>
		<p>Pindahkan sesi pelayanan ke CS lain, misalnya saat CS berhalangan.</p>
		<div class="tool"><SessionTransfer {request} /></div>
	</section>
</main>

<style>
	:global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	.tool { margin-top: 24px; }
</style>
