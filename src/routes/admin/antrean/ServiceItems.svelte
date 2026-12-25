<script lang="ts">
	import { sessionReadonly } from '../../../lib/session-readonly';
	const readonly = sessionReadonly();
	import { onMount } from 'svelte';
	import InspectionNotes from './InspectionNotes.svelte';
	import ItemPhotos from './ItemPhotos.svelte';
	import LmBar from '#lib/LmBar.svelte';
	import { barsFor } from '../../../lib/lm-bar';
	import SectionCard from './SectionCard.svelte';
	import InspectionConsentRequest from './InspectionConsentRequest.svelte';
	import TemporarySignedNotes from './TemporarySignedNotes.svelte';
	import { belowK6Reason, jewelleryKinds, joinChoice, joinItemName, maxDetailLength, other, pmvMismatchReason, removalReasons, splitItemName } from '../../../lib/intake-options';
	let { ticketId, graphql, onItemsChanged, onInspectionChanged, onCloseSession, intent = null, lane = null, stage = 'initial', onProgress }: { ticketId: string; graphql: (query: string, variables?: Record<string, unknown>) => Promise<any>; onItemsChanged: () => void; onInspectionChanged: () => void; onCloseSession?: (reason: string | null) => void; intent?: 'customer_buys' | 'customer_sells' | null; lane?: 'lm' | 'perhiasan' | null; stage?: 'initial' | 'validation';
		/** The items in the session and how many have finished this tab's phase (all of them when the customer buys); null while unknown. */
		onProgress?: (progress: { total: number; done: number | null } | null) => void } = $props();
	// The Validasi tab shows the same items for the repeat check only: items are added, photographed and agreed to be cut under Cek emas.
	// When the customer buys, the CS picks products from stock with a quantity, and nothing is checked.
	const buys = $derived(intent === 'customer_buys');
	type Pending = { id: string; description: string; stockItemId?: string; quantity?: string; buybackKey?: string | null };
	// A logam mulia item the customer sells takes the Harga acuan buyback row it is bought under (RM 3-5 gr, Retro, …);
	// it is required, because that row's price per gram gives the item's price (owner, 2026-12-25).
	const sellsLm = $derived(!buys && lane === 'lm');
	// A jewellery item the customer sells is named from a fixed list of kinds (or "Lainnya" with its own name) and an
	// optional note; logam mulia and purchases from stock keep their own fields.
	const jewellery = $derived(!buys && lane === 'perhiasan');
	let kindChoice = $state(''), kindDetail = $state(''), itemNote = $state('');
	type Category = { key: string; label: string; per_gram: string | null };
	let categories = $state<Category[]>([]), buybackKey = $state(''), categoryError = $state('');
	const category = $derived(categories.find((row) => row.key === buybackKey));
	async function loadCategories() {
		categoryError = '';
		try { categories = (await graphql('{ buybackCategories { key label per_gram } }')).buybackCategories; }
		catch { categoryError = 'Kategori buyback tidak dapat dimuat. Kategori wajib untuk mencatat barang; muat ulang kategori.'; }
	}
	$effect(() => { if (sellsLm) void loadCategories(); });
	type Stock = { id: string; name: string; unit: string; balance: string; catalog_key: string | null; price: string | null };
	let items = $state<{ id: string; description: string; buyback_label: string | null; stock_item_id?: string | null; quantity?: string | null; lm_weight?: string | null }[]>([]);
	// Items added after the list first loaded slide in (the pick put into the purchase, a size from stock).
	let known: Set<string> | null = null, fresh = $state<Set<string>>(new Set());
	let description = $state('');
	// The name the item is saved under: built from the kind fields for jewellery, typed as it is otherwise.
	const typedName = $derived(jewellery ? joinItemName(kindChoice, kindDetail, itemNote) : description.trim());
	let stock = $state<Stock[]>([]), stockItemId = $state(''), quantity = $state('1'), stockError = $state('');
	const chosen = $derived(stock.find((entry) => entry.id === stockItemId));
	// Logam mulia sizes of Harga acuan first (with the latest sell price, shown only), then the other items.
	const sizes = $derived(stock.filter((entry) => entry.catalog_key?.startsWith('lm:'))), others = $derived(stock.filter((entry) => !entry.catalog_key?.startsWith('lm:')));
	const rupiah = (value: bigint | string) => `Rp ${BigInt(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
	const amount = (value: string) => Number(value.replace(',', '.'));
	// Logam mulia is sold in whole keping; other items may carry decimals.
	const wholeKeping = $derived(Boolean(chosen?.catalog_key?.startsWith('lm:')));
	const quantityValid = $derived((wholeKeping ? /^\d{1,6}$/ : /^\d{1,7}(?:[.,]\d{1,6})?$/).test(quantity.trim()) && amount(quantity) > 0);
	// What is still free to add: the balance other open sessions of today do not hold (from the server), less what this
	// session already took of the same stock (the server counts the same).
	const taken = (id: string) => items.filter((item) => item.stock_item_id === id).reduce((sum, item) => sum + Number(item.quantity ?? 0), 0);
	const free = (entry: Stock) => { const value = Number(entry.balance) - taken(entry.id); return Math.max(0, Math.round(value * 1e6) / 1e6); };
	const freeText = (entry: Stock) => String(free(entry)).replace('.', ',');
	const overBalance = $derived(Boolean(chosen && quantityValid && amount(quantity) > free(chosen)));
	let pending = $state<Pending | null>(null);
	let storageError = $state(false);
	let busy = $state(false);
	let loading = $state(true);
	let error = $state('');
	let listError = $state('');
	let notice = $state('');
	// Cek emas and Validasi share this panel: a message from one tab does not carry over to the other.
	$effect(() => { void stage; notice = ''; });
	let key = $derived(`safar-item-pending-${ticketId}`);
	// The checklist reports the finished items with its phase, so a count from the other tab is never shown.
	let checked = $state<{ phase: 'initial' | 'validation'; done: number } | null>(null);
	$effect(() => { onProgress?.(loading || listError ? null : { total: items.length, done: buys ? items.length : !items.length ? 0 : checked?.phase === stage ? checked.done : null }); });

	// The customer's pick from the tablet calculator (logam mulia at Harga acuan prices); the CS puts the newest one
	// into the purchase at once. It refreshes while the session is open so a new pick shows up by itself.
	type Pick = { id: string; created_at: string; applied: boolean; total: string; lines: { key: string; label: string; quantity: number; per_unit: string | null; amount: string | null }[] };
	let pick = $state<Pick | null>(null), applying = $state(false), pickError = $state('');
	const time = (value: string) => new Date(value).toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' }) + ' WIB';
	async function loadPick() {
		try { pick = (await graphql('query($ticketId: ID!) { purchasePick(ticketId: $ticketId) { id created_at applied total lines { key label quantity per_unit amount } } }', { ticketId })).purchasePick; }
		catch { /* the next refresh tries again */ }
	}
	$effect(() => {
		if (!buys || stage !== 'initial') return;
		void loadPick();
		const timer = setInterval(() => { void loadPick(); }, 5000);
		return () => clearInterval(timer);
	});
	async function applyPick() {
		if (!pick || applying || readonly()) return;
		applying = true; pickError = ''; notice = '';
		try {
			const result = (await graphql('mutation($ticketId: ID!, $pickId: ID!) { applyPurchasePick(ticketId: $ticketId, pickId: $pickId) { status } }', { ticketId, pickId: pick.id })).applyPurchasePick as { status: string };
			if (result.status === 'applied') notice = 'Pilihan pelanggan dimasukkan ke pembelian.';
			else pickError = result.status === 'stock_short' ? 'Stok salah satu ukuran tidak cukup lagi. Minta pelanggan menyesuaikan pilihannya di tablet.' : 'Pelanggan baru saja mengirim pilihan lain. Periksa pilihan terbaru.';
			await Promise.all([refresh(), loadStock(), loadPick()]);
		} catch { pickError = 'Pilihan belum dapat dimasukkan. Coba lagi; barang tidak akan tercatat ganda.'; }
		finally { applying = false; }
	}

	async function loadStock() {
		stockError = '';
		try { stock = (await graphql('query($ticketId: ID) { saleStockItems(ticketId: $ticketId) { id name unit balance catalog_key price } }', { ticketId })).saleStockItems; }
		catch { stockError = 'Daftar stok tidak dapat dimuat. Periksa koneksi, lalu muat ulang.'; }
	}
	$effect(() => { if (buys) void loadStock(); });

	async function refresh() {
		loading = true;
		listError = '';
		try {
			const result = await graphql('query($ticketId: ID!) { serviceItems(ticketId: $ticketId) { id description buyback_label stock_item_id quantity lm_weight } }', { ticketId });
			items = result.serviceItems;
			const ids = items.map((item) => item.id);
			fresh = known ? new Set(ids.filter((id) => !known!.has(id))) : new Set();
			known = new Set(ids);
			onItemsChanged();
		} catch { listError = 'Daftar barang tidak dapat dimuat. Periksa koneksi, lalu muat ulang.'; }
		finally { loading = false; }
	}

	// Before the customer agrees, an item can be taken out of the session after a second click. Its checks and photos
	// stay recorded as history; the lists, prices and stock stop counting it. When the customer sells, the CS names why
	// (Bukan emas, …) and the items taken out stay listed below, read-only.
	let confirming = $state<string | null>(null), removing = $state(false), reasonChoice = $state(''), reasonDetail = $state('');
	type Removed = { id: string; description: string; removal_reason: string | null; removed_at: string; removed_by_name: string };
	let removed = $state<Removed[]>([]);
	async function loadRemoved() {
		try { removed = (await graphql('query($ticketId: ID!) { removedServiceItems(ticketId: $ticketId) { id description removal_reason removed_at removed_by_name } }', { ticketId })).removedServiceItems; }
		catch { /* the list shows again with the next refresh */ }
	}
	$effect(() => { if (!buys) void loadRemoved(); });
	// A closed session (cancelled or completed) adds nothing more; its own items no longer hold stock, so no balance is shown.
	const stockLabel = (entry: { name: string; unit: string }) => readonly() ? entry.name : `${entry.name} (sisa ${freeText(entry as never)} ${entry.unit})`;
	function startRemoval(itemId: string) { confirming = itemId; reasonChoice = ''; reasonDetail = ''; error = ''; }
	const removalRefusals: Record<string, string> = {
		agreed: 'Pelanggan sudah menyetujui transaksi ini, jadi barang tidak dapat dihapus lagi.',
		paid: 'Pembayaran sudah dikonfirmasi Finance, jadi barang tidak dapat dihapus.',
		busy: 'Barang ini masih memakai alat uji atau menunggu keputusan pelanggan atas persetujuan potong. Selesaikan dulu, lalu hapus lagi.',
		reason_required: 'Pilih alasan barang dikeluarkan.'
	};
	async function remove(itemId: string, given: string | null = null) {
		if (removing || readonly()) return;
		const reason = buys ? null : given ?? joinChoice(reasonChoice, reasonDetail);
		if (!buys && (!reason || reason === other)) { error = reasonChoice === other ? 'Tulis alasan lainnya.' : 'Pilih alasan barang dikeluarkan.'; return; }
		removing = true; error = ''; notice = '';
		try {
			const { status } = (await graphql('mutation($ticketId: ID!, $itemId: ID!, $reason: String) { removeServiceItem(ticketId: $ticketId, itemId: $itemId, reason: $reason) { status } }', { ticketId, itemId, reason })).removeServiceItem as { status: string };
			if (status === 'removed') notice = buys ? 'Barang dihapus dari pembelian.' : `Barang dikeluarkan dari transaksi. Catatan pemeriksaan dan fotonya tetap tersimpan sebagai riwayat.${reason === 'Salah catat' ? ' Barang salah catat tidak dihitung dalam jumlah barang yang dibawa.' : ' Barang ini tetap dihitung dalam jumlah barang yang dibawa.'}`;
			else error = removalRefusals[status] ?? 'Barang belum dapat dihapus. Coba lagi.';
			confirming = null;
			await refresh();
			if (buys) await Promise.all([loadStock(), loadPick()]);
			else { await loadRemoved(); onInspectionChanged(); }
		} catch { error = 'Barang belum dapat dihapus. Periksa koneksi, lalu coba lagi.'; }
		finally { removing = false; }
	}

	async function add() {
		if (busy || storageError) return;
		error = '';
		notice = '';
		try {
			if (!pending) {
				const next: Pending = buys ? { id: crypto.randomUUID(), description: '', stockItemId, quantity: quantity.trim() } : { id: crypto.randomUUID(), description: typedName, buybackKey: sellsLm && buybackKey ? buybackKey : null };
				if (buys ? !stockItemId || !quantityValid || overBalance : !next.description || (sellsLm && !buybackKey)) return;
				sessionStorage.setItem(key, JSON.stringify(next));
				pending = next;
			}
		} catch { error = 'Penyimpanan browser tidak tersedia. Barang belum diminta; hubungi administrator.'; return; }
		busy = true;
		try {
			await graphql('mutation($ticketId: ID!, $id: ID!, $description: String!, $stockItemId: ID, $quantity: String, $buybackKey: String) { addServiceItem(ticketId: $ticketId, id: $id, description: $description, stockItemId: $stockItemId, quantity: $quantity, buybackKey: $buybackKey) { id } }', { ticketId, stockItemId: null, quantity: null, buybackKey: null, ...pending });
			sessionStorage.removeItem(key);
			pending = null;
			description = ''; stockItemId = ''; quantity = '1'; buybackKey = ''; kindChoice = ''; kindDetail = ''; itemNote = '';
			notice = 'Barang berhasil ditambahkan.';
			await refresh();
			if (buys) await loadStock();
		} catch (cause) {
			const code = cause instanceof Error ? cause.message : '';
			// A refusal is final for this request: the CS adjusts the choice and adds it as a new request.
			if (code === 'STOCK_INSUFFICIENT' || code === 'STOCK_REQUIRED') {
				sessionStorage.removeItem(key); pending = null;
				error = code === 'STOCK_INSUFFICIENT' ? 'Stok tidak cukup untuk jumlah ini, termasuk barang yang sama di sesi ini dan sesi lain yang masih terbuka hari ini. Daftar stok dimuat ulang; periksa sisanya.' : 'Keperluan pelanggan berubah menjadi membeli. Pilih barang dari stok.';
				await loadStock();
			} else if (code === 'CATEGORY_REQUIRED') { sessionStorage.removeItem(key); pending = null; error = 'Pilih kategori buyback logam mulia, lalu tambahkan lagi.'; await loadCategories(); }
			else error = 'Hasil belum dapat dipastikan. Gunakan Coba lagi untuk barang yang sama pada tab ini.';
		}
		finally { busy = false; }
	}

	// The customer's newest answer to the cut, per item (jewellery the customer sells): shown at the consent step and,
	// before the second check, on Validasi (UAT 2026-12-25, T2). While an answer is awaited it is read again by itself.
	let consents = $state<Record<string, string>>({});
	async function loadConsents() {
		try { consents = Object.fromEntries(((await graphql('query($ticketId: ID!) { inspectionConsentContext(ticketId: $ticketId) { items { item_id status } } }', { ticketId })).inspectionConsentContext?.items ?? []).map((row: { item_id: string; status: string }) => [row.item_id, row.status])); }
		catch { /* the next read tries again */ }
	}
	$effect(() => { void items; void stage; if (!buys && !sellsLm) void loadConsents(); });
	const awaiting = $derived(Object.values(consents).includes('waiting'));
	$effect(() => { if (!awaiting || readonly()) return; const timer = setInterval(() => { if (!document.hidden) void loadConsents(); }, 5000); return () => clearInterval(timer); });
	const consentText: Record<string, { label: string; tone: string }> = { agree: { label: 'Setuju dipotong', tone: 'agree' }, decline: { label: 'Tidak setuju dipotong', tone: 'decline' }, waiting: { label: 'Menunggu jawaban di tablet', tone: 'waiting' }, none: { label: 'Belum diminta', tone: 'waiting' } };
	const consentStep = $derived(items.length > 0 && items.every((item) => consents[item.id] === 'agree') ? { label: 'Disetujui', tone: 'ok' as const } : { label: 'Periksa sebelum memotong', tone: 'warn' as const });
	const itemsStep = $derived(!items.length ? { label: buys ? 'Belum dipilih' : 'Belum ada barang', tone: 'warn' as const } : { label: `${items.length} barang`, tone: 'ok' as const });

	onMount(() => {
		try {
			const saved = sessionStorage.getItem(key);
			if (saved) {
				const value = JSON.parse(saved);
				const fromStock = typeof value.stockItemId === 'string' && /^[0-9a-f-]{36}$/i.test(value.stockItemId) && typeof value.quantity === 'string';
				if (typeof value.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(value.id) || typeof value.description !== 'string' || (!fromStock && !value.description.trim()) || value.description.length > 200) throw new Error('Invalid pending item');
				pending = value;
				description = value.description;
				({ kind: kindChoice, otherKind: kindDetail, note: itemNote } = splitItemName(value.description));
				if (fromStock) { stockItemId = value.stockItemId; quantity = value.quantity; }
				if (typeof value.buybackKey === 'string') buybackKey = value.buybackKey;
			}
		} catch { storageError = true; error = 'Data permintaan barang tidak dapat dibaca. Hubungi administrator.'; }
		void refresh();
	});
</script>

<div class="items" data-unsaved={Boolean(description || kindChoice || itemNote || pending || (buys && stockItemId) || (sellsLm && buybackKey))}>
<SectionCard step={1} id="items-title-{ticketId}" title={buys ? 'Barang yang dibeli' : stage === 'validation' ? 'Persetujuan potong' : 'Barang'} status={loading && !items.length ? { label: 'Memuat', tone: 'muted' } : stage === 'validation' && !buys ? consentStep : itemsStep}>
	<p>{stage === 'validation' ? 'Potong hanya barang yang disetujui pelanggan. Persetujuan diminta di tab Cek emas; barang juga ditambah dan dikeluarkan di sana.' : buys ? 'Pilih barang dari stok beserta jumlahnya. Stok berkurang saat pelayanan diselesaikan setelah pembayaran dikonfirmasi Finance.' : 'Catat setiap barang secara terpisah.'}</p>
	{#if error}<p class="error" role="alert">{error}</p>{/if}
	{#if listError}<p class="error" role="alert">{listError}</p>{/if}
	{#if notice}<p role="status">{notice}</p>{/if}
	{#if loading}<p>Memuat barang…</p>{:else if !listError && items.length === 0}<p>{buys ? 'Belum ada barang yang dipilih.' : 'Belum ada barang yang dicatat.'}</p>{:else if !listError}<ul class="item-list">{#each items as item (item.id)}<li class:lm-row={buys && item.lm_weight} class:fresh={fresh.has(item.id)}><div class="item-row"><span class="item-name">{#if buys && item.lm_weight}<i class="lm-thumb"><LmBar weight={item.lm_weight} scale={2} maxHeight={40} /></i>{/if}{item.description}{#if item.buyback_label}<span class="category">{' '}· {item.buyback_label}</span>{/if}</span>{#if stage === 'validation' && !buys}{@const answer = consentText[consents[item.id] ?? 'none']}<span class="consent {answer.tone}">{answer.label}</span>{/if}{#if stage === 'initial' && !readonly() && confirming !== item.id}<button type="button" class="secondary small" disabled={removing} onclick={() => startRemoval(item.id)} aria-label="Hapus {item.description}">Hapus</button>{/if}</div>
		{#if stage === 'initial' && !readonly() && confirming === item.id}<div class="remove-confirm">
			{#if buys}<span>Hapus barang ini?</span>
			{:else}<fieldset class="remove-reasons" disabled={removing}><legend>Alasan barang dikeluarkan</legend>{#each removalReasons.filter((reason) => reason !== (sellsLm ? belowK6Reason : pmvMismatchReason)) as reason (reason)}<label><input type="radio" name="remove-reason-{item.id}" value={reason} bind:group={reasonChoice} />{reason}</label>{/each}<label><input type="radio" name="remove-reason-{item.id}" value={other} bind:group={reasonChoice} />{other}</label></fieldset>
				{#if reasonChoice === other}<label class="detail">Alasan lainnya<input bind:value={reasonDetail} maxlength={maxDetailLength} required disabled={removing} /></label>{/if}{/if}
			<div class="actions"><button type="button" class="danger" disabled={removing} onclick={() => remove(item.id)}>{removing ? 'Menghapus…' : buys ? 'Ya, hapus' : 'Keluarkan barang'}</button><button type="button" class="secondary small" disabled={removing} onclick={() => { confirming = null; }}>Batal</button></div>
		</div>{/if}</li>{/each}</ul>{#if stage === 'initial' && !readonly()}<p class="hint">Barang dapat dihapus selama pelanggan belum menyetujui transaksi.</p>{/if}{/if}
	{#if !buys && !loading && !listError && items.length === 0 && removed.length && !readonly() && onCloseSession}
		<div class="close-all"><p><strong>Semua barang dikeluarkan dari transaksi.</strong> Bila pelanggan tidak membawa barang lain, tutup pelayanan dengan alasannya.</p>
			<button type="button" class="secondary" onclick={() => onCloseSession?.(removed.every((row) => row.removal_reason === 'Bukan emas') ? 'Barang bukan emas' : removed.every((row) => row.removal_reason === belowK6Reason) ? belowK6Reason : removed.every((row) => row.removal_reason === pmvMismatchReason) ? pmvMismatchReason : null)}>Tutup pelayanan</button></div>
	{/if}
	{#if !buys && removed.length}
		<section class="removed" aria-labelledby="removed-title-{ticketId}">
			<h4 id="removed-title-{ticketId}">Barang dikeluarkan dari transaksi</h4>
			<ul>{#each removed as row (row.id)}<li><strong>{row.description}</strong><span>{row.removal_reason ?? 'Tanpa alasan'} · {row.removed_by_name}, {time(row.removed_at)}</span></li>{/each}</ul>
			<p class="hint">Catatan pemeriksaan dan fotonya tetap tersimpan. Barang ini tidak masuk akad maupun invoice; tablet pelanggan menampilkannya sebagai barang yang dikeluarkan, kecuali salah catat.</p>
		</section>
	{/if}
	{#if buys && stage === 'initial'}
		<section class="customer-pick" aria-labelledby="pick-title-{ticketId}">
			<h4 id="pick-title-{ticketId}">Pilihan pelanggan dari tablet</h4>
			{#if pickError}<p class="error" role="alert">{pickError}</p>{/if}
			{#if !pick}<p class="hint">Pelanggan dapat memilih logam mulia dan melihat harganya di tablet. Pilihan yang dikirim tampil di sini.</p>
			{:else}
				<p class="hint">{pick.applied ? (items.length ? `Pilihan pukul ${time(pick.created_at)} sudah dimasukkan ke pembelian.` : `Pilihan pukul ${time(pick.created_at)} sudah dimasukkan, lalu barangnya dihapus. Pelanggan dapat mengirim pilihan baru dari tablet.`) : `Dikirim pukul ${time(pick.created_at)}. Periksa bersama pelanggan, lalu masukkan ke pembelian.`}</p>
				{@const pickBars = barsFor(pick.lines.map((line) => ({ weight: line.key.startsWith('lm:') ? line.key.slice(3) : null, quantity: line.quantity })), 10)}
				{#if pickBars.total}<div class="pick-bars" aria-hidden="true">{#each pickBars.bars as weight, index (index)}<LmBar {weight} scale={2} maxHeight={56} />{/each}{#if pickBars.more}<span>+{pickBars.more}</span>{/if}</div>{/if}
				<ul class="pick-lines">{#each pick.lines as line (line.key)}<li><span>LM {line.label} × {line.quantity} keping</span><span class="num">{line.amount ? rupiah(line.amount) : 'Harga belum ada'}</span></li>{/each}</ul>
				<p class="pick-total"><span>Perkiraan total</span><strong class="num">{rupiah(pick.total)}</strong></p>
				{#if !pick.applied}<div class="actions"><button type="button" disabled={applying || readonly()} onclick={applyPick}>{applying ? 'Memasukkan…' : 'Masukkan ke pembelian'}</button></div>{/if}
			{/if}
		</section>
	{/if}
	{#if stage === 'initial'}<form onsubmit={(event) => { event.preventDefault(); void add(); }}>
		{#if buys}
			{#if stockError}<p class="error" role="alert">{stockError}</p>{/if}
			<div class="pick">
				<label>Barang dari stok<select bind:value={stockItemId} required disabled={busy || storageError || pending !== null || readonly()}><option value="">{stock.length ? 'Pilih barang' : 'Tidak ada stok tersedia'}</option>{#if sizes.length}<optgroup label="Logam mulia">{#each sizes as entry (entry.id)}<option value={entry.id}>{stockLabel(entry)}</option>{/each}</optgroup>{/if}{#if others.length}{#if sizes.length}<optgroup label="Barang lain">{#each others as entry (entry.id)}<option value={entry.id}>{stockLabel(entry)}</option>{/each}</optgroup>{:else}{#each others as entry (entry.id)}<option value={entry.id}>{stockLabel(entry)}</option>{/each}{/if}{/if}</select></label>
				<label>Jumlah{#if chosen} <span class="unit">({chosen.unit})</span>{/if}<input bind:value={quantity} inputmode="decimal" maxlength="15" required disabled={busy || storageError || pending !== null || readonly()} aria-invalid={(!quantityValid && quantity !== '') || overBalance ? 'true' : undefined} aria-describedby="quantity-help-{ticketId}" /></label>
			</div>
			<p id="quantity-help-{ticketId}" class:invalid={overBalance || (!quantityValid && quantity !== '')}>{overBalance && chosen ? `Melebihi sisa stok (${freeText(chosen)} ${chosen.unit}), termasuk yang sudah dipilih di sesi ini dan sesi lain yang masih terbuka hari ini.` : !quantityValid && quantity !== '' ? (wholeKeping ? 'Isi jumlah keping utuh lebih dari 0, contoh 1 atau 2.' : 'Isi jumlah lebih dari 0, contoh 1 atau 2,5.') : 'Sisa sudah dikurangi barang yang dipilih di sesi ini dan sesi lain yang masih terbuka hari ini.'}</p>
			{#if chosen?.price}<p class="price-ref">Harga acuan {rupiah(chosen.price)} per {chosen.unit}{#if quantityValid && /^\d+$/.test(quantity.trim())}{' '}· {quantity.trim()} {chosen.unit} = <strong>{rupiah(BigInt(chosen.price) * BigInt(quantity.trim()))}</strong>{/if}. Nominal logam mulia mengikuti harga ini.</p>{/if}
			{#if !stock.length && !stockError}<p class="hint">Belum ada stok dengan sisa. Admin dapat menambah stok di menu Stok.</p>{/if}
		{:else}
			{#if jewellery}
				<div class="kind-fields">
					<label>Jenis barang<select bind:value={kindChoice} required disabled={busy || storageError || pending !== null || readonly()}><option value="">Pilih jenis barang</option>{#each jewelleryKinds as kind (kind)}<option value={kind}>{kind}</option>{/each}<option value={other}>Lainnya</option></select></label>
					{#if kindChoice === other}<label>Jenis barang lainnya<input required maxlength="100" bind:value={kindDetail} placeholder="Tulis jenis barang" disabled={busy || storageError || pending !== null || readonly()} /></label>{/if}
					<label><span>Keterangan <span class="unit">(opsional)</span></span><input maxlength="96" bind:value={itemNote} placeholder="Contoh: motif rantai" disabled={busy || storageError || pending !== null || readonly()} /></label>
				</div>
				{#if typedName}<p class="hint">Tercatat sebagai <strong>{typedName}</strong>.</p>{/if}
			{:else}
				<label>Nama atau keterangan barang<input required maxlength="200" bind:value={description} disabled={busy || storageError || pending !== null || readonly()} /></label>
			{/if}
			{#if sellsLm}
				{#if categoryError}<p class="error" role="alert">{categoryError} <button type="button" class="secondary small" onclick={loadCategories}>Muat ulang kategori</button></p>{/if}
				{#if categories.length}<label>Kategori buyback (Harga acuan)<select bind:value={buybackKey} required disabled={busy || storageError || pending !== null || readonly()}><option value="">Pilih kategori</option>{#each categories as row (row.key)}<option value={row.key}>{row.label}</option>{/each}</select></label>
				{#if category}<p class="price-ref">{category.per_gram ? `Harga acuan buyback ${category.label} ${rupiah(category.per_gram)} per gram.` : `Belum ada harga acuan ${category.label} yang terbit; minta admin menerbitkannya di Harga acuan.`}{category.per_gram ? ' Harga barang = berat × harga ini.' : ''}</p>{/if}{/if}
			{/if}
		{/if}
		<div class="actions"><button disabled={busy || storageError || readonly() || (buys && !pending && (!stockItemId || !quantityValid || overBalance)) || (sellsLm && !pending && !buybackKey) || (jewellery && !pending && !typedName)}>{pending ? 'Coba lagi' : buys ? 'Tambah ke pembelian' : 'Tambah barang'}</button><button type="button" class="secondary" disabled={loading || busy} onclick={() => { void refresh(); if (buys) void loadStock(); }}>Muat ulang barang</button></div>
	</form>{/if}
</SectionCard>
	<!-- In the order of the work: photo, the checklist, then the cut consent before validation; the notes and the nota copy are rarely needed. -->
	{#if !buys}
		{#if stage === 'initial'}<ItemPhotos {ticketId} {items} step={2} />{/if}
		<InspectionNotes {ticketId} {items} {graphql} {onInspectionChanged} {stage} single={sellsLm} step={stage === 'initial' ? 3 : 2} {consents} between={stage === 'initial' ? consentSection : undefined} onProgress={(value) => checked = value} onReject={(itemId) => remove(itemId, sellsLm ? pmvMismatchReason : belowK6Reason)} />
		{#if stage === 'initial'}<TemporarySignedNotes {ticketId} />{/if}
	{/if}
</div>

{#snippet consentSection()}{#if !sellsLm}<InspectionConsentRequest {ticketId} {items} {graphql} step={4} {consents} onAnswered={loadConsents} />{/if}{/snippet}

<style>
	.items > :global(:first-child) { margin-top: 0; }
	.consent { padding: 3px 10px; border-radius: 99px; font-size: .82rem; font-weight: 700; }
	.consent.agree { background: #e3f0e6; color: #22543a; } .consent.waiting { background: #f8e2c2; color: #7a4b06; } .consent.decline { background: #f6dede; color: #6e1a1a; }
	p, li { color: #526070; line-height: 1.5; }
	form, label { display: grid; gap: 12px; }
	label { gap: 6px; font-weight: 600; }
	input, select { width: 100%; min-height: 48px; padding: 10px 12px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fff; font: inherit; }
	input[aria-invalid='true'] { border: 2px solid #b42318; background: #fff8f7; }
	.pick { display: grid; grid-template-columns: minmax(0, 1fr) minmax(7rem, 10rem); gap: 12px 16px; align-items: start; }
	.pick + p { margin: -4px 0 0; font-size: .85rem; } .pick + p.invalid { color: #8e1e1e; font-weight: 600; }
	/* Jenis barang, its own name for Lainnya, then the note: side by side while they fit, one column on narrow screens. */
	.kind-fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); gap: 12px 16px; align-items: end; }
	.unit, .category { color: #526070; font-weight: 500; } .hint { margin: 0; font-size: .9rem; } .hint + form, .item-list + form { margin-top: 16px; }
	.price-ref { margin: 0; padding: 10px 12px; border-radius: 8px; background: #f6efe0; color: #4d3808; font-size: .9rem; } .price-ref strong { color: #182332; font-variant-numeric: tabular-nums; }
	@media (max-width: 600px) { .pick { grid-template-columns: 1fr; } }
	.actions { display: flex; flex-wrap: wrap; gap: 12px; }
	button { min-height: 48px; padding: 10px 18px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-weight: 650; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	.secondary { background: #fff; border: 1px solid #c9c5bb; }
	.close-all { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-top: 16px; padding: 14px 16px; border: 1px solid #e2c9a0; border-radius: 10px; background: #fdf6e8; }
	.close-all p { margin: 0; flex: 1 1 320px; color: #3a3326; }
	.item-list { display: grid; gap: 8px; padding-left: 1.2rem; }
	.item-list li.lm-row { list-style: none; margin-left: -1.2rem; }
	.item-name { display: inline-flex; align-items: center; gap: 12px; }
	.lm-thumb { display: inline-flex; align-items: flex-end; justify-content: center; width: 40px; height: 48px; padding-bottom: 4px; box-sizing: border-box; border-radius: 8px; background: #f6f1e6; font-style: normal; flex: none; }
	.item-list li.fresh { animation: lm-row-in .45s cubic-bezier(.22, 1, .36, 1); }
	@keyframes lm-row-in { from { transform: translateX(-24px); opacity: 0; } to { transform: none; opacity: 1; } }
	.pick-bars { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 6px; min-height: 60px; }
	.pick-bars span { align-self: center; color: #6b4e0c; font-size: .85rem; font-weight: 700; }
	@media (prefers-reduced-motion: reduce) { .item-list li.fresh { animation: none; } } .item-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; }
	.remove-confirm { display: grid; gap: 10px; margin-top: 8px; padding: 12px; border: 1px solid #dca8a8; border-radius: 8px; background: #fff7f7; color: #8e1e1e; font-weight: 600; }
	.remove-reasons { display: grid; gap: 6px; margin: 0; padding: 0; border: 0; } .remove-reasons legend { margin-bottom: 6px; color: #1a1a1a; }
	.remove-reasons label { display: flex; align-items: center; gap: 8px; min-height: 36px; color: #1a1a1a; font-weight: 500; } .remove-reasons input { width: 20px; min-height: 20px; }
	.detail { color: #1a1a1a; }
	.removed { display: grid; gap: 8px; margin: 16px 0; padding: 14px 0; border-block: 1px solid #ece6d8; }
	.removed h4 { margin: 0; color: #182332; font-size: 1rem; } .removed ul { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; } .removed li { display: grid; gap: 2px; }
	.removed li strong { color: #1a1a1a; font-weight: 600; } .removed li span { font-size: .9rem; } .removed p { margin: 0; }
	.small { min-height: 44px; padding: 8px 14px; }
	.items .item-list button.danger { min-height: 44px; padding: 8px 14px; border-color: #a32020; background: #a32020; color: #fff; } .items .item-list button.danger:hover:not(:disabled) { border-color: #8a1a1a; background: #8a1a1a; }
	button:focus-visible, input:focus-visible, select:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.customer-pick { display: grid; gap: 10px; margin: 16px 0; padding: 16px; border-radius: 10px; background: #f9f0d9; }
	.customer-pick h4 { margin: 0; color: #182332; font-size: 1rem; } .customer-pick p { margin: 0; }
	.pick-lines { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; } .pick-lines li { display: flex; justify-content: space-between; gap: 12px; color: #1a1a1a; }
	.pick-total { display: flex; justify-content: space-between; gap: 12px; padding-top: 8px; border-top: 1px solid #e8e4d8; } .pick-total strong { color: #182332; }
	.num { font-variant-numeric: tabular-nums; }
	.error { padding: 12px; border: 1px solid #dca8a8; border-radius: 8px; color: #8e1e1e; background: #fff7f7; }
</style>
