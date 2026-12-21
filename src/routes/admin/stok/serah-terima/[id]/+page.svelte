<script lang="ts">
	import '#lib/admin-workspace.css';
	import { onMount, tick } from 'svelte';
	import { page } from '$app/state';
	import StockTabs from '../../StockTabs.svelte';
	import { graphql, grams, grams2, purity, rupiah, wib, day, jakartaToday, statusLabel, RequestError, refreshStockCounts } from '../../processing-client';
	import { readDecimal, subtractDecimals } from '../../../../../lib/processing';

	type Item = { position: number; source_label: string; description: string; weight_grams: string; purity_percent: string; amount_rupiah: string; estimate_grams: string };
	type Handover = { id: string; number: string; purpose: string; giver_name: string; receiver_name: string; seal_number: string | null; package_count: number | null; note: string | null; created_at: string; created_by_name: string;
		item_count: number; total_weight: string; total_estimate: string; total_amount: string; status: 'open' | 'done' | 'cancelled'; finished_on: string | null; fine_weight: string | null; result_note: string | null;
		result_at: string | null; result_by_name: string | null; result_stock_name: string | null; result_stock_unit: string | null; cancel_reason: string | null; cancelled_at: string | null; cancelled_by_name: string | null; items: Item[] };
	type Stock = { id: string; name: string; unit: string; balance: string; catalog_key: string | null };

	// One handover: its document, then its result (recorded once, optionally into a stock item) or its cancellation.
	const fields = 'id number purpose giver_name receiver_name seal_number package_count note created_at created_by_name item_count total_weight total_estimate total_amount status finished_on fine_weight result_note result_at result_by_name result_stock_name result_stock_unit cancel_reason cancelled_at cancelled_by_name items { position source_label description weight_grams purity_percent amount_rupiah estimate_grams }';
	const id = $derived(page.params.id ?? '');
	let handover = $state<Handover | null>(null), loading = $state(true), loadError = $state(''), missing = $state(false);
	let notice = $state(page.url.searchParams.get('baru') === '1' ? 'published' : '');
	let stocks = $state<Stock[]>([]);
	// The result goes into fine gold unless the admin chooses otherwise (another item in gram, or no stock).
	let finishedOn = $state(jakartaToday()), fineWeight = $state(''), resultNote = $state(''), stockId = $state('key:pure');
	let reviewing = $state(false), resultError = $state(''), saving = $state(false), movementId: string | null = null;
	let cancelling = $state(false), cancelReason = $state(''), cancelError = $state(''), cancelBusy = $state(false);
	let reviewHeading = $state<HTMLElement | null>(null), cancelInput = $state<HTMLInputElement | null>(null);

	const createdOn = $derived(handover ? new Date(handover.created_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }) : '');
	const today = jakartaToday();
	const weight = $derived(readDecimal(fineWeight, 4));
	const difference = $derived(handover && weight ? subtractDecimals(weight, handover.total_estimate) : null);
	// Fine gold is always offered first; before it has a stock item it is chosen by its key and made on saving.
	const pureKeyValue = 'key:pure';
	const choices = $derived(stocks.some((stock) => stock.catalog_key === 'pure') ? stocks : [{ id: pureKeyValue, name: 'Emas murni', unit: 'gram', balance: '0', catalog_key: 'pure' }, ...stocks]);
	const defaultStock = $derived(stocks.find((stock) => stock.catalog_key === 'pure')?.id ?? pureKeyValue);
	const chosenStock = $derived(choices.find((stock) => stock.id === stockId) ?? null);
	const unsaved = $derived(Boolean(fineWeight.trim() || resultNote.trim() || stockId !== defaultStock || cancelReason.trim()));
	const signed = (value: string) => (value.startsWith('-') ? `−${grams(value.slice(1))}` : `+${grams(value)}`);

	async function load() {
		loading = true; loadError = '';
		try {
			const result = await graphql(`query($id: ID!) { adminProcessingHandover(id: $id) { ${fields} } }`, { id });
			handover = result.adminProcessingHandover; missing = !handover;
		} catch { loadError = 'Serah terima tidak dapat dimuat. Periksa koneksi dan muat ulang.'; }
		finally { loading = false; }
	}
	async function loadStocks() {
		const wasDefault = stockId === defaultStock;
		try { stocks = (await graphql('query { adminResultStockItems { id name unit balance catalog_key } }')).adminResultStockItems; } catch { stocks = []; }
		if (wasDefault || !choices.some((stock) => stock.id === stockId) && stockId !== '') stockId = defaultStock;
	}

	async function openReview() {
		resultError = '';
		if (!/^\d{4}-\d{2}-\d{2}$/.test(finishedOn) || finishedOn < createdOn || finishedOn > today) { resultError = `Pilih tanggal selesai dari ${day(createdOn)} sampai hari ini.`; return; }
		if (!weight || Number(weight) <= 0 || Number(weight) >= 100000) { resultError = 'Isi berat hasil murni dalam gram, lebih dari 0 (paling banyak 4 angka desimal).'; return; }
		movementId = null; reviewing = true;
		await tick(); reviewHeading?.focus();
	}
	async function saveResult() {
		if (!handover || !weight || saving) return;
		saving = true; resultError = '';
		if (stockId) movementId ??= crypto.randomUUID();
		try {
			handover = (await graphql(`mutation($input: ProcessingResultInput!) { recordProcessingResult(input: $input) { ${fields} } }`, { input: {
				handoverId: handover.id, finishedOn, fineWeight: weight, note: resultNote.trim() || null, stockItemId: stockId && stockId !== pureKeyValue ? stockId : null, stockKey: stockId === pureKeyValue ? 'pure' : null, movementId: stockId ? movementId : null } })).recordProcessingResult;
			reviewing = false; fineWeight = ''; resultNote = ''; stockId = defaultStock; movementId = null; notice = 'result'; refreshStockCounts();
		} catch (error) {
			const code = error instanceof RequestError ? error.code : null;
			if (code === 'RESULT_RECORDED' || code === 'HANDOVER_CANCELLED') { reviewing = false; await load(); notice = code === 'RESULT_RECORDED' ? 'already-done' : 'already-cancelled'; fineWeight = ''; resultNote = ''; stockId = defaultStock; refreshStockCounts(); }
			else if (code === 'INVALID_FINISH_DATE') { reviewing = false; resultError = `Tanggal selesai harus dari ${day(createdOn)} sampai hari ini.`; }
			else if (code === 'STOCK_UNAVAILABLE') { reviewing = false; stockId = ''; movementId = null; await loadStocks(); resultError = 'Barang stok yang dipilih tidak tersedia (sudah tidak ada atau bukan dalam gram). Pilih lagi.'; }
			else resultError = 'Hasil belum dapat dipastikan tersimpan. Coba lagi; menyimpan lagi tidak mencatat hasil atau stok dua kali.';
		} finally { saving = false; }
	}
	async function openCancel() { cancelling = true; cancelError = ''; await tick(); cancelInput?.focus(); }
	async function cancel() {
		if (!handover || cancelBusy) return;
		if (cancelReason.trim().length < 3) { cancelError = 'Tulis alasan pembatalan, minimal 3 karakter.'; return; }
		cancelBusy = true; cancelError = '';
		try {
			handover = (await graphql(`mutation($id: ID!, $reason: String!) { cancelProcessingHandover(id: $id, reason: $reason) { ${fields} } }`, { id: handover.id, reason: cancelReason.trim() })).cancelProcessingHandover;
			cancelling = false; cancelReason = ''; notice = 'cancelled'; refreshStockCounts();
		} catch (error) {
			if (error instanceof RequestError && error.code === 'RESULT_RECORDED') { cancelling = false; cancelReason = ''; await load(); notice = 'already-done'; refreshStockCounts(); }
			else cancelError = 'Pembatalan belum dapat dipastikan. Coba lagi; membatalkan lagi tidak mengubah apa pun.';
		} finally { cancelBusy = false; }
	}
	onMount(() => { void load(); void loadStocks(); });
</script>

<svelte:head><title>{handover ? `${handover.number} — Serah terima` : 'Serah terima'} — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main data-unsaved={unsaved}>
	<section class="admin-workspace">
		<StockTabs />
		<a class="back" href="/admin/stok/serah-terima">← Semua serah terima</a>
		{#if loadError}<h1>Serah terima</h1><p class="error" role="alert">{loadError} <button class="secondary inline" onclick={load}>Muat ulang</button></p>
		{:else if missing}<h1>Serah terima</h1><p class="empty">Serah terima ini tidak ditemukan. Kembali ke <a href="/admin/stok/serah-terima">daftar serah terima</a>.</p>
		{:else if !handover}<h1>Serah terima</h1><p aria-busy="true">Memuat serah terima…</p>
		{:else}
			<div class="title-row"><h1>{handover.number}</h1><span class="pill {handover.status}">{statusLabel[handover.status]}</span></div>
			<p>{handover.purpose}, diserahkan {handover.giver_name} kepada {handover.receiver_name} pada {wib(handover.created_at)}.</p>

			{#if notice === 'published'}<p class="success" role="status">Serah terima {handover.number} diterbitkan. Buka PDF form untuk dicetak dan ditandatangani kedua pihak.</p>
			{:else if notice === 'result'}<p class="success" role="status">Hasil pengolahan disimpan{handover.result_stock_name ? ` dan ${grams(handover.fine_weight!)} ${handover.result_stock_unit} masuk ke stok ${handover.result_stock_name}` : ''}.</p>
			{:else if notice === 'cancelled'}<p class="success" role="status">Serah terima dibatalkan. Barangnya kembali ke Barang masuk.</p>
			{:else if notice === 'already-done'}<p class="error" role="status">Hasil serah terima ini sudah dicatat sebelumnya, mungkin dari tab lain. Data di bawah sudah dimuat ulang.</p>
			{:else if notice === 'already-cancelled'}<p class="error" role="status">Serah terima ini sudah dibatalkan, mungkin dari tab lain. Data di bawah sudah dimuat ulang.</p>{/if}

			<div class="page-panel">
				<div class="panel-heading"><div><h2>Dokumen</h2><p>Diterbitkan oleh {handover.created_by_name}. Data barang disalin saat terbit dan tidak berubah.</p></div><a class="button-link" href={`/api/documents/serah-terima/${handover.id}`} target="_blank" rel="noopener">Buka PDF form</a></div>
				<dl class="meta">
					<div><dt>Tanggal</dt><dd>{wib(handover.created_at)}</dd></div>
					<div><dt>Keperluan</dt><dd>{handover.purpose}</dd></div>
					<div><dt>Pihak penyerah</dt><dd>{handover.giver_name}</dd></div>
					<div><dt>Pihak penerima</dt><dd>{handover.receiver_name}</dd></div>
					<div><dt>No. segel/kemasan</dt><dd>{handover.seal_number ?? '—'}</dd></div>
					<div><dt>Jumlah kemasan</dt><dd>{handover.package_count ?? '—'}</dd></div>
					{#if handover.note}<div class="wide"><dt>Catatan</dt><dd>{handover.note}</dd></div>{/if}
				</dl>
				<div class="table-wrap">
					<table class="items">
						<thead><tr><th scope="col" class="num">No.</th><th scope="col">Barang</th><th scope="col">Kadar</th><th scope="col" class="num">Berat</th><th scope="col" class="num">Nilai</th><th scope="col" class="num">Estimasi murni</th></tr></thead>
						<tbody>{#each handover.items as item (item.position)}<tr><td class="num pos">{item.position}</td><td class="item"><strong>{item.description}</strong><span class="sub">{item.source_label}</span></td><td class="karat" data-label="Kadar">{purity(item.purity_percent)}</td><td class="num" data-label="Berat">{grams(item.weight_grams)} g</td><td class="num" data-label="Nilai">{rupiah(item.amount_rupiah)}</td><td class="num" data-label="Estimasi murni">{grams2(item.estimate_grams)} g</td></tr>{/each}</tbody>
						<tfoot><tr><th scope="row" colspan="3">Total {handover.item_count} barang</th><td class="num" data-label="Berat">{grams(handover.total_weight)} g</td><td class="num" data-label="Nilai">{rupiah(handover.total_amount)}</td><td class="num" data-label="Estimasi murni">{grams2(handover.total_estimate)} g</td></tr></tfoot>
					</table>
				</div>
			</div>

			{#if handover.status === 'done'}
				<div class="page-panel">
					<h2>Hasil pengolahan</h2>
					<dl class="meta result">
						<div><dt>Tanggal selesai</dt><dd>{day(handover.finished_on!)}</dd></div>
						<div><dt>Berat hasil murni</dt><dd class="num-left">{grams(handover.fine_weight!)} gram</dd></div>
						<div><dt>Selisih vs estimasi</dt><dd class="num-left">{signed(subtractDecimals(handover.fine_weight!, handover.total_estimate))} gram</dd></div>
						<div><dt>Masuk stok</dt><dd>{handover.result_stock_name ? `${handover.result_stock_name} (${handover.result_stock_unit})` : 'Tidak dimasukkan ke stok'}</dd></div>
						{#if handover.result_note}<div class="wide"><dt>Keterangan</dt><dd>{handover.result_note}</dd></div>{/if}
						<div class="wide"><dt>Dicatat</dt><dd>{handover.result_by_name}, {wib(handover.result_at!)}</dd></div>
					</dl>
				</div>
			{:else if handover.status === 'cancelled'}
				<div class="page-panel cancelled-panel">
					<h2>Dibatalkan</h2>
					<p>{handover.cancel_reason}</p>
					<p class="sub">Oleh {handover.cancelled_by_name}, {wib(handover.cancelled_at!)}. Barangnya kembali ke Barang masuk dan dapat diserahkan lagi.</p>
				</div>
			{:else}
				<div class="page-panel">
					<h2>Catat hasil pengolahan</h2>
					<p class="lead-text">Isi setelah barang selesai diolah. Hasil dicatat sekali dan tidak dapat diubah; estimasi murni {grams2(handover.total_estimate)} gram.</p>
					<form class="result-form" onsubmit={(event) => { event.preventDefault(); void openReview(); }}>
						<label>Tanggal selesai<input type="date" min={createdOn} max={today} bind:value={finishedOn} disabled={reviewing || saving} required /></label>
						<label>Berat hasil murni (gram)<input inputmode="decimal" maxlength="12" bind:value={fineWeight} disabled={reviewing || saving} required /></label>
						<div class="difference" aria-live="polite"><span>Selisih vs estimasi</span><strong>{difference ? `${signed(difference)} gram` : '—'}</strong></div>
						<label class="wide"><span>Masukkan ke stok <span class="optional">(opsional)</span></span>
							<select bind:value={stockId} disabled={reviewing || saving}>
								<option value="">Tidak dimasukkan ke stok</option>
								{#each choices as stock (stock.id)}<option value={stock.id}>{stock.name} (saldo {grams(stock.balance)} {stock.unit})</option>{/each}
							</select>
						</label>
						{#if chosenStock && !/^(g|gr|gram)$/i.test(chosenStock.unit.trim())}<p class="wide hint warn">Satuan {chosenStock.name} adalah {chosenStock.unit}, bukan gram. Berat hasil tetap masuk sebagai {grams(weight ?? '0')} {chosenStock.unit}.</p>{/if}
						<label class="wide"><span>Keterangan <span class="optional">(opsional)</span></span><input maxlength="500" bind:value={resultNote} disabled={reviewing || saving} /></label>
						{#if resultError && !reviewing}<p class="error wide" role="alert">{resultError}</p>{/if}
						{#if !reviewing}<div class="actions wide"><button>Tinjau hasil</button></div>{/if}
					</form>
					{#if reviewing}
						<div class="review-box" role="region" aria-labelledby="result-review">
							<h3 id="result-review" tabindex="-1" bind:this={reviewHeading}>Tinjau hasil</h3>
							<p>Tanggal selesai {day(finishedOn)}, berat hasil murni <strong>{grams(weight!)} gram</strong> ({signed(difference!)} gram dari estimasi). {chosenStock ? `${grams(weight!)} ${chosenStock.unit} masuk ke stok ${chosenStock.name}, saldo menjadi ${grams(String(Number(chosenStock.balance) + Number(weight)))} ${chosenStock.unit}.` : 'Tidak dimasukkan ke stok.'} Hasil tidak dapat diubah setelah disimpan.</p>
							{#if resultError}<p class="error" role="alert">{resultError}</p>{/if}
							<div class="actions"><button disabled={saving} onclick={saveResult}>{saving ? 'Menyimpan…' : 'Simpan hasil'}</button><button type="button" class="secondary" disabled={saving} onclick={() => { reviewing = false; resultError = ''; }}>Kembali ubah</button></div>
						</div>
					{/if}
				</div>

				<div class="page-panel cancel-panel">
					<h2>Batalkan serah terima</h2>
					{#if !cancelling}
						<p class="lead-text">Bila barang tidak jadi diolah. Barangnya kembali ke Barang masuk; nomor {handover.number} tetap tercatat sebagai dibatalkan.</p>
						<button type="button" class="secondary" onclick={openCancel}>Batalkan serah terima</button>
					{:else}
						<form class="cancel-form" onsubmit={(event) => { event.preventDefault(); void cancel(); }}>
							<label>Alasan pembatalan<input bind:this={cancelInput} maxlength="500" bind:value={cancelReason} disabled={cancelBusy} /></label>
							{#if cancelError}<p class="error" role="alert">{cancelError}</p>{/if}
							<div class="actions"><button class="danger" disabled={cancelBusy}>{cancelBusy ? 'Membatalkan…' : 'Batalkan serah terima'}</button><button type="button" class="secondary" disabled={cancelBusy} onclick={() => { cancelling = false; cancelReason = ''; cancelError = ''; }}>Tidak jadi</button></div>
						</form>
					{/if}
				</div>
			{/if}
		{/if}
	</section>
</main>

<style>
	:global(*) { box-sizing: border-box; }
	:global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	p { color: #526070; line-height: 1.5; overflow-wrap: anywhere; }
	input:not([type='checkbox']), select { width: 100%; min-height: 48px; padding: 10px 12px; font: inherit; }
	h3 { margin: 0; color: #182332; font-size: 1.05rem; }
	button { min-height: 48px; padding: 10px 18px; border: 0; border-radius: 8px; font: inherit; font-weight: 650; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	button.inline { min-height: 36px; margin-left: 8px; padding: 4px 12px; }
	.admin-workspace.admin-workspace button.danger { background: #8e1e1e; color: #fff; }
	.admin-workspace.admin-workspace button.danger:hover:not(:disabled) { background: #741616; }
	.actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
	.error { border: 1px solid #dca8a8; background: #fff7f7; color: #8e1e1e; }
	.success { border: 1px solid #b9d9c2; background: #eef7f0; color: #22543a; font-weight: 650; }
	.empty a { color: #71520b; font-weight: 650; }
	.back { display: inline-flex; align-items: center; min-height: 44px; margin-bottom: 8px; color: #71520b; font-weight: 650; text-underline-offset: 4px; }
	.title-row { display: flex; flex-wrap: wrap; align-items: baseline; gap: 10px 16px; }
	.title-row h1 { font-variant-numeric: tabular-nums; }
	.title-row + p { margin: 10px 0 0; padding-bottom: 24px; border-bottom: 1px solid #e9e1d2; }
	.pill { display: inline-block; padding: 4px 12px; border-radius: 99px; font-size: .85rem; font-weight: 700; white-space: nowrap; }
	.pill.open { background: #f6ecd0; color: #6a4b05; }
	.pill.done { background: #e3f1e7; color: #1d5c37; }
	.pill.cancelled { background: #efe9da; color: #4a5563; }
	.page-panel { margin-top: 24px; }
	.page-panel > h2 { margin: 0 0 8px; }
	.lead-text { margin: 0 0 16px; }
	.button-link { display: inline-flex; align-items: center; min-height: 48px; padding: 10px 18px; border-radius: 8px; background: #182332; color: #fff; font-weight: 650; text-decoration: none; white-space: nowrap; }
	.button-link:hover { background: #26354a; }
	.button-link:focus-visible { outline: 3px solid #9b7110; outline-offset: 3px; }

	.meta { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px 24px; margin: 0 0 20px; }
	.meta .wide { grid-column: 1 / -1; }
	.meta dt { color: #6b7684; font-size: .78rem; font-weight: 700; }
	.meta dd { margin: 2px 0 0; color: #182332; font-weight: 650; overflow-wrap: anywhere; }
	.meta.result dd.num-left { font-size: 1.15rem; font-variant-numeric: tabular-nums; }
	.num { text-align: right !important; white-space: nowrap; font-variant-numeric: tabular-nums; }
	.karat { white-space: nowrap; }
	.item strong { display: block; font-weight: 650; }
	.sub { display: block; color: #526070; font-size: .8rem; }
	.items tfoot th, .items tfoot td { background: #f6efe0; color: #182332; font-weight: 700; }

	.result-form { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); align-items: end; gap: 14px 20px; }
	.result-form .wide { grid-column: 1 / -1; }
	.result-form label, .cancel-form label { display: grid; gap: 6px; color: #202b3a; font-weight: 650; }
	.optional { color: #6b7684; font-weight: 500; }
	.difference { display: grid; gap: 4px; min-height: 48px; padding: 8px 14px; border-radius: 8px; background: #f6efe0; }
	.difference span { color: #526070; font-size: .8rem; font-weight: 650; }
	.difference strong { color: #182332; font-variant-numeric: tabular-nums; }
	.hint { margin: -4px 0 0; font-size: .875rem; }
	.hint.warn { padding: 10px 12px; border-radius: 8px; background: #f6ecd0; color: #4d3808; }
	.review-box { display: grid; gap: 12px; margin-top: 20px; padding: 18px; border: 1px solid #e2c873; border-radius: 12px; background: #fdf7e7; }
	.review-box p { margin: 0; color: #4d3808; }
	.review-box p strong { color: #182332; }
	.review-box h3:focus-visible { outline: 3px solid #9b7110; outline-offset: 4px; border-radius: 4px; }
	.cancel-form { display: grid; gap: 12px; max-width: 40rem; }
	.cancelled-panel p:first-of-type { color: #182332; font-weight: 650; }

	@container admin-content (max-width: 760px) {
		.meta, .result-form { grid-template-columns: minmax(0, 1fr); }
		/* Items as cards: number and item on top, the figures as labelled lines; the total likewise. */
		.items thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
		.items, .items tbody, .items tfoot { display: block; }
		.items tr { display: grid; grid-template-columns: 2rem minmax(0, 1fr); gap: 2px 8px; padding: 12px; border-bottom: 1px solid #eeeae2; }
		.admin-workspace.admin-workspace .items :is(td, th) { padding: 0; border: 0; text-align: left; }
		.items td.pos { grid-row: 1 / span 5; text-align: left !important; }
		.items td.num:not(.pos) { grid-column: 2; display: flex; justify-content: space-between; gap: 12px; }
		.items td.karat { grid-column: 2; display: flex; justify-content: space-between; gap: 12px; }
		.items td[data-label]::before { content: attr(data-label); color: #526070; font-size: .8rem; font-weight: 600; }
		.items tfoot tr { background: #f6efe0; }
		.items tfoot th { grid-column: 1 / -1; }
		.items tfoot td.num { grid-column: 1 / -1 !important; }
	}
</style>
