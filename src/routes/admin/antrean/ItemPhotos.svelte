<script lang="ts">
	import { sessionReadonly } from '../../../lib/session-readonly';
	const readonly = sessionReadonly();
	import { onMount } from 'svelte';
	let { ticketId, items }: { ticketId: string; items: { id: string; description: string }[] } = $props();
	type Pending = { id: string; itemId: string; hash: string; type: string };
	let photos = $state<{ id: string; item_id: string; created_at: string }[]>([]);
	let itemId = $state('');
	let file = $state<File | null>(null);
	let fileInput: HTMLInputElement;
	let pending = $state<Pending | null>(null);
	let busy = $state(false);
	let loading = $state(true);
	let storageError = $state(false);
	let message = $state('');
	let listError = $state('');
	let key = $derived(`safar-photo-pending-${ticketId}`);
	let base = $derived(`/api/item-photos?ticketId=${encodeURIComponent(ticketId)}`);

	async function refresh() {
		loading = true; listError = '';
		try {
			const response = await fetch(base, { cache: 'no-store' });
			if (!response.ok) throw new Error('Unavailable');
			photos = await response.json();
		} catch { listError = 'Foto tidak dapat dimuat. Periksa koneksi dan muat ulang.'; }
		finally { loading = false; }
	}

	async function upload() {
		if (busy || storageError || !file || !itemId) return;
		message = '';
		if (!['image/jpeg', 'image/png'].includes(file.type) || file.size === 0 || file.size > 1048576) { message = 'Pilih foto JPEG atau PNG dengan ukuran maksimal 1 MB.'; return; }
		busy = true;
		try {
			const bytes = await file.arrayBuffer();
			const signature = new Uint8Array(bytes);
			const expected = file.type === 'image/png' ? [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] : [0xff, 0xd8, 0xff];
			if (!expected.every((value, index) => signature[index] === value)) { message = 'Isi file bukan foto JPEG atau PNG yang sesuai.'; return; }
			const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (value) => value.toString(16).padStart(2, '0')).join('');
			if (pending && (pending.itemId !== itemId || pending.hash !== hash || pending.type !== file.type)) { message = 'Pilih kembali foto yang sama untuk menyelesaikan permintaan sebelumnya.'; return; }
			if (!pending) { const next = { id: crypto.randomUUID(), itemId, hash, type: file.type }; sessionStorage.setItem(key, JSON.stringify(next)); pending = next; }
			const response = await fetch(`${base}&itemId=${encodeURIComponent(itemId)}&id=${pending.id}`, { method: 'POST', headers: { 'content-type': file.type }, body: bytes });
			if (!response.ok) throw new Error('Unavailable');
			sessionStorage.removeItem(key); pending = null; file = null; fileInput.value = ''; message = 'Foto berhasil disimpan.';
			await refresh();
		} catch { message = 'Hasil belum dapat dipastikan. Pilih foto yang sama dan coba lagi pada tab ini.'; }
		finally { busy = false; }
	}

	async function resolve() {
		if (busy || !pending || storageError) return;
		busy = true; message = '';
		try {
			const response = await fetch(`${base}&itemId=${encodeURIComponent(pending.itemId)}&id=${pending.id}&resolve=1`, { method: 'POST' });
			if (!response.ok) throw new Error('Unavailable');
			const result = await response.json();
			if (result.status !== 'saved' && result.status !== 'cancelled') throw new Error('Invalid response');
			sessionStorage.removeItem(key); pending = null; file = null; fileInput.value = '';
			message = result.status === 'saved' ? 'Foto sebelumnya sudah tersimpan.' : 'Permintaan sebelumnya dihentikan. Anda dapat memilih foto lain.';
			await refresh();
		} catch { message = 'Hasil belum dapat dipastikan. Periksa koneksi dan coba periksa lagi pada tab ini.'; }
		finally { busy = false; }
	}

	onMount(() => {
		try {
			const saved = sessionStorage.getItem(key);
			if (saved) {
				const value = JSON.parse(saved);
				if (!/^[0-9a-f-]{36}$/i.test(value.id) || !/^[0-9a-f-]{36}$/i.test(value.itemId) || !/^[0-9a-f]{64}$/.test(value.hash) || !['image/jpeg', 'image/png'].includes(value.type)) throw new Error('Invalid request');
				pending = value; itemId = value.itemId;
			}
		} catch { storageError = true; message = 'Permintaan foto tidak dapat dibaca. Hubungi administrator.'; }
		void refresh();
	});
</script>

<div class="photos" data-unsaved={Boolean(file || pending)}>
	<h3>Foto barang</h3>
	<p>Foto disimpan untuk sesi ini dan hanya tersedia bagi petugas yang menanganinya. Pilih JPEG atau PNG hingga 1 MB.</p>
	{#if message}<p role="status">{message}</p>{/if}
	{#if listError}<p role="alert">{listError}</p>{:else if loading}<p>Memuat foto…</p>{:else if photos.length === 0}<p>Belum ada foto barang.</p>{:else}
		<ul>{#each photos as photo (photo.id)}<li><a href={`${base}&id=${photo.id}`} target="_blank" rel="noopener">Lihat foto {items.find((item) => item.id === photo.item_id)?.description ?? 'barang'} · {new Date(photo.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB</a></li>{/each}</ul>
	{/if}
	<form onsubmit={(event) => { event.preventDefault(); void upload(); }}>
		<label>Barang<select bind:value={itemId} required disabled={busy || storageError || pending !== null || readonly()}><option value="">Pilih barang</option>{#each items as item (item.id)}<option value={item.id}>{item.description}</option>{/each}</select></label>
		<label>Foto<input type="file" accept="image/jpeg,image/png" required bind:this={fileInput} disabled={busy || storageError || readonly()} onchange={(event) => { file = event.currentTarget.files?.[0] ?? null; }} /></label>
		{#if pending}<p>Pilih foto yang sama untuk mencoba lagi. Jika foto tidak tersedia, periksa hasil dan hentikan permintaan yang belum tersimpan.</p><button type="button" class="secondary" disabled={busy || storageError} onclick={resolve}>Periksa hasil unggah</button>{/if}
		<div class="actions"><button disabled={busy || storageError || !items.length || readonly()}>{pending ? 'Coba lagi' : 'Simpan foto'}</button><button type="button" class="secondary" disabled={loading || busy} onclick={refresh}>Muat ulang foto</button></div>
	</form>
</div>

<style>
	.photos { margin-top: 24px; padding-top: 20px; border-top: 1px solid #e8e4d8; }
	h3 { margin: 0; font-family: 'Safar Playfair', Georgia, serif; font-size: 1.25rem; }
	p, li { color: #606060; line-height: 1.5; overflow-wrap: anywhere; }
	form, label { display: grid; gap: 12px; }
	label { gap: 6px; font-weight: 600; }
	select, input { width: 100%; min-height: 48px; padding: 10px 12px; border: 1px solid #c9c5bb; border-radius: 8px; font: inherit; }
	.actions { display: flex; flex-wrap: wrap; gap: 12px; }
	button { min-height: 48px; padding: 10px 18px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-weight: 650; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	.secondary { background: #fff; border: 1px solid #c9c5bb; }
	button:focus-visible, select:focus-visible, input:focus-visible, a:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
</style>
