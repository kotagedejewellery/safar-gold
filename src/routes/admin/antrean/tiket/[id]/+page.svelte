<script lang="ts">
	import type { PageData } from './$types';
	import { laneNames } from '../../../../../lib/lanes';
	let { data }: { data: PageData } = $props();
	let ticket = $derived(data.ticket);
	let number = $derived(`${ticket.lane === 'lm' ? 'LM' : 'P'}-${String(ticket.number).padStart(3, '0')}`);
</script>

<svelte:head><title>Tiket antrean {number} — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main>
	<div class="controls"><a href="/admin/antrean">Kembali ke antrean</a><button onclick={() => window.print()}>Cetak tiket</button></div>
	<article aria-label={`Tiket antrean ${number}`}>
		<strong class="brand">Safar Gold</strong>
		<h1>Nomor antrean</h1>
		<p class="number">{number}</p>
		<p class="lane">{laneNames[ticket.lane as 'lm' | 'perhiasan'].full}</p>
		<p>{ticket.service_date}</p>
		<p>Mohon menunggu hingga nomor Anda dipanggil.</p>
	</article>
	<p class="help">Jika tiket tidak tercetak, periksa printer dan cetak kembali dari halaman ini.</p>
</main>

<style>
	:global(*) { box-sizing: border-box; }
	:global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: system-ui, sans-serif; }
	main { max-width: 520px; padding: 32px 20px; margin: auto; }
	.controls { display: flex; flex-wrap: wrap; gap: 16px; align-items: center; justify-content: space-between; margin-bottom: 24px; }
	a { color: #71520b; text-underline-offset: 4px; }
	button { min-height: 48px; padding: 10px 18px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-weight: 650; cursor: pointer; }
	button:focus-visible, a:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	article { width: min(100%, 320px); margin: auto; padding: 24px 16px; border: 1px solid #e8e4d8; background: white; text-align: center; }
	.brand { font-size: 1.1rem; }
	h1 { margin: 24px 0 8px; font-size: 1rem; font-weight: 500; }
	p { margin: 8px 0; line-height: 1.45; }
	.number { margin: 0; font-size: clamp(2.5rem, 12vw, 4rem); font-weight: 700; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
	.lane { font-weight: 600; }
	.help { color: #606060; margin-top: 24px; }
	@media print { :global(body) { background: #fff; color: #000; } main { width: 100%; max-width: none; margin: 0; padding: 0; } .controls, .help { display: none; } article { width: 100%; max-width: none; padding: 4mm 0; border: 0; } .number { font-size: 28pt; } }
</style>
