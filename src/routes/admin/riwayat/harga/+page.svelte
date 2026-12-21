<script lang="ts">
	import '#lib/admin-workspace.css';
	import '../riwayat.css';
	import { onMount, tick } from 'svelte';
	import { formatAmount } from '../../../tv/price-format';
	import PriceGroups from '../../harga/PriceGroups.svelte';
	import { changeSummary, rowKey, summaryText } from '../../harga/price-groups';
	import { graphql } from '../riwayat';
	type Entry = { name: string; unit: string; amount: string };
	// Inputs of an earlier layout carry lmBuyback/lmSell instead of the per gram lists.
	type StoredInputs = { jewelryBuyback: string; jewelryPure: string; sellPerGram?: string[] | null; buybackPerGram?: string[] | null; otherPrices?: string[] | null; lmBuyback?: string | null; lmSell?: string | null };
	// previous_entries: the list of the publication before it, to show what changed (none for the oldest).
	type Publication = { id: string; published_at: string; publisher_name: string; entries: Entry[]; previous_entries: Entry[] | null; inputs: StoredInputs | null };

	const wib = (value: string) => `${new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })} WIB`;
	const wibDay = (value: string) => new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
	const wibTime = (value: string) => `pukul ${new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' })} WIB`;
	const shown = (amount: string) => `Rp ${formatAmount(amount)}`;

	let currentId = $state<string | null>(null);
	let publications = $state<Publication[]>([]), cursors = $state<(string | null)[]>([null]);
	let nextCursor = $state<string | null>(null), loading = $state(true), loadError = $state('');
	let request = 0;
	const inputFields = 'inputs { jewelryBuyback jewelryPure sellPerGram buybackPerGram otherPrices lmBuyback lmSell }';
	async function load(next: (string | null)[]) {
		const mine = ++request;
		loading = true; loadError = '';
		try {
			const [history, current] = await Promise.all([
				graphql<{ adminReferencePriceHistory: { publications: Publication[]; nextCursor: string | null } }>(`query($after: ID) { adminReferencePriceHistory(after: $after) { publications { id published_at publisher_name entries { name unit amount } previous_entries { name unit amount } ${inputFields} } nextCursor } }`, { after: next[next.length - 1] }),
				graphql<{ adminReferencePrices: { id: string } | null }>('{ adminReferencePrices { id } }')
			]);
			if (mine !== request) return;
			publications = history.adminReferencePriceHistory.publications; nextCursor = history.adminReferencePriceHistory.nextCursor; cursors = next;
			currentId = current.adminReferencePrices?.id ?? null;
		} catch { if (mine === request) { publications = []; nextCursor = null; loadError = 'Riwayat harga tidak dapat dimuat. Periksa koneksi dan coba lagi.'; } }
		finally { if (mine === request) loading = false; }
	}

	// "Lihat" opens one publication in a side drawer, compared with the one before it.
	let drawer = $state<HTMLDialogElement>();
	let viewing = $state<Publication | null>(null), viewingAll = $state(false);
	let viewingHeading = $state<HTMLHeadingElement>();
	async function view(publication: Publication) {
		viewing = publication; viewingAll = !publication.previous_entries;
		if (!drawer?.open) drawer?.showModal();
		await tick(); viewingHeading?.focus();
	}
	const historyEntry = (publication: Publication, name: string) => publication.entries.find((entry) => entry.name.trim().toLowerCase() === name.toLowerCase()) ?? null;
	const topBuyback = (publication: Publication) => publication.entries.find((entry) => /^buyback lm /i.test(entry.name.trim())) ?? null;
	const removedFrom = (publication: Publication) => (publication.previous_entries ?? []).filter((old) => !publication.entries.some((entry) => rowKey(entry) === rowKey(old)));
	onMount(() => { void load([null]); });
</script>

<svelte:head><title>Riwayat harga acuan — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main>
	<section class="admin-workspace riwayat">
		<h1>Riwayat harga acuan</h1>
		<p>Satu baris per terbitan harga, dengan perubahannya dibanding terbitan sebelumnya. Lihat membuka daftar lengkapnya. Nama penerbit mengikuti nama akun saat ini. Untuk menerbitkan harga baru, buka Harga acuan.</p>

		<div class="page-panel history-panel"><div class="panel-heading"><div><h2>Terbitan harga</h2><p>Terbaru lebih dulu, 20 terbitan per halaman.</p></div><button type="button" class="secondary" disabled={loading} onclick={() => load([null])}>Muat ulang</button></div>
		{#if loadError}<p class="error" role="alert">{loadError}</p>{:else if loading}<p>Memuat riwayat…</p>{:else if publications.length === 0}<p class="empty">Belum ada publikasi harga.</p>{:else}
			<div class="table-wrap"><table class="price-history">
				<thead><tr><th scope="col">Waktu</th><th scope="col">Penerbit</th><th scope="col" class="num">Buyback perhiasan</th><th scope="col" class="num">99,99%</th><th scope="col" class="num">Jual LM 1 gr</th><th scope="col" class="num">Buyback LM teratas</th><th scope="col">Perubahan</th><th scope="col"><span class="sr-only">Lihat</span></th></tr></thead>
				<tbody>{#each publications as publication (publication.id)}
					{@const sell1 = historyEntry(publication, 'Jual LM 1 gr')}
					{@const top = topBuyback(publication)}
					<tr class:live-row={publication.id === currentId}>
						<td data-label="Waktu"><strong class="day">{wibDay(publication.published_at)}</strong><small>{wibTime(publication.published_at)}</small>{#if publication.id === currentId}{" "}<span class="live">Berlaku</span>{/if}</td>
						<td data-label="Penerbit">{publication.publisher_name}</td>
						<td data-label="Buyback perhiasan" class="num">{publication.inputs?.jewelryBuyback ? shown(publication.inputs.jewelryBuyback) : '—'}</td>
						<td data-label="99,99%" class="num">{publication.inputs?.jewelryPure ? shown(publication.inputs.jewelryPure) : '—'}</td>
						<td data-label="Jual LM 1 gr" class="num">{sell1 ? shown(sell1.amount) : '—'}</td>
						<td data-label="Buyback LM teratas" class="num">{#if top}{shown(top.amount)}<small>{top.name.trim().replace(/^buyback lm /i, '')}</small>{:else}—{/if}</td>
						<td data-label="Perubahan">{publication.previous_entries ? summaryText(changeSummary(publication.entries, publication.previous_entries)) : 'Terbitan pertama'}</td>
						<td class="view-cell"><button class="secondary small" aria-label={`Lihat terbitan ${wib(publication.published_at)}`} onclick={() => view(publication)}>Lihat</button></td>
					</tr>
				{/each}</tbody>
			</table></div>
		{/if}
		{#if cursors.length > 1 || nextCursor}<nav class="pages" aria-label="Halaman riwayat harga"><button type="button" class="secondary" disabled={loading || cursors.length === 1} onclick={() => load(cursors.slice(0, -1))}>Halaman sebelumnya</button><span>Halaman {cursors.length}</span><button type="button" class="secondary" disabled={loading || !nextCursor} onclick={() => nextCursor && load([...cursors, nextCursor])}>Halaman berikutnya</button></nav>{/if}
		</div>

		<!-- One publication of the history, compared with the one before it. -->
		<dialog class="drawer" bind:this={drawer} aria-labelledby="publication-title" onclose={() => viewing = null} onclick={(event) => { if (event.target === drawer) drawer?.close(); }}>
			{#if viewing}{@const removed = removedFrom(viewing)}
				<div class="drawer-body">
					<div class="drawer-head"><div><span class="eyebrow">Riwayat publikasi</span><h2 id="publication-title" bind:this={viewingHeading} tabindex="-1">{wib(viewing.published_at)}</h2>
						<p>Oleh {viewing.publisher_name}{#if viewing.id === currentId}{" "}<span class="live">Berlaku</span>{/if}</p></div>
						<button type="button" class="secondary close" aria-label="Tutup riwayat" onclick={() => drawer?.close()}>✕</button></div>
					{#if viewing.inputs?.sellPerGram}<p class="history-inputs">Isian harian: buyback perhiasan {shown(viewing.inputs.jewelryBuyback)}, 99,99% {shown(viewing.inputs.jewelryPure)}, harga per gram {viewing.inputs.sellPerGram.length} berat jual dan {viewing.inputs.buybackPerGram?.length ?? 0} jenis buyback logam mulia{#if viewing.inputs.otherPrices?.some(Boolean)}, {viewing.inputs.otherPrices.filter(Boolean).length} harga lainnya{/if}.</p>
					{:else if viewing.inputs}<p class="history-inputs">Susunan sebelumnya. Harga dasar: jual LM {viewing.inputs.lmSell ? shown(viewing.inputs.lmSell) : '—'}, buyback LM {viewing.inputs.lmBuyback ? shown(viewing.inputs.lmBuyback) : '—'}, perhiasan {shown(viewing.inputs.jewelryBuyback)}, 99,99% {shown(viewing.inputs.jewelryPure)}.</p>{:else}<p class="history-inputs">Diisi manual, tanpa rumus.</p>{/if}
					<div class="prices-head"><p class="summary"><strong>{viewing.previous_entries ? summaryText(changeSummary(viewing.entries, viewing.previous_entries)) : 'Terbitan pertama; tidak ada pembanding.'}</strong>{#if viewing.previous_entries}{" "}dibanding terbitan sebelumnya.{/if}</p>
					{#if viewing.previous_entries}<div class="filters" role="group" aria-label="Harga yang ditampilkan"><button type="button" class="secondary chip" aria-pressed={!viewingAll} onclick={() => viewingAll = false}>Hanya yang berubah</button><button type="button" class="secondary chip" aria-pressed={viewingAll} onclick={() => viewingAll = true}>Semua {viewing.entries.length} harga</button></div>{/if}</div>
					<PriceGroups entries={viewing.entries} before={viewing.previous_entries} onlyChanged={!!viewing.previous_entries && !viewingAll} label="harga terbitan ini" />
					{#if removed.length}<h3 class="removed-title">Tidak tampil lagi dibanding terbitan sebelumnya</h3><PriceGroups entries={removed} label="harga yang tidak tampil lagi" />{/if}
				</div>
			{/if}
		</dialog>
	</section>
</main>

<style>
	:global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
	.live { padding: 2px 10px; border-radius: 99px; background: #dcefe0; color: #22543a; font: 700 .75rem 'Safar Manrope', system-ui, sans-serif; white-space: nowrap; }
	/* One row per publication; cards on a narrow page. */
	.price-history { min-width: 0; }
	.price-history th.num, .price-history td.num { text-align: right; white-space: nowrap; }
	.admin-workspace .price-history th.num { white-space: normal; }
	.price-history td { vertical-align: top; color: #1a1a1a; font-size: .875rem; }
	.price-history td strong { font-weight: 650; }
	.price-history td small { display: block; color: #526070; font-size: .72rem; }
	.price-history td strong.day { white-space: nowrap; }
	.admin-workspace .price-history :is(th, td) { padding: 12px 10px; }
	.admin-workspace .price-history :is(th, td):first-child { padding-left: 16px; }
	.admin-workspace .price-history :is(th, td):last-child { padding-right: 16px; }
	.price-history td[data-label="Perubahan"] { min-width: 9.5rem; }
	.price-history tr.live-row td { background: #fbfaf4; }
	.view-cell { width: 1%; text-align: right; }
	.admin-workspace .view-cell button.small { min-height: 40px; padding: 6px 14px; font-size: .875rem; }
	@container admin-content (max-width: 900px) {
		.admin-workspace .price-history thead { display: none; }
		.admin-workspace .price-history, .admin-workspace .price-history tbody { display: block; }
		.admin-workspace .price-history tr { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 16px; padding: 14px 16px; border-bottom: 1px solid #eeeae2; }
		.admin-workspace .price-history tr.live-row { background: #fbfaf4; }
		.admin-workspace .price-history tr :is(td, td.num) { display: block; min-width: 0; padding: 0; border: 0; background: none; text-align: left !important; }
		.admin-workspace .price-history td[data-label]::before { content: attr(data-label); display: block; color: #526070; font-size: .72rem; font-weight: 650; }
		.admin-workspace .price-history td:first-child { grid-column: 1 / -1; }
		.admin-workspace .price-history .view-cell { grid-column: 1 / -1; width: auto; text-align: left; }
	}
	/* One publication: a side drawer, a sheet from the bottom on phones. */
	.drawer { position: fixed; inset: 0 0 0 auto; width: min(820px, 100vw); max-width: none; height: 100dvh; max-height: none; margin: 0; padding: 0; border: 0; border-left: 1px solid #e0d5c1; background: #fbf8f1; color: #1a1a1a; box-shadow: -12px 0 32px rgb(15 23 35 / .18); }
	.drawer::backdrop { background: rgb(15 23 35 / .45); }
	.drawer-body { padding: 24px clamp(18px, 3vw, 32px) 40px; }
	.drawer-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; margin-bottom: 12px; }
	.drawer-head h2 { margin: 2px 0 0; font-size: 1.4rem; }
	.drawer-head h2:focus { outline: none; }
	.drawer-head p { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 4px 0 0; }
	.eyebrow { color: #765713; font-size: .75rem; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; }
	.close { min-width: 48px; padding: 8px 12px; font-size: 1.1rem; line-height: 1; }
	.history-inputs { margin: 0 0 12px; font-size: .8rem; }
	.prices-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; margin-bottom: 10px; }
	.summary { margin: 0; font-size: .875rem; }
	.summary strong { color: #182332; }
	.filters { display: flex; flex-wrap: wrap; gap: 6px; }
	.chip { min-height: 40px; padding: 4px 14px; border-radius: 99px; font-size: .85rem; font-weight: 600; }
	.admin-workspace .chip.secondary[aria-pressed='true'] { border-color: #182332; background: #182332; color: #fff9ef; }
	.removed-title { margin: 20px 0 10px; color: #182332; font: 700 1.05rem 'Safar Playfair', Georgia, serif; }
	@media (max-width: 640px) { .drawer { inset: auto 0 0 0; width: 100vw; height: 92dvh; border-left: 0; border-top: 1px solid #e0d5c1; border-radius: 16px 16px 0 0; } }
</style>
