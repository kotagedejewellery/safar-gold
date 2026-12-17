<script lang="ts">
	import '#lib/admin-workspace.css';
	import { onMount, tick } from 'svelte';
	import { formatAmount } from '../../tv/price-format';
	import StockTabs from './StockTabs.svelte';
	import StockCatalog from './StockCatalog.svelte';
	type Item = { id: string; name: string; unit: string; balance: string };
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
	const kinds: Record<string, string> = { reversal: 'Pembalik koreksi', replacement: 'Pengganti koreksi', sale: 'Penjualan', processing: 'Hasil pengolahan', stock_in: 'Stok masuk', count: 'Opname' };
	function corrects(originalId: string) {
		const original = movements.find((movement) => movement.id === originalId);
		return original ? `Mengoreksi pergerakan ${when(original.created_at)}` : 'Mengoreksi pergerakan sebelumnya';
	}
	// A pending request is shown in the panel it belongs to when that panel is open, otherwise at the top.
	const pendingAt = $derived<Place>(!pending ? 'top' : pending.kind === 'create' ? 'create' : selected?.id === pending.itemId ? 'item' : 'top');
	async function choose(item: Item) {
		await loadHistory(item, [null]);
		await tick();
		itemHeading?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
		itemHeading?.focus({ preventScroll: true });
	}
	let preview = $state<{ current_balance: string; resulting_balance: string; original_quantity: string; version: string; allowed: boolean; quantity: string; reason: string } | null>(null);
	let adjustmentPreview = $state<{ itemId: string; direction: string; quantity: string; reason: string; current_balance: string; resulting_balance: string; version: string; allowed: boolean } | null>(null);
	// A review stays valid only while the inputs it was made for are unchanged.
	const adjustmentReady = $derived(Boolean(selected && adjustmentPreview && adjustmentPreview.itemId === selected.id && adjustmentPreview.direction === direction && adjustmentPreview.quantity === quantity && adjustmentPreview.reason === reason.trim()));
	const correctionReady = $derived(Boolean(preview && preview.quantity === correctionQuantity && preview.reason === correctionReason.trim()));
	async function graphql(query: string, variables: Record<string, unknown> = {}) {
		const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) });
		const result = await response.json();
		if (!response.ok || result.errors || !result.data) throw new Error('Unavailable');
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
		try { const result = await graphql('query($itemId: ID!, $after: ID) { adminStockItem(id: $itemId) { id name unit balance } adminStockHistory(itemId: $itemId, after: $after) { movements { id direction quantity reason balance actor_name created_at kind corrected correction_original_id } nextCursor } }', { itemId: item.id, after: target[target.length - 1] }); if (!result.adminStockItem) throw new Error('Unavailable'); selected = result.adminStockItem; movements = result.adminStockHistory.movements; historyNext = result.adminStockHistory.nextCursor; historyPages = target; }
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
			say(done, at, true);
		} catch { say('Hasil belum dapat dipastikan. Coba lagi atau periksa permintaan pergerakan pada tab ini.', at); }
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
		if (!/^\d+(?:[.,]\d+)?$/.test(quantity) || !/[1-9]/.test(quantity) || !reason.trim()) { say('Isi jumlah positif dan alasan pergerakan.', 'item'); return; }
		busy = true; message = ''; adjustmentPreview = null;
		try { const result = (await graphql('query($itemId: ID!, $direction: String!, $quantity: String!) { adminStockAdjustmentPreview(itemId: $itemId, direction: $direction, quantity: $quantity) { current_balance resulting_balance version allowed } }', { itemId: selected.id, direction, quantity })).adminStockAdjustmentPreview; if (!result) throw new Error(); adjustmentPreview = { ...result, itemId: selected.id, direction, quantity, reason: reason.trim() }; }
		catch { say('Pratinjau tidak tersedia. Muat ulang stok dan coba lagi.', 'item'); }
		finally { busy = false; }
	}
	async function prepareCorrection() {
		if (!selected || !correcting || busy || pending) return;
		if (!/^\d+(?:[.,]\d+)?$/.test(correctionQuantity) || !/[1-9]/.test(correctionQuantity) || !correctionReason.trim()) { say('Isi jumlah pengganti positif dan alasan koreksi.', 'correct'); return; }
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
		<p>Logam mulia mengikuti ukuran di Harga acuan: catat stok masuk dan hitung fisik (opname) untuk semua ukuran sekaligus. Penjualan mengurangi stok saat pelayanan selesai, dan hasil pengolahan masuk ke emas murni. Barang di luar Harga acuan dicatat di Barang lain.</p>
		{@render note('top')}
		{#if pendingAt === 'top'}{@render pendingBox()}{/if}
		<StockCatalog bind:this={catalog} onChoose={choose} onSaved={() => { if (selected) void loadHistory(selected, [null]); }} locked={busy || historyLoading || !!pending} chosenId={selected?.id ?? null} />
		<div class="page-grid other-items"><div class="page-panel"><h2>Tambah barang lain</h2>
		{@render note('create')}
		{#if pendingAt === 'create'}{@render pendingBox()}{/if}
		<form onsubmit={(event) => { event.preventDefault(); if (!name.trim() || !unit.trim()) { say('Isi nama barang dan satuan.', 'create'); return; } void submit({ kind: 'create', id: crypto.randomUUID(), name: name.trim(), unit: unit.trim() }); }}>
			<label>Nama barang<input bind:value={name} required maxlength="200" disabled={busy || !!pending || storageError} /></label>
			<label>Satuan<input bind:value={unit} required maxlength="40" disabled={busy || !!pending || storageError} placeholder="Contoh: pcs atau gram" /></label>
			<button disabled={busy || !!pending || storageError}>Tambah barang</button>
		</form>
		</div><div class="page-panel stock-list"><div class="panel-heading"><h2>Barang lain</h2><button class="secondary" disabled={loading} onclick={() => loadItems(pages)}>Muat ulang</button></div>
		{@render note('list')}
		{#if loading}<p>Memuat stok…</p>{:else if items.length === 0}<p class="empty">{pages.length === 1 ? 'Belum ada barang lain, misalnya kotak atau sertifikat. Tambahkan di panel Tambah barang lain.' : 'Belum ada barang pada halaman ini.'}</p>{:else}<div class="table-wrap"><table class="stock-table"><thead><tr><th scope="col">Barang</th><th scope="col" class="num">Saldo</th><th scope="col"><span class="sr-only">Tindakan</span></th></tr></thead><tbody>{#each items as item (item.id)}<tr class:chosen={selected?.id === item.id}><td class="item-name">{item.name}{#if selected?.id === item.id}<span class="chosen-tag">Dipilih</span>{/if}</td><td class="num">{qty(item.balance)} {item.unit}</td><td class="act"><button class="secondary" disabled={busy || historyLoading || !!pending} aria-label={`Pilih ${item.name}`} aria-pressed={selected?.id === item.id} onclick={() => choose(item)}>Pilih</button></td></tr>{/each}</tbody></table></div>{/if}
		{#if pages.length > 1 || next}<nav class="actions" aria-label="Halaman stok"><button class="secondary" disabled={loading || pages.length === 1} onclick={() => loadItems(pages.slice(0, -1))}>Sebelumnya</button><span>Halaman {pages.length}</span><button class="secondary" disabled={loading || !next} onclick={() => next && loadItems([...pages, next])}>Berikutnya</button></nav>{/if}
		</div></div>
		{#if selected}<div class="page-panel selected-panel">
		<div class="item-head"><div><span class="eyebrow">Pergerakan stok</span><h2 bind:this={itemHeading} tabindex="-1">{selected.name}</h2></div><p class="balance"><span>Saldo</span><strong>{qty(selected.balance)} {selected.unit}</strong></p></div>
		<p class="quiet">Jumlah tidak dibulatkan.</p>
		{@render note('item')}
		{#if pendingAt === 'item'}{@render pendingBox()}{/if}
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
		<h3>Riwayat pergerakan</h3>{#if historyLoading}<p>Memuat riwayat…</p>{:else if movements.length === 0}<p class="empty">Belum ada pergerakan pada halaman ini.</p>{:else}<ul class="moves">{#each movements as movement (movement.id)}<li class="move">
			<div class="move-main">
				<span class="move-time">{when(movement.created_at)}</span>
				<span class="dir {movement.direction}">{movement.direction === 'in' ? 'Tambah' : 'Kurangi'} {movement.direction === 'in' ? '+' : '−'}{qty(movement.quantity)} {selected.unit}</span>
				{#if kinds[movement.kind]}<span class="tag">{kinds[movement.kind]}</span>{/if}{#if movement.corrected}<span class="tag corrected">Dikoreksi</span>{/if}
				<span class="move-balance">Saldo {qty(movement.balance)} {selected.unit}</span>
			</div>
			<div class="move-sub"><span>{movement.reason}, {movement.actor_name}{#if movement.correction_original_id}. {corrects(movement.correction_original_id)}{/if}</span>
				{#if movement.kind !== 'reversal' && movement.kind !== 'sale' && movement.kind !== 'processing' && !movement.corrected && correcting?.id !== movement.id}<button type="button" class="secondary small" disabled={busy || !!pending || storageError} aria-label={`Koreksi pergerakan ${when(movement.created_at)}`} onclick={() => { correcting = movement; correctionQuantity = movement.quantity; correctionReason = ''; preview = null; if (messageAt === 'correct') message = ''; }}>Koreksi</button>{/if}</div>
			{#if correcting?.id === movement.id}
				<form class="correct" onsubmit={(event) => { event.preventDefault(); void prepareCorrection(); }}><h4>Koreksi pergerakan ini</h4><p class="quiet">Jumlah awal {qty(correcting.quantity)} {selected.unit}; riwayat lama tetap tersimpan.</p>{@render note('correct')}<label>Jumlah pengganti<input bind:value={correctionQuantity} required maxlength="30" inputmode="decimal" disabled={busy || !!pending} /></label><label>Alasan koreksi<input bind:value={correctionReason} required maxlength="500" disabled={busy || !!pending} /></label><div class="actions"><button class:secondary={correctionReady} disabled={busy || !!pending}>Tinjau koreksi</button><button type="button" class="secondary" disabled={busy || !!pending} onclick={() => { correcting = null; preview = null; }}>Batalkan</button></div></form>
				{#if correctionReady && preview}
					{@render review(preview.current_balance, preview.resulting_balance, null, preview.allowed, 'Koreksi tidak tersedia: jumlah sama atau saldo akan negatif.')}
					<div class="actions review-actions"><button disabled={busy || !!pending || !preview.allowed || storageError} onclick={() => selected && correcting && preview && submit({ kind: 'correction', id: crypto.randomUUID(), itemId: selected.id, originalId: correcting.id, reversalId: crypto.randomUUID(), replacementId: crypto.randomUUID(), quantity: preview.quantity, reason: preview.reason, expectedVersion: preview.version })}>Simpan koreksi</button></div>
				{/if}
			{/if}
		</li>{/each}</ul>{/if}
		{#if historyPages.length > 1 || historyNext}<nav class="actions" aria-label="Halaman riwayat stok"><button class="secondary" disabled={historyLoading || historyPages.length === 1} onclick={() => selected && loadHistory(selected, historyPages.slice(0, -1))}>Sebelumnya</button><span>Halaman {historyPages.length}</span><button class="secondary" disabled={historyLoading || !historyNext} onclick={() => selected && historyNext && loadHistory(selected, [...historyPages, historyNext])}>Berikutnya</button></nav>{/if}
		</div>{/if}
	</section>
</main>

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
	section { max-width: 900px; margin: auto; padding: 36px clamp(20px, 4vw, 48px); } h1, h2, h3, h4 { font-family: 'Safar Playfair', Georgia, serif; } h2 { margin-top: 32px; } p, li { color: #606060; line-height: 1.5; overflow-wrap: anywhere; }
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
	.chosen-tag { margin-left: 8px; padding: 2px 8px; border-radius: 99px; background: #182332; color: #f0d79c; font-size: .72rem; font-weight: 700; white-space: nowrap; }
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

	/* The chosen item: its name as the heading with the balance as the key figure. */
	.selected-panel { margin-top: 24px; }
	.other-items { margin-top: 24px; }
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
	.moves { margin: 8px 0 0; padding: 0; list-style: none; }
	.move { padding: 12px 0; border-top: 1px solid #eee7d9; }
	.move-main { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; color: #1a1a1a; }
	.move-time { color: #526070; font-size: .875rem; font-variant-numeric: tabular-nums; }
	.dir { padding: 2px 10px; border-radius: 99px; font-size: .8rem; font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }
	.dir.in { background: #dcefe0; color: #22543a; } .dir.out { background: #f3e3d3; color: #6a3b12; }
	.tag { padding: 2px 8px; border-radius: 99px; background: #efe9da; color: #3f4b5a; font-size: .75rem; font-weight: 700; } .tag.corrected { background: #f8dada; color: #8e1e1e; }
	.move-balance { margin-left: auto; font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }
	.move-sub { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 12px; margin-top: 4px; color: #606060; font-size: .875rem; }
	.small { min-height: 40px; padding: 6px 14px; }
	.correct { margin-top: 12px; padding: 16px; border: 1px solid #e9e1d2; border-radius: 10px; background: #fff; }
	.correct h4 { margin: 0; color: #182332; font-size: 1.05rem; } .correct .quiet { margin: 0; }
</style>
