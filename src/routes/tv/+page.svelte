<script lang="ts">
	import { onMount } from 'svelte';
	import QueueAudio from './QueueAudio.svelte';
	import logo from '#lib/assets/safar-logo.webp';
	type Ticket = { lane: 'lm' | 'perhiasan'; number: number; status: 'waiting' | 'called' };
	let tickets = $state<Ticket[]>([]);
	let connectionState = $state<'loading' | 'ready' | 'offline'>('loading');
	let prices = $state<{ published_at: string; entries: { name: string; unit: string; amount: string }[] } | null>(null);
	let priceState = $state<'loading' | 'ready' | 'offline'>('loading');
	let lanes = [{ id: 'lm', name: 'Logam mulia', prefix: 'LM' }, { id: 'perhiasan', name: 'Perhiasan', prefix: 'P' }] as const;
	const format = (prefix: string, number: number) => `${prefix}-${String(number).padStart(3, '0')}`;
	onMount(() => {
		let stopped = false;
		let timer: ReturnType<typeof setTimeout>;
		let priceTimer: ReturnType<typeof setTimeout>;
		async function refreshPrices() {
			try {
				const response = await fetch('/api/reference-prices', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
				if (!response.ok) throw new Error('Unavailable');
				const next = await response.json();
				if (!stopped) { prices = next; priceState = 'ready'; }
			} catch { if (!stopped) { prices = null; priceState = 'offline'; } }
			if (!stopped) priceTimer = setTimeout(refreshPrices, 5000);
		}
		async function refresh() {
			try {
				const response = await fetch('/api/queue-display', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
				if (!response.ok) throw new Error('Unavailable');
				const next: Ticket[] = await response.json();
				if (!stopped) { tickets = next; connectionState = 'ready'; }
			} catch { if (!stopped) connectionState = 'offline'; }
			if (!stopped) timer = setTimeout(refresh, 5000);
		}
		void refresh();
		void refreshPrices();
		return () => { stopped = true; clearTimeout(timer); clearTimeout(priceTimer); };
	});
</script>

<svelte:head><title>Antrean — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main>
	<header><div class="brand"><img src={logo} alt="" /><strong>Safar Gold</strong></div><span>Informasi antrean</span></header>
	<QueueAudio />
	{#if connectionState === 'loading'}
		<p class="notice" role="status">Memuat antrean…</p>
	{:else if connectionState === 'offline'}
		<p class="notice" role="alert">Antrean belum dapat diperbarui. Periksa koneksi; layar akan mencoba kembali.</p>
	{:else}
		<h1>Nomor antrean</h1>
		<div class="lanes">
			{#each lanes as lane}
				{@const called = tickets.find((ticket) => ticket.lane === lane.id && ticket.status === 'called')}
				{@const waiting = tickets.filter((ticket) => ticket.lane === lane.id && ticket.status === 'waiting')}
				<section aria-label={lane.name}>
					<h2>{lane.name}</h2>
					<p class="label">Panggilan terakhir</p>
					<p class="number">{called ? format(lane.prefix, called.number) : '—'}</p>
					<p class="label">Lima nomor berikutnya</p>
					<p class="waiting">{waiting.length ? waiting.map((ticket) => format(lane.prefix, ticket.number)).join('  ·  ') : 'Belum ada antrean'}</p>
				</section>
			{/each}
		</div>
	{/if}
	<div class="prices">
		<h2>Harga acuan</h2>
		{#if priceState === 'loading'}<p>Memuat harga…</p>
		{:else if priceState === 'offline'}<p role="alert">Harga belum dapat diperbarui. Periksa koneksi.</p>
		{:else if !prices}<p>Harga acuan belum dipublikasikan.</p>
		{:else}<p>Diperbarui {new Date(prices.published_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB</p><ul>{#each prices.entries as entry}<li><span>{entry.name}</span><strong>Rp {entry.amount} / {entry.unit}</strong></li>{/each}</ul>{/if}
	</div>
</main>

<style>
	:global(*) { box-sizing: border-box; }
	:global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: system-ui, sans-serif; }
	header { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 20px clamp(20px, 4vw, 64px); background: #182332; color: #fff9ef; border-bottom: 1px solid #354255; font-size: clamp(1rem, 1.5vw, 1.4rem); }
	header span { color: #e5d7bf; } .brand { display: flex; align-items: center; gap: 14px; } .brand img { width: clamp(40px, 3.5vw, 56px); height: clamp(40px, 3.5vw, 56px); object-fit: contain; }
	main { min-height: 100vh; }
	h1 { margin: clamp(28px, 4vw, 60px) clamp(20px, 4vw, 64px) 24px; color: #202b3a; font: 700 clamp(2rem, 3vw, 3.5rem) system-ui, sans-serif; }
	.lanes { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; padding: 0 clamp(20px, 4vw, 64px) 48px; }
	section { min-width: 0; padding: clamp(24px, 3vw, 48px); border: 1px solid #ded6c8; border-radius: 12px; background: white; }
	h2 { margin: 0 0 32px; color: #202b3a; font: 700 clamp(1.5rem, 2.2vw, 2.5rem) system-ui, sans-serif; }
	.label { margin: 24px 0 8px; color: #606060; font-size: clamp(1rem, 1.4vw, 1.4rem); }
	.number { margin: 0; color: #9b7110; font-size: clamp(3rem, 7vw, 6rem); font-weight: 700; font-variant-numeric: tabular-nums; }
	.waiting { min-height: 2em; margin: 0; font-size: clamp(1.15rem, 1.7vw, 1.8rem); line-height: 1.5; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
	.notice { margin: 48px clamp(20px, 4vw, 64px); font-size: clamp(1.25rem, 2vw, 2rem); }
	.prices { margin: 0 clamp(20px, 4vw, 64px) 48px; padding: 24px; border: 1px solid #e8e4d8; border-radius: 12px; background: white; }
	.prices h2 { margin: 0; }
	.prices p { color: #606060; }
	.prices ul { padding: 0; list-style: none; }
	.prices li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; padding: 12px 0; border-top: 1px solid #e8e4d8; font-size: clamp(1.1rem, 1.7vw, 1.8rem); overflow-wrap: anywhere; }
	.prices strong { font-variant-numeric: tabular-nums; }
	@media (max-width: 700px) { .lanes { grid-template-columns: 1fr; } header { flex-wrap: wrap; } }
</style>
