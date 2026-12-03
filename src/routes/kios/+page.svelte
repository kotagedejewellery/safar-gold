<script lang="ts">
	import { onMount } from 'svelte';
	import logo from '#lib/assets/safar-logo.webp';
	type Lane = 'lm' | 'perhiasan';
	type Ticket = { lane: Lane; number: number; service_date: string; status: 'waiting' | 'called' | 'absent' | 'cancelled' };
	let pending = $state<{ id: string; lane: Lane } | null>(null);
	let ticket = $state<Ticket | null>(null);
	let busy = $state(false);
	let ready = $state(false);
	let error = $state('');
	let connection = $state<'checking' | 'active' | 'offline' | 'expired'>('checking');
	const key = 'safar-kiosk-ticket-pending';
	let number = $derived(ticket ? `${ticket.lane === 'lm' ? 'LM' : 'P'}-${String(ticket.number).padStart(3, '0')}` : '');
	async function issue(lane: Lane) {
		if (connection !== 'active' || busy || (pending && pending.lane !== lane)) return;
		error = '';
		try {
			if (!pending) {
				const next = { id: crypto.randomUUID(), lane };
				sessionStorage.setItem(key, JSON.stringify(next)); pending = next;
			}
		} catch { error = 'Nomor belum diminta. Hubungi petugas.'; return; }
		busy = true;
		try {
			const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: 'mutation($id: ID!, $lane: QueueLane!) { issueKioskTicket(id: $id, lane: $lane) { lane number service_date status } }', variables: pending }) });
			const result = await response.json();
			if (!response.ok || result.errors || !result.data?.issueKioskTicket) throw new Error('Unavailable');
			ticket = result.data.issueKioskTicket;
		} catch { error = 'Nomor belum dapat dipastikan. Coba lagi atau hubungi petugas.'; }
		finally { busy = false; }
	}
	function finish() {
		try { sessionStorage.removeItem(key); pending = null; ticket = null; error = ''; }
		catch { error = 'Tidak dapat menyelesaikan permintaan. Hubungi petugas.'; }
	}
	onMount(() => {
		try {
			const saved = sessionStorage.getItem(key);
			if (saved) {
				const value = JSON.parse(saved);
				if (typeof value.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.id) || !['lm', 'perhiasan'].includes(value.lane)) throw new Error('Invalid request');
				pending = value;
			}
			ready = true;
		} catch { error = 'Permintaan sebelumnya tidak dapat dibaca. Hubungi petugas.'; }
		let stopped = false;
		let timer: ReturnType<typeof setTimeout>;
		let resume = true;
		async function checkSession() {
			try {
				const response = await fetch('/kios/state', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
				if (!response.ok) throw new Error('Unavailable');
				const state = await response.json();
				if (stopped) return;
				connection = state.active === true ? 'active' : 'expired';
				if (connection === 'active' && resume && ready) {
					resume = false;
					if (pending) void issue(pending.lane);
				}
			} catch { if (!stopped) connection = 'offline'; }
			if (!stopped) timer = setTimeout(checkSession, 5000);
		}
		void checkSession();
		return () => { stopped = true; clearTimeout(timer); };
	});
</script>

<svelte:head><title>Ambil nomor — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main>
	<header><div class="brand"><img src={logo} alt="" /><strong>Safar Gold</strong></div><span>Layanan antrean</span></header>
	<section>
		{#if connection !== 'active'}
			<h1>{connection === 'checking' ? 'Memeriksa sesi kios' : connection === 'offline' ? 'Koneksi terputus' : 'Kios tidak aktif'}</h1>
			<p role="status">{connection === 'checking' ? 'Mohon tunggu…' : connection === 'offline' ? 'Koneksi belum dapat dipastikan. Mohon tunggu atau hubungi petugas.' : 'Sesi kios tidak aktif. Hubungi petugas untuk masuk kembali.'}</p>
			{#if connection === 'expired'}<a href="/login">Masuk kembali</a>{/if}
		{:else if !ready}<h1>Menyiapkan kios</h1><p>{error || 'Mohon tunggu…'}</p>
		{:else if ticket}
			<article class="ticket" aria-label={`Nomor antrean ${number}`}><h1>Nomor antrean Anda</h1><p class="number">{number}</p><p>{ticket.lane === 'lm' ? 'Logam mulia' : 'Perhiasan'} · {ticket.service_date}</p><p>{ticket.status === 'waiting' ? 'Mohon menunggu hingga nomor Anda dipanggil.' : ticket.status === 'called' ? 'Nomor ini sudah dipanggil. Silakan hubungi petugas.' : 'Nomor ini tidak lagi aktif. Silakan hubungi petugas.'}</p></article>
			{#if error}<p class="error" role="alert">{error}</p>{/if}
			<div class="actions"><button class="secondary" disabled={ticket.status === 'absent' || ticket.status === 'cancelled'} onclick={() => window.print()}>Cetak nomor</button><button onclick={finish}>Selesai</button></div>
			<p class="print-help">Jika tiket tidak tercetak, coba cetak lagi atau hubungi petugas sebelum menekan Selesai.</p>
		{:else}
			<h1>Selamat datang</h1><p>Pilih layanan untuk mengambil nomor antrean.</p>
			{#if error}<p class="error" role="alert">{error}</p>{/if}
			<div class="choices"><button disabled={busy || (pending !== null && pending.lane !== 'lm')} onclick={() => issue('lm')}>{busy && pending?.lane === 'lm' ? 'Memproses…' : pending?.lane === 'lm' ? 'Coba lagi · Logam mulia' : 'Logam mulia'}</button><button disabled={busy || (pending !== null && pending.lane !== 'perhiasan')} onclick={() => issue('perhiasan')}>{busy && pending?.lane === 'perhiasan' ? 'Memproses…' : pending?.lane === 'perhiasan' ? 'Coba lagi · Perhiasan' : 'Perhiasan'}</button></div>
		{/if}
	</section>
</main>

<style>
	:global(*) { box-sizing: border-box; }
	:global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: system-ui, sans-serif; }
	header { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 18px clamp(24px, 5vw, 64px); border-bottom: 1px solid #e8e4d8; background: #211c17; color: #fff9ef; font-size: 1.15rem; }
	header span { color: #dfd2bc; font-size: .9rem; } .brand { display: flex; align-items: center; gap: 12px; } .brand img { width: 40px; height: 40px; object-fit: contain; }
	section { max-width: 1050px; margin: auto; padding: clamp(40px, 7vw, 96px) clamp(24px, 5vw, 64px); }
	h1 { margin: 0; font: clamp(2rem, 4vw, 3.5rem) Georgia, serif; }
	p { color: #606060; font-size: 1.2rem; line-height: 1.5; }
	.choices { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; margin-top: 36px; }
	button { min-height: 64px; padding: 16px 24px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-size: 1.2rem; font-weight: 650; cursor: pointer; }
	.choices button { min-height: 150px; text-align: left; padding: 28px; border: 1px solid #d4c5a6; background: #fff; color: #3a2b18; font: 600 1.5rem Georgia, serif; }
	.choices button:hover:not(:disabled) { background: #fbf6eb; border-color: #9b7110; } .choices button:active:not(:disabled) { background: #f2e7d0; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	button:focus-visible { outline: 3px solid #9b7110; outline-offset: 3px; }
	.ticket { padding: 28px; border: 1px solid #e8e4d8; border-radius: 12px; background: #fff; }
	.ticket h1 { font-size: 1.7rem; }
	.number { margin: 12px 0; color: #1a1a1a; font-size: clamp(3rem, 8vw, 5rem); font-weight: 700; font-variant-numeric: tabular-nums; }
	.actions { display: flex; flex-wrap: wrap; gap: 16px; margin-top: 24px; }
	.secondary { background: #fff; border: 1px solid #c9c5bb; }
	.error { padding: 16px; border: 1px solid #dca8a8; border-radius: 8px; color: #8e1e1e; background: #fff7f7; }
	@media (max-width: 600px) { .choices { grid-template-columns: 1fr; } }
	@media print { :global(body) { background: white; color: black; } header, .actions, .print-help { display: none; } section { width: 100%; padding: 0; } .ticket { border: 0; padding: 4mm 0; text-align: center; } .number { font-size: 28pt; } p { color: black; font-size: 11pt; } }
</style>
