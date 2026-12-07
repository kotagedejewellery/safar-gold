<script lang="ts">
	import { sessionReadonly } from '../../../lib/session-readonly';
	const readonly = sessionReadonly();
	import { onMount } from 'svelte';
	import InspectionNotes from './InspectionNotes.svelte';
	import ItemPhotos from './ItemPhotos.svelte';
	import InspectionConsentRequest from './InspectionConsentRequest.svelte';
	import TemporarySignedNotes from './TemporarySignedNotes.svelte';
	let { ticketId, graphql, onItemsChanged, onInspectionChanged }: { ticketId: string; graphql: (query: string, variables?: Record<string, unknown>) => Promise<any>; onItemsChanged: () => void; onInspectionChanged: () => void } = $props();
	let items = $state<{ id: string; description: string }[]>([]);
	let description = $state('');
	let pending = $state<{ id: string; description: string } | null>(null);
	let storageError = $state(false);
	let busy = $state(false);
	let loading = $state(true);
	let error = $state('');
	let listError = $state('');
	let notice = $state('');
	let key = $derived(`safar-item-pending-${ticketId}`);

	async function refresh() {
		loading = true;
		listError = '';
		try {
			const result = await graphql('query($ticketId: ID!) { serviceItems(ticketId: $ticketId) { id description } }', { ticketId });
			items = result.serviceItems;
			onItemsChanged();
		} catch { listError = 'Daftar barang tidak dapat dimuat. Periksa koneksi, lalu muat ulang.'; }
		finally { loading = false; }
	}

	async function add() {
		if (busy || storageError) return;
		error = '';
		notice = '';
		try {
			if (!pending) {
				const next = { id: crypto.randomUUID(), description: description.trim() };
				if (!next.description) return;
				sessionStorage.setItem(key, JSON.stringify(next));
				pending = next;
			}
		} catch { error = 'Penyimpanan browser tidak tersedia. Barang belum diminta; hubungi administrator.'; return; }
		busy = true;
		try {
			await graphql('mutation($ticketId: ID!, $id: ID!, $description: String!) { addServiceItem(ticketId: $ticketId, id: $id, description: $description) { id } }', { ticketId, ...pending });
			sessionStorage.removeItem(key);
			pending = null;
			description = '';
			notice = 'Barang berhasil ditambahkan.';
			await refresh();
		} catch { error = 'Hasil belum dapat dipastikan. Gunakan Coba lagi untuk barang yang sama pada tab ini.'; }
		finally { busy = false; }
	}

	onMount(() => {
		try {
			const saved = sessionStorage.getItem(key);
			if (saved) {
				const value = JSON.parse(saved);
				if (typeof value.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(value.id) || typeof value.description !== 'string' || !value.description.trim() || value.description.length > 200) throw new Error('Invalid pending item');
				pending = value;
				description = value.description;
			}
		} catch { storageError = true; error = 'Data permintaan barang tidak dapat dibaca. Hubungi administrator.'; }
		void refresh();
	});
</script>

<div class="items" data-unsaved={Boolean(description || pending)}>
	<h3>Barang dalam sesi</h3>
	<p>Jumlah pada data awal adalah keterangan pelanggan; catat setiap barang secara terpisah di sini.</p>
	{#if error}<p class="error" role="alert">{error}</p>{/if}
	{#if listError}<p class="error" role="alert">{listError}</p>{/if}
	{#if notice}<p role="status">{notice}</p>{/if}
	{#if loading}<p>Memuat barang…</p>{:else if !listError && items.length === 0}<p>Belum ada barang yang dicatat.</p>{:else if !listError}<ul>{#each items as item (item.id)}<li>{item.description}</li>{/each}</ul>{/if}
	<form onsubmit={(event) => { event.preventDefault(); void add(); }}>
		<label>Nama atau keterangan barang<input required maxlength="200" bind:value={description} disabled={busy || storageError || pending !== null || readonly()} /></label>
		<div class="actions"><button disabled={busy || storageError || readonly()}>{pending ? 'Coba lagi' : 'Tambah barang'}</button><button type="button" class="secondary" disabled={loading || busy} onclick={refresh}>Muat ulang barang</button></div>
	</form>
	<ItemPhotos {ticketId} {items} />
	<InspectionConsentRequest {ticketId} {items} {graphql} />
	<TemporarySignedNotes {ticketId} />
	<InspectionNotes {ticketId} {items} {graphql} {onInspectionChanged} />
</div>

<style>
	.items { margin-top: 24px; padding: 20px; border: 1px solid #e8e4d8; border-radius: 12px; background: #fff; }
	h3 { margin: 0; font-family: 'Safar Playfair', Georgia, serif; font-size: 1.25rem; }
	p, li { color: #606060; line-height: 1.5; }
	form, label { display: grid; gap: 12px; }
	label { gap: 6px; font-weight: 600; }
	input { width: 100%; min-height: 48px; padding: 10px 12px; border: 1px solid #c9c5bb; border-radius: 8px; font: inherit; }
	.actions { display: flex; flex-wrap: wrap; gap: 12px; }
	button { min-height: 48px; padding: 10px 18px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-weight: 650; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	.secondary { background: #fff; border: 1px solid #c9c5bb; }
	button:focus-visible, input:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.error { padding: 12px; border: 1px solid #dca8a8; border-radius: 8px; color: #8e1e1e; background: #fff7f7; }
</style>
