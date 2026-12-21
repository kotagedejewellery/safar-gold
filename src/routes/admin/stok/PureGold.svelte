<script lang="ts">
	import { tick } from 'svelte';
	import { formatAmount } from '../../tv/price-format';
	import { readDecimal, subtractDecimals, sumDecimals } from '../../../lib/processing';
	import { graphql, RequestError, wib } from './processing-client';

	type Row = { key: string; item_id: string | null; balance: string; version: string; unit: string };
	type Item = { id: string; name: string; unit: string; balance: string; catalog_key: string | null };
	let { row, price, publishedAt, locked = false, chosenId = null, onChoose, onSaved, onStale }: {
		row: Row | null; price: string | null; publishedAt: string | null; locked?: boolean; chosenId?: string | null;
		onChoose: (item: Item) => void; onSaved: () => Promise<void>; onStale: () => Promise<void>;
	} = $props();

	// Fine gold, in gram: it comes in with the results of Serah terima pengolahan. Here it leaves (sold to a refinery,
	// traded with a supplier, used in production) or is weighed again; each is reviewed, then saved as one batch.
	let mode = $state<'out' | 'count' | null>(null), amount = $state(''), reason = $state('');
	let reviewing = $state(false), saving = $state(false), formError = $state(''), notice = $state(''), batchId: string | null = null;
	let formHeading = $state<HTMLElement | null>(null), reviewHeading = $state<HTMLElement | null>(null);

	const balance = $derived(row?.balance ?? '0');
	const grams = (value: string) => formatAmount(value);
	const today = () => new Date().toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', year: 'numeric' });
	// Value at the fine-gold buyback price per gram, rounded down to the rupiah.
	const value = $derived.by(() => {
		if (!price) return null;
		const [whole, part = ''] = balance.split('.'), digits = part.slice(0, 4).padEnd(4, '0');
		return ((BigInt(whole + digits) * BigInt(price)) / 10000n).toString();
	});
	const typed = $derived(readDecimal(amount, 4));
	const after = $derived(typed === null ? null : mode === 'out' ? subtractDecimals(balance, typed) : typed);
	const change = $derived(after === null ? null : subtractDecimals(after, balance));
	const signed = (text: string) => (text.startsWith('-') ? `−${grams(text.slice(1))}` : text === '0' ? '0' : `+${grams(text)}`);
	const dirty = $derived(mode !== null && (amount.trim() !== '' || (mode === 'out' && reason.trim() !== '')));

	async function open(next: 'out' | 'count') {
		mode = next; amount = ''; reason = next === 'count' ? `Timbang ulang ${today()}` : ''; reviewing = false; formError = ''; notice = ''; batchId = null;
		await tick(); formHeading?.focus();
	}
	function close() { mode = null; amount = ''; reason = ''; reviewing = false; formError = ''; batchId = null; }
	async function review() {
		formError = '';
		if (typed === null || (mode === 'out' && sumDecimals([typed]) === '0')) { formError = mode === 'out' ? 'Isi berat yang keluar dalam gram, lebih dari 0 (paling banyak 4 desimal).' : 'Isi berat hasil timbang dalam gram (paling banyak 4 desimal; 0 bila habis).'; return; }
		if (mode === 'out' && after!.startsWith('-')) { formError = `Berat keluar melebihi saldo (${grams(balance)} gram).`; return; }
		if (reason.trim().length < 3) { formError = mode === 'out' ? 'Tulis keperluannya, misalnya dijual ke pabrik (minimal 3 karakter).' : 'Tulis catatan timbang ulang (minimal 3 karakter).'; return; }
		reviewing = true; batchId = null;
		await tick(); reviewHeading?.focus();
	}
	async function save() {
		if (saving || !mode || typed === null) return;
		saving = true; formError = ''; batchId ??= crypto.randomUUID();
		// Kept before the form is cleared: the notice reads them after saving.
		const savedMode = mode, moved = change, amountSaved = typed;
		try {
			await graphql('mutation($input: StockBatchInput!) { saveStockBatch(input: $input) { id changed } }', { input: { id: batchId, mode, reason: reason.trim(), lines: [{ key: row?.key ?? 'pure', quantity: typed, expectedVersion: row?.version ?? '0' }] } });
			close();
			notice = savedMode === 'out' ? `Emas murni keluar ${grams(amountSaved)} gram dicatat.` : moved === '0' ? 'Timbang ulang dicatat: berat sudah cocok.' : `Timbang ulang dicatat: saldo disesuaikan ${signed(moved!)} gram.`;
			await onSaved();
		} catch (error) {
			const code = error instanceof RequestError ? error.code : null;
			if (code === 'STOCK_CHANGED' || code === 'STOCK_INSUFFICIENT') { reviewing = false; batchId = null; await onStale(); formError = 'Saldo berubah sejak ditinjau, misalnya karena hasil pengolahan baru. Saldo terbaru sudah dimuat; periksa lalu tinjau lagi.'; }
			else if (code === 'BATCH_UNAVAILABLE') { reviewing = false; batchId = null; formError = 'Permintaan ini tidak dapat dipakai lagi. Tinjau ulang lalu simpan.'; }
			else formError = 'Belum dapat dipastikan tersimpan. Coba lagi; menyimpan lagi tidak mencatat dua kali.';
		} finally { saving = false; }
	}
</script>

<div class="page-panel pure" class:chosen={chosenId !== null && row?.item_id === chosenId} data-unsaved={dirty}>
	<div class="panel-heading">
		<div><h2>Emas murni</h2><p>Masuk dari hasil Serah terima pengolahan. Saldo dalam gram.</p></div>
		{#if !mode}<div class="heading-actions">
			<button type="button" disabled={locked || !row || balance === '0'} onclick={() => open('out')}>Catat keluar</button>
			<button type="button" class="secondary" disabled={locked || !row} onclick={() => open('count')}>Timbang ulang</button>
			{#if row?.item_id}<button type="button" class="secondary" disabled={locked} onclick={() => row?.item_id && onChoose({ id: row.item_id, name: 'Emas murni', unit: 'gram', balance, catalog_key: row.key })}>Riwayat</button>{/if}
		</div>{/if}
	</div>
	{#if notice}<p class="message ok" role="status">{notice}</p>{/if}
	<dl class="figures">
		<div><dt>Saldo</dt><dd>{grams(balance)} gram</dd></div>
		<div><dt>Nilai acuan</dt><dd>{value !== null ? `Rp ${formatAmount(value)}` : '—'}</dd><dd class="sub">{price ? `K24 99,99% Rp ${formatAmount(price)} per gram${publishedAt ? `, terbitan ${wib(publishedAt)}` : ''}` : 'Belum ada harga K24 99,99% yang terbit'}</dd></div>
	</dl>
	{#if mode}
		<form class="pure-form" onsubmit={(event) => { event.preventDefault(); void review(); }}>
			<h3 tabindex="-1" bind:this={formHeading}>{mode === 'out' ? 'Catat emas murni keluar' : 'Timbang ulang emas murni'}</h3>
			<p class="hint">{mode === 'out' ? 'Isi berat yang keluar dan keperluannya.' : 'Isi berat hasil timbang. Selisih dengan saldo dicatat sebagai pergerakan opname.'}</p>
			<label>{mode === 'out' ? 'Berat keluar' : 'Berat hasil timbang'}<span class="field"><input inputmode="decimal" maxlength="12" bind:value={amount} disabled={reviewing || saving} aria-invalid={amount.trim() !== '' && typed === null ? 'true' : undefined} /><span class="unit" aria-hidden="true">gram</span></span></label>
			{#if after !== null && !after.startsWith('-')}<p class="after" role="status">Saldo sesudah: <strong>{grams(after)} gram</strong> <span class="delta" class:down={change?.startsWith('-')} class:same={change === '0'}>{change === '0' ? 'cocok' : signed(change!)}</span></p>{/if}
			<label>{mode === 'out' ? 'Keperluan' : 'Catatan'}<input maxlength="500" bind:value={reason} disabled={reviewing || saving} list={mode === 'out' ? 'pure-out-purposes' : undefined} placeholder={mode === 'out' ? 'Contoh: Dijual ke pabrik' : ''} /></label>
			<datalist id="pure-out-purposes"><option value="Dijual ke pabrik"></option><option value="Ditukar logam mulia ke supplier"></option><option value="Dipakai produksi"></option></datalist>
			{#if formError && !reviewing}<p class="message" role="alert">{formError}</p>{/if}
			{#if !reviewing}<div class="actions"><button>Tinjau</button><button type="button" class="secondary" onclick={close}>Batal</button></div>{/if}
		</form>
		{#if reviewing && after !== null}
			<section class="review-box" aria-labelledby="pure-review">
				<h3 id="pure-review" tabindex="-1" bind:this={reviewHeading}>{mode === 'out' ? 'Tinjau emas murni keluar' : 'Tinjau timbang ulang'}</h3>
				<p class="figures-line">{grams(balance)} → <strong>{grams(after)} gram</strong> <span class="delta" class:down={change?.startsWith('-')} class:same={change === '0'}>{change === '0' ? 'cocok' : signed(change!)}</span></p>
				<p>{mode === 'out' ? 'Keperluan' : 'Catatan'}: “{reason.trim()}”. Saldo dicek lagi saat disimpan; bila sudah berubah, tidak ada yang tersimpan.</p>
				{#if formError}<p class="message" role="alert">{formError}</p>{/if}
				<div class="actions"><button disabled={saving} onclick={save}>{saving ? 'Menyimpan…' : mode === 'out' ? 'Simpan emas murni keluar' : 'Simpan timbang ulang'}</button><button type="button" class="secondary" disabled={saving} onclick={() => { reviewing = false; formError = ''; }}>Kembali ubah</button></div>
			</section>
		{/if}
	{/if}
</div>

<style>
	.pure { margin-top: 24px; }
	.pure.chosen { border-color: #d9b96a; }
	button { min-height: 48px; padding: 10px 18px; border-radius: 8px; font: inherit; font-weight: 650; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	.heading-actions { display: flex; flex-wrap: wrap; gap: 10px; }
	.figures { display: grid; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); gap: 12px; margin: 0; }
	.figures > div { padding: 14px 16px; border: 1px solid #eeeae2; border-radius: 10px; background: #fff; }
	.figures dt { color: #526070; font-size: .85rem; font-weight: 600; }
	.figures dd { margin: 4px 0 0; color: #182332; font-size: 1.35rem; font-weight: 700; font-variant-numeric: tabular-nums; }
	.figures dd.sub, .sub { color: #526070; font-size: .8rem; font-weight: 500; }
	/* The weight and the purpose or note sit side by side when the workspace is wide; the weight stays short. */
	.pure-form { display: grid; gap: 12px; margin-top: 18px; }
	@container admin-content (min-width: 720px) {
		.pure-form { grid-template-columns: minmax(0, 20rem) minmax(0, 1fr); grid-auto-flow: dense; column-gap: 16px; }
		.pure-form > :not(label) { grid-column: 1 / -1; }
	}
	.pure-form h3 { justify-self: start; margin: 0; color: #182332; font-size: 1.1rem; }
	.pure-form h3:focus-visible, .review-box h3:focus-visible { outline: 3px solid #9b7110; outline-offset: 4px; border-radius: 4px; }
	.hint { margin: 0; color: #526070; }
	.pure-form label { display: grid; gap: 6px; font-weight: 600; }
	.pure-form input { width: 100%; min-height: 48px; padding: 10px 12px; font: inherit; }
	.field { position: relative; display: block; }
	.field input { padding-right: 64px; text-align: right; font-variant-numeric: tabular-nums; }
	.field input[aria-invalid='true'] { border: 2px solid #b42318; background: #fff8f7; }
	.field .unit { position: absolute; top: 50%; right: 12px; transform: translateY(-50%); color: #6b7684; font-size: .85rem; font-weight: 500; pointer-events: none; }
	.after { margin: -4px 0 0; color: #3f4b5a; }
	.after strong, .figures-line strong { color: #182332; font-variant-numeric: tabular-nums; }
	.delta { display: inline-block; margin-left: 6px; padding: 1px 8px; border-radius: 99px; background: #dcefe0; color: #22543a; font-size: .78rem; font-weight: 700; }
	.delta.down { background: #f3e3d3; color: #6a3b12; } .delta.same { background: #efe9da; color: #3f4b5a; }
	.actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
	.review-box { display: grid; gap: 12px; margin-top: 16px; padding: 18px; border: 1px solid #e2c873; border-radius: 12px; background: #fdf7e7; }
	.review-box h3 { justify-self: start; margin: 0; color: #182332; font-size: 1.05rem; }
	.review-box p { margin: 0; color: #4d3808; }
	.figures-line { font-size: 1.1rem; }
	.message { padding: 12px 14px; border: 1px solid #dca8a8; border-radius: 8px; background: #fff7f7; color: #8e1e1e; }
	.message.ok { border-color: #b9d9c2; background: #eef7f0; color: #22543a; font-weight: 650; }
</style>
