<script lang="ts">
	import { getContext } from 'svelte';
	import '#lib/dashboard-controls.css';
	const confirmAction = getContext<(message: string) => Promise<boolean>>('safar-admin-confirm');
	import { onMount, tick, untrack } from 'svelte';
	// A row in "Pelayanan berjalan" can ask this card to look up its session; key changes on every request.
	let { request = null }: { request?: { key: number; date: string; lane: 'lm' | 'perhiasan'; number: number } | null } = $props();
	let card: HTMLDetailsElement;
	type Session = { ticket_id: string; owner_id: string; intake_version: number; cancelled_at: string | null; cancel_reason: string | null; owner_name: string; service_date: string; lane: string; number: number };
	type Recipient = { id: string; name: string; email: string };
	type Transfer = { id: string; ticketId: string; previousOwnerId: string; newOwnerId: string; expectedVersion: number };
	let date = $state(''), lane = $state('lm'), number = $state<number | undefined>(), email = $state('');
	let session = $state<Session | null>(null), recipient = $state<Recipient | null>(null);
	let history = $state<{ id: string; actor_name: string; previous_owner_name: string; new_owner_name: string; created_at: string }[]>([]);
	let pending = $state<Transfer | null>(null), busy = $state(false), error = $state(''), notice = $state(''), storageError = $state(false);
	let open = $state(false);
	const key = 'safar-session-transfer-pending';
	async function query(query: string, variables: Record<string, unknown>) {
		const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(8000) });
		const result = await response.json();
		if (!response.ok || result.errors || !result.data) throw new Error('Unavailable');
		return result.data;
	}
	async function searchSession() {
		busy = true; error = ''; notice = ''; session = null; history = [];
		try {
			const data = await query('query($date: String!, $lane: QueueLane!, $number: Int!) { adminTransferSession(date: $date, lane: $lane, number: $number) { ticket_id owner_id intake_version cancelled_at cancel_reason owner_name service_date lane number } }', { date, lane, number });
			session = data.adminTransferSession;
			if (!session) { notice = 'Sesi tidak ditemukan.'; return; }
			history = (await query('query($ticketId: ID!) { adminTransferHistory(ticketId: $ticketId) { id actor_name previous_owner_name new_owner_name created_at } }', { ticketId: session.ticket_id })).adminTransferHistory;
		} catch { session = null; error = 'Sesi atau riwayat tidak dapat dimuat. Periksa koneksi dan coba lagi.'; }
		finally { busy = false; }
	}
	async function searchRecipient() {
		busy = true; error = ''; notice = ''; recipient = null;
		try { recipient = (await query('query($email: String!) { adminTransferRecipient(email: $email) { id name email } }', { email })).adminTransferRecipient; if (!recipient) notice = 'Akun CS aktif tidak ditemukan.'; }
		catch { error = 'Akun CS tidak dapat diperiksa. Periksa koneksi dan coba lagi.'; }
		finally { busy = false; }
	}
	async function transfer() {
		if (busy || storageError) return;
		error = ''; notice = '';
		if (!pending) {
			if (!session || !recipient || session.owner_id === recipient.id || session.cancelled_at) return;
			if (!(await confirmAction(`Alihkan sesi dari ${session.owner_name} kepada ${recipient.name}? Tablet pelanggan perlu dipasangkan kembali.`))) return;
			try { const next = { id: crypto.randomUUID(), ticketId: session.ticket_id, previousOwnerId: session.owner_id, newOwnerId: recipient.id, expectedVersion: session.intake_version }; sessionStorage.setItem(key, JSON.stringify(next)); pending = next; }
			catch { error = 'Penyimpanan browser tidak tersedia. Pengalihan belum dikirim.'; return; }
		}
		busy = true;
		try {
			await query('mutation($id: ID!, $ticketId: ID!, $previousOwnerId: ID!, $newOwnerId: ID!, $expectedVersion: Int!) { transferServiceSession(id: $id, ticketId: $ticketId, previousOwnerId: $previousOwnerId, newOwnerId: $newOwnerId, expectedVersion: $expectedVersion) { id } }', pending);
			sessionStorage.removeItem(key); pending = null; session = null; recipient = null; history = [];
			notice = 'Pengalihan tersimpan. CS penerima perlu memasangkan tablet kembali.';
		} catch { error = 'Hasil pengalihan belum dapat dipastikan. Coba lagi pada tab ini; jika tetap gagal, hubungi administrator.'; }
		finally { busy = false; }
	}
	async function resolvePending() {
		if (!pending || busy || storageError) return;
		busy = true; error = ''; notice = '';
		try {
			const result = await query('mutation($id: ID!, $ticketId: ID!, $previousOwnerId: ID!, $newOwnerId: ID!, $expectedVersion: Int!) { resolveSessionTransfer(id: $id, ticketId: $ticketId, previousOwnerId: $previousOwnerId, newOwnerId: $newOwnerId, expectedVersion: $expectedVersion) }', pending);
			if (!['saved', 'cancelled'].includes(result.resolveSessionTransfer)) throw new Error('Invalid result');
			sessionStorage.removeItem(key); pending = null; session = null; recipient = null; history = [];
			notice = result.resolveSessionTransfer === 'saved' ? 'Pengalihan sudah tersimpan. CS penerima perlu memasangkan tablet kembali.' : 'Permintaan dihentikan dan tidak akan diterapkan. Cari ulang sesi sebelum mencoba lagi.';
		} catch { error = 'Hasil belum dapat diperiksa. Coba periksa kembali pada tab ini.'; }
		finally { busy = false; }
	}
	onMount(() => {
		try { const raw = sessionStorage.getItem(key); if (raw) { const value = JSON.parse(raw); if (!value || !/^[0-9a-f-]{36}$/i.test(value.id) || !/^[0-9a-f-]{36}$/i.test(value.ticketId) || typeof value.previousOwnerId !== 'string' || typeof value.newOwnerId !== 'string' || !Number.isInteger(value.expectedVersion) || value.expectedVersion < 0 || value.expectedVersion >= 2147483647) throw new Error('Invalid'); pending = value; } }
		catch { storageError = true; error = 'Permintaan sebelumnya tidak dapat dibaca. Hubungi administrator.'; }
		// Unresolved work from an earlier attempt must stay visible, so the card opens itself.
		if (pending || storageError) open = true;
	});
	$effect(() => {
		const next = request;
		if (!next) return;
		// Only a new request re-runs this; the form's own fields and state are not tracked.
		untrack(() => {
			if (pending || storageError || busy) return;
			date = next.date; lane = next.lane; number = next.number; open = true;
			void searchSession();
			void tick().then(() => card?.scrollIntoView({ block: 'start' }));
		});
	});
</script>

<details class="transfer dashboard-tool tool-card" bind:open bind:this={card}>
	<summary><span class="tool-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h14l-3-3M20 16H6l3 3"/></svg></span><span class="tool-title"><strong>Alihkan sesi CS</strong><small>Pindahkan sesi pelanggan ke CS lain</small></span><span class="tool-toggle" aria-hidden="true"></span></summary>
	<div class="tool-body">
	<p>Cari sesi dan akun CS penerima. Pengalihan memutus tablet pelanggan; CS penerima perlu memasangkannya kembali.</p>
	{#if error}<p class="error" role="alert">{error}</p>{/if}
	{#if notice}<p role="status">{notice}</p>{/if}
	{#if pending}<p>Hasil permintaan sebelumnya belum dipastikan. Coba lagi atau periksa dan hentikan permintaan pada tab ini.</p><button disabled={busy || storageError} onclick={transfer}>Coba lagi pengalihan</button> <button disabled={busy || storageError} onclick={resolvePending}>Periksa dan hentikan</button>
	{:else}
		<form onsubmit={(event) => { event.preventDefault(); void searchSession(); }}>
			<h3>Cari sesi yang akan dialihkan</h3>
			<label>Tanggal antrean<input type="date" required disabled={busy} bind:value={date} oninput={() => { session = null; history = []; }} /></label>
			<label>Jalur<select disabled={busy} bind:value={lane} onchange={() => { session = null; history = []; }}><option value="lm">Logam mulia</option><option value="perhiasan">Perhiasan</option></select></label>
			<label>Nomor antrean<input type="number" min="1" max="2147483647" step="1" required disabled={busy} bind:value={number} oninput={() => { session = null; history = []; }} /></label>
			<button disabled={busy || storageError}>Cari sesi</button>
		</form>
		{#if session}<p>Sesi: {session.lane === 'lm' ? 'LM' : 'P'}-{session.number} · {session.service_date} · CS saat ini: <strong>{session.owner_name}</strong></p>
			{#if session.cancelled_at}<p class="error" role="status">Pelayanan ini sudah dibatalkan CS ({session.cancel_reason}) dan tidak dapat dialihkan.</p>{/if}
			{#if history.length}<h3>Riwayat pengalihan (hingga 100 terbaru)</h3><ul>{#each history as event (event.id)}<li>{event.previous_owner_name} → {event.new_owner_name} · {event.actor_name} · {new Date(event.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB</li>{/each}</ul>{/if}
		{/if}
		<form onsubmit={(event) => { event.preventDefault(); void searchRecipient(); }}><h3>Cari CS penerima</h3><label>Email CS penerima<input type="email" required maxlength="254" disabled={busy} bind:value={email} oninput={() => { recipient = null; }} /></label><button disabled={busy || storageError}>Cari CS</button></form>
		{#if recipient}<p>CS penerima: <strong>{recipient.name}</strong> · {recipient.email}</p>{/if}
		<div class="transfer-final"><h3>Konfirmasi pengalihan</h3><p>Tablet pelanggan akan terputus dan perlu dipasangkan kembali oleh CS penerima.</p><button disabled={busy || storageError || !session || !recipient || session.owner_id === recipient.id || Boolean(session.cancelled_at)} onclick={transfer}>Alihkan sesi</button></div>
	{/if}
	</div>
</details>

<style>
	.transfer { scroll-margin-top: 110px; }
	h3 { font-size: 1rem; }
	p, li { color: #606060; line-height: 1.5; overflow-wrap: anywhere; }
	form, label { display: grid; gap: 10px; } form { margin: 20px 0; } label { font-weight: 600; }
	input, select { box-sizing: border-box; width: 100%; min-height: 48px; padding: 10px; border: 1px solid #c9c5bb; border-radius: 8px; font: inherit; }
	button { justify-self: start; min-height: 48px; padding: 10px 16px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-weight: 650; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; } button:focus-visible, input:focus-visible, select:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.error { padding: 12px; border: 1px solid #dca8a8; border-radius: 8px; color: #8e1e1e; background: #fff7f7; }
	form h3 { margin: 0; } .transfer-final { border-top: 1px solid #e9e1d2; margin-top: 22px; padding-top: 18px; } .transfer-final h3 { margin: 0; }
</style>
