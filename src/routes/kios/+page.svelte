<script lang="ts">
	import { onMount } from 'svelte';
	import logo from '#lib/assets/safar-logo.webp';
	type Lane = 'lm' | 'perhiasan';
	type Ticket = { lane: Lane; number: number; service_date: string; status: 'waiting' | 'called' | 'absent' | 'cancelled' | 'expired' };
	let pending = $state<{ id: string; lane: Lane } | null>(null);
	let ticket = $state<Ticket | null>(null);
	let busy = $state(false);
	let finishing = $state(false);
	let ready = $state(false);
	let error = $state('');
	let connection = $state<'checking' | 'active' | 'offline' | 'expired'>('checking');
	let staffDialog: HTMLDialogElement;
	let staffPassword = $state('');
	let staffError = $state('');
	let signingOut = $state(false);
	let logoutBlocked = $derived(!ready || busy || pending !== null || ticket !== null || connection !== 'active');
	const key = 'safar-kiosk-ticket-pending';
	let number = $derived(ticket ? `${ticket.lane === 'lm' ? 'LM' : 'P'}-${String(ticket.number).padStart(3, '0')}` : '');
	let ticketDate = $derived(ticket ? new Date(`${ticket.service_date}T12:00:00Z`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '');
	async function issue(lane: Lane) {
		if (connection !== 'active' || busy || (pending && pending.lane !== lane)) return;
		error = '';
		try {
			if (!pending) {
				const next = { id: crypto.randomUUID(), lane };
				localStorage.setItem(key, JSON.stringify(next)); pending = next;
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
	async function finish() {
		if (!pending || busy) return;
		try { localStorage.setItem(key, JSON.stringify({ ...pending, finishing: true })); finishing = true; }
		catch { error = 'Penyelesaian belum dimulai. Hubungi petugas.'; return; }
		busy = true;
		try {
			const response = await fetch('/kios/request', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: pending.id }), signal: AbortSignal.timeout(8000) });
			if (!response.ok) throw new Error('Unavailable');
			localStorage.removeItem(key); sessionStorage.removeItem(key); pending = null; ticket = null; finishing = false; error = '';
		} catch { error = 'Penyelesaian belum dapat dipastikan. Coba lagi atau hubungi petugas.'; }
		finally { busy = false; }
	}
	function closeStaff() {
		if (signingOut) return;
		staffPassword = ''; staffError = ''; staffDialog.close();
	}
	async function signOut() {
		if (logoutBlocked || signingOut || !staffPassword) return;
		signingOut = true; staffError = '';
		try {
			const response = await fetch('/api/auth/kiosk-sign-out', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: staffPassword }), signal: AbortSignal.timeout(8000) });
			staffPassword = '';
			if (response.status === 429) { staffError = 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.'; return; }
			if (response.status === 409) { staffError = 'Ada tiket yang belum diselesaikan. Muat ulang kios dan selesaikan tiket tersebut.'; return; }
			if (response.status === 400 || response.status === 401 || response.status === 403) { staffError = 'Kata sandi tidak sesuai atau sesi kios tidak aktif. Periksa kembali sesi dan kata sandi.'; return; }
			if (!response.ok) throw new Error('Unavailable');
			window.location.assign('/login');
		} catch { staffPassword = ''; staffError = 'Koneksi belum dapat dipastikan. Periksa sesi kios sebelum mencoba lagi.'; }
		finally { signingOut = false; }
	}
	onMount(() => {
		try {
			const saved = localStorage.getItem(key) ?? sessionStorage.getItem(key);
			if (saved) {
				const value = JSON.parse(saved);
				if (typeof value.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.id) || !['lm', 'perhiasan'].includes(value.lane)) throw new Error('Invalid request');
				pending = value;
				finishing = value.finishing === true;
				localStorage.setItem(key, JSON.stringify({ ...pending, ...(finishing ? { finishing: true } : {}) }));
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
				if (connection === 'active' && !finishing && pending && state.pending?.id === pending.id && state.pending.previous_day) {
					ticket = { lane: state.pending.lane, number: state.pending.number, service_date: state.pending.service_date, status: 'expired' };
				}
				if (connection === 'active' && resume && ready) {
					if (state.pending) {
						if (pending && (pending.id !== state.pending.id || pending.lane !== state.pending.lane)) { ready = false; error = 'Permintaan kios tidak sesuai. Hubungi petugas.'; if (!stopped) timer = setTimeout(checkSession, 5000); return; }
						pending = { id: state.pending.id, lane: state.pending.lane };
						localStorage.setItem(key, JSON.stringify({ ...pending, ...(finishing ? { finishing: true } : {}) }));
						if (state.pending.previous_day) ticket = { lane: state.pending.lane, number: state.pending.number, service_date: state.pending.service_date, status: 'expired' };
					}
					resume = false;
					if (finishing && pending) void finish();
					else if (pending && !ticket) void issue(pending.lane);
				}
			} catch { if (!stopped) connection = 'offline'; }
			if (!stopped) timer = setTimeout(checkSession, 5000);
		}
		void checkSession();
		return () => { stopped = true; clearTimeout(timer); };
	});
</script>

<svelte:head><title>Ambil nomor — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main class:showing-ticket={connection === 'active' && ready && !!ticket}>
	<header><div class="brand"><img src={logo} alt="" /><strong>Safar Gold</strong></div><div class="header-tools"><span>Layanan antrean</span><button class="staff-button" onclick={() => { staffError = ''; staffDialog.showModal(); }}>Petugas</button></div></header>
	<img class="watermark" src={logo} alt="" aria-hidden="true" />
	<img class="watermark watermark-top" src={logo} alt="" aria-hidden="true" />
	<section>
		{#if connection !== 'active'}
			<h1>{connection === 'checking' ? 'Memeriksa sesi kios' : connection === 'offline' ? 'Koneksi terputus' : 'Kios tidak aktif'}</h1>
			<p role="status">{connection === 'checking' ? 'Mohon tunggu…' : connection === 'offline' ? 'Koneksi belum dapat dipastikan. Mohon tunggu atau hubungi petugas.' : 'Sesi kios tidak aktif. Hubungi petugas untuk masuk kembali.'}</p>
			{#if connection === 'expired'}<a href="/login">Masuk kembali</a>{/if}
		{:else if !ready}<h1>Menyiapkan kios</h1><p>{error || 'Mohon tunggu…'}</p>
		{:else if finishing}
			<div class="ticket-view"><h1>Menyelesaikan tiket</h1><p>{error || 'Mohon tunggu hingga penyelesaian dapat dipastikan.'}</p>{#if error}<button disabled={busy} onclick={finish}>Coba lagi</button>{/if}</div>
		{:else if ticket}
			<div class="ticket-view"><h1>Nomor antrean Anda</h1>
			<article class="ticket" aria-label={`Nomor antrean ${number}`}><div class="ticket-brand"><img src={logo} alt="" /><strong>Safar Gold</strong></div><p class="number">{number}</p><p class="ticket-lane">{ticket.lane === 'lm' ? 'Logam mulia' : 'Perhiasan'}</p><p class="ticket-date">{ticketDate}</p><p class="ticket-instruction">{ticket.status === 'waiting' ? 'Mohon menunggu hingga nomor Anda dipanggil.' : ticket.status === 'called' ? 'Nomor ini sudah dipanggil. Silakan hubungi petugas.' : ticket.status === 'expired' ? 'Nomor ini dari hari sebelumnya. Silakan hubungi petugas.' : 'Nomor ini tidak lagi aktif. Silakan hubungi petugas.'}</p></article>
			{#if error}<p class="error" role="alert">{error}</p>{/if}
			<div class="actions"><button disabled={busy || ticket.status === 'absent' || ticket.status === 'cancelled' || ticket.status === 'expired'} onclick={() => window.print()}>Cetak nomor</button><button class="secondary" disabled={busy} onclick={finish}>{busy ? 'Memproses…' : 'Selesai'}</button></div>
			<p class="print-help">Jika tiket tidak tercetak, coba cetak lagi atau hubungi petugas sebelum menekan Selesai.</p></div>
		{:else}
			<div class="welcome"><h1>Selamat datang di Safar Gold</h1><p>Pilih layanan untuk mengambil nomor antrean.</p></div>
			{#if error}<p class="error" role="alert">{error}</p>{/if}
			<div class="choices">
				<button disabled={busy || (pending !== null && pending.lane !== 'lm')} onclick={() => issue('lm')}><span class="choice-icon" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M11 18h26l4 16H7l4-16Z"/><path d="m11 18 5-7h16l5 7M7 34h34M16 11l-2 7m18-7 2 7"/></svg></span><span class="choice-name">{busy && pending?.lane === 'lm' ? 'Memproses…' : pending?.lane === 'lm' ? 'Coba lagi · Logam mulia' : 'Logam mulia'}</span><span class="choice-action" aria-hidden="true">Pilih layanan <span>→</span></span></button>
				<button disabled={busy || (pending !== null && pending.lane !== 'perhiasan')} onclick={() => issue('perhiasan')}><span class="choice-icon" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><circle cx="24" cy="30" r="11"/><path d="m17 13 4-5h6l4 5-7 7-7-7Zm0 0h14m-10-5 3 12 3-12"/></svg></span><span class="choice-name">{busy && pending?.lane === 'perhiasan' ? 'Memproses…' : pending?.lane === 'perhiasan' ? 'Coba lagi · Perhiasan' : 'Perhiasan'}</span><span class="choice-action" aria-hidden="true">Pilih layanan <span>→</span></span></button>
			</div><p class="help">Butuh bantuan memilih layanan? Hubungi petugas.</p>
		{/if}
	</section>
</main>
<dialog bind:this={staffDialog} oncancel={(event) => { event.preventDefault(); closeStaff(); }} aria-labelledby="staff-title">
	<form onsubmit={(event) => { event.preventDefault(); void signOut(); }}>
		<h2 id="staff-title">Keluar dari kios</h2>
		{#if logoutBlocked}
			<p>Pastikan koneksi aktif dan selesaikan atau pulihkan permintaan antrean sebelum keluar.</p>
		{:else}
			<p>Masukkan kata sandi akun kios untuk mengakhiri sesi perangkat ini.</p>
			<label for="kiosk-password">Kata sandi kios</label>
			<input id="kiosk-password" type="password" autocomplete="current-password" bind:value={staffPassword} disabled={signingOut} required />
		{/if}
		{#if staffError}<p class="error" role="alert">{staffError}</p>{/if}
		<div class="dialog-actions"><button type="button" class="secondary" disabled={signingOut} onclick={closeStaff}>Batal</button>{#if !logoutBlocked}<button type="submit" disabled={signingOut}>{signingOut ? 'Memproses…' : 'Keluar dari kios'}</button>{/if}</div>
	</form>
</dialog>

<style>
	:global(*) { box-sizing: border-box; }
	:global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: system-ui, sans-serif; }
	main { position: relative; isolation: isolate; overflow-x: clip; min-height: 100dvh; }
	main.showing-ticket { display: flex; flex-direction: column; }
	.showing-ticket section { display: flex; align-items: center; flex: 1 0 auto; width: 100%; }
	.watermark { position: fixed; z-index: -1; right: -70px; bottom: -85px; width: clamp(240px, 29vw, 400px); height: auto; opacity: .065; pointer-events: none; user-select: none; }
	.watermark-top { right: auto; bottom: auto; left: -35px; top: 105px; width: clamp(150px, 17vw, 225px); opacity: .04; }
	header { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 18px clamp(24px, 5vw, 64px); border-bottom: 1px solid #354255; background: #182332; color: #fff9ef; font-size: 1.15rem; }
	header span { color: #dfd2bc; font-size: .9rem; } .brand { display: flex; align-items: center; gap: 12px; } .brand img { width: 40px; height: 40px; object-fit: contain; }
	.header-tools { display: flex; align-items: center; gap: 20px; } .staff-button { min-height: 44px; padding: 8px 14px; border: 1px solid #768293; background: transparent; color: #fff9ef; font-size: .9rem; }
	dialog { width: min(440px, calc(100% - 32px)); padding: 28px; border: 1px solid #e0d5c1; border-radius: 16px; background: #fffcf6; color: #202b3a; }
	dialog::backdrop { background: rgb(15 23 35 / .6); } dialog h2 { margin: 0; font-size: 1.4rem; } dialog p { font-size: 1rem; } dialog label { display: block; margin-bottom: 8px; font-weight: 650; } dialog input { width: 100%; min-height: 48px; padding: 10px 12px; border: 1px solid #b7b1a6; border-radius: 8px; font: inherit; } dialog input:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; } .dialog-actions { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 10px; margin-top: 22px; } .dialog-actions button { min-height: 48px; font-size: 1rem; }
	section { max-width: 1120px; margin: auto; padding: clamp(40px, 7vh, 80px) clamp(24px, 5vw, 64px); }
	h1 { margin: 0; color: #202b3a; font: 700 clamp(2rem, 4vw, 3.5rem) system-ui, sans-serif; }
	p { color: #606060; font-size: 1.2rem; line-height: 1.5; }
	.welcome { text-align: center; } .welcome h1 { font-size: clamp(2rem, 3.2vw, 3rem); } .welcome p { margin: 12px 0 0; color: #475467; }
	.choices { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; margin-top: 40px; }
	button { min-height: 64px; padding: 16px 24px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-size: 1.2rem; font-weight: 650; cursor: pointer; }
	.choices button { display: flex; flex-direction: column; align-items: flex-start; gap: 20px; min-height: 260px; text-align: left; padding: clamp(24px, 3vw, 36px); border: 1px solid #e2d6bf; border-radius: 16px; background: #fffcf6; color: #202b3a; font: inherit; }
	.choices button:nth-child(2) { background: #faf5e9; }
	.choices button:hover:not(:disabled) { background: #fff8e9; border-color: #9b7110; } .choices button:active:not(:disabled) { background: #f2e7d0; }
	.choice-icon { display: grid; place-items: center; width: 76px; height: 76px; border-radius: 14px; background: #f6ead0; color: #795914; } .choice-icon svg { width: 48px; height: 48px; }
	.choice-name { font-size: clamp(1.35rem, 2.2vw, 1.8rem); font-weight: 700; } .choice-action { display: flex; justify-content: space-between; align-items: center; gap: 16px; width: 100%; margin-top: auto; color: #765713; font-size: 1rem; font-weight: 650; } .choice-action span { font-size: 1.4rem; }
	.help { margin-top: 28px; text-align: center; color: #475467; font-size: 1rem; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	button:focus-visible { outline: 3px solid #9b7110; outline-offset: 3px; }
	.ticket-view { width: 100%; max-width: 520px; margin: auto; text-align: center; } .ticket-view h1 { margin-bottom: 24px; font-size: clamp(1.6rem, 3vw, 2rem); }
	.ticket { padding: clamp(28px, 4vw, 42px); border: 1px solid #e0d5c1; border-radius: 16px; background: #fffcf6; text-align: center; }
	.ticket-brand { display: flex; justify-content: center; align-items: center; gap: 10px; color: #202b3a; font-weight: 700; } .ticket-brand img { width: 32px; height: 32px; object-fit: contain; }
	.number { margin: 28px 0 8px; color: #202b3a; font-size: clamp(3.5rem, 9vw, 6rem); line-height: 1.05; font-weight: 750; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
	.ticket-lane { margin: 0; color: #765713; font-weight: 700; } .ticket-date { margin: 6px 0 0; font-size: 1rem; }
	.ticket-instruction { margin: 28px 0 0; padding-top: 22px; border-top: 1px solid #e9e1d2; font-size: 1rem; }
	.actions { display: grid; grid-template-columns: 1fr; gap: 10px; margin-top: 20px; }
	.print-help { max-width: 42ch; margin: 18px auto 0; font-size: .95rem; }
	.secondary { background: #fff; border: 1px solid #c9c5bb; }
	.error { padding: 16px; border: 1px solid #dca8a8; border-radius: 8px; color: #8e1e1e; background: #fff7f7; }
	@media (max-width: 600px), (max-width: 900px) and (orientation: portrait) { .choices { grid-template-columns: 1fr; margin-top: 28px; } .choices button { min-height: 190px; } header span { font-size: .8rem; } }
	@media (max-width: 600px) { .watermark { display: none; } }
	@media (max-height: 900px) and (orientation: landscape) { section { padding-top: 24px; padding-bottom: 24px; } .ticket-view h1 { margin-bottom: clamp(12px, calc(6vh - 24px), 24px); } .ticket { padding: 20px; } .number { margin-top: clamp(14px, calc(5vh - 16px), 24px); margin-bottom: clamp(8px, calc(2vh - 4px), 12px); font-size: clamp(3rem, 7vw, 4rem); } .ticket-instruction { margin-top: clamp(14px, calc(5vh - 16px), 24px); padding-top: clamp(12px, calc(4vh - 12px), 20px); } .actions { grid-template-columns: 1fr 1fr; margin-top: clamp(12px, calc(4vh - 12px), 20px); gap: 12px; } .actions button { min-height: 52px; } .print-help { margin-top: clamp(10px, calc(4vh - 14px), 18px); } }
	@media print {
		:global(body) { background: #fff; color: #000; }
		header, dialog, .actions, .print-help, .watermark, .ticket-view h1, .ticket-brand img { display: none; }
		main.showing-ticket { display: block; min-height: 0; }
		.showing-ticket section { display: block; width: 100%; padding: 0; }
		.ticket-view { width: 100%; max-width: 60mm; margin: 0 auto; }
		.ticket { padding: 2mm 0; border: 0; border-radius: 0; background: #fff; color: #000; }
		.ticket-brand { display: flex; flex-direction: column; gap: 2mm; color: #000; font-size: 11pt; }
		.ticket-brand::after { content: 'NOMOR ANTREAN'; font-size: 9pt; font-weight: 600; }
		.number { margin: 3mm 0 2mm; color: #000; font-size: 28pt; line-height: 1; }
		.ticket-lane, .ticket-date, .ticket-instruction { color: #000; font-size: 10pt; line-height: 1.3; }
		.ticket-lane { margin: 0; } .ticket-date { margin: 1mm 0 0; }
		.ticket-instruction { margin: 4mm 0 0; padding: 0; border: 0; }
	}
</style>
