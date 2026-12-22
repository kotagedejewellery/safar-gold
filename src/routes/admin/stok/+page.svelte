<script lang="ts">
	import '#lib/admin-workspace.css';
	import { onMount, tick } from 'svelte';
	import { formatAmount } from '../../tv/price-format';
	import StockTabs from './StockTabs.svelte';
	import StockCatalog from './StockCatalog.svelte';
	import { otherQuantity, plainQuantity, quantityPatternFor } from '../../../lib/stock-quantity';
	type Item = { id: string; name: string; unit: string; balance: string; catalog_key?: string | null };
	type Movement = { id: string; direction: string; quantity: string; reason: string; balance: string; actor_name: string; created_at: string; kind: string; corrected: boolean; correction_original_id: string | null };
	type Pending = { kind: 'create'; id: string; name: string; unit: string } | { kind: 'movement'; id: string; itemId: string; direction: string; quantity: string; reason: string; expectedVersion?: string } | { kind: 'correction'; id: string; itemId: string; originalId: string; reversalId: string; replacementId: string; quantity: string; reason: string; expectedVersion: string };
	const key = 'safar-stock-pending';
	let name = $state(''), unit = $state(''), direction = $state('in'), quantity = $state(''), reason = $state('');
	let items = $state<Item[]>([]), pages = $state<(string | null)[]>([null]), next = $state<string | null>(null);
	let selected = $state<Item | null>(null), movements = $state<Movement[]>([]), historyPages = $state<(string | null)[]>([null]), historyNext = $state<string | null>(null);
	let pending = $state<Pending | null>(null), busy = $state(false), loading = $state(true), historyLoading = $state(false), storageError = $state(false), message = $state('');
	let correcting = $state<Movement | null>(null), correctionQuantity = $state(''), correctionReason = $state('');
	// Where a message shows: next to the action that caused it ('top' only for page-level problems).
	type Place = 'top' | 'create' | 'list' | 'item' | 'correct';
	let messageAt = $state<Place>('top'), messageOk = $state(false);
	function say(text: string, at: Place, ok = false) { message = text; messageAt = at; messageOk = ok; }
	let itemHeading = $state<HTMLElement>();
	let catalog = $state<StockCatalog>();
	// Display only: quantities stay exactly as typed and stored; they are grouped with the decimal comma like prices.
	const qty = (value: string) => formatAmount(value);
	const when = (value: string) => new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
	// A sale leaves the stock when the CS completes a paid service; it is corrected through that session, not here.
	// A processing result enters with its handover (Serah terima) and is not corrected here either.
	const kinds: Record<string, string> = { reversal: 'Pembalik koreksi', replacement: 'Pengganti koreksi', sale: 'Penjualan', processing: 'Hasil pengolahan', stock_in: 'Stok masuk', count: 'Opname', stock_out: 'Keluar' };
	// Fine gold is weighed again, not counted: its count rows read "Timbang ulang".
	const kindLabel = (movement: Movement) => movement.kind === 'count' && selected?.catalog_key === 'pure' ? 'Timbang ulang' : kinds[movement.kind] ?? (movement.direction === 'in' ? 'Tambah' : 'Kurangi');
	const change = (movement: Movement) => `${movement.direction === 'in' ? '+' : '−'}${qty(movement.quantity)} ${selected?.unit ?? ''}`;
	// What a correction must be, by item: whole keping for logam mulia, gram up to 4 decimals for fine gold.
	const correctionRule = (item: Item) => item.catalog_key?.startsWith('lm:') ? 'dalam keping utuh, maks. 999.999' : item.catalog_key === 'pure' ? 'maks. 999.999 gram dengan 4 desimal' : 'maks. 7 digit dengan 6 desimal';
	// The history drawer: filters fit the item (logam mulia, fine gold, or another item).
	let drawer: HTMLDialogElement;
	let historyKind = $state(''), adjustOpen = $state(false), adding = $state(false), addHeading = $state<HTMLElement>();
	function filtersFor(item: Item) {
		const kinds = item.catalog_key === 'pure' ? [['processing', 'Hasil pengolahan'], ['stock_out', 'Keluar'], ['count', 'Timbang ulang']]
			: item.catalog_key ? [['stock_in', 'Stok masuk'], ['count', 'Opname'], ['sale', 'Penjualan']]
			: [['manual', 'Tambah/kurangi'], ['sale', 'Penjualan']];
		return [{ value: '', label: 'Semua' }, ...kinds.map(([value, label]) => ({ value, label })), { value: 'correction', label: 'Koreksi' }];
	}
	function closed() { selected = null; movements = []; correcting = null; preview = null; adjustmentPreview = null; quantity = ''; reason = ''; historyKind = ''; if (messageAt === 'item' || messageAt === 'correct') message = ''; }
	async function openAdding() { adding = true; await tick(); addHeading?.focus(); }
	function corrects(originalId: string) {
		const original = movements.find((movement) => movement.id === originalId);
		return original ? `Mengoreksi pergerakan ${when(original.created_at)}` : 'Mengoreksi pergerakan sebelumnya';
	}
	// A pending request is shown in the panel it belongs to when that panel is open, otherwise at the top.
	const pendingAt = $derived<Place>(!pending ? 'top' : pending.kind === 'create' ? 'create' : selected?.id === pending.itemId ? 'item' : 'top');
	async function choose(item: Item) {
		if (selected?.id !== item.id) { historyKind = ''; adjustOpen = false; }
		if (!drawer.open) drawer.showModal();
		await loadHistory(item, [null]);
		await tick();
		itemHeading?.focus();
	}
	let preview = $state<{ current_balance: string; resulting_balance: string; original_quantity: string; version: string; allowed: boolean; quantity: string; reason: string } | null>(null);
	let adjustmentPreview = $state<{ itemId: string; direction: string; quantity: string; reason: string; current_balance: string; resulting_balance: string; version: string; allowed: boolean } | null>(null);
	// A review stays valid only while the inputs it was made for are unchanged.
	const adjustmentReady = $derived(Boolean(selected && adjustmentPreview && adjustmentPreview.itemId === selected.id && adjustmentPreview.direction === direction && adjustmentPreview.quantity === quantity && adjustmentPreview.reason === reason.trim()));
	const correctionReady = $derived(Boolean(preview && preview.quantity === correctionQuantity && preview.reason === correctionReason.trim()));
	async function graphql(query: string, variables: Record<string, unknown> = {}) {
		const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) });
		const result = await response.json();
		// The error's code (ITEM_NAME_EXISTS, ...) is kept so a refusal can be explained.
		if (!response.ok || result.errors || !result.data) throw new Error(result?.errors?.[0]?.extensions?.code ?? 'Unavailable');
		return result.data;
	}
	async function loadItems(target: (string | null)[]) {
		loading = true;
		try { const data = (await graphql('query($after: ID) { adminStockItems(after: $after) { items { id name unit balance } nextCursor } }', { after: target[target.length - 1] })).adminStockItems; items = data.items; next = data.nextCursor; pages = target; if (selected) selected = items.find((item) => item.id === selected?.id) ?? selected; }
		catch { say('Daftar stok tidak dapat dimuat. Periksa koneksi dan muat ulang.', 'list'); }
		finally { loading = false; }
	}
	async function loadHistory(item: Item, target: (string | null)[]) {
		if (selected?.id !== item.id) { correcting = null; preview = null; adjustmentPreview = null; }
		historyLoading = true; selected = item; movements = [];
		try { const result = await graphql('query($itemId: ID!, $after: ID, $kind: String) { adminStockItem(id: $itemId) { id name unit balance catalog_key } adminStockHistory(itemId: $itemId, after: $after, kind: $kind) { movements { id direction quantity reason balance actor_name created_at kind corrected correction_original_id } nextCursor } }', { itemId: item.id, after: target[target.length - 1], kind: historyKind || null }); if (!result.adminStockItem) throw new Error('Unavailable');
			// The drawer keeps the name the table shows ("LM 100 gr"); balance and kind come fresh from the server.
			selected = { ...result.adminStockItem, name: item.catalog_key ? item.name : result.adminStockItem.name }; movements = result.adminStockHistory.movements; historyNext = result.adminStockHistory.nextCursor; historyPages = target; }
		catch { historyNext = null; say('Riwayat tidak dapat dimuat. Periksa koneksi dan coba lagi.', 'item'); }
		finally { historyLoading = false; }
	}
	async function submit(nextPending: Pending) {
		if (busy || storageError) return;
		message = '';
		try { if (!pending) { sessionStorage.setItem(key, JSON.stringify(nextPending)); pending = nextPending; } }
		catch { storageError = true; say('Penyimpanan browser tidak tersedia. Permintaan belum dikirim.', nextPending.kind === 'create' ? 'create' : 'item'); return; }
		busy = true;
		const at: Place = pending!.kind === 'create' ? 'create' : 'item';
		try {
			let done = 'Koreksi tersimpan.';
			if (pending!.kind === 'create') { await graphql('mutation($id: ID!, $name: String!, $unit: String!) { createStockItem(id: $id, name: $name, unit: $unit) { id } }', pending!); done = 'Barang ditambahkan.'; }
			else if (pending!.kind === 'movement') { const saved = (await graphql('mutation($id: ID!, $itemId: ID!, $direction: String!, $quantity: String!, $reason: String!, $expectedVersion: String) { adjustStock(id: $id, itemId: $itemId, direction: $direction, quantity: $quantity, reason: $reason, expectedVersion: $expectedVersion) { id balance } }', pending!)).adjustStock; done = selected ? `Pergerakan tersimpan. Saldo kini ${qty(saved.balance)} ${selected.unit}.` : 'Pergerakan tersimpan.'; }
			else { const { kind: _kind, ...input } = pending!; await graphql('mutation($input: StockCorrectionInput!) { correctStockMovement(input: $input) { id } }', { input }); }
			sessionStorage.removeItem(key); pending = null; name = ''; unit = ''; quantity = ''; reason = '';
			correcting = null; preview = null; adjustmentPreview = null;
			await loadItems([null]); void catalog?.reload(); if (selected) await loadHistory(selected, [null]);
			if (at === 'create') { adding = false; say(done, 'list', true); } else say(done, at, true);
		} catch (cause) {
			// The name is taken: the request is refused for good, so the admin can pick another name.
			if (at === 'create' && cause instanceof Error && cause.message === 'ITEM_NAME_EXISTS') { sessionStorage.removeItem(key); pending = null; say('Nama barang ini sudah dipakai. Gunakan nama lain atau pakai barang yang ada.', 'create'); }
			else say('Hasil belum dapat dipastikan. Coba lagi atau periksa permintaan pergerakan pada tab ini.', at);
		}
		finally { busy = false; }
	}
	async function resolve() {
		if (!pending || pending.kind === 'create' || busy) return;
		const at = pendingAt;
		busy = true; message = '';
		try { const isCorrection = pending.kind === 'correction'; const result = isCorrection ? (await graphql('mutation($id: ID!, $itemId: ID!) { resolveStockCorrection(id: $id, itemId: $itemId) }', { id: pending.id, itemId: pending.itemId })).resolveStockCorrection : (await graphql('mutation($id: ID!, $itemId: ID!) { resolveStockMovement(id: $id, itemId: $itemId) }', { id: pending.id, itemId: pending.itemId })).resolveStockMovement;
			if (result !== 'saved' && result !== 'cancelled') throw new Error('Unavailable');
			sessionStorage.removeItem(key); pending = null; correcting = null; preview = null; adjustmentPreview = null; await loadItems([null]); void catalog?.reload(); if (selected) await loadHistory(selected, [null]); say(result === 'saved' ? 'Permintaan sebelumnya sudah tersimpan.' : 'Permintaan yang belum tersimpan dihentikan.', at, result === 'saved');
		} catch { say('Status belum dapat dipastikan. Periksa koneksi dan coba lagi.', at); }
		finally { busy = false; }
	}
	async function prepareAdjustment() {
		if (!selected || busy || pending) return;
		if (!otherQuantity.test(quantity) || !/[1-9]/.test(quantity) || !reason.trim()) { say('Isi jumlah lebih dari 0 (maks. 7 digit dengan 6 desimal) dan alasan pergerakan.', 'item'); return; }
		busy = true; message = ''; adjustmentPreview = null;
		try { const result = (await graphql('query($itemId: ID!, $direction: String!, $quantity: String!) { adminStockAdjustmentPreview(itemId: $itemId, direction: $direction, quantity: $quantity) { current_balance resulting_balance version allowed } }', { itemId: selected.id, direction, quantity })).adminStockAdjustmentPreview; if (!result) throw new Error(); adjustmentPreview = { ...result, itemId: selected.id, direction, quantity, reason: reason.trim() }; }
		catch { say('Pratinjau tidak tersedia. Muat ulang stok dan coba lagi.', 'item'); }
		finally { busy = false; }
	}
	async function prepareCorrection() {
		if (!selected || !correcting || busy || pending) return;
		if (!quantityPatternFor(selected.catalog_key).test(correctionQuantity) || !/[1-9]/.test(correctionQuantity) || !correctionReason.trim()) { say(`Isi jumlah pengganti lebih dari 0 (${correctionRule(selected)}) dan alasan koreksi.`, 'correct'); return; }
		busy = true; message = ''; preview = null;
		try { const result = (await graphql('query($itemId: ID!, $originalId: ID!, $quantity: String!) { adminStockCorrectionPreview(itemId: $itemId, originalId: $originalId, quantity: $quantity) { current_balance resulting_balance original_quantity version allowed } }', { itemId: selected.id, originalId: correcting.id, quantity: correctionQuantity })).adminStockCorrectionPreview; if (!result) throw new Error(); preview = { ...result, quantity: correctionQuantity, reason: correctionReason.trim() }; }
		catch { say('Pratinjau tidak tersedia. Muat ulang riwayat dan coba lagi.', 'correct'); }
		finally { busy = false; }
	}
	onMount(() => { try { const saved = sessionStorage.getItem(key); if (saved) { const value = JSON.parse(saved); if (!value || !['create', 'movement', 'correction'].includes(value.kind) || typeof value.id !== 'string') throw new Error(); pending = value; } } catch { storageError = true; say('Permintaan sebelumnya tidak dapat dibaca. Hubungi administrator.', 'top'); } void loadItems([null]); });
</script>

<svelte:head><title>Stok barang — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main data-unsaved={Boolean(pending || name || unit || quantity || reason || (correcting && (correctionReason || correctionQuantity !== correcting.quantity)))}>

	<section class="admin-workspace">
		<StockTabs />
		<h1>Stok barang</h1>
		<p>Logam mulia mengikuti ukuran di Harga acuan: catat stok masuk dan hitung fisik (opname) untuk semua ukuran sekaligus; penjualan mengurangi stok saat pelayanan selesai. Emas murni bertambah dari hasil pengolahan dan dicatat keluar atau ditimbang ulang di panelnya. Barang di luar Harga acuan dicatat di Barang lain.</p>
		{@render note('top')}
		{#if pendingAt === 'top'}{@render pendingBox()}{/if}
		<StockCatalog bind:this={catalog} onChoose={choose} onSaved={() => { if (selected) void loadHistory(selected, [null]); }} locked={busy || historyLoading || !!pending} chosenId={selected?.id ?? null} />
		<div class="page-panel stock-list other-items"><div class="panel-heading"><div><h2>Barang lain</h2><p>Barang di luar Harga acuan, misalnya kotak atau sertifikat.</p></div><div class="heading-actions">{#if !adding}<button disabled={busy || !!pending || storageError} onclick={openAdding}>Tambah barang</button>{/if}<button class="secondary" disabled={loading} onclick={() => loadItems(pages)}>Muat ulang</button></div></div>
		{#if adding || pendingAt === 'create' || messageAt === 'create'}<div class="add-item">
			<h3 tabindex="-1" bind:this={addHeading}>Tambah barang lain</h3>
			{@render note('create')}
			{#if pendingAt === 'create'}{@render pendingBox()}{/if}
			<form onsubmit={(event) => { event.preventDefault(); if (!name.trim() || !unit.trim()) { say('Isi nama barang dan satuan.', 'create'); return; } void submit({ kind: 'create', id: crypto.randomUUID(), name: name.trim(), unit: unit.trim() }); }}>
				<div class="add-fields"><label>Nama barang<input bind:value={name} required maxlength="200" disabled={busy || !!pending || storageError} /></label>
				<label>Satuan<input bind:value={unit} required maxlength="40" disabled={busy || !!pending || storageError} placeholder="Contoh: pcs atau gram" /></label></div>
				<div class="actions"><button disabled={busy || !!pending || storageError}>Simpan barang</button><button type="button" class="secondary" disabled={busy} onclick={() => { adding = false; name = ''; unit = ''; if (messageAt === 'create') message = ''; }}>Batal</button></div>
			</form>
		</div>{/if}
		{@render note('list')}
		{#if loading}<p>Memuat stok…</p>{:else if items.length === 0}<p class="empty">{pages.length === 1 ? 'Belum ada barang lain. Gunakan Tambah barang untuk mencatatnya.' : 'Belum ada barang pada halaman ini.'}</p>{:else}<div class="table-wrap"><table class="stock-table"><thead><tr><th scope="col">Barang</th><th scope="col" class="num">Saldo</th><th scope="col"><span class="sr-only">Tindakan</span></th></tr></thead><tbody>{#each items as item (item.id)}<tr class:chosen={selected?.id === item.id}><td class="item-name">{item.name}</td><td class="num">{qty(item.balance)} {item.unit}</td><td class="act"><button class="secondary" disabled={busy || historyLoading || !!pending} aria-label={`Riwayat ${item.name}`} onclick={() => choose({ ...item, catalog_key: null })}>Riwayat</button></td></tr>{/each}</tbody></table></div>{/if}
		{#if pages.length > 1 || next}<nav class="actions" aria-label="Halaman stok"><button class="secondary" disabled={loading || pages.length === 1} onclick={() => loadItems(pages.slice(0, -1))}>Sebelumnya</button><span>Halaman {pages.length}</span><button class="secondary" disabled={loading || !next} onclick={() => next && loadItems([...pages, next])}>Berikutnya</button></nav>{/if}
		</div>
	</section>
</main>

<dialog class="drawer" bind:this={drawer} aria-labelledby="drawer-title" onclose={closed}>
		{#if selected}<div class="drawer-body admin-workspace">
		<div class="item-head"><div><span class="eyebrow">Riwayat stok</span><h2 id="drawer-title" bind:this={itemHeading} tabindex="-1">{selected.name}</h2></div><div class="head-side"><p class="balance"><span>Saldo</span><strong>{qty(selected.balance)} {selected.unit}</strong></p><button type="button" class="secondary close" aria-label="Tutup riwayat" onclick={() => drawer.close()}>✕</button></div></div>
		<p class="quiet">{selected.catalog_key ? (selected.catalog_key === 'pure' ? 'Perubahan dicatat dari panel Emas murni (Catat keluar, Timbang ulang) atau dari hasil pengolahan. Kesalahan dibetulkan dengan Koreksi pada barisnya.' : 'Perubahan dicatat lewat Stok masuk dan Hitung fisik (opname) di tabel logam mulia, atau dari penjualan. Kesalahan dibetulkan dengan Koreksi pada barisnya.') : 'Jumlah tidak dibulatkan.'}</p>
		{@render note('item')}
		{#if pendingAt === 'item'}{@render pendingBox()}{/if}
		{#if !selected.catalog_key}<details class="adjust" open={adjustOpen} ontoggle={(event) => adjustOpen = (event.currentTarget as HTMLDetailsElement).open}><summary>Tambah atau kurangi stok</summary>
		<form onsubmit={(event) => { event.preventDefault(); void prepareAdjustment(); }}>
			<label>Pergerakan<select bind:value={direction} disabled={busy || !!pending || storageError}><option value="in">Tambah stok</option><option value="out">Kurangi stok</option></select></label>
			<label>Jumlah ({selected.unit})<input bind:value={quantity} required maxlength="30" inputmode="decimal" disabled={busy || !!pending || storageError} /></label>
			<label>Alasan<input bind:value={reason} required maxlength="500" disabled={busy || !!pending || storageError} /></label>
			<div class="actions"><button class:secondary={adjustmentReady} disabled={busy || !!pending || storageError}>Tinjau pergerakan</button></div>
		</form>
		{#if adjustmentReady && adjustmentPreview}
			{@render review(adjustmentPreview.current_balance, adjustmentPreview.resulting_balance, `${adjustmentPreview.direction === 'in' ? '+' : '−'}${qty(adjustmentPreview.quantity)} ${selected.unit}`, adjustmentPreview.allowed, 'Pergerakan tidak tersedia karena saldo akan negatif.')}
			<div class="actions review-actions"><button disabled={busy || !!pending || !adjustmentPreview.allowed || storageError} onclick={() => adjustmentPreview && submit({ kind: 'movement', id: crypto.randomUUID(), itemId: adjustmentPreview.itemId, direction: adjustmentPreview.direction, quantity: adjustmentPreview.quantity, reason: adjustmentPreview.reason, expectedVersion: adjustmentPreview.version })}>Simpan pergerakan</button></div>
		{/if}
		</details>{/if}
		<div class="history-head"><h3>Riwayat pergerakan</h3>
			<div class="filters" role="group" aria-label="Saring jenis pergerakan">{#each filtersFor(selected) as filter (filter.value)}<button type="button" class="secondary chip" aria-pressed={historyKind === filter.value} disabled={historyLoading} onclick={() => { historyKind = filter.value; if (selected) void loadHistory(selected, [null]); }}>{filter.label}</button>{/each}</div>
		</div>
		{#if historyLoading}<p>Memuat riwayat…</p>{:else if movements.length === 0}<p class="empty">{historyKind ? 'Tidak ada pergerakan jenis ini.' : 'Belum ada pergerakan pada halaman ini.'}</p>{:else}
		<div class="table-wrap"><table class="history">
			<thead><tr><th scope="col">Waktu</th><th scope="col">Jenis</th><th scope="col" class="num">Perubahan</th><th scope="col" class="num">Saldo</th><th scope="col">Keterangan</th><th scope="col"><span class="sr-only">Tindakan</span></th></tr></thead>
			<tbody>{#each movements as movement (movement.id)}
				<tr class:open={correcting?.id === movement.id}>
					<td class="when" data-label="Waktu">{when(movement.created_at)}</td>
					<td class="kind" data-label="Jenis"><span class="tag">{kindLabel(movement)}</span>{#if movement.corrected}<span class="tag corrected">Dikoreksi</span>{/if}</td>
					<td class="num" data-label="Perubahan"><span class="dir {movement.direction}">{movement.direction === 'in' ? '+' : '−'}{qty(movement.quantity)} {selected.unit}</span></td>
					<td class="num" data-label="Saldo">{qty(movement.balance)} {selected.unit}</td>
					<td class="note" data-label="Keterangan"><span>{movement.reason}</span><span class="by">oleh {movement.actor_name}{#if movement.correction_original_id}{' '}· {corrects(movement.correction_original_id)}{/if}</span></td>
					<td class="act">{#if movement.kind !== 'reversal' && movement.kind !== 'sale' && movement.kind !== 'processing' && !movement.corrected && correcting?.id !== movement.id}<button type="button" class="secondary small" disabled={busy || !!pending || storageError} aria-label={`Koreksi ${kindLabel(movement)} ${change(movement)}, ${when(movement.created_at)}`} onclick={() => { correcting = movement; correctionQuantity = movement.quantity; correctionReason = ''; preview = null; if (messageAt === 'correct') message = ''; }}>Koreksi</button>{/if}</td>
				</tr>
				{#if correcting?.id === movement.id}<tr class="correct-row"><td colspan="6">
					<form class="correct" onsubmit={(event) => { event.preventDefault(); void prepareCorrection(); }}><h4>Koreksi pergerakan ini</h4><p class="quiet">Jumlah awal {qty(correcting.quantity)} {selected.unit}; riwayat lama tetap tersimpan.</p>{#if correcting.kind === 'count'}<p class="quiet">Baris {kindLabel(correcting).toLowerCase()} mencatat selisih terhadap saldo sebelumnya. Bila hasil {selected.catalog_key === 'pure' ? 'timbangan' : 'hitungan'} fisiknya yang salah, lakukan {kindLabel(correcting).toLowerCase()} lagi dengan hasil yang benar.</p>{/if}{@render note('correct')}<label>Jumlah pengganti<input bind:value={correctionQuantity} required maxlength="30" inputmode="decimal" disabled={busy || !!pending} /></label><label>Alasan koreksi<input bind:value={correctionReason} required maxlength="500" disabled={busy || !!pending} /></label><div class="actions"><button class:secondary={correctionReady} disabled={busy || !!pending}>Tinjau koreksi</button><button type="button" class="secondary" disabled={busy || !!pending} onclick={() => { correcting = null; preview = null; }}>Batalkan</button></div></form>
					{#if correctionReady && preview}
						{@render review(preview.current_balance, preview.resulting_balance, null, preview.allowed, plainQuantity(preview.quantity) === preview.original_quantity ? 'Jumlah pengganti sama dengan jumlah awal; tidak ada yang dikoreksi.' : 'Koreksi tidak tersedia karena saldo akan negatif. Periksa jumlah pengganti.')}
						<div class="actions review-actions"><button disabled={busy || !!pending || !preview.allowed || storageError} onclick={() => selected && correcting && preview && submit({ kind: 'correction', id: crypto.randomUUID(), itemId: selected.id, originalId: correcting.id, reversalId: crypto.randomUUID(), replacementId: crypto.randomUUID(), quantity: preview.quantity, reason: preview.reason, expectedVersion: preview.version })}>Simpan koreksi</button></div>
					{/if}
				</td></tr>{/if}
			{/each}</tbody>
		</table></div>{/if}
		{#if historyPages.length > 1 || historyNext}<nav class="actions" aria-label="Halaman riwayat stok"><button class="secondary" disabled={historyLoading || historyPages.length === 1} onclick={() => selected && loadHistory(selected, historyPages.slice(0, -1))}>Sebelumnya</button><span>Halaman {historyPages.length}</span><button class="secondary" disabled={historyLoading || !historyNext} onclick={() => selected && historyNext && loadHistory(selected, [...historyPages, historyNext])}>Berikutnya</button></nav>{/if}
		</div>{/if}
</dialog>

{#snippet note(place: Place)}
	{#if message && messageAt === place}<p role="status" class="message" class:ok={messageOk}>{message}</p>{/if}
{/snippet}

{#snippet pendingBox()}
	{#if pending}<div class="pending" role="status"><p>Permintaan sebelumnya belum dipastikan. Gunakan tab ini untuk mencoba lagi{pending.kind !== 'create' ? ' atau memeriksa dan menghentikannya jika belum tersimpan' : ''}.</p><div class="actions"><button disabled={busy || storageError} onclick={() => pending && submit(pending)}>Coba lagi</button>{#if pending.kind !== 'create'}<button class="secondary" disabled={busy || storageError} onclick={resolve}>Periksa hasil</button>{/if}</div></div>{/if}
{/snippet}

{#snippet review(before: string, after: string, change: string | null, allowed: boolean, refused: string)}
	<div class="review" class:refused={!allowed} role="status">
		<p class="review-figures"><span>{qty(before)} {selected?.unit}</span><span aria-hidden="true">→</span><span class="sr-only">menjadi</span><strong>{qty(after)} {selected?.unit}</strong>{#if change}<span class="change">({change})</span>{/if}</p>
		<p>{allowed ? 'Saldo saat ditinjau dan saldo setelah disimpan. Periksa jumlah dan alasan sebelum menyimpan.' : refused}</p>
	</div>
{/snippet}

<style>
	:global(*) { box-sizing: border-box; } :global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	section { max-width: 900px; margin: auto; padding: 36px clamp(20px, 4vw, 48px); } h1, h2, h3, h4 { font-family: 'Safar Playfair', Georgia, serif; } h2 { margin-top: 32px; } p { color: #606060; line-height: 1.5; overflow-wrap: anywhere; }
	form, label { display: grid; gap: 12px; } form { max-width: 560px; } label { gap: 6px; font-weight: 600; } input, select { width: 100%; min-height: 48px; padding: 10px 12px; border: 1px solid #c9c5bb; border-radius: 8px; font: inherit; }
	button { min-height: 48px; padding: 10px 18px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-weight: 650; cursor: pointer; } button:disabled { opacity: .55; cursor: not-allowed; } button:focus-visible, input:focus-visible, select:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; } .secondary { background: #fff; border: 1px solid #c9c5bb; }
	.actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-top: 16px; } form .actions { margin-top: 4px; }
	.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
	.message { padding: 12px; border: 1px solid #dca8a8; border-radius: 8px; background: #fff7f7; color: #8e1e1e; }
	.message.ok { border-color: #b9d9c2; background: #eef7f0; color: #22543a; font-weight: 650; }
	.pending { margin: 12px 0; padding: 14px 16px; border: 1px solid #e2c873; border-radius: 10px; background: #f6ecd0; } .pending p { margin: 0; color: #4d3808; } .pending .actions { margin-top: 10px; }
	.quiet { margin: 4px 0 12px; font-size: .875rem; }

	/* Daftar stok: amounts right-aligned; the chosen row is marked; cards when the list is narrow. */
	.stock-list { container: stock-list / inline-size; }
	.admin-workspace.admin-workspace .stock-table :is(th, td).num { text-align: right; white-space: nowrap; }
	.admin-workspace.admin-workspace .stock-table td.act { width: 1%; text-align: right; }
	.stock-table tr.chosen td { background: #fdf6e3; }
	.stock-table .act button { min-height: 40px; padding: 8px 16px; }
	@container stock-list (max-width: 560px) {
		.stock-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
		.stock-table, .stock-table tbody { display: block; }
		.stock-table tr { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 4px 12px; padding: 12px 14px; border-bottom: 1px solid #eeeae2; }
		.admin-workspace.admin-workspace .stock-table td { padding: 0; border: 0; }
		.stock-table td.item-name { grid-column: 1; font-weight: 650; color: #1a1a1a; }
		.admin-workspace.admin-workspace .stock-table td.num { grid-column: 1; grid-row: 2; text-align: left; }
		.stock-table td.act { grid-column: 2; grid-row: 1 / span 2; }
		.stock-table tr.chosen { background: #fdf6e3; } .stock-table tr.chosen td { background: transparent; }
	}

	/* Barang lain: the add form opens inside the panel, under its heading. */
	.other-items { margin-top: 24px; }
	.heading-actions { display: flex; flex-wrap: wrap; gap: 10px; }
	.add-item { margin: 0 0 18px; padding: 16px; border: 1px solid #e9e1d2; border-radius: 10px; background: #fff; }
	.add-item h3 { margin: 0 0 10px; color: #182332; font-size: 1.05rem; } .add-item h3:focus { outline: none; } .add-item h3:focus-visible { outline: 3px solid #9b7110; outline-offset: 4px; }
	.add-item form { max-width: none; }
	.add-fields { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); gap: 12px; }
	@container stock-list (max-width: 560px) { .add-fields { grid-template-columns: 1fr; } }

	/* Riwayat: a side drawer over the page (a sheet from the bottom on phones), so the tables stay where they were. */
	.drawer { position: fixed; inset: 0 0 0 auto; width: min(760px, 100vw); max-width: none; height: 100dvh; max-height: none; margin: 0; padding: 0; border: 0; border-left: 1px solid #e0d5c1; background: #fbf8f1; color: #1a1a1a; box-shadow: -12px 0 32px rgb(15 23 35 / .18); }
	.drawer::backdrop { background: rgb(15 23 35 / .45); }
	.drawer-body { padding: 24px clamp(18px, 3vw, 32px) 40px; }
	.head-side { display: flex; align-items: flex-start; gap: 16px; }
	.close { min-width: 48px; padding: 8px 12px; font-size: 1.1rem; line-height: 1; }
	@media (max-width: 640px) { .drawer { inset: auto 0 0 0; width: 100vw; height: 92dvh; border-left: 0; border-top: 1px solid #e0d5c1; border-radius: 16px 16px 0 0; } }
	.adjust { margin: 4px 0 18px; padding: 12px 16px; border: 1px solid #e9e1d2; border-radius: 10px; background: #fff; }
	.adjust summary { min-height: 32px; color: #182332; font-weight: 700; cursor: pointer; }
	.adjust form { margin-top: 12px; }
	.history-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; margin-top: 8px; }
	.history-head h3 { margin: 0; }
	.filters { display: flex; flex-wrap: wrap; gap: 6px; }
	.chip { min-height: 36px; padding: 4px 12px; border: 1px solid #c9c5bb; border-radius: 99px; background: #fff; font-size: .85rem; font-weight: 600; }
	.drawer .chip.secondary[aria-pressed='true'] { border-color: #182332; background: #182332; color: #fff9ef; }
	.history { width: 100%; margin-top: 12px; border-collapse: collapse; font-size: .9rem; }
	.history th { padding: 8px 10px; border-bottom: 1px solid #e0d5c1; color: #526070; font-size: .8rem; font-weight: 650; text-align: left; white-space: nowrap; }
	.history td { padding: 10px; border-bottom: 1px solid #eee7d9; vertical-align: top; }
	.history .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
	.history .when { color: #526070; white-space: nowrap; font-variant-numeric: tabular-nums; }
	.history .kind { white-space: nowrap; } .history .kind .tag + .tag { margin-left: 4px; }
	.history .note span { display: block; color: #1a1a1a; overflow-wrap: anywhere; } .history .note .by { color: #526070; font-size: .8rem; }
	.history .act { width: 1%; text-align: right; }
	.history tr.open td { background: #fdf6e3; }
	.correct-row td { padding: 0 0 12px; border-bottom: 1px solid #eee7d9; }
	@container admin-content (max-width: 600px) {
		.history thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
		.history, .history tbody, .history tr, .history td { display: block; }
		.history tr:not(.correct-row) { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 12px; padding: 12px 0; border-bottom: 1px solid #eee7d9; }
		.history td { padding: 0; border: 0; }
		.history .when { grid-column: 1; } .history .kind { grid-column: 1; }
		.history td.num { grid-column: 1 / -1; display: flex; justify-content: space-between; } .history td.num::before { content: attr(data-label); color: #526070; font-size: .8rem; }
		.history .note { grid-column: 1 / -1; } .history .act { grid-column: 2; grid-row: 1 / span 2; width: auto; }
	}
	.item-head { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: 8px 24px; }
	.eyebrow { color: #71520b; font-size: .8rem; font-weight: 700; }
	.admin-workspace.admin-workspace .item-head h2 { margin: 2px 0 0; scroll-margin-top: 120px; }
	.item-head h2:focus { outline: none; } .item-head h2:focus-visible { outline: 3px solid #9b7110; outline-offset: 4px; }
	.balance { display: grid; justify-items: end; margin: 0; } .balance span { font-size: .8rem; font-weight: 650; }
	.balance strong { color: #182332; font-size: 1.6rem; font-variant-numeric: tabular-nums; white-space: nowrap; }
	@container admin-content (max-width: 560px) { .balance { justify-items: start; } }

	.review { max-width: 560px; margin-top: 16px; padding: 14px 16px; border: 1px solid #e2c873; border-radius: 10px; background: #fdf6e3; }
	.review p { margin: 0; } .review p + p { margin-top: 4px; font-size: .875rem; }
	.review-figures { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; color: #182332; font-size: 1.05rem; font-variant-numeric: tabular-nums; }
	.review-figures strong { font-size: 1.35rem; } .review-figures .change { color: #526070; font-size: .9rem; }
	.review.refused { border-color: #dca8a8; background: #fff7f7; } .review.refused p { color: #8e1e1e; }
	.review-actions { margin-top: 12px; }

	/* Riwayat pergerakan: one row per movement, the correction form opening under its row. */
	.dir { padding: 2px 10px; border-radius: 99px; font-size: .8rem; font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }
	.dir.in { background: #dcefe0; color: #22543a; } .dir.out { background: #f3e3d3; color: #6a3b12; }
	.tag { padding: 2px 8px; border-radius: 99px; background: #efe9da; color: #3f4b5a; font-size: .75rem; font-weight: 700; } .tag.corrected { background: #f8dada; color: #8e1e1e; }
	.small { min-height: 40px; padding: 6px 14px; }
	.correct { margin-top: 12px; padding: 16px; border: 1px solid #e9e1d2; border-radius: 10px; background: #fff; }
	.correct h4 { margin: 0; color: #182332; font-size: 1.05rem; } .correct .quiet { margin: 0; }
</style>
