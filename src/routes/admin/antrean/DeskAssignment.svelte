<script lang="ts">
	import { sessionReadonly } from '../../../lib/session-readonly';
	const readonly = sessionReadonly();
	import { getContext } from 'svelte';
	const confirmAction = getContext<(message: string) => Promise<boolean>>('safar-admin-confirm');
	import { onMount } from 'svelte';
	let { ticketId }: { ticketId: string } = $props();
	type Assignment = { id: string; desk_label: string; released_at: string | null };
	let assignment = $state<Assignment | null>(null);
	let pending = $state<{ id: string; label: string } | null>(null);
	let label = $state('');
	let loading = $state(true);
	let loaded = $state(false);
	let busy = $state(false);
	let storageError = $state(false);
	let message = $state('');
	let success = $state('');
	let pairCode = $state('');
	let key = $derived(`safar-desk-pending-${ticketId}`);

	async function request(query: string, variables: Record<string, unknown>) {
		const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) });
		const result = await response.json();
		if (!response.ok || result.errors || !result.data) throw new Error('Request failed');
		return result.data;
	}

	async function refresh() {
		loading = true;
		try {
			const next = (await request('query($ticketId: ID!) { activeDesk(ticketId: $ticketId) { id desk_label released_at } }', { ticketId })).activeDesk;
			if (assignment?.id !== next?.id) pairCode = '';
			assignment = next; loaded = true;
		}
		catch { pairCode = ''; loaded = false; message = 'Penempatan meja tidak dapat dimuat. Periksa koneksi, lalu coba lagi.'; }
		finally { loading = false; }
	}

	async function assign() {
		if (busy || storageError || (assignment && !pending)) return;
		message = ''; success = '';
		try {
			if (!pending) {
				const next = { id: crypto.randomUUID(), label: label.trim() };
				if (!next.label) return;
				sessionStorage.setItem(key, JSON.stringify(next)); pending = next;
			}
		} catch { message = 'Penyimpanan browser tidak tersedia. Permintaan belum dikirim.'; return; }
		busy = true;
		try {
			const result = await request('mutation($ticketId: ID!, $id: ID!, $label: String!) { assignDesk(ticketId: $ticketId, id: $id, label: $label) { id desk_label released_at } }', { ticketId, ...pending });
			if (!result.assignDesk) throw new Error('DESK_BUSY');
			sessionStorage.removeItem(key); pending = null; label = '';
			success = result.assignDesk.released_at ? 'Penempatan ini sudah dilepas. Muat ulang untuk melihat keadaan terbaru.' : 'Meja berhasil ditempatkan.';
			await refresh();
		} catch (error) {
			if (error instanceof Error && error.message === 'DESK_BUSY') {
				try { sessionStorage.removeItem(key); pending = null; }
				catch { storageError = true; }
				message = 'Meja atau sesi sudah digunakan. Muat ulang dan pilih meja lain jika diperlukan.';
				await refresh();
			} else message = 'Hasil penempatan belum dapat dipastikan. Gunakan Coba lagi pada tab ini.';
		} finally { busy = false; }
	}

	async function release() {
		if (!assignment || busy || !(await confirmAction(`Lepas ${assignment.desk_label} dari sesi ini? Data sesi tetap tersimpan.`))) return;
		busy = true; message = ''; success = ''; pairCode = '';
		try {
			await request('mutation($ticketId: ID!, $id: ID!) { releaseDesk(ticketId: $ticketId, id: $id) { id released_at } }', { ticketId, id: assignment.id });
			success = 'Meja dilepas; data sesi tetap tersimpan.';
			await refresh();
		} catch { message = 'Pelepasan belum dapat dipastikan. Muat ulang dan coba lagi jika meja masih terpasang.'; }
		finally { busy = false; }
	}

	async function createPairing() {
		if (!assignment || busy || !(await confirmAction('Buat kode baru? Tablet pelanggan yang sebelumnya terhubung ke meja ini akan terputus.'))) return;
		busy = true; message = ''; success = ''; pairCode = '';
		try {
			const result = await request('mutation($ticketId: ID!, $assignmentId: ID!) { createCustomerPairing(ticketId: $ticketId, assignmentId: $assignmentId) { code } }', { ticketId, assignmentId: assignment.id });
			pairCode = result.createCustomerPairing.code;
		} catch { message = 'Kode belum dapat dibuat. Periksa koneksi dan penempatan meja, lalu coba lagi.'; }
		finally { busy = false; }
	}

	onMount(() => {
		try {
			const saved = sessionStorage.getItem(key);
			if (saved) {
				const value = JSON.parse(saved);
				if (typeof value.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(value.id) || typeof value.label !== 'string' || !value.label.trim() || value.label.length > 40) throw new Error('Invalid pending assignment');
				pending = value; label = value.label;
			}
		} catch { storageError = true; message = 'Data permintaan meja tidak dapat dibaca. Hubungi administrator.'; }
		void refresh();
	});
</script>

<div class="desk" data-unsaved={Boolean(!assignment && (label || pending))}>
	<h3>Meja pelayanan</h3>
	<p>Gunakan nama meja yang sama untuk setiap perangkat di meja tersebut.</p>
	{#if message}<p class="error" role="alert">{message}</p>{/if}
	{#if success}<p role="status">{success}</p>{/if}
	{#if loading}<p>Memuat meja…</p>{:else if loaded && assignment}<p>Meja aktif: <strong>{assignment.desk_label}</strong></p><button class="secondary" disabled={busy || pending !== null} onclick={release}>Lepas meja</button><button class="secondary" disabled={busy || pending !== null} onclick={createPairing}>Buat kode tablet pelanggan</button>{:else if loaded}<p>Belum ada meja yang ditempatkan.</p>{/if}
	{#if pairCode}<p>Kode sekali pakai (berlaku 10 menit): <strong class="code">{pairCode}</strong></p><p>Masukkan kode pada halaman tablet pelanggan. Jangan bagikan kepada orang lain.</p>{/if}
	{#if loaded && (!assignment || pending)}
		<form onsubmit={(event) => { event.preventDefault(); void assign(); }}>
			<label>Nama meja<input required maxlength="40" placeholder="Contoh: Meja 2" aria-describedby="desk-public-note" bind:value={label} disabled={busy || storageError || pending !== null || readonly()} /></label>
			<p id="desk-public-note" class="public-note">Nama meja tampil di TV antrean dan dibacakan oleh suara panggilan. Jangan tulis nama atau data pelanggan.</p>
			<button disabled={loading || busy || storageError || readonly()}>{pending ? 'Coba lagi' : 'Tempatkan meja'}</button>
		</form>
	{/if}
	<button class="secondary" disabled={loading || busy} onclick={refresh}>Muat ulang meja</button>
</div>

<style>
	.desk { margin-top: 24px; padding: 20px; border: 1px solid #e8e4d8; border-radius: 12px; background: #fff; }
	h3 { margin: 0; font-family: 'Safar Playfair', Georgia, serif; font-size: 1.25rem; }
	p { color: #606060; line-height: 1.5; }
	form, label { display: grid; gap: 12px; }
	label { gap: 6px; font-weight: 600; }
	input { width: 100%; min-height: 48px; padding: 10px 12px; border: 1px solid #c9c5bb; border-radius: 8px; font: inherit; }
	button { min-height: 48px; margin: 8px 8px 0 0; padding: 10px 18px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-weight: 650; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	.secondary { background: #fff; border: 1px solid #c9c5bb; }
	button:focus-visible, input:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.error { padding: 12px; border: 1px solid #dca8a8; border-radius: 8px; color: #8e1e1e; background: #fff7f7; }
	.public-note { margin: 0; color: #5b4a1d; font-size: .875rem; }
	.code { color: #1a1a1a; overflow-wrap: anywhere; letter-spacing: .04em; }
</style>
