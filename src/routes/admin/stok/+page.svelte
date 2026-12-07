<script lang="ts">
	import '#lib/admin-workspace.css';
	import { onMount } from 'svelte';
	type Item = { id: string; name: string; unit: string; balance: string };
	type Movement = { id: string; direction: string; quantity: string; reason: string; balance: string; actor_name: string; created_at: string; kind: string; corrected: boolean; correction_original_id: string | null };
	type Pending = { kind: 'create'; id: string; name: string; unit: string } | { kind: 'movement'; id: string; itemId: string; direction: string; quantity: string; reason: string; expectedVersion?: string } | { kind: 'correction'; id: string; itemId: string; originalId: string; reversalId: string; replacementId: string; quantity: string; reason: string; expectedVersion: string };
	const key = 'safar-stock-pending';
	let name = $state(''), unit = $state(''), direction = $state('in'), quantity = $state(''), reason = $state('');
	let items = $state<Item[]>([]), pages = $state<(string | null)[]>([null]), next = $state<string | null>(null);
	let selected = $state<Item | null>(null), movements = $state<Movement[]>([]), historyPages = $state<(string | null)[]>([null]), historyNext = $state<string | null>(null);
	let pending = $state<Pending | null>(null), busy = $state(false), loading = $state(true), historyLoading = $state(false), storageError = $state(false), message = $state('');
	let correcting = $state<Movement | null>(null), correctionQuantity = $state(''), correctionReason = $state('');
	let preview = $state<{ current_balance: string; resulting_balance: string; original_quantity: string; version: string; allowed: boolean; quantity: string; reason: string } | null>(null);
	let adjustmentPreview = $state<{ itemId: string; direction: string; quantity: string; reason: string; current_balance: string; resulting_balance: string; version: string; allowed: boolean } | null>(null);
	async function graphql(query: string, variables: Record<string, unknown> = {}) {
		const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) });
		const result = await response.json();
		if (!response.ok || result.errors || !result.data) throw new Error('Unavailable');
		return result.data;
	}
	async function loadItems(target: (string | null)[]) {
		loading = true;
		try { const data = (await graphql('query($after: ID) { adminStockItems(after: $after) { items { id name unit balance } nextCursor } }', { after: target[target.length - 1] })).adminStockItems; items = data.items; next = data.nextCursor; pages = target; if (selected) selected = items.find((item) => item.id === selected?.id) ?? selected; }
		catch { message = 'Daftar stok tidak dapat dimuat. Periksa koneksi dan muat ulang.'; }
		finally { loading = false; }
	}
	async function loadHistory(item: Item, target: (string | null)[]) {
		if (selected?.id !== item.id) { correcting = null; preview = null; adjustmentPreview = null; }
		historyLoading = true; selected = item; movements = [];
		try { const result = await graphql('query($itemId: ID!, $after: ID) { adminStockItem(id: $itemId) { id name unit balance } adminStockHistory(itemId: $itemId, after: $after) { movements { id direction quantity reason balance actor_name created_at kind corrected correction_original_id } nextCursor } }', { itemId: item.id, after: target[target.length - 1] }); if (!result.adminStockItem) throw new Error('Unavailable'); selected = result.adminStockItem; movements = result.adminStockHistory.movements; historyNext = result.adminStockHistory.nextCursor; historyPages = target; }
		catch { historyNext = null; message = 'Riwayat tidak dapat dimuat. Periksa koneksi dan coba lagi.'; }
		finally { historyLoading = false; }
	}
	async function submit(nextPending: Pending) {
		if (busy || storageError) return;
		message = '';
		try { if (!pending) { sessionStorage.setItem(key, JSON.stringify(nextPending)); pending = nextPending; } }
		catch { storageError = true; message = 'Penyimpanan browser tidak tersedia. Permintaan belum dikirim.'; return; }
		busy = true;
		try {
			if (pending!.kind === 'create') await graphql('mutation($id: ID!, $name: String!, $unit: String!) { createStockItem(id: $id, name: $name, unit: $unit) { id } }', pending!);
			else if (pending!.kind === 'movement') await graphql('mutation($id: ID!, $itemId: ID!, $direction: String!, $quantity: String!, $reason: String!, $expectedVersion: String) { adjustStock(id: $id, itemId: $itemId, direction: $direction, quantity: $quantity, reason: $reason, expectedVersion: $expectedVersion) { id balance } }', pending!);
			else { const { kind: _kind, ...input } = pending!; await graphql('mutation($input: StockCorrectionInput!) { correctStockMovement(input: $input) { id } }', { input }); }
			sessionStorage.removeItem(key); pending = null; name = ''; unit = ''; quantity = ''; reason = ''; message = 'Permintaan stok tersimpan.';
			correcting = null; preview = null; adjustmentPreview = null;
			await loadItems([null]); if (selected) await loadHistory(selected, [null]);
		} catch { message = 'Hasil belum dapat dipastikan. Coba lagi atau periksa permintaan pergerakan pada tab ini.'; }
		finally { busy = false; }
	}
	async function resolve() {
		if (!pending || pending.kind === 'create' || busy) return;
		busy = true; message = '';
		try { const isCorrection = pending.kind === 'correction'; const result = isCorrection ? (await graphql('mutation($id: ID!, $itemId: ID!) { resolveStockCorrection(id: $id, itemId: $itemId) }', { id: pending.id, itemId: pending.itemId })).resolveStockCorrection : (await graphql('mutation($id: ID!, $itemId: ID!) { resolveStockMovement(id: $id, itemId: $itemId) }', { id: pending.id, itemId: pending.itemId })).resolveStockMovement;
			if (result !== 'saved' && result !== 'cancelled') throw new Error('Unavailable');
			sessionStorage.removeItem(key); pending = null; correcting = null; preview = null; adjustmentPreview = null; message = result === 'saved' ? 'Permintaan sebelumnya sudah tersimpan.' : 'Permintaan yang belum tersimpan dihentikan.'; await loadItems([null]); if (selected) await loadHistory(selected, [null]);
		} catch { message = 'Status belum dapat dipastikan. Periksa koneksi dan coba lagi.'; }
		finally { busy = false; }
	}
	async function prepareAdjustment() {
		if (!selected || busy || pending) return;
		if (!/^\d+(?:[.,]\d+)?$/.test(quantity) || !/[1-9]/.test(quantity) || !reason.trim()) { message = 'Isi jumlah positif dan alasan pergerakan.'; return; }
		busy = true; message = ''; adjustmentPreview = null;
		try { const result = (await graphql('query($itemId: ID!, $direction: String!, $quantity: String!) { adminStockAdjustmentPreview(itemId: $itemId, direction: $direction, quantity: $quantity) { current_balance resulting_balance version allowed } }', { itemId: selected.id, direction, quantity })).adminStockAdjustmentPreview; if (!result) throw new Error(); adjustmentPreview = { ...result, itemId: selected.id, direction, quantity, reason: reason.trim() }; }
		catch { message = 'Pratinjau tidak tersedia. Muat ulang stok dan coba lagi.'; }
		finally { busy = false; }
	}
	async function prepareCorrection() {
		if (!selected || !correcting || busy || pending) return;
		if (!/^\d+(?:[.,]\d+)?$/.test(correctionQuantity) || !/[1-9]/.test(correctionQuantity) || !correctionReason.trim()) { message = 'Isi jumlah pengganti positif dan alasan koreksi.'; return; }
		busy = true; message = ''; preview = null;
		try { const result = (await graphql('query($itemId: ID!, $originalId: ID!, $quantity: String!) { adminStockCorrectionPreview(itemId: $itemId, originalId: $originalId, quantity: $quantity) { current_balance resulting_balance original_quantity version allowed } }', { itemId: selected.id, originalId: correcting.id, quantity: correctionQuantity })).adminStockCorrectionPreview; if (!result) throw new Error(); preview = { ...result, quantity: correctionQuantity, reason: correctionReason.trim() }; }
		catch { message = 'Pratinjau tidak tersedia. Muat ulang riwayat dan coba lagi.'; }
		finally { busy = false; }
	}
	onMount(() => { try { const saved = sessionStorage.getItem(key); if (saved) { const value = JSON.parse(saved); if (!value || !['create', 'movement', 'correction'].includes(value.kind) || typeof value.id !== 'string') throw new Error(); pending = value; } } catch { storageError = true; message = 'Permintaan sebelumnya tidak dapat dibaca. Hubungi administrator.'; } void loadItems([null]); });
</script>

<svelte:head><title>Stok manual — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main data-unsaved={Boolean(pending || name || unit || quantity || reason || (correcting && (correctionReason || correctionQuantity !== correcting.quantity)))}>

	<section class="admin-workspace">
		<h1>Stok manual</h1>
		<p>Catat barang dan pergerakan stok yang dilakukan admin. Pergerakan ini belum terhubung ke transaksi.</p>
		{#if message}<p role="status" class="message">{message}</p>{/if}
		{#if pending}<p>Permintaan sebelumnya belum dipastikan. Gunakan tab ini untuk mencoba lagi{pending.kind !== 'create' ? ' atau memeriksa dan menghentikannya jika belum tersimpan' : ''}.</p><div class="actions"><button disabled={busy || storageError} onclick={() => pending && submit(pending)}>Coba lagi</button>{#if pending.kind !== 'create'}<button class="secondary" disabled={busy || storageError} onclick={resolve}>Periksa hasil</button>{/if}</div>{/if}
		<div class="page-grid"><div class="page-panel"><h2>Tambah barang</h2>
		<form onsubmit={(event) => { event.preventDefault(); if (!name.trim() || !unit.trim()) { message = 'Isi nama barang dan satuan.'; return; } void submit({ kind: 'create', id: crypto.randomUUID(), name: name.trim(), unit: unit.trim() }); }}>
			<label>Nama barang<input bind:value={name} required maxlength="200" disabled={busy || !!pending || storageError} /></label>
			<label>Satuan<input bind:value={unit} required maxlength="40" disabled={busy || !!pending || storageError} placeholder="Contoh: pcs atau gram" /></label>
			<button disabled={busy || !!pending || storageError}>Tambah barang</button>
		</form>
		</div><div class="page-panel"><div class="panel-heading"><h2>Daftar stok</h2><button class="secondary" disabled={loading} onclick={() => loadItems(pages)}>Muat ulang</button></div>
		{#if loading}<p>Memuat stok…</p>{:else if items.length === 0}<p class="empty">Belum ada barang pada halaman ini.</p>{:else}<div class="table-wrap"><table><thead><tr><th>Barang</th><th>Saldo</th><th>Tindakan</th></tr></thead><tbody>{#each items as item (item.id)}<tr><td>{item.name}</td><td>{item.balance} {item.unit}</td><td><button class="secondary" disabled={busy || historyLoading || !!pending} onclick={() => loadHistory(item, [null])}>Pilih barang</button></td></tr>{/each}</tbody></table></div>{/if}
		{#if pages.length > 1 || next}<nav class="actions" aria-label="Halaman stok"><button class="secondary" disabled={loading || pages.length === 1} onclick={() => loadItems(pages.slice(0, -1))}>Sebelumnya</button><span>Halaman {pages.length}</span><button class="secondary" disabled={loading || !next} onclick={() => next && loadItems([...pages, next])}>Berikutnya</button></nav>{/if}
		</div></div>
		{#if selected}<div class="page-panel selected-panel">
		<h2>Pergerakan · {selected.name}</h2><p>Saldo terakhir dimuat: {selected.balance} {selected.unit}. Jumlah tidak dibulatkan.</p>
		<form onsubmit={(event) => { event.preventDefault(); void prepareAdjustment(); }}>
			<label>Pergerakan<select bind:value={direction} disabled={busy || !!pending || storageError}><option value="in">Tambah stok</option><option value="out">Kurangi stok</option></select></label>
			<label>Jumlah ({selected.unit})<input bind:value={quantity} required maxlength="30" inputmode="decimal" disabled={busy || !!pending || storageError} /></label>
			<label>Alasan<input bind:value={reason} required maxlength="500" disabled={busy || !!pending || storageError} /></label>
			<button disabled={busy || !!pending || storageError}>Tinjau pergerakan</button>
		</form>
		{#if adjustmentPreview && adjustmentPreview.itemId === selected.id && adjustmentPreview.direction === direction && adjustmentPreview.quantity === quantity && adjustmentPreview.reason === reason.trim()}
			<p>Saldo saat ditinjau: {adjustmentPreview.current_balance} {selected.unit}; saldo setelah pergerakan: {adjustmentPreview.resulting_balance} {selected.unit}.</p>
			<p>{adjustmentPreview.allowed ? 'Periksa jumlah dan alasan sebelum menyimpan.' : 'Pergerakan tidak tersedia karena saldo akan negatif.'}</p>
			<button disabled={busy || !!pending || !adjustmentPreview.allowed || storageError} onclick={() => adjustmentPreview && submit({ kind: 'movement', id: crypto.randomUUID(), itemId: adjustmentPreview.itemId, direction: adjustmentPreview.direction, quantity: adjustmentPreview.quantity, reason: adjustmentPreview.reason, expectedVersion: adjustmentPreview.version })}>Simpan pergerakan</button>
		{/if}
		<h3>Riwayat pergerakan</h3>{#if historyLoading}<p>Memuat riwayat…</p>{:else if movements.length === 0}<p class="empty">Belum ada pergerakan pada halaman ini.</p>{:else}<ul>{#each movements as movement (movement.id)}<li>{new Date(movement.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB · {movement.direction === 'in' ? 'Tambah' : 'Kurangi'} {movement.quantity} {selected.unit} · saldo {movement.balance} · {movement.actor_name} · {movement.reason} · {movement.kind === 'reversal' ? 'Pembalik koreksi' : movement.kind === 'replacement' ? 'Pengganti koreksi' : 'Manual'}{movement.corrected ? ' · Dikoreksi' : ''}{#if movement.correction_original_id} · Acuan {movement.correction_original_id}{/if} {#if movement.kind !== 'reversal' && !movement.corrected}<button type="button" class="secondary" disabled={busy || !!pending || storageError} onclick={() => { correcting = movement; correctionQuantity = movement.quantity; correctionReason = ''; preview = null; }}>Koreksi</button>{/if}</li>{/each}</ul>{/if}
		{#if correcting}<form onsubmit={(event) => { event.preventDefault(); void prepareCorrection(); }}><h3>Koreksi pergerakan</h3><p>Jumlah awal {correcting.quantity} {selected.unit}; riwayat lama tetap tersimpan.</p><label>Jumlah pengganti<input bind:value={correctionQuantity} required maxlength="30" inputmode="decimal" disabled={busy || !!pending} /></label><label>Alasan koreksi<input bind:value={correctionReason} required maxlength="500" disabled={busy || !!pending} /></label><div class="actions"><button disabled={busy || !!pending}>Tinjau koreksi</button><button type="button" class="secondary" disabled={busy || !!pending} onclick={() => { correcting = null; preview = null; }}>Batalkan</button></div></form>
		{#if preview && preview.quantity === correctionQuantity && preview.reason === correctionReason.trim()}<p>Saldo saat ditinjau: {preview.current_balance} {selected.unit}; saldo setelah koreksi: {preview.resulting_balance} {selected.unit}.</p><p>{preview.allowed ? 'Periksa jumlah dan alasan sebelum menyimpan.' : 'Koreksi tidak tersedia: jumlah sama atau saldo akan negatif.'}</p><button disabled={busy || !!pending || !preview.allowed || storageError} onclick={() => selected && correcting && preview && submit({ kind: 'correction', id: crypto.randomUUID(), itemId: selected.id, originalId: correcting.id, reversalId: crypto.randomUUID(), replacementId: crypto.randomUUID(), quantity: preview.quantity, reason: preview.reason, expectedVersion: preview.version })}>Simpan koreksi</button>{/if}{/if}
		{#if historyPages.length > 1 || historyNext}<nav class="actions" aria-label="Halaman riwayat stok"><button class="secondary" disabled={historyLoading || historyPages.length === 1} onclick={() => selected && loadHistory(selected, historyPages.slice(0, -1))}>Sebelumnya</button><span>Halaman {historyPages.length}</span><button class="secondary" disabled={historyLoading || !historyNext} onclick={() => selected && historyNext && loadHistory(selected, [...historyPages, historyNext])}>Berikutnya</button></nav>{/if}
		</div>{/if}
	</section>
</main>

<style>
	:global(*) { box-sizing: border-box; } :global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	section { max-width: 900px; margin: auto; padding: 36px clamp(20px, 4vw, 48px); } h1, h2, h3 { font-family: 'Safar Playfair', Georgia, serif; } h2 { margin-top: 32px; } p, li { color: #606060; line-height: 1.5; overflow-wrap: anywhere; }
	form, label { display: grid; gap: 12px; } form { max-width: 560px; } label { gap: 6px; font-weight: 600; } input, select { width: 100%; min-height: 48px; padding: 10px 12px; border: 1px solid #c9c5bb; border-radius: 8px; font: inherit; }
	button { min-height: 48px; padding: 10px 18px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-weight: 650; cursor: pointer; } button:disabled { opacity: .55; cursor: not-allowed; } button:focus-visible, input:focus-visible, select:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; } .secondary { background: #fff; border: 1px solid #c9c5bb; }
	.actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-top: 16px; } .table-wrap { overflow-x: auto; border: 1px solid #e8e4d8; border-radius: 12px; background: white; } table { width: 100%; border-collapse: collapse; text-align: left; font-variant-numeric: tabular-nums; } th, td { padding: 14px 16px; border-bottom: 1px solid #eeeae2; } .message { border: 1px solid #c9c5bb; border-radius: 8px; padding: 12px; }


	.selected-panel { margin-top: 24px; }

</style>
