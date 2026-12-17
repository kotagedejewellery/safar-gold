<script lang="ts">
	import { sessionReadonly } from '../../../lib/session-readonly';
	const readonly = sessionReadonly();
	import { onMount } from 'svelte';
	import InspectionNotes from './InspectionNotes.svelte';
	import ItemPhotos from './ItemPhotos.svelte';
	import InspectionConsentRequest from './InspectionConsentRequest.svelte';
	import TemporarySignedNotes from './TemporarySignedNotes.svelte';
	let { ticketId, graphql, onItemsChanged, onInspectionChanged, intent = null, lane = null }: { ticketId: string; graphql: (query: string, variables?: Record<string, unknown>) => Promise<any>; onItemsChanged: () => void; onInspectionChanged: () => void; intent?: 'customer_buys' | 'customer_sells' | null; lane?: 'lm' | 'perhiasan' | null } = $props();
	// When the customer buys, the CS picks products from stock with a quantity, and nothing is checked.
	const buys = $derived(intent === 'customer_buys');
	type Pending = { id: string; description: string; stockItemId?: string; quantity?: string; buybackKey?: string | null };
	// A logam mulia item the customer sells takes the Harga acuan buyback row it is bought under (RM 3-5 gr, Retro, …),
	// with that row's latest price per gram shown only as a reference.
	const sellsLm = $derived(!buys && lane === 'lm');
	type Category = { key: string; label: string; per_gram: string | null };
	let categories = $state<Category[]>([]), buybackKey = $state(''), categoryError = $state('');
	const category = $derived(categories.find((row) => row.key === buybackKey));
	async function loadCategories() {
		categoryError = '';
		try { categories = (await graphql('{ buybackCategories { key label per_gram } }')).buybackCategories; }
		catch { categoryError = 'Kategori buyback tidak dapat dimuat. Barang tetap dapat dicatat; admin dapat melengkapinya di Barang masuk.'; }
	}
	$effect(() => { if (sellsLm) void loadCategories(); });
	type Stock = { id: string; name: string; unit: string; balance: string; catalog_key: string | null; price: string | null };
	let items = $state<{ id: string; description: string; buyback_label: string | null }[]>([]);
	let description = $state('');
	let stock = $state<Stock[]>([]), stockItemId = $state(''), quantity = $state('1'), stockError = $state('');
	const chosen = $derived(stock.find((entry) => entry.id === stockItemId));
	// Logam mulia sizes of Harga acuan first (with the latest sell price, shown only), then the other items.
	const sizes = $derived(stock.filter((entry) => entry.catalog_key?.startsWith('lm:'))), others = $derived(stock.filter((entry) => !entry.catalog_key?.startsWith('lm:')));
	const rupiah = (value: bigint | string) => `Rp ${BigInt(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
	const amount = (value: string) => Number(value.replace(',', '.'));
	const quantityValid = $derived(/^\d{1,7}(?:[.,]\d{1,6})?$/.test(quantity.trim()) && amount(quantity) > 0);
	const overBalance = $derived(Boolean(chosen && quantityValid && amount(quantity) > Number(chosen.balance)));
	let pending = $state<Pending | null>(null);
	let storageError = $state(false);
	let busy = $state(false);
	let loading = $state(true);
	let error = $state('');
	let listError = $state('');
	let notice = $state('');
	let key = $derived(`safar-item-pending-${ticketId}`);

	async function loadStock() {
		stockError = '';
		try { stock = (await graphql('{ saleStockItems { id name unit balance catalog_key price } }')).saleStockItems; }
		catch { stockError = 'Daftar stok tidak dapat dimuat. Periksa koneksi, lalu muat ulang.'; }
	}
	$effect(() => { if (buys) void loadStock(); });

	async function refresh() {
		loading = true;
		listError = '';
		try {
			const result = await graphql('query($ticketId: ID!) { serviceItems(ticketId: $ticketId) { id description buyback_label } }', { ticketId });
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
				const next: Pending = buys ? { id: crypto.randomUUID(), description: '', stockItemId, quantity: quantity.trim() } : { id: crypto.randomUUID(), description: description.trim(), buybackKey: sellsLm && buybackKey ? buybackKey : null };
				if (buys ? !stockItemId || !quantityValid || overBalance : !next.description || (sellsLm && categories.length > 0 && !buybackKey)) return;
				sessionStorage.setItem(key, JSON.stringify(next));
				pending = next;
			}
		} catch { error = 'Penyimpanan browser tidak tersedia. Barang belum diminta; hubungi administrator.'; return; }
		busy = true;
		try {
			await graphql('mutation($ticketId: ID!, $id: ID!, $description: String!, $stockItemId: ID, $quantity: String, $buybackKey: String) { addServiceItem(ticketId: $ticketId, id: $id, description: $description, stockItemId: $stockItemId, quantity: $quantity, buybackKey: $buybackKey) { id } }', { ticketId, stockItemId: null, quantity: null, buybackKey: null, ...pending });
			sessionStorage.removeItem(key);
			pending = null;
			description = ''; stockItemId = ''; quantity = '1'; buybackKey = '';
			notice = 'Barang berhasil ditambahkan.';
			await refresh();
			if (buys) await loadStock();
		} catch (cause) {
			const code = cause instanceof Error ? cause.message : '';
			// A refusal is final for this request: the CS adjusts the choice and adds it as a new request.
			if (code === 'STOCK_INSUFFICIENT' || code === 'STOCK_REQUIRED') {
				sessionStorage.removeItem(key); pending = null;
				error = code === 'STOCK_INSUFFICIENT' ? 'Stok tidak cukup untuk jumlah ini, termasuk barang yang sama di sesi ini. Daftar stok dimuat ulang; periksa sisanya.' : 'Keperluan pelanggan berubah menjadi membeli. Pilih barang dari stok.';
				await loadStock();
			} else error = 'Hasil belum dapat dipastikan. Gunakan Coba lagi untuk barang yang sama pada tab ini.';
		}
		finally { busy = false; }
	}

	onMount(() => {
		try {
			const saved = sessionStorage.getItem(key);
			if (saved) {
				const value = JSON.parse(saved);
				const fromStock = typeof value.stockItemId === 'string' && /^[0-9a-f-]{36}$/i.test(value.stockItemId) && typeof value.quantity === 'string';
				if (typeof value.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(value.id) || typeof value.description !== 'string' || (!fromStock && !value.description.trim()) || value.description.length > 200) throw new Error('Invalid pending item');
				pending = value;
				description = value.description;
				if (fromStock) { stockItemId = value.stockItemId; quantity = value.quantity; }
				if (typeof value.buybackKey === 'string') buybackKey = value.buybackKey;
			}
		} catch { storageError = true; error = 'Data permintaan barang tidak dapat dibaca. Hubungi administrator.'; }
		void refresh();
	});
</script>

<div class="items" data-unsaved={Boolean(description || pending || (buys && stockItemId) || (sellsLm && buybackKey))}>
	<h3>{buys ? 'Barang yang dibeli' : 'Barang dalam sesi'}</h3>
	<p>{buys ? 'Pilih barang dari stok beserta jumlahnya. Stok berkurang saat pelayanan diselesaikan setelah pembayaran dikonfirmasi Finance.' : 'Jumlah pada data awal adalah keterangan pelanggan; catat setiap barang secara terpisah di sini.'}</p>
	{#if error}<p class="error" role="alert">{error}</p>{/if}
	{#if listError}<p class="error" role="alert">{listError}</p>{/if}
	{#if notice}<p role="status">{notice}</p>{/if}
	{#if loading}<p>Memuat barang…</p>{:else if !listError && items.length === 0}<p>{buys ? 'Belum ada barang yang dipilih.' : 'Belum ada barang yang dicatat.'}</p>{:else if !listError}<ul>{#each items as item (item.id)}<li>{item.description}{#if item.buyback_label}<span class="category"> · {item.buyback_label}</span>{/if}</li>{/each}</ul>{/if}
	<form onsubmit={(event) => { event.preventDefault(); void add(); }}>
		{#if buys}
			{#if stockError}<p class="error" role="alert">{stockError}</p>{/if}
			<div class="pick">
				<label>Barang dari stok<select bind:value={stockItemId} required disabled={busy || storageError || pending !== null || readonly()}><option value="">{stock.length ? 'Pilih barang' : 'Tidak ada stok tersedia'}</option>{#if sizes.length}<optgroup label="Logam mulia">{#each sizes as entry (entry.id)}<option value={entry.id}>{entry.name} (sisa {entry.balance} {entry.unit})</option>{/each}</optgroup>{/if}{#if others.length}{#if sizes.length}<optgroup label="Barang lain">{#each others as entry (entry.id)}<option value={entry.id}>{entry.name} (sisa {entry.balance} {entry.unit})</option>{/each}</optgroup>{:else}{#each others as entry (entry.id)}<option value={entry.id}>{entry.name} (sisa {entry.balance} {entry.unit})</option>{/each}{/if}{/if}</select></label>
				<label>Jumlah{#if chosen} <span class="unit">({chosen.unit})</span>{/if}<input bind:value={quantity} inputmode="decimal" maxlength="15" required disabled={busy || storageError || pending !== null || readonly()} aria-invalid={(!quantityValid && quantity !== '') || overBalance ? 'true' : undefined} aria-describedby="quantity-help-{ticketId}" /></label>
			</div>
			<p id="quantity-help-{ticketId}" class:invalid={overBalance || (!quantityValid && quantity !== '')}>{overBalance && chosen ? `Melebihi sisa stok (${chosen.balance} ${chosen.unit}).` : !quantityValid && quantity !== '' ? 'Isi jumlah lebih dari 0, contoh 1 atau 2,5.' : 'Stok yang sudah dipilih di sesi ini ikut diperhitungkan saat menambah.'}</p>
			{#if chosen?.price}<p class="price-ref">Harga acuan {rupiah(chosen.price)} per {chosen.unit}{#if quantityValid && /^\d+$/.test(quantity.trim())} · {quantity.trim()} {chosen.unit} = <strong>{rupiah(BigInt(chosen.price) * BigInt(quantity.trim()))}</strong>{/if}. Hanya rujukan; harga transaksi tetap diisi seperti biasa.</p>{/if}
			{#if !stock.length && !stockError}<p class="hint">Belum ada stok dengan sisa. Admin dapat menambah stok di menu Stok.</p>{/if}
		{:else}
			<label>Nama atau keterangan barang<input required maxlength="200" bind:value={description} disabled={busy || storageError || pending !== null || readonly()} /></label>
			{#if sellsLm}
				{#if categoryError}<p class="hint">{categoryError}</p>{/if}
				{#if categories.length}<label>Kategori buyback (Harga acuan)<select bind:value={buybackKey} required disabled={busy || storageError || pending !== null || readonly()}><option value="">Pilih kategori</option>{#each categories as row (row.key)}<option value={row.key}>{row.label}</option>{/each}</select></label>
				{#if category}<p class="price-ref">{category.per_gram ? `Harga acuan buyback ${category.label} ${rupiah(category.per_gram)} per gram.` : `Belum ada harga acuan ${category.label} yang terbit.`} Hanya rujukan; harga transaksi tetap diisi seperti biasa.</p>{/if}{/if}
			{/if}
		{/if}
		<div class="actions"><button disabled={busy || storageError || readonly() || (buys && !pending && (!stockItemId || !quantityValid || overBalance)) || (sellsLm && !pending && categories.length > 0 && !buybackKey)}>{pending ? 'Coba lagi' : buys ? 'Tambah ke pembelian' : 'Tambah barang'}</button><button type="button" class="secondary" disabled={loading || busy} onclick={() => { void refresh(); if (buys) void loadStock(); }}>Muat ulang barang</button></div>
	</form>
	{#if !buys}
		<ItemPhotos {ticketId} {items} />
		<InspectionConsentRequest {ticketId} {items} {graphql} />
		<TemporarySignedNotes {ticketId} />
		<InspectionNotes {ticketId} {items} {graphql} {onInspectionChanged} />
	{/if}
</div>

<style>
	.items { margin-top: 24px; padding: 20px; border: 1px solid #e8e4d8; border-radius: 12px; background: #fff; }
	h3 { margin: 0; font-family: 'Safar Playfair', Georgia, serif; font-size: 1.25rem; }
	p, li { color: #606060; line-height: 1.5; }
	form, label { display: grid; gap: 12px; }
	label { gap: 6px; font-weight: 600; }
	input, select { width: 100%; min-height: 48px; padding: 10px 12px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fff; font: inherit; }
	input[aria-invalid='true'] { border: 2px solid #b42318; background: #fff8f7; }
	.pick { display: grid; grid-template-columns: minmax(0, 1fr) minmax(7rem, 10rem); gap: 12px 16px; align-items: start; }
	.pick + p { margin: -4px 0 0; font-size: .85rem; } .pick + p.invalid { color: #8e1e1e; font-weight: 600; }
	.unit, .category { color: #526070; font-weight: 500; } .hint { margin: 0; font-size: .9rem; }
	.price-ref { margin: 0; padding: 10px 12px; border-radius: 8px; background: #f6efe0; color: #4d3808; font-size: .9rem; } .price-ref strong { color: #182332; font-variant-numeric: tabular-nums; }
	@media (max-width: 600px) { .pick { grid-template-columns: 1fr; } }
	.actions { display: flex; flex-wrap: wrap; gap: 12px; }
	button { min-height: 48px; padding: 10px 18px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-weight: 650; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	.secondary { background: #fff; border: 1px solid #c9c5bb; }
	button:focus-visible, input:focus-visible, select:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.error { padding: 12px; border: 1px solid #dca8a8; border-radius: 8px; color: #8e1e1e; background: #fff7f7; }
</style>
