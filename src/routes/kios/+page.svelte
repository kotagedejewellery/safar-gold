<script lang="ts">
	import { onMount, tick } from 'svelte';
	import logo from '#lib/assets/safar-logo.webp';
	import QueueIcon from '#lib/QueueIcon.svelte';
	import logamMulia from '#lib/assets/kiosk-logam-mulia.png';
	import perhiasan from '#lib/assets/kiosk-perhiasan.png';
	import { laneNames, type Lane } from '../../lib/lanes';
	import { CALL_NAME_MAX, callNameProblem, normalizeCallName } from '../../lib/call-name';
	type Ticket = { lane: Lane; number: number; service_date: string; status: 'waiting' | 'called' | 'absent' | 'cancelled' | 'expired' };
	// The name stays on this device with the request, so a retry after a lost connection sends the same one.
	let pending = $state<{ id: string; lane: Lane; name?: string } | null>(null);
	// The service the customer touched, while they type the name to be greeted by; nothing is requested yet.
	let naming = $state<Lane | null>(null);
	let callName = $state('');
	let nameError = $state('');
	let nameInput = $state<HTMLInputElement>();
	let ticket = $state<Ticket | null>(null);
	let busy = $state(false);
	let finishing = $state(false);
	let ready = $state(false);
	let error = $state('');
	let connection = $state<'checking' | 'active' | 'offline' | 'expired'>('checking');
	let staffDialog: HTMLDialogElement;
	let staffPassword = $state('');
	let showStaffPassword = $state(false);
	let staffError = $state('');
	let signingOut = $state(false);
	let logoutBlocked = $derived(!ready || busy || pending !== null || ticket !== null || connection !== 'active');
	const key = 'safar-kiosk-ticket-pending';
	// A ticket left on screen returns to the start by itself: after a minute without a touch a ten-second countdown
	// appears, and at zero the kiosk runs Selesai. The number stays in the queue; only the screen is cleared.
	const IDLE_SECONDS = 60, COUNTDOWN_SECONDS = 10;
	let lastTouch = Date.now();
	let returnIn = $state<number | null>(null);
	const laneName = (lane: Lane) => laneNames[lane].full;
	let number = $derived(ticket ? `${laneNames[ticket.lane].prefix}-${String(ticket.number).padStart(3, '0')}` : '');
	let ticketDate = $derived(ticket ? new Date(`${ticket.service_date}T12:00:00Z`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '');
	function choose(lane: Lane) {
		if (connection !== 'active' || busy || (pending && pending.lane !== lane)) return;
		// A request already made (Coba lagi) keeps its name; one without a name asks for it first.
		if (pending?.name) { void issue(lane); return; }
		error = ''; nameError = ''; callName = ''; naming = lane;
		void tick().then(() => nameInput?.focus());
	}
	function back() { naming = null; callName = ''; nameError = ''; }
	function submitName() {
		if (!naming || busy) return;
		const problem = callNameProblem(callName);
		nameError = problem === 'empty' ? 'Tulis nama panggilan Anda, misalnya Bu Rina.' : problem === 'long' ? `Nama panggilan paling banyak ${CALL_NAME_MAX} huruf.` : problem === 'characters' ? 'Gunakan huruf saja, boleh dengan spasi, titik atau tanda kutip.' : '';
		if (nameError) { nameInput?.focus(); return; }
		const lane = naming;
		void issue(lane, normalizeCallName(callName));
	}
	async function issue(lane: Lane, name?: string) {
		if (connection !== 'active' || busy || (pending && pending.lane !== lane)) return;
		error = '';
		try {
			if (!pending || (name && !pending.name)) {
				const next = { id: pending?.id ?? crypto.randomUUID(), lane, ...(name ? { name } : {}) };
				localStorage.setItem(key, JSON.stringify(next)); pending = next;
			}
		} catch { error = 'Nomor belum diminta. Hubungi petugas.'; return; }
		busy = true;
		try {
			const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: 'mutation($id: ID!, $lane: QueueLane!, $callName: String) { issueKioskTicket(id: $id, lane: $lane, callName: $callName) { lane number service_date status } }', variables: { id: pending.id, lane: pending.lane, callName: pending.name ?? null } }) });
			const result = await response.json();
			if (!response.ok || result.errors || !result.data?.issueKioskTicket) throw new Error('Unavailable');
			ticket = result.data.issueKioskTicket;
			naming = null; callName = '';
		} catch {
			// Back to the service cards, where this service offers Coba lagi with the same request and name.
			naming = null; callName = '';
			error = `Nomor belum dapat dipastikan. Sentuh Coba lagi pada ${laneName(lane)}, atau hubungi petugas untuk memilih layanan lain.`;
		}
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
			localStorage.removeItem(key); sessionStorage.removeItem(key); pending = null; ticket = null; finishing = false; error = ''; naming = null; callName = '';
		} catch { error = 'Penyelesaian belum dapat dipastikan. Coba lagi atau hubungi petugas.'; }
		finally { busy = false; }
	}
	function closeStaff() {
		if (signingOut) return;
		staffPassword = ''; showStaffPassword = false; staffError = ''; staffDialog.close();
	}
	async function signOut() {
		if (logoutBlocked || signingOut || !staffPassword) return;
		signingOut = true; showStaffPassword = false; staffError = '';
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
				if (typeof value.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.id) || !['lm', 'perhiasan'].includes(value.lane) || (value.name !== undefined && (typeof value.name !== 'string' || callNameProblem(value.name)))) throw new Error('Invalid request');
				pending = { id: value.id, lane: value.lane, ...(value.name ? { name: value.name } : {}) };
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
				if (connection !== 'active') showStaffPassword = false;
				if (connection === 'active' && !finishing && pending && state.pending?.id === pending.id && state.pending.previous_day) {
					ticket = { lane: state.pending.lane, number: state.pending.number, service_date: state.pending.service_date, status: 'expired' };
				}
				if (connection === 'active' && resume && ready) {
					if (state.pending) {
						if (pending && (pending.id !== state.pending.id || pending.lane !== state.pending.lane)) { ready = false; error = 'Permintaan kios tidak sesuai. Hubungi petugas.'; if (!stopped) timer = setTimeout(checkSession, 5000); return; }
						pending = { id: state.pending.id, lane: state.pending.lane, ...(pending?.name ? { name: pending.name } : {}) };
						localStorage.setItem(key, JSON.stringify({ ...pending, ...(finishing ? { finishing: true } : {}) }));
						if (state.pending.previous_day) ticket = { lane: state.pending.lane, number: state.pending.number, service_date: state.pending.service_date, status: 'expired' };
					}
					resume = false;
					if (finishing && pending) void finish();
					else if (pending && !ticket) void issue(pending.lane);
				}
			} catch { if (!stopped) { connection = 'offline'; showStaffPassword = false; } }
			if (!stopped) timer = setTimeout(checkSession, 5000);
		}
		void checkSession();
		const touched = () => { lastTouch = Date.now(); returnIn = null; };
		window.addEventListener('pointerdown', touched);
		window.addEventListener('keydown', touched);
		const idle = setInterval(() => {
			// A name left half typed is cleared after a minute without a touch, so the next customer never sees it.
			if (naming && !busy && Date.now() - lastTouch > IDLE_SECONDS * 1000) back();
			// The countdown only runs while a ticket is shown and nothing else is in progress.
			if (!ticket || busy || finishing || connection !== 'active' || staffDialog?.open) { lastTouch = Date.now(); returnIn = null; return; }
			const left = IDLE_SECONDS + COUNTDOWN_SECONDS - Math.floor((Date.now() - lastTouch) / 1000);
			returnIn = left <= COUNTDOWN_SECONDS ? Math.max(left, 0) : null;
			if (left <= 0) { returnIn = null; void finish(); }
		}, 1000);
		return () => { stopped = true; clearTimeout(timer); clearInterval(idle); window.removeEventListener('pointerdown', touched); window.removeEventListener('keydown', touched); };
	});
</script>

<svelte:head><title>Kios antrean | Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main class="kiosk-page" class:showing-ticket={connection === 'active' && ready && !!ticket}>
	<header><div class="brand"><img src={logo} alt="" /><strong>Safar Gold</strong></div><div class="header-tools"><span>Layanan antrean</span><button class="staff-button" onclick={() => { staffError = ''; staffDialog.showModal(); }}><QueueIcon name="user" /> Petugas</button></div></header>
	<img class="watermark" src={logo} alt="" aria-hidden="true" />
	<img class="watermark watermark-top" src={logo} alt="" aria-hidden="true" />
	<section class:has-error={!!error}>
		{#if connection !== 'active'}
			<div class="state-view" class:warn={connection !== 'checking'}>
				<QueueIcon name={connection === 'checking' ? 'clock' : connection === 'offline' ? 'wifi-off' : 'alert'} />
				<h1>{connection === 'checking' ? 'Memeriksa sesi kios' : connection === 'offline' ? 'Koneksi terputus' : 'Kios tidak aktif'}</h1>
				<p role="status">{connection === 'checking' ? 'Mohon tunggu…' : connection === 'offline' ? 'Koneksi belum dapat dipastikan. Mohon tunggu atau hubungi petugas.' : 'Sesi kios tidak aktif. Hubungi petugas untuk masuk kembali.'}</p>
				{#if connection === 'expired'}<a class="state-action" href="/login"><QueueIcon name="user" /> Masuk kembali</a>{/if}
			</div>
		{:else if !ready}<div class="state-view" class:warn={!!error}><QueueIcon name={error ? 'alert' : 'clock'} /><h1>Menyiapkan kios</h1><p>{error || 'Mohon tunggu…'}</p></div>
		{:else if finishing}
			<div class="ticket-view"><h1>Menyelesaikan tiket</h1><p>{error || 'Mohon tunggu hingga penyelesaian dapat dipastikan.'}</p>{#if error}<button disabled={busy} onclick={finish}><QueueIcon name="retry" /> Coba lagi</button>{/if}</div>
		{:else if ticket}
			<div class="ticket-view"><h1>Nomor antrean Anda</h1>
			{#if pending?.name}<p class="greeting">Terima kasih, {pending.name}.</p>{/if}
			<article class="ticket" aria-label={`Nomor antrean ${number}`}><div class="ticket-brand"><img src={logo} alt="" /><strong>Safar Gold</strong></div><p class="number">{number}</p><p class="ticket-lane">{laneName(ticket.lane)}</p><p class="ticket-date">{ticketDate}</p><p class="ticket-instruction">{#if ticket.status === 'waiting' || ticket.status === 'called'}<QueueIcon name="clock" />{/if}<span>{ticket.status === 'waiting' ? 'Mohon menunggu hingga nomor Anda dipanggil.' : ticket.status === 'called' ? 'Nomor ini sudah dipanggil. Silakan hubungi petugas.' : ticket.status === 'expired' ? 'Nomor ini dari hari sebelumnya. Silakan hubungi petugas.' : 'Nomor ini tidak lagi aktif. Silakan hubungi petugas.'}</span></p></article>
			{#if error}<p class="error" role="alert"><QueueIcon name="alert" /> {error}</p>{/if}
			{#if returnIn !== null}<p class="print-help returning" role="status"><span>Kembali ke layar awal dalam <strong>{returnIn}</strong> detik.</span><button class="secondary" onclick={() => { lastTouch = Date.now(); returnIn = null; }}>Tetap di sini</button></p>
			{:else}<p class="print-help">{ticket.status === 'waiting' || ticket.status === 'called' ? 'Jika tiket tidak tercetak, coba cetak lagi atau hubungi petugas sebelum menekan Selesai.' : 'Nomor ini tidak dapat dicetak. Silakan hubungi petugas.'} Tekan Selesai untuk kembali ke layar awal.</p>{/if}
			<div class="actions"><button disabled={busy || ticket.status === 'absent' || ticket.status === 'cancelled' || ticket.status === 'expired'} onclick={() => window.print()}><QueueIcon name="printer" /> Cetak nomor</button><button class="secondary" disabled={busy} onclick={finish}>{busy ? 'Memproses…' : 'Selesai'} <QueueIcon name="arrow" /></button></div></div>
		{:else if naming}
			<form class="name-view" onsubmit={(event) => { event.preventDefault(); submitName(); }} novalidate>
				<p class="name-lane"><span>{laneNames[naming].prefix}</span>{laneName(naming)}</p>
				<h1 id="name-title">Boleh kami tahu nama panggilan Anda?</h1>
				<p class="name-hint" id="name-hint">Petugas akan menyapa Anda dengan nama ini. Nama tidak dicetak di tiket dan tidak tampil di TV; nomor antrean tetap yang dipanggil.</p>
				<label class="visually-hidden" for="call-name">Nama panggilan</label>
				<input id="call-name" bind:this={nameInput} bind:value={callName} maxlength={CALL_NAME_MAX + 10} autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="go" placeholder="Contoh: Bu Rina, Pak Budi" aria-describedby={nameError ? 'name-hint name-error' : 'name-hint'} aria-invalid={nameError ? 'true' : undefined} disabled={busy} oninput={() => { if (nameError) nameError = ''; }} />
				{#if nameError}<p class="error" id="name-error" role="alert"><QueueIcon name="alert" /> {nameError}</p>{/if}
				{#if error}<p class="error" role="alert"><QueueIcon name="alert" /> {error}</p>{/if}
				<div class="actions"><button type="button" class="secondary" disabled={busy} onclick={back}>Kembali</button><button type="submit" disabled={busy}>{busy ? 'Memproses…' : 'Ambil nomor'} <QueueIcon name="arrow" /></button></div>
				<p class="help name-help">Butuh bantuan? Hubungi petugas.</p>
			</form>
		{:else}
			<div class="welcome"><h1>Ambil nomor antrean</h1><p>Sentuh jenis layanan yang Anda perlukan.</p></div>
			{#if error}<p class="error" role="alert"><QueueIcon name="alert" /> {error}</p>{/if}
			<div class="choices">
				<button aria-label={busy && pending?.lane === 'lm' ? `Memproses ${laneNames.lm.full}` : pending?.lane === 'lm' ? `Coba lagi · ${laneNames.lm.full}` : `Ambil nomor ${laneNames.lm.full}`} aria-describedby="description-lm" disabled={busy || (pending !== null && pending.lane !== 'lm')} onclick={() => choose('lm')}><span class="choice-image" aria-hidden="true"><img src={logamMulia} alt="" /></span><span class="choice-name" id="choice-lm">{laneNames.lm.full}</span><span class="choice-description" id="description-lm">Beli atau jual emas batangan</span><span class="choice-action" aria-hidden="true">{busy && pending?.lane === 'lm' ? 'Memproses…' : pending?.lane === 'lm' ? 'Coba lagi' : 'Ambil nomor LM'} <QueueIcon name={pending?.lane === 'lm' ? 'retry' : 'arrow'} /></span></button>
				<button aria-label={busy && pending?.lane === 'perhiasan' ? `Memproses ${laneNames.perhiasan.full}` : pending?.lane === 'perhiasan' ? `Coba lagi · ${laneNames.perhiasan.full}` : `Ambil nomor ${laneNames.perhiasan.full}`} aria-describedby="description-perhiasan" disabled={busy || (pending !== null && pending.lane !== 'perhiasan')} onclick={() => choose('perhiasan')}><span class="choice-image" aria-hidden="true"><img src={perhiasan} alt="" /></span><span class="choice-name" id="choice-perhiasan">{laneNames.perhiasan.full}</span><span class="choice-description" id="description-perhiasan">Jual perhiasan emas Anda</span><span class="choice-action" aria-hidden="true">{busy && pending?.lane === 'perhiasan' ? 'Memproses…' : pending?.lane === 'perhiasan' ? 'Coba lagi' : 'Ambil nomor P'} <QueueIcon name={pending?.lane === 'perhiasan' ? 'retry' : 'arrow'} /></span></button>
			</div><p class="help"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 14v-2a9 9 0 0 1 18 0v2M3 14v3a2 2 0 0 0 2 2h2v-7H5a2 2 0 0 0-2 2Zm18 0v3a2 2 0 0 1-2 2h-2v-7h2a2 2 0 0 1 2 2Zm-2 5a3 3 0 0 1-3 3h-3" /></svg>Butuh bantuan memilih layanan? Hubungi petugas.</p>
		{/if}
	</section>
</main>
<dialog bind:this={staffDialog} oncancel={(event) => { event.preventDefault(); closeStaff(); }} aria-labelledby="staff-title">
	<form onsubmit={(event) => { event.preventDefault(); void signOut(); }}>
		<h2 id="staff-title">Keluar dari kios</h2>
		{#if logoutBlocked}
			<p>Pastikan koneksi aktif dan selesaikan atau pulihkan permintaan antrean sebelum keluar.</p>
		{:else}
			<p>Masukkan kata sandi akun kios untuk mengakhiri sesi perangkat.</p>
			<label for="kiosk-password">Kata sandi kios</label>
			<div class="password-field"><input id="kiosk-password" type={showStaffPassword ? 'text' : 'password'} autocomplete="current-password" bind:value={staffPassword} disabled={signingOut} required /><button class="password-toggle" type="button" aria-controls="kiosk-password" aria-label={showStaffPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'} disabled={signingOut} onclick={() => showStaffPassword = !showStaffPassword}><QueueIcon name={showStaffPassword ? 'eye-off' : 'eye'} /></button></div>
		{/if}
		{#if staffError}<p class="error" role="alert"><QueueIcon name="alert" /> {staffError}</p>{/if}
		<div class="dialog-actions"><button type="button" class="secondary" disabled={signingOut} onclick={closeStaff}>Batal</button>{#if !logoutBlocked}<button type="submit" disabled={signingOut}>{signingOut ? 'Memproses…' : 'Keluar dari kios'}</button>{/if}</div>
	</form>
</dialog>

<style>
	@font-face { font-family: 'Safar Playfair'; src: url('../../lib/assets/fonts/playfair-display-latin.woff2') format('woff2'); font-style: normal; font-weight: 600 700; font-display: swap; }
	@font-face { font-family: 'Safar Manrope'; src: url('../../lib/assets/fonts/manrope-latin.woff2') format('woff2'); font-style: normal; font-weight: 400 700; font-display: swap; }
	:global(*) { box-sizing: border-box; }
	/* Tied to this page being on screen: after a client-side move its stylesheet stays, and must not colour the next page. */
	:global(body:has(.kiosk-page)) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	main { position: relative; isolation: isolate; overflow-x: clip; min-height: 100dvh; display: flex; flex-direction: column; }
	/* Every screen sits in the middle of the space under the header, so short tablets fit and tall ones have no empty lower half. */
	section { flex: 1 0 auto; width: 100%; display: flex; flex-direction: column; justify-content: center; }
	.showing-ticket section { align-items: center; }
	.watermark { position: fixed; z-index: -1; right: -70px; bottom: -85px; width: clamp(240px, 29vw, 400px); height: auto; opacity: .065; pointer-events: none; user-select: none; }
	.watermark-top { right: auto; bottom: auto; left: -35px; top: 105px; width: clamp(150px, 17vw, 225px); opacity: .04; }
	header { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 14px max(clamp(24px, 5vw, 64px), calc((100vw - 1500px) / 2 + clamp(24px, 5vw, 64px))); border-bottom: 1px solid #a78a4d; background: #152534; color: #fff9ef; }
	header span { color: #e5d7bf; font-size: .9rem; } .brand { display: flex; align-items: center; gap: 14px; min-width: 0; } .brand img { width: 48px; height: 48px; object-fit: contain; } .brand strong { font-family: 'Safar Playfair', Georgia, serif; font-size: clamp(1.3rem, 1.6vw, 1.65rem); font-weight: 700; white-space: nowrap; }
	.staff-button, .password-toggle, .actions button { display: inline-flex; align-items: center; justify-content: center; gap: 8px; }
	.header-tools { display: flex; align-items: center; gap: 20px; } .staff-button { min-height: 44px; padding: 8px 16px; border: 1px solid #ad9b78; background: transparent; color: #fff9ef; font-size: .9rem; } .staff-button:hover:not(:disabled) { background: #2d3c48; }
	dialog { width: min(440px, calc(100% - 32px)); padding: 28px; border: 1px solid #e0d5c1; border-radius: 16px; background: #fffcf6; color: #202b3a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	dialog::backdrop { background: rgb(15 23 35 / .6); } dialog h2 { margin: 0; font-size: 1.4rem; } dialog p { font-size: 1rem; } dialog label { display: block; margin-bottom: 8px; font-weight: 650; } dialog input { width: 100%; min-height: 48px; padding: 10px 12px; border: 1px solid #b7b1a6; border-radius: 8px; font: inherit; } dialog input:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; } .dialog-actions { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 10px; margin-top: 22px; } .dialog-actions button { min-height: 48px; font-size: 1rem; }
	.password-field { position: relative; } .password-field input { padding-right: 58px; } .password-field input::-ms-reveal { display: none; } .password-toggle { position: absolute; top: 50%; right: 2px; transform: translateY(-50%); width: 44px; height: 44px; min-height: 44px; padding: 0; border: 0; background: transparent; color: #202b3a; font-size: 1.1rem; } .password-toggle:hover:not(:disabled) { background: #f2e5ca; } .password-toggle:focus-visible { outline-offset: -3px; }
	section { --chrome: 530px; max-width: 1500px; margin: 0 auto; padding: clamp(24px, 5vh, 64px) clamp(24px, 5vw, 64px); }
	section.has-error { --chrome: 610px; }
	h1 { margin: 0; color: #202b3a; font: 700 clamp(2rem, 4vw, 3.5rem) 'Safar Manrope', system-ui, sans-serif; }
	p { color: #606060; font-size: 1.2rem; line-height: 1.5; }
	.welcome { text-align: center; } .welcome h1 { font-family: 'Safar Playfair', Georgia, serif; font-size: clamp(2rem, 3.5vw, 3.5rem); } .welcome p { margin: 12px 0 0; color: #475467; }
	.choices { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; margin-top: 40px; }
	button { min-height: 64px; padding: 16px 24px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-size: 1.2rem; font-weight: 650; cursor: pointer; }
	.choices button { display: flex; flex-direction: column; align-items: stretch; gap: 0; overflow: hidden; text-align: left; padding: 0; border: 1px solid #c7b58f; border-radius: 16px; background: #fffcf6; color: #202b3a; font: inherit; }
	.choices button:nth-child(2) { background: #f7f0df; }
	.choices button:hover:not(:disabled) { background: #fff8e9; border-color: #9b7110; } .choices button:active:not(:disabled) { background: #e9d9b9; transform: scale(.99); }
	/* The photo takes the height the screen has left (--chrome is everything else), so both cards keep their action strips in view. */
	.choice-image { display: flex; align-items: center; justify-content: center; flex: none; width: 100%; height: clamp(110px, calc(100dvh - var(--chrome)), 340px); overflow: hidden; background: #f2e5ca; } .choice-image img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: center; }
	.choice-name { padding: 20px 24px 2px; font-family: 'Safar Playfair', Georgia, serif; font-size: clamp(1.7rem, 2.8vw, 2.6rem); line-height: 1.15; font-weight: 700; }
	.choice-description { padding: 0 24px 20px; color: #475467; font-size: clamp(1rem, 1.5vw, 1.4rem); line-height: 1.4; }
	.choice-action { display: flex; justify-content: space-between; align-items: center; gap: 16px; min-height: 60px; margin: auto 16px 16px; padding: 12px 20px; border-radius: 8px; background: #e7c77f; color: #182332; font-size: clamp(1.1rem, 1.5vw, 1.4rem); font-weight: 650; }
	.help { display: flex; align-items: center; justify-content: center; gap: 12px; margin-top: 28px; text-align: center; color: #475467; font-size: clamp(1rem, 1.3vw, 1.2rem); } .help svg { flex: none; width: 28px; height: 28px; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	button:focus-visible { outline: 3px solid #9b7110; outline-offset: 3px; }
	.ticket-view { width: 100%; max-width: 850px; margin: auto; text-align: center; } .ticket-view h1 { margin-bottom: 24px; font-family: 'Safar Playfair', Georgia, serif; font-size: clamp(2rem, 4vw, 4rem); }
	.ticket { position: relative; isolation: isolate; padding: clamp(28px, 4vw, 42px); border-radius: 18px; background: #c7a65d; text-align: center; mask: radial-gradient(circle 28px at left center, transparent 98%, #000 100%) left / 50.1% 100% no-repeat, radial-gradient(circle 28px at right center, transparent 98%, #000 100%) right / 50.1% 100% no-repeat; }
	.ticket::before { content: ""; position: absolute; z-index: -1; inset: 2px; border-radius: 16px; background: linear-gradient(#182332 0 14px, #fffcf6 14px); mask: radial-gradient(circle 30px at -2px center, transparent 98%, #000 100%) left / 50.1% 100% no-repeat, radial-gradient(circle 30px at calc(100% + 2px) center, transparent 98%, #000 100%) right / 50.1% 100% no-repeat; }
	.ticket-brand { font-family: 'Safar Playfair', Georgia, serif; display: flex; justify-content: center; align-items: center; gap: 12px; color: #202b3a; font-size: clamp(1.1rem, 2vw, 1.6rem); font-weight: 700; } .ticket-brand img { width: 44px; height: 44px; object-fit: contain; }
	.number { margin: 20px 0 4px; color: #202b3a; font-size: clamp(4rem, 9vw, 8rem); line-height: 1.05; font-weight: 750; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
	.ticket-lane { margin: 0; color: #765713; font-size: clamp(1.3rem, 2.5vw, 2.2rem); font-weight: 700; } .ticket-date { margin: 4px 0 0; font-size: clamp(1rem, 1.7vw, 1.5rem); }
	.ticket-instruction { display: flex; align-items: center; justify-content: center; gap: 18px; margin: 24px 0 0; padding-top: 20px; border-top: 2px dashed #c7b58f; color: #202b3a; font-size: clamp(1rem, 1.5vw, 1.3rem); text-align: left; }
	.ticket-instruction :global(svg) { width: 2em; height: 2em; color: #202b3a; }
	.actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; margin-top: 24px; } .actions button { min-height: 72px; }
	.print-help { max-width: 64ch; margin: 16px auto 0; color: #475467; font-size: 1rem; }
	.secondary { background: #fff; border: 1px solid #c9c5bb; }
	.error { padding: 12px 16px; border: 1px solid #dca8a8; border-radius: 8px; color: #8e1e1e; background: #fff7f7; }
	.welcome + .error { margin: 20px 0 0; }
	/* Connection and session states: a centered panel in the same voice as the ticket, never a bare line at the top. */
	.state-view { width: min(100%, 720px); margin: 0 auto; display: grid; justify-items: center; gap: 12px; padding: clamp(28px, 5vh, 56px) clamp(24px, 4vw, 48px); border: 1px solid #e0d5c1; border-radius: 18px; background: #fffcf6; text-align: center; }
	.state-view > :global(svg) { width: 64px; height: 64px; color: #765713; } .state-view.warn > :global(svg) { color: #8e1e1e; }
	.state-view h1 { font-family: 'Safar Playfair', Georgia, serif; font-size: clamp(2rem, 3.5vw, 3rem); } .state-view p { margin: 0; color: #475467; }
	.state-action { display: inline-flex; align-items: center; gap: 8px; min-height: 64px; margin-top: 8px; padding: 16px 28px; border-radius: 8px; background: #c89116; color: #1a1a1a; font-size: 1.2rem; font-weight: 650; text-decoration: none; } .state-action:focus-visible { outline: 3px solid #9b7110; outline-offset: 3px; }
	/* Name step: one large field in the welcome's voice, with the chosen service above it and Kembali beside Ambil nomor. */
	.name-view { width: min(100%, 760px); margin: 0 auto; text-align: center; }
	.name-view h1 { font-family: 'Safar Playfair', Georgia, serif; font-size: clamp(2rem, 3.6vw, 3.2rem); line-height: 1.15; }
	.name-lane { display: inline-flex; align-items: center; gap: 12px; margin: 0 0 16px; padding: 6px 18px 6px 6px; border: 1px solid #c7b58f; border-radius: 999px; background: #fffcf6; color: #202b3a; font-size: clamp(1rem, 1.5vw, 1.25rem); font-weight: 650; }
	.name-lane span { display: inline-grid; place-items: center; min-width: 44px; height: 36px; padding: 0 10px; border-radius: 999px; background: #182332; color: #e7c77f; font-size: .95rem; font-weight: 750; }
	.name-hint { max-width: 56ch; margin: 12px auto 0; color: #475467; font-size: clamp(1rem, 1.4vw, 1.2rem); }
	.name-view input { display: block; width: 100%; min-height: 76px; margin-top: clamp(20px, 4vh, 36px); padding: 14px 22px; border: 2px solid #b7a37a; border-radius: 12px; background: #fff; color: #202b3a; font: 650 clamp(1.5rem, 2.6vw, 2.2rem) 'Safar Manrope', system-ui, sans-serif; text-align: center; }
	.name-view input::placeholder { color: #8a8478; font-weight: 500; }
	.name-view input:focus-visible { outline: 3px solid #9b7110; outline-offset: 3px; border-color: #9b7110; }
	.name-view input[aria-invalid='true'] { border-color: #b42318; }
	.name-view .error { margin: 16px 0 0; text-align: left; }
	.name-view .actions { margin-top: clamp(20px, 4vh, 32px); }
	.name-help { margin-top: 20px; }
	.greeting { margin: -8px 0 20px; color: #765713; font-size: clamp(1.2rem, 2vw, 1.6rem); font-weight: 650; }
	.visually-hidden { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
	/* The return countdown takes the place of the print guidance, so the ticket keeps its size. */
	.print-help.returning { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 8px 16px; color: #202b3a; font-weight: 600; } .print-help.returning strong { font-variant-numeric: tabular-nums; } .print-help.returning button { min-height: 48px; padding: 8px 20px; font-size: 1rem; }
	@media (max-width: 600px) { .header-tools > span { display: none; } .brand img { width: 40px; height: 40px; } .choices { grid-template-columns: 1fr; margin-top: 28px; } .choices button { min-height: 190px; } header span { font-size: .8rem; } }
	/* Short landscape tablets (1024x600) tighten the spacing around the cards. */
	@media (max-height: 700px) and (orientation: landscape) { section { --chrome: 400px; } section.has-error { --chrome: 460px; } .welcome h1 { font-size: clamp(1.8rem, 3vw, 2.6rem); } .welcome p { margin-top: 4px; } .choices { margin-top: 20px; } .choice-name { padding-top: 12px; } .choice-description { padding-bottom: 12px; } .choice-action { min-height: 52px; margin-bottom: 12px; } .help { margin-top: 14px; margin-bottom: 0; } }
	@media (max-width: 600px) { .watermark { display: none; } .choice-image { height: auto; aspect-ratio: 2 / 1; } .actions { grid-template-columns: 1fr; } .actions button { min-height: 56px; } }
	@media (max-height: 900px) and (orientation: landscape) { section { padding-top: 24px; padding-bottom: 24px; } .greeting { margin: -6px 0 10px; font-size: clamp(1.05rem, 2.4vh, 1.4rem); } .ticket-view h1 { margin-bottom: clamp(12px, calc(6vh - 24px), 24px); } .ticket { padding: 24px; } .number { margin-top: clamp(14px, calc(5vh - 16px), 24px); margin-bottom: clamp(8px, calc(2vh - 4px), 12px); font-size: clamp(3.5rem, 10vh, 6rem); } .ticket-instruction { margin-top: clamp(14px, calc(5vh - 16px), 24px); padding-top: clamp(12px, calc(4vh - 12px), 20px); } .actions { margin-top: clamp(12px, calc(4vh - 12px), 20px); gap: 12px; } .actions button { min-height: 52px; } .print-help { margin-top: clamp(10px, calc(4vh - 14px), 18px); } }
	@media (max-height: 650px) and (orientation: landscape) { section { padding-top: 10px; padding-bottom: 10px; } .ticket-view h1 { margin-bottom: 8px; } .ticket { padding: 16px; } .number { margin: 8px 0; } .ticket-instruction { margin-top: 10px; padding-top: 10px; } .print-help { margin-top: 8px; } .actions { margin-top: 8px; } }
	@page { margin: 0; }
	@media print {
		:global(body:has(.kiosk-page)) { background: #fff; color: #000; font-family: system-ui, sans-serif; }
		header, dialog, .actions, .print-help, .watermark, .ticket-view h1, .greeting { display: none; }
		main.showing-ticket { display: block; min-height: 0; }
		.showing-ticket section { display: block; width: 100%; padding: 0; }
		.ticket-view { width: calc(100% - 4mm); max-width: 72mm; margin: 2mm auto; }
		.ticket { padding: 2mm 0; border: 0; border-radius: 0; background: #fff; color: #000; mask: none; }
		.ticket::before, .ticket-instruction :global(svg) { display: none; }
		.ticket-brand { font-family: system-ui, sans-serif; display: flex; flex-direction: column; gap: 2mm; color: #000; font-size: 11pt; }
		.ticket-brand img { width: 10mm; height: 10mm; filter: grayscale(1) brightness(0); }
		.ticket-brand::after { content: 'NOMOR ANTREAN'; font-size: 9pt; font-weight: 600; }
		.number { margin: 3mm 0 2mm; color: #000; font-size: 28pt; line-height: 1; }
		.ticket-lane, .ticket-date, .ticket-instruction { color: #000; font-size: 10pt; line-height: 1.3; }
		.ticket-lane { margin: 0; } .ticket-date { margin: 1mm 0 0; }
		.ticket-instruction { display: block; margin: 4mm 0 0; padding: 0; border: 0; text-align: center; }
	}
</style>
