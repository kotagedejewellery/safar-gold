<script lang="ts">
	import { getContext, onMount, untrack } from 'svelte';
	import { sessionReadonly } from '../../../lib/session-readonly';
	const readonly = sessionReadonly();
	const confirmAction = getContext<(message: string) => Promise<boolean>>('safar-admin-confirm');
	let { ticketId, onPlaced }: { ticketId: string; onPlaced?: () => void } = $props();
	type Assignment = { id: string; desk_label: string; released_at: string | null; tablet_connected: boolean | null };
	type MyDesk = { label: string; has_tablet: boolean } | null;
	let assignment = $state<Assignment | null>(null);
	let mine = $state<MyDesk>(null);
	let loading = $state(true), loaded = $state(false), busy = $state(false);
	let message = $state(''), success = $state('');
	// The session is at the CS's own desk when the labels match; the tablet there then shows it.
	let atMyDesk = $derived(Boolean(assignment && mine && assignment.desk_label.trim().toLowerCase() === mine.label.trim().toLowerCase()));

	async function request(query: string, variables: Record<string, unknown>) {
		const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) });
		const result = await response.json();
		if (!response.ok || result.errors || !result.data) throw new Error('Request failed');
		return result.data;
	}

	async function refresh() {
		loading = true;
		try {
			const data = await request('query($ticketId: ID!) { activeDesk(ticketId: $ticketId) { id desk_label released_at tablet_connected } myDesk { desk { label has_tablet } } }', { ticketId });
			assignment = data.activeDesk; mine = data.myDesk.desk; loaded = true; message = '';
		}
		catch { loaded = false; message = 'Meja tidak dapat dimuat. Periksa koneksi, lalu coba lagi.'; }
		finally { loading = false; }
	}

	async function place() {
		if (!mine || busy) return;
		if (assignment && !(await confirmAction(`Pindahkan pelayanan ini ke ${mine.label}? Pelayanan lain yang sedang tampil di meja itu dilepas dari meja; datanya tetap tersimpan.`))) return;
		busy = true; message = ''; success = '';
		try {
			const result = await request('mutation($ticketId: ID!, $id: ID!) { placeSessionAtMyDesk(ticketId: $ticketId, id: $id) { id } }', { ticketId, id: crypto.randomUUID() });
			if (!result.placeSessionAtMyDesk) throw new Error('Desk busy');
			success = `Pelayanan tampil di ${mine.label}.`; onPlaced?.();
		} catch { message = 'Pelayanan belum dapat ditempatkan. Muat ulang, lalu coba lagi.'; }
		finally { busy = false; await refresh(); }
	}

	// Finishing at the desk empties the customer tablet so the next customer never sees this service.
	async function release() {
		if (!assignment || busy || !(await confirmAction(`Selesai melayani di ${assignment.desk_label}? Tablet pelanggan dikosongkan dan kembali ke layar sambutan. Data sesi tetap tersimpan dan dapat ditampilkan lagi.`))) return;
		busy = true; message = ''; success = '';
		try {
			await request('mutation($ticketId: ID!, $id: ID!) { releaseDesk(ticketId: $ticketId, id: $id) { id released_at } }', { ticketId, id: assignment.id });
			success = 'Tablet dikosongkan; data sesi tetap tersimpan.';
		} catch { message = 'Pengosongan tablet belum dapat dipastikan. Muat ulang dan coba lagi jika sesi masih tampil.'; }
		finally { busy = false; await refresh(); }
	}

	// Completing or cancelling the service releases the desk; show that at once instead of at the next poll.
	$effect(() => { if (readonly()) untrack(() => { if (loaded) void refresh(); }); });
	// Desk and tablet status follow changes made elsewhere (another tab, the dashboard, a transfer).
	onMount(() => {
		void refresh();
		const timer = setInterval(() => { if (!busy && document.visibilityState === 'visible') void refresh(); }, 10000);
		return () => clearInterval(timer);
	});
</script>

<div class="desk" aria-labelledby="desk-title-{ticketId}" role="group">
	<span class="title" id="desk-title-{ticketId}">Meja &amp; tablet pelanggan</span>
	{#if loading && !loaded}<span class="note">Memuat meja…</span>
	{:else if loaded}
		{#if assignment}
			<span class="status"><strong>{assignment.desk_label}</strong>
				<span class="chip" class:ok={assignment.tablet_connected} class:warn={!assignment.tablet_connected}>{assignment.tablet_connected ? 'Tablet pelanggan menampilkan sesi ini' : 'Tidak ada tablet pelanggan di meja ini'}</span></span>
		{:else if readonly()}
			<span class="chip">Sesi ditutup; tidak tampil di tablet</span>
		{:else if mine}
			<span class="chip warn">Belum tampil di tablet {mine.label}</span>
		{:else}
			<span class="chip warn">Belum tampil di tablet pelanggan</span>
		{/if}
		<span class="actions">
			{#if mine && !readonly() && (!atMyDesk || (mine.has_tablet && !assignment?.tablet_connected))}<button disabled={busy} onclick={place}>{busy ? 'Menempatkan…' : `Tampilkan di ${mine.label}`}</button>{/if}
			{#if assignment}<button class="secondary" disabled={busy} onclick={release}>Selesai di meja</button>{/if}
			{#if message}<button class="secondary" disabled={loading || busy} onclick={refresh}>Muat ulang meja</button>{/if}
		</span>
		{#if !mine && !readonly()}<span class="note">Pilih meja Anda di <a href="/admin">dashboard</a> agar pelayanan tampil di tablet pelanggan.</span>{/if}
	{:else}
		<button class="secondary" disabled={loading} onclick={refresh}>Muat ulang meja</button>
	{/if}
	{#if message}<p class="error" role="alert">{message}</p>{/if}
	{#if success}<p class="note" role="status">{success}</p>{/if}
</div>

<style>
	/* A compact strip in the session header: where the service shows, and the desk actions. */
	.desk { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin-top: 12px; padding-top: 12px; border-top: 1px solid #ece4d3; }
	.title { color: #526070; font-size: .8rem; font-weight: 700; }
	.status { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; color: #182332; }
	.chip { padding: 4px 10px; border-radius: 99px; background: #efe9da; color: #3f4b5a; font-size: .8rem; font-weight: 700; }
	.chip.ok { background: #dcefe0; color: #22543a; } .chip.warn { background: #f8e2c2; color: #7a4b06; }
	.actions { display: inline-flex; flex-wrap: wrap; gap: 8px; margin-left: auto; }
	button { min-height: 44px; padding: 8px 16px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-weight: 650; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	.secondary { background: #fff; border: 1px solid #c9c5bb; }
	button:focus-visible, a:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.note { flex-basis: 100%; margin: 0; color: #526070; font-size: .85rem; } .note a { color: #71520b; font-weight: 700; text-underline-offset: 4px; }
	.error { flex-basis: 100%; margin: 0; padding: 10px 12px; border: 1px solid #dca8a8; border-radius: 8px; color: #8e1e1e; background: #fff7f7; }
	@media (max-width: 600px) { .actions { margin-left: 0; } }
</style>
