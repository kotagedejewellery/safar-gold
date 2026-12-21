<script lang="ts">
	import '#lib/admin-workspace.css';
	import { page } from '$app/state';
	import AdminActiveServices from '../AdminActiveServices.svelte';
	import SessionTransfer from '../SessionTransfer.svelte';
	type Request = { key: number; date: string; lane: 'lm' | 'perhiasan'; number: number };
	// "Alihkan" on the dashboard links here with the session to look up; "Alihkan" in the list below picks one in place.
	let picked = $state<Request | null>(null), refresh = $state(0);
	let request = $derived.by((): Request | null => {
		if (picked) return picked;
		const date = page.url.searchParams.get('tanggal') ?? '', lane = page.url.searchParams.get('jalur'), number = Number(page.url.searchParams.get('nomor'));
		return /^\d{4}-\d{2}-\d{2}$/.test(date) && (lane === 'lm' || lane === 'perhiasan') && Number.isInteger(number) && number > 0 ? { key: 1, date, lane, number } : null;
	});
</script>

<svelte:head><title>Pengalihan sesi — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main>
	<section class="admin-workspace">
		<h1>Pengalihan sesi</h1>
		<p>Pindahkan sesi pelayanan ke CS lain, misalnya saat CS berhalangan.</p>
		<div class="split">
			<div class="column"><AdminActiveServices devices={false} {refresh} onTransfer={(next) => picked = { key: (picked?.key ?? 1) + 1, ...next }} /></div>
			<div class="column"><SessionTransfer {request} onTransferred={() => refresh += 1} /></div>
		</div>
	</section>
</main>

<style>
	:global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	/* Running services on the left and the transfer tool on the right when there is room, stacked otherwise. Each column
	   is its own admin-content container, so the components inside lay out for the column's width, not the page's. */
	.split { display: grid; grid-template-columns: minmax(0, 1fr); gap: 28px; }
	.column { container: admin-content / inline-size; min-width: 0; }
	@container admin-content (min-width: 1100px) { .split { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: start; gap: 24px; } }
</style>
