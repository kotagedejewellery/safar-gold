<script lang="ts">
	import { getContext, onMount, tick, untrack } from 'svelte';
	import '#lib/dashboard-controls.css';
	import { serviceDate, ticketNumber } from '../../lib/customer-format';
	const confirmAction = getContext<(message: string) => Promise<boolean>>('safar-admin-confirm');
	// "Alihkan" in "Pelayanan berjalan" (dashboard or this page) looks a session up; key changes on every request.
	let { request = null, onTransferred }: { request?: { key: number; date: string; lane: 'lm' | 'perhiasan'; number: number } | null; onTransferred?: () => void } = $props();
	type Lane = 'lm' | 'perhiasan';
	type Session = { ticket_id: string; owner_id: string; intake_version: number; cancelled_at: string | null; cancel_reason: string | null; completed_at: string | null; owner_name: string; service_date: string; lane: Lane; number: number };
	type Recipient = { id: string; name: string; email: string };
	type Transfer = { id: string; ticketId: string; previousOwnerId: string; newOwnerId: string; expectedVersion: number };
	const laneNames: Record<Lane, string> = { lm: 'Logam mulia', perhiasan: 'Perhiasan' };
	const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
	const moment = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
	let date = $state(''), lane = $state<Lane>('lm'), number = $state<number | undefined>();
	let fieldErrors = $state<{ date?: string; number?: string }>({});
	let session = $state<Session | null>(null), history = $state<{ id: string; actor_name: string; previous_owner_name: string; new_owner_name: string; created_at: string }[]>([]);
	let searchMessage = $state(''), searchError = $state('');
	let recipients = $state<Recipient[]>([]), recipientsState = $state<'loading' | 'ready' | 'error'>('loading'), recipientId = $state('');
	let pending = $state<Transfer | null>(null), working = $state<'' | 'search' | 'transfer' | 'resolve'>('');
	let error = $state(''), success = $state(''), notice = $state(''), storageError = $state(false);
	let card = $state<HTMLElement>(), dateInput = $state<HTMLInputElement>(), numberInput = $state<HTMLInputElement>();
	const busy = $derived(working !== '');
	const transferable = $derived(Boolean(session && !session.cancelled_at && !session.completed_at));
	const choices = $derived(recipients.filter((recipient) => recipient.id !== session?.owner_id));
	const recipient = $derived(choices.find((choice) => choice.id === recipientId) ?? null);
	const label = (item: { lane: Lane; number: number }) => ticketNumber(item);
	const key = 'safar-session-transfer-pending';
	async function query(query: string, variables: Record<string, unknown>) {
		const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(8000) });
		const result = await response.json();
		if (!response.ok || result.errors || !result.data) throw new Error('Unavailable');
		return result.data;
	}
	function clearResult() { session = null; history = []; searchMessage = ''; searchError = ''; recipientId = ''; }
	async function loadRecipients() {
		recipientsState = 'loading';
		try { recipients = (await query('{ adminTransferRecipients { id name email } }', {})).adminTransferRecipients; recipientsState = 'ready'; }
		catch { recipientsState = 'error'; }
	}
	function validate() {
		const next: typeof fieldErrors = {};
		if (!date) next.date = 'Isi tanggal antrean.';
		else if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) next.date = 'Tanggal antrean tidak valid.';
		if (number === undefined || number === null || !Number.isInteger(number) || number < 1 || number > 2147483647) next.number = 'Isi nomor antrean dengan angka 1 atau lebih.';
		fieldErrors = next;
		if (next.date) dateInput?.focus(); else if (next.number) numberInput?.focus();
		return !next.date && !next.number;
	}
	async function searchSession() {
		if (busy || !validate()) return;
		const searched = { date, lane, number: number! };
		working = 'search'; error = ''; success = ''; notice = ''; clearResult();
		try {
			const found: Session | null = (await query('query($date: String!, $lane: QueueLane!, $number: Int!) { adminTransferSession(date: $date, lane: $lane, number: $number) { ticket_id owner_id intake_version cancelled_at cancel_reason completed_at owner_name service_date lane number } }', searched)).adminTransferSession;
			if (!found) { searchMessage = `Belum ada sesi untuk ${label(searched)} tanggal ${serviceDate(searched.date)}. Hanya nomor yang sesinya sudah dimulai yang dapat dialihkan.`; return; }
			history = (await query('query($ticketId: ID!) { adminTransferHistory(ticketId: $ticketId) { id actor_name previous_owner_name new_owner_name created_at } }', { ticketId: found.ticket_id })).adminTransferHistory;
			session = found;
		} catch { clearResult(); searchError = 'Sesi atau riwayat tidak dapat dimuat. Periksa koneksi dan coba lagi.'; }
		finally { working = ''; }
		if (session) { await tick(); card?.focus(); }
	}
	async function transfer() {
		if (busy || storageError) return;
		error = ''; notice = '';
		let done = '';
		if (!pending) {
			if (!session || !recipient || !transferable) return;
			if (!(await confirmAction(`Alihkan ${label(session)} dari ${session.owner_name} kepada ${recipient.name}? Tablet pelanggan akan terputus dan perlu dipasangkan kembali.`))) return;
			try { const next = { id: crypto.randomUUID(), ticketId: session.ticket_id, previousOwnerId: session.owner_id, newOwnerId: recipient.id, expectedVersion: session.intake_version }; sessionStorage.setItem(key, JSON.stringify(next)); pending = next; }
			catch { error = 'Penyimpanan browser tidak tersedia. Pengalihan belum dikirim.'; return; }
			done = `${label(session)} kini ditangani ${recipient.name}. ${recipient.name} perlu memasangkan tablet pelanggan kembali.`;
		}
		working = 'transfer';
		try {
			await query('mutation($id: ID!, $ticketId: ID!, $previousOwnerId: ID!, $newOwnerId: ID!, $expectedVersion: Int!) { transferServiceSession(id: $id, ticketId: $ticketId, previousOwnerId: $previousOwnerId, newOwnerId: $newOwnerId, expectedVersion: $expectedVersion) { id } }', pending);
			sessionStorage.removeItem(key); pending = null; clearResult();
			success = done || 'Pengalihan tersimpan. CS penerima perlu memasangkan tablet pelanggan kembali.';
			onTransferred?.();
		} catch { error = 'Hasil pengalihan belum dapat dipastikan. Coba lagi pada tab ini; jika tetap gagal, hubungi administrator.'; }
		finally { working = ''; }
	}
	async function resolvePending() {
		if (!pending || busy || storageError) return;
		working = 'resolve'; error = ''; notice = '';
		try {
			const result = await query('mutation($id: ID!, $ticketId: ID!, $previousOwnerId: ID!, $newOwnerId: ID!, $expectedVersion: Int!) { resolveSessionTransfer(id: $id, ticketId: $ticketId, previousOwnerId: $previousOwnerId, newOwnerId: $newOwnerId, expectedVersion: $expectedVersion) }', pending);
			if (!['saved', 'cancelled'].includes(result.resolveSessionTransfer)) throw new Error('Invalid result');
			sessionStorage.removeItem(key); pending = null; clearResult();
			if (result.resolveSessionTransfer === 'saved') { success = 'Pengalihan sudah tersimpan. CS penerima perlu memasangkan tablet pelanggan kembali.'; onTransferred?.(); }
			else notice = 'Permintaan dihentikan dan tidak akan diterapkan. Cari ulang sesi sebelum mencoba lagi.';
		} catch { error = 'Hasil belum dapat diperiksa. Coba periksa kembali pada tab ini.'; }
		finally { working = ''; }
	}
	onMount(() => {
		if (!date) date = today();
		void loadRecipients();
		try { const raw = sessionStorage.getItem(key); if (raw) { const value = JSON.parse(raw); if (!value || !/^[0-9a-f-]{36}$/i.test(value.id) || !/^[0-9a-f-]{36}$/i.test(value.ticketId) || typeof value.previousOwnerId !== 'string' || typeof value.newOwnerId !== 'string' || !Number.isInteger(value.expectedVersion) || value.expectedVersion < 0 || value.expectedVersion >= 2147483647) throw new Error('Invalid'); pending = value; } }
		catch { storageError = true; error = 'Permintaan sebelumnya tidak dapat dibaca. Hubungi administrator.'; }
	});
	$effect(() => {
		const next = request;
		if (!next) return;
		// Only a new request re-runs this; the form's own fields and state are not tracked.
		untrack(() => {
			if (pending || storageError || busy) return;
			date = next.date; lane = next.lane; number = next.number; fieldErrors = {};
			void searchSession();
		});
	});
</script>

<section class="transfer dashboard-tool" aria-labelledby="transfer-title">
	<div class="tool-body">
		<h2 id="transfer-title">Alihkan sesi</h2>
		<p class="intro">Pilih "Alihkan" pada daftar Pelayanan berjalan, atau cari sesi dengan tanggal dan nomor antrean.</p>
		{#if storageError}<p class="box error" role="alert">{error}</p>{/if}
		{#if success}<div class="box done" role="status"><p>{success}</p><a href="/admin">Kembali ke Dashboard</a></div>{/if}
		{#if notice}<p class="box" role="status">{notice}</p>{/if}
		{#if pending}
			<div class="box pending" role="region" aria-labelledby="pending-title">
				<h3 id="pending-title">Pengalihan sebelumnya belum dipastikan</h3>
				<p>Hasil permintaan terakhir belum diterima. Kirim ulang permintaan yang sama, atau periksa hasilnya dan hentikan bila belum diterapkan.</p>
				{#if error && !storageError}<p class="error" role="alert">{error}</p>{/if}
				<div class="actions">
					<button disabled={busy || storageError} onclick={transfer}>{working === 'transfer' ? 'Mengalihkan…' : 'Coba lagi pengalihan'}</button>
					<button class="secondary" disabled={busy || storageError} onclick={resolvePending}>{working === 'resolve' ? 'Memeriksa…' : 'Periksa dan hentikan'}</button>
				</div>
			</div>
		{:else}
			<form class="search" novalidate onsubmit={(event) => { event.preventDefault(); void searchSession(); }}>
				<h3>Cari sesi dengan nomor antrean</h3>
				<div class="search-fields">
					<div class="field">
						<label for="transfer-date">Tanggal antrean</label>
						<input id="transfer-date" type="date" bind:this={dateInput} disabled={busy} bind:value={date} aria-invalid={fieldErrors.date ? 'true' : undefined} aria-describedby={fieldErrors.date ? 'transfer-date-error' : undefined} oninput={() => { clearResult(); fieldErrors.date = undefined; }} />
						{#if fieldErrors.date}<p class="field-error" id="transfer-date-error">{fieldErrors.date}</p>{/if}
					</div>
					<div class="field">
						<label for="transfer-lane">Jalur</label>
						<select id="transfer-lane" disabled={busy} bind:value={lane} onchange={clearResult}><option value="lm">Logam mulia</option><option value="perhiasan">Perhiasan</option></select>
					</div>
					<div class="field">
						<label for="transfer-number">Nomor antrean</label>
						<input id="transfer-number" type="number" inputmode="numeric" min="1" max="2147483647" step="1" bind:this={numberInput} disabled={busy} bind:value={number} aria-invalid={fieldErrors.number ? 'true' : undefined} aria-describedby={fieldErrors.number ? 'transfer-number-error' : undefined} oninput={() => { clearResult(); fieldErrors.number = undefined; }} />
						{#if fieldErrors.number}<p class="field-error" id="transfer-number-error">{fieldErrors.number}</p>{/if}
					</div>
					<button class="search-button" disabled={busy}>{working === 'search' ? 'Mencari…' : 'Cari sesi'}</button>
				</div>
				{#if searchError}<p class="box error" role="alert">{searchError}</p>{/if}
				{#if searchMessage}<p class="box" role="status">{searchMessage}</p>{/if}
			</form>
			{#if session}
				<section class="session-card" bind:this={card} tabindex="-1" aria-labelledby="session-title">
					<div class="session-head">
						<div class="num"><h3 id="session-title"><span class="visually-hidden">Sesi{' '}</span>{label(session)}</h3><small>{laneNames[session.lane]} · {serviceDate(session.service_date)}</small></div>
						<span class="pill" class:ended={session.completed_at} class:cancelled={session.cancelled_at}>{session.cancelled_at ? 'Dibatalkan' : session.completed_at ? 'Selesai' : 'Berjalan'}</span>
					</div>
					<p class="owner">CS saat ini: <strong>{session.owner_name}</strong></p>
					{#if session.cancelled_at}<p class="box error">Pelayanan ini sudah dibatalkan CS{session.cancel_reason ? ` (${session.cancel_reason})` : ''} dan tidak dapat dialihkan.</p>{/if}
					{#if session.completed_at}<p class="box">Pelayanan ini sudah selesai dan tidak dapat dialihkan.</p>{/if}
					{#if history.length}
						<h4>Riwayat pengalihan</h4>
						<ul class="history">{#each history as event (event.id)}<li><span>{event.previous_owner_name} → {event.new_owner_name}, oleh {event.actor_name}</span><time datetime={event.created_at}>{moment.format(new Date(event.created_at))} WIB</time></li>{/each}</ul>
						{#if history.length >= 100}<p class="more">Menampilkan 100 pengalihan terbaru.</p>{/if}
					{/if}
				</section>
				{#if transferable}
					<div class="step">
						<h3><label for="transfer-recipient">CS penerima</label></h3>
						{#if recipientsState === 'loading'}<p role="status">Memuat daftar CS…</p>
						{:else if recipientsState === 'error'}<div class="box error" role="alert"><p>Daftar CS tidak dapat dimuat. Periksa koneksi dan coba lagi.</p><button class="secondary" onclick={loadRecipients}>Coba lagi</button></div>
						{:else if choices.length === 0}<p class="box">Tidak ada akun CS aktif lain untuk menerima sesi ini.</p>
						{:else}<select id="transfer-recipient" disabled={busy} bind:value={recipientId}><option value="" disabled>Pilih CS penerima</option>{#each choices as choice (choice.id)}<option value={choice.id}>{choice.name} · {choice.email}</option>{/each}</select>{/if}
					</div>
					<div class="step transfer-final">
						<h3>Konfirmasi pengalihan</h3>
						<p class="summary"><strong>{label(session)}</strong>: {session.owner_name} <span aria-hidden="true">→</span><span class="visually-hidden">kepada</span> <strong>{recipient?.name ?? '…'}</strong></p>
						<p>Tablet pelanggan akan terputus; {recipient?.name ?? 'CS penerima'} perlu memasangkannya kembali.</p>
						{#if error}<p class="box error" role="alert">{error}</p>{/if}
						<button disabled={busy || !recipient} aria-describedby={recipient ? undefined : 'transfer-why'} onclick={transfer}>{working === 'transfer' ? 'Mengalihkan…' : 'Alihkan sesi'}</button>
						{#if !recipient}<p class="why" id="transfer-why">Pilih CS penerima dulu.</p>{/if}
					</div>
				{/if}
			{/if}
		{/if}
	</div>
</section>

<style>
	.transfer { scroll-margin-top: 110px; }
	h2 { margin: 0 0 6px; font-size: 1.3rem; }
	h3 { margin: 0; font-size: 1rem; }
	h4 { margin: 18px 0 6px; color: #182332; font-size: .9rem; }
	.intro { margin: 0 0 20px; }
	form.search { display: grid; gap: 12px; margin: 0 0 20px; }
	.search-fields { display: grid; grid-template-columns: minmax(10rem, 1.3fr) minmax(9rem, 1fr) minmax(7rem, .8fr) auto; align-items: start; gap: 12px; }
	.field { display: grid; gap: 8px; min-width: 0; }
	.search-button { margin-top: calc(1.5em + 8px); }
	.field-error { margin: 0; color: #8e1e1e !important; font-size: .9375rem; font-weight: 600; }
	input[aria-invalid='true'] { border-color: #b3261e; }
	.box { margin: 0 0 16px; padding: 12px 14px; border: 1px solid #e3d7bf; border-radius: 10px; background: #fff; }
	.box p { margin: 0; }
	.box.error { border-color: #dca8a8; background: #fff7f7; color: #8e1e1e; }
	.box.error p { color: #8e1e1e; }
	div.box.error { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
	.box.done { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; border-color: #a9d2b5; background: #eef8f0; }
	.box.done p { color: #22543a; font-weight: 650; }
	.box.done a { color: #182332; font-weight: 700; }
	.box.pending { display: grid; gap: 10px; border-color: #e6c27a; background: #fdf3e1; }
	.box.pending p { color: #5f3d06; }
	.actions { display: flex; flex-wrap: wrap; gap: 10px; }
	button.secondary { border-color: #c9c5bb; background: #fffcf6; color: #182332; }
	button.secondary:hover:not(:disabled) { border-color: #9b7110; background: #fffcf6; }
	.session-card { scroll-margin-top: 110px; margin: 0 0 22px; padding: 16px 18px; border: 1px solid #e9e1d2; border-radius: 14px; background: #fff; }
	.session-card:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.session-card:focus:not(:focus-visible) { outline: none; }
	.session-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: 8px 16px; }
	.num { display: grid; gap: 2px; }
	.num h3 { font-size: 1.6rem; font-variant-numeric: tabular-nums; letter-spacing: .01em; }
	.num small { color: #526070; font-size: .85rem; font-weight: 600; }
	.pill { padding: 4px 12px; border-radius: 99px; background: #dceaf6; color: #183b5c; font-size: .82rem; font-weight: 700; }
	.pill.ended { background: #dcefe0; color: #22543a; }
	.pill.cancelled { background: #f6dede; color: #6e1a1a; }
	.owner { margin: 10px 0 0; }
	.owner strong { color: #182332; }
	.session-card .box { margin: 12px 0 0; }
	.history { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
	.history li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 16px; padding: 8px 0; border-top: 1px solid #f0e9da; font-size: .9375rem; }
	.history time { color: #6a7482; font-variant-numeric: tabular-nums; white-space: nowrap; }
	.more { margin: 6px 0 0; font-size: .85rem; }
	.step { display: grid; gap: 10px; margin: 0 0 20px; }
	.step label { color: inherit; font: inherit; }
	.step select { max-width: 32rem; }
	.transfer-final { margin: 0; padding-top: 18px; border-top: 1px solid #e9e1d2; }
	.transfer-final p { margin: 0; }
	.transfer-final button { justify-self: start; }
	.summary { color: #182332 !important; font-size: 1.05rem; }
	.summary span[aria-hidden] { margin: 0 4px; color: #9b7110; }
	.why { color: #526070; font-size: .9rem; }
	.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
	@container admin-content (max-width: 700px) {
		.search-fields { grid-template-columns: 1fr 1fr; }
		.search-button { margin-top: 0; grid-column: 1 / -1; justify-self: start; }
	}
	@container admin-content (max-width: 480px) { .search-fields { grid-template-columns: 1fr; } }
</style>
