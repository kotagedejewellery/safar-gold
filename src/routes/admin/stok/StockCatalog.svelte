<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { formatAmount } from '../../tv/price-format';
	import { graphql, RequestError, wib } from './processing-client';
	import PureGold from './PureGold.svelte';

	type Row = { key: string; kind: 'lm' | 'pure'; weight: string | null; name: string; unit: string; item_id: string | null; balance: string; version: string; price: string | null; in_price_list: boolean };
	type Item = { id: string; name: string; unit: string; balance: string; catalog_key: string | null };
	type Batch = { id: string; mode: 'in' | 'count' | 'out'; reason: string; created_at: string; actor_name: string; line_count: number; changed: number; pure_only: boolean };
	let { onChoose, onSaved, locked = false, chosenId = null }: { onChoose: (item: Item) => void; onSaved: () => void; locked?: boolean; chosenId?: string | null } = $props();

	// Stock as Harga acuan lists it: one row per logam mulia size, in keping. Stock-in and the physical count (opname)
	// are typed over all sizes at once, reviewed, and saved as one batch. Fine gold (gram) has its own panel.
	let rows = $state<Row[]>([]), publishedAt = $state<string | null>(null), purePrice = $state<string | null>(null), loading = $state(true), loadError = $state('');
	let batches = $state<Batch[]>([]), hideEmpty = $state(false);
	let mode = $state<'in' | 'count' | null>(null), inputs = $state<Record<string, string>>({}), reason = $state('');
	let reviewing = $state(false), saving = $state(false), formError = $state(''), notice = $state(''), batchId: string | null = null;
	let formHeading = $state<HTMLElement | null>(null), reviewHeading = $state<HTMLElement | null>(null);

	const qty = (value: string) => formatAmount(value);
	// Decimal arithmetic on strings with up to 4 decimals (fine gold), exact.
	const scaled = (value: string) => { const [whole, part = ''] = value.replace(',', '.').split('.'); return BigInt(whole + part.padEnd(4, '0')); };
	const unscale = (value: bigint) => { const negative = value < 0n, digits = (negative ? -value : value).toString().padStart(5, '0'); const part = digits.slice(-4).replace(/0+$/, ''); return `${negative ? '-' : ''}${digits.slice(0, -4)}${part ? `.${part}` : ''}`; };
	const label = (row: Row) => (row.kind === 'lm' ? `${row.weight!.replace('.', ',')} gr` : row.name);
	const sizes = $derived(rows.filter((row) => row.kind === 'lm'));
	const pure = $derived(rows.find((row) => row.kind === 'pure') ?? null);
	// Sizes with no stock can be hidden while reading; every size shows while stock is being typed.
	const shownSizes = $derived(hideEmpty && !mode ? sizes.filter((row) => scaled(row.balance) !== 0n || (chosenId !== null && row.item_id === chosenId)) : sizes);
	const modeNames: Record<Batch['mode'], string> = { in: 'Stok masuk', count: 'Opname', out: 'Keluar' };
	// Weights carry at most one decimal. Balances are read as exact decimals (scaled), so a balance stored as "16.0"
	// still adds up; rupiah are rounded to whole rupiah.
	const tenths = (weight: string) => Math.round(Number(weight) * 10);
	const rupiahOf = (row: Row) => (row.price ? (scaled(row.balance) * BigInt(row.price) + 5000n) / 10000n : 0n);
	const totals = $derived({
		pieces: unscale(sizes.reduce((sum, row) => sum + scaled(row.balance), 0n)),
		grams: unscale(sizes.reduce((sum, row) => sum + scaled(row.balance) * BigInt(tenths(row.weight!)), 0n) / 10n),
		value: sizes.reduce((sum, row) => sum + rupiahOf(row), 0n).toString(),
		unpriced: sizes.some((row) => !row.price && scaled(row.balance) !== 0n)
	});
	const valid = (_row: Row, value: string) => /^\d{1,6}$/.test(value) && (mode === 'count' || /[1-9]/.test(value));
	const lines = $derived(sizes.flatMap((row) => {
		const value = (inputs[row.key] ?? '').trim();
		if (!value) return [];
		if (!valid(row, value)) return [{ row, value, problem: true, after: '', change: '' }];
		const after = mode === 'in' ? scaled(row.balance) + scaled(value) : scaled(value);
		return [{ row, value: value.replace(',', '.'), problem: false, after: unscale(after), change: unscale(after - scaled(row.balance)) }];
	}));
	const problems = $derived(lines.filter((line) => line.problem));
	const changes = $derived(lines.filter((line) => !line.problem && line.change !== '0'));
	const dirty = $derived(mode !== null && (lines.length > 0 || reason.trim() !== defaultReason()));
	const signed = (value: string) => (value.startsWith('-') ? `−${qty(value.slice(1))}` : value === '0' ? '0' : `+${qty(value)}`);

	function defaultReason() { return mode === 'count' ? `Opname ${new Date().toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', year: 'numeric' })}` : ''; }
	export async function reload() {
		loading = true; loadError = '';
		try {
			const result = await graphql('{ adminStockCatalog { rows { key kind weight name unit item_id balance version price in_price_list } published_at pure_price } adminStockBatches { id mode reason created_at actor_name line_count changed pure_only } }');
			rows = result.adminStockCatalog.rows; publishedAt = result.adminStockCatalog.published_at; purePrice = result.adminStockCatalog.pure_price; batches = result.adminStockBatches;
		}
		catch { loadError = 'Stok logam mulia tidak dapat dimuat. Periksa koneksi dan muat ulang.'; }
		finally { loading = false; }
	}
	async function open(next: 'in' | 'count') {
		mode = next; inputs = {}; reason = defaultReason(); reviewing = false; formError = ''; notice = ''; batchId = null;
		await tick(); formHeading?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); formHeading?.focus({ preventScroll: true });
	}
	function close() { mode = null; inputs = {}; reason = ''; reviewing = false; formError = ''; batchId = null; }
	async function review() {
		formError = '';
		if (problems.length) { formError = mode === 'in' ? 'Periksa isian yang ditandai: jumlah dalam keping utuh, lebih dari 0, maks. 999.999.' : 'Periksa isian yang ditandai: jumlah dalam keping utuh, maks. 999.999 (0 bila habis).'; return; }
		if (!lines.length) { formError = mode === 'in' ? 'Isi jumlah masuk pada setidaknya satu baris.' : 'Isi jumlah fisik pada setidaknya satu baris yang dihitung.'; return; }
		if (reason.trim().length < 3) { formError = mode === 'in' ? 'Tulis keterangan, misalnya asal kiriman atau nomor faktur (minimal 3 karakter).' : 'Tulis catatan opname (minimal 3 karakter).'; return; }
		reviewing = true; batchId = null;
		await tick(); reviewHeading?.focus();
	}
	async function save() {
		if (saving || !mode) return;
		saving = true; formError = ''; batchId ??= crypto.randomUUID();
		const savedMode = mode, summary = changes.length;
		try {
			await graphql('mutation($input: StockBatchInput!) { saveStockBatch(input: $input) { id changed } }', { input: { id: batchId, mode, reason: reason.trim(), lines: lines.map((line) => ({ key: line.row.key, quantity: line.value, expectedVersion: line.row.version })) } });
			close();
			notice = savedMode === 'in' ? `Stok masuk disimpan untuk ${summary} baris.` : summary ? `Opname disimpan: ${summary} baris disesuaikan, sisanya sudah cocok.` : 'Opname disimpan: semua baris yang dihitung sudah cocok.';
			await reload(); onSaved();
		} catch (error) {
			const code = error instanceof RequestError ? error.code : null;
			if (code === 'STOCK_CHANGED') { reviewing = false; batchId = null; await reload(); formError = 'Saldo berubah sejak ditinjau, misalnya karena penjualan. Saldo terbaru sudah dimuat; periksa lalu tinjau lagi.'; }
			else if (code === 'BATCH_UNAVAILABLE') { reviewing = false; batchId = null; formError = 'Permintaan ini tidak dapat dipakai lagi. Tinjau ulang lalu simpan.'; }
			else formError = 'Belum dapat dipastikan tersimpan. Coba lagi; menyimpan lagi tidak mencatat stok dua kali.';
		} finally { saving = false; }
	}
	onMount(() => { void reload(); });
</script>

<div class="page-panel catalog" data-unsaved={dirty}>
	<div class="panel-heading">
		<div><h2>Logam mulia</h2><p>Ukuran mengikuti Harga acuan{publishedAt ? `; harga jual dari terbitan ${wib(publishedAt)}` : ''}. Saldo dalam keping.</p></div>
		{#if !mode}<div class="heading-actions"><button type="button" disabled={loading || locked} onclick={() => open('in')}>Stok masuk</button><button type="button" class="secondary" disabled={loading || locked} onclick={() => open('count')}>Hitung fisik (opname)</button></div>{/if}
	</div>
	{#if notice}<p class="message ok" role="status">{notice}</p>{/if}
	{#if loadError}<p class="message" role="alert">{loadError} <button type="button" class="secondary small" onclick={reload}>Muat ulang</button></p>
	{:else if loading && !rows.length}<p aria-busy="true">Memuat stok logam mulia…</p>
	{:else}
		{#if mode}
			<div class="form-head">
				<h3 tabindex="-1" bind:this={formHeading}>{mode === 'in' ? 'Stok masuk' : 'Hitung fisik (opname)'}</h3>
				<p>{mode === 'in' ? 'Isi jumlah yang masuk pada ukuran yang datang; kosongkan yang lain.' : 'Isi jumlah fisik yang ada di lemari untuk setiap ukuran yang dihitung. Selisihnya dicatat sebagai pergerakan opname; ukuran yang dikosongkan tidak diubah.'}</p>
			</div>
		{:else if sizes.some((row) => scaled(row.balance) === 0n)}
			<label class="toggle"><input type="checkbox" bind:checked={hideEmpty} /> Sembunyikan ukuran yang kosong</label>
		{/if}
		<div class="table-wrap">
			<table class="catalog-table" class:editing={mode}>
				<thead><tr>
					<th scope="col">Ukuran</th><th scope="col" class="num">Saldo</th>
					{#if mode}<th scope="col" class="input-col">{mode === 'in' ? 'Jumlah masuk' : 'Jumlah fisik'}</th><th scope="col" class="num">Sesudah</th>
					{:else}<th scope="col" class="num">Harga jual</th><th scope="col" class="num">Nilai stok</th><th scope="col"><span class="sr-only">Tindakan</span></th>{/if}
				</tr></thead>
				<tbody>
					{#each shownSizes as row (row.key)}{@render line(row)}{/each}
					<tr class="total"><th scope="row">Total logam mulia{#if shownSizes.length < sizes.length}<span class="sub">termasuk {sizes.length - shownSizes.length} ukuran kosong yang disembunyikan</span>{/if}</th><td class="num" data-label="Saldo">{qty(totals.pieces)} keping · {qty(totals.grams)} gram</td>
						{#if mode}<td class="input-col"></td><td></td>{:else}<td class="spacer"></td><td class="num" data-label="Nilai stok"><span class="value">Rp {qty(totals.value)}<span class="sub">{publishedAt ? `harga jual ${wib(publishedAt)}` : 'belum ada harga terbit'}{totals.unpriced ? '; tanpa ukuran yang belum ada harganya' : ''}</span></span></td><td class="spacer"></td>{/if}</tr>
				</tbody>
			</table>
		</div>
		{#if mode}
			<form class="batch-form" onsubmit={(event) => { event.preventDefault(); void review(); }}>
				<label>{mode === 'in' ? 'Keterangan' : 'Catatan opname'}<input maxlength="500" bind:value={reason} disabled={reviewing || saving} placeholder={mode === 'in' ? 'Contoh: Kiriman Antam, faktur 123' : ''} /></label>
				{#if formError && !reviewing}<p class="message" role="alert">{formError}</p>{/if}
				{#if !reviewing}<div class="actions"><button>{mode === 'in' ? 'Tinjau stok masuk' : 'Tinjau opname'}</button><button type="button" class="secondary" onclick={close}>Batal</button></div>{/if}
			</form>
			{#if reviewing}
				<section class="review-box" aria-labelledby="batch-review">
					<h3 id="batch-review" tabindex="-1" bind:this={reviewHeading}>{mode === 'in' ? 'Tinjau stok masuk' : 'Tinjau opname'}</h3>
					{#if changes.length}
						<ul class="review-lines">{#each changes as change (change.row.key)}<li><span>{label(change.row)}</span><span class="num">{qty(change.row.balance)} → <strong>{qty(change.after)}</strong> {change.row.unit}</span><span class="delta" class:down={change.change.startsWith('-')}>{signed(change.change)}</span></li>{/each}</ul>
					{/if}
					<p>{mode === 'in' ? `${changes.length} baris bertambah.` : `${lines.length} baris dihitung: ${changes.length} disesuaikan${lines.length - changes.length ? `, ${lines.length - changes.length} sudah cocok` : ''}.`} Keterangan: “{reason.trim()}”. Saldo dicek lagi saat disimpan; bila sudah berubah, tidak ada yang tersimpan.</p>
					{#if formError}<p class="message" role="alert">{formError}</p>{/if}
					<div class="actions"><button disabled={saving} onclick={save}>{saving ? 'Menyimpan…' : mode === 'in' ? 'Simpan stok masuk' : 'Simpan opname'}</button><button type="button" class="secondary" disabled={saving} onclick={() => { reviewing = false; formError = ''; }}>Kembali ubah</button></div>
				</section>
			{/if}
		{/if}
		{#if batches.length && !mode}
			<section class="recent" aria-labelledby="recent-batches">
				<h3 id="recent-batches">Catatan terakhir</h3>
				<ul>{#each batches as batch (batch.id)}<li>
					<span class="when">{wib(batch.created_at)}</span>
					<span class="kind">{modeNames[batch.mode]}{batch.pure_only ? ' · emas murni' : ''}</span>
					<span class="what">{batch.reason}</span>
					<span class="rows">{batch.mode === 'count' ? `${batch.line_count} dihitung, ${batch.changed} disesuaikan` : `${batch.changed} baris`} · {batch.actor_name}</span>
				</li>{/each}</ul>
			</section>
		{/if}
	{/if}
</div>

<PureGold row={pure} price={purePrice} {publishedAt} {locked} {chosenId} {onChoose} onSaved={async () => { await reload(); onSaved(); }} onStale={reload} />

{#snippet line(row: Row)}
	{@const entry = lines.find((candidate) => candidate.row.key === row.key)}
	<tr class:chosen={chosenId !== null && row.item_id === chosenId}>
		<th scope="row" class="size">{label(row)}{#if !row.in_price_list}<span class="tag">Tidak ada di Harga acuan</span>{/if}</th>
		<td class="num" data-label="Saldo">{qty(row.balance)} {row.unit}</td>
		{#if mode}
			<td class="input-col"><label class="cell"><span class="sr-only">{mode === 'in' ? 'Jumlah masuk' : 'Jumlah fisik'} {label(row)} ({row.unit})</span><input inputmode="numeric" maxlength="12" bind:value={inputs[row.key]} disabled={reviewing || saving} aria-invalid={entry?.problem ? 'true' : undefined} /><span class="unit" aria-hidden="true">{row.unit}</span></label></td>
			<td class="num after" data-label="Sesudah">{#if entry && !entry.problem}<span>{qty(entry.after)} <span class="delta" class:down={entry.change.startsWith('-')} class:same={entry.change === '0'}>{entry.change === '0' ? 'cocok' : signed(entry.change)}</span></span>{:else}—{/if}</td>
		{:else}
			<td class="num" data-label="Harga jual">{row.price ? `Rp ${qty(row.price)}` : '—'}</td>
			<td class="num" data-label="Nilai stok">{row.price ? `Rp ${qty(rupiahOf(row).toString())}` : '—'}</td>
			<td class="act">{#if row.item_id}<button type="button" class="secondary small" disabled={locked} aria-label={`Riwayat ${row.name}`} onclick={() => onChoose({ id: row.item_id!, name: `LM ${label(row)}`, unit: row.unit, balance: row.balance, catalog_key: row.key })}>Riwayat</button>{/if}</td>
		{/if}
	</tr>
{/snippet}

<style>
	.catalog { container: catalog / inline-size; margin-top: 24px; }
	button { min-height: 48px; padding: 10px 18px; border-radius: 8px; font: inherit; font-weight: 650; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	.batch-form input { width: 100%; min-height: 48px; padding: 10px 12px; font: inherit; }
	.actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
	.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
	.delta.same { background: #efe9da; color: #3f4b5a; }
	.heading-actions { display: flex; flex-wrap: wrap; gap: 10px; }
	.panel-heading p { overflow-wrap: anywhere; }
	.form-head h3 { margin: 0; color: #182332; font-size: 1.1rem; }
	.form-head h3:focus-visible, .review-box h3:focus-visible { outline: 3px solid #9b7110; outline-offset: 4px; border-radius: 4px; }
	.form-head { scroll-margin-top: 96px; } .form-head p { margin: 4px 0 14px; }
	.num { text-align: right !important; white-space: nowrap; font-variant-numeric: tabular-nums; }
	.size { color: #182332; font-weight: 700; white-space: nowrap; }
	.sub { display: block; color: #526070; font-size: .78rem; font-weight: 500; white-space: normal; }
	.value { display: inline-grid; justify-items: end; }
	.tag { display: inline-block; margin-left: 8px; padding: 2px 8px; border-radius: 99px; background: #f6ecd0; color: #6a4b05; font-size: .72rem; font-weight: 700; }
	tr.total th, tr.total td { background: #f6efe0; color: #182332; font-weight: 700; }
	.toggle { display: inline-flex; align-items: center; gap: 8px; margin: 0 0 10px; color: #3f4b5a; font-size: .9rem; font-weight: 600; cursor: pointer; }
	.toggle input { width: 18px; height: 18px; accent-color: #9b7110; }
	.recent { margin-top: 20px; padding-top: 16px; border-top: 1px solid #eeeae2; }
	.recent h3 { margin: 0 0 8px; color: #182332; font-size: 1rem; }
	.recent ul { display: grid; gap: 0; margin: 0; padding: 0; list-style: none; }
	.recent li { display: grid; grid-template-columns: 10.5rem 8.5rem minmax(0, 1fr) auto; align-items: baseline; gap: 4px 14px; padding: 8px 0; border-bottom: 1px dashed #e9e1d2; font-size: .9rem; }
	.recent .when { color: #526070; font-variant-numeric: tabular-nums; } .recent .kind { color: #182332; font-weight: 700; }
	.recent .what { color: #3f4b5a; overflow-wrap: anywhere; } .recent .rows { color: #526070; text-align: right; }
	tr.chosen th, tr.chosen td { background: #fdf6e3; }
	.act { width: 1%; text-align: right; }
	.input-col { width: 11rem; }
	.cell { position: relative; display: block; }
	.cell input { width: 100%; min-height: 44px; padding: 8px 64px 8px 12px; border: 1px solid #bfc6ce; border-radius: 8px; font: inherit; text-align: right; font-variant-numeric: tabular-nums; }
	.cell input[aria-invalid='true'] { border: 2px solid #b42318; background: #fff8f7; }
	.cell .unit { position: absolute; top: 50%; right: 12px; transform: translateY(-50%); color: #6b7684; font-size: .8rem; pointer-events: none; }
	.after { color: #182332; font-weight: 650; }
	.delta { display: inline-block; margin-left: 6px; padding: 1px 8px; border-radius: 99px; background: #dcefe0; color: #22543a; font-size: .78rem; font-weight: 700; }
	.delta.down { background: #f3e3d3; color: #6a3b12; }
	/* Under the full-width table the note field runs across the panel with its buttons beside it; the reviewed lines
	   wrap into columns. Both stack on narrow panels. */
	.batch-form { display: grid; gap: 12px; margin-top: 16px; }
	@container catalog (min-width: 720px) {
		.batch-form { grid-template-columns: minmax(0, 1fr) auto; align-items: end; column-gap: 16px; }
		.batch-form .actions { grid-column: 2; grid-row: 1; }
		.batch-form .message { grid-column: 1 / -1; grid-row: 2; }
		.review-lines { grid-template-columns: repeat(auto-fill, minmax(22rem, 1fr)); }
	}
	.batch-form label { display: grid; gap: 6px; font-weight: 600; }
	.review-box { display: grid; gap: 12px; margin-top: 16px; padding: 18px; border: 1px solid #e2c873; border-radius: 12px; background: #fdf7e7; }
	.review-box h3 { margin: 0; color: #182332; font-size: 1.05rem; }
	.review-box p { margin: 0; color: #4d3808; }
	.review-lines { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
	.review-lines li { display: grid; grid-template-columns: minmax(6rem, auto) 1fr auto; align-items: center; gap: 12px; padding: 8px 12px; border-radius: 8px; background: #fff; color: #182332; font-weight: 650; }
	.review-lines .num { text-align: left !important; font-weight: 500; }
	.small { min-height: 40px; padding: 6px 14px; }
	.message { padding: 12px 14px; border: 1px solid #dca8a8; border-radius: 8px; background: #fff7f7; color: #8e1e1e; }
	.message.ok { border-color: #b9d9c2; background: #eef7f0; color: #22543a; font-weight: 650; }

	@container catalog (max-width: 640px) {
		.catalog-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
		.catalog-table, .catalog-table tbody { display: block; }
		.catalog-table tr { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 12px; padding: 12px; border-bottom: 1px solid #eeeae2; }
		:global(.admin-workspace.admin-workspace) .catalog-table :is(th, td) { padding: 0; border: 0; background: transparent; }
		.catalog-table tr.total { background: #f6efe0; } .catalog-table tr.chosen { background: #fdf6e3; }
		.catalog-table th.size { grid-column: 1; white-space: normal; }
		.catalog-table .tag { margin: 4px 0 0; }
		.catalog-table td.act { grid-column: 2; grid-row: 1; }
		.catalog-table td.num { grid-column: 1 / -1; display: flex; justify-content: space-between; gap: 12px; }
		.catalog-table td.num::before { content: attr(data-label); color: #526070; font-size: .85rem; font-weight: 500; }
		.catalog-table td.spacer, .catalog-table tr.total td.input-col, .catalog-table tr.total td:empty { display: none; }
		.catalog-table td.input-col { grid-column: 1 / -1; width: auto; }
		.review-lines li { grid-template-columns: 1fr auto; } .review-lines .num { grid-column: 1 / -1; grid-row: 2; }
		.recent li { grid-template-columns: 1fr auto; } .recent .what { grid-column: 1 / -1; } .recent .rows { grid-column: 1 / -1; text-align: left; }
	}
</style>
