<script lang="ts">
	import '#lib/admin-workspace.css';
	import { onMount, tick } from 'svelte';
	import { formatAmount } from '../../tv/price-format';
	import { priceSlides } from '../../tv/price-pages';
	import { cleanDisplay, displayChanges, displayProblem, marketItems, priceSecondsRange, queueSecondsRange, type Channel, type MarketChoice, type PriceDisplay } from '../../../lib/price-display';
	import { allKeys, buybackKey, karatKey, karats, otherKey, pureKey, sellKey, tableAmount, weightLabel, type FormulaParameters, type PriceTable } from '../../../lib/reference-price-formula';
	type Saved = { id: string | null; saved_at: string | null; saved_by_name: string | null; settings: PriceDisplay };
	type Row = { key: string; label: string };
	type Group = { id: 'sell' | 'buyback' | 'jewelry' | 'other'; title: string; unit: string; rows: Row[] };
	type Market = { gold: { idr_per_gram: string } | null; antam: { idr_per_gram: string; buyback_idr_per_gram: string | null } | null };

	// Which prices the website and the queue TV show. The numbers stay those published in Harga acuan; a saved choice is
	// in force at once (the website and the TV check every minute), without publishing again. Until something is saved
	// here, the formula's own lists are in force. A change is reviewed against the choice in force before it is saved.
	let formula = $state<FormulaParameters | null>(null);
	let saved = $state<Saved | null>(null), draft = $state<PriceDisplay | null>(null);
	let table = $state<PriceTable | null>(null), manualList = $state(false), market = $state<Market | null>(null);
	let loading = $state(true), loadError = $state(''), busy = $state(false), message = $state(''), error = $state('');
	let attempt: string | null = null, reviewing = $state(false), reviewHeading = $state<HTMLElement | null>(null);
	const channels: { id: Channel; title: string; short: string }[] = [{ id: 'website', title: 'Website', short: 'website' }, { id: 'tv', title: 'TV antrean', short: 'TV' }];

	const groups = $derived<Group[]>(formula ? [
		{ id: 'sell', title: 'Jual logam mulia', unit: 'per keping', rows: formula.weights.map((weight) => ({ key: sellKey(weight), label: weightLabel(weight) })) },
		{ id: 'buyback', title: 'Buyback logam mulia', unit: 'per gram', rows: formula.buybackRows.map((row) => ({ key: buybackKey(row.id), label: row.label })) },
		{ id: 'jewelry', title: 'Buyback perhiasan', unit: 'per gram', rows: [{ key: pureKey, label: formula.pureLabel }, ...karats.map((k) => ({ key: karatKey(k.karat), label: `K${k.karat}` }))] },
		{ id: 'other', title: 'Buyback & jasa lainnya', unit: '', rows: formula.otherRows.map((row) => ({ key: otherKey(row.id), label: `${row.label} (per ${row.unit})` })) }
	].filter((group) => group.rows.length) as Group[] : []);
	const known = $derived(new Set(formula ? allKeys(formula) : []));
	const dirty = $derived(!!draft && !!saved && !!formula && JSON.stringify(cleanDisplay(draft, formula)) !== JSON.stringify(cleanDisplay(saved.settings, formula)));
	const problem = $derived(draft && formula ? displayProblem(draft, formula) : null);
	const rupiah = (value: string) => `Rp ${formatAmount(value)}`;
	const wib = (value: string) => `${new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })} WIB`;
	const marketAmount = (key: keyof MarketChoice) => (key === 'gold' ? market?.gold?.idr_per_gram : key === 'antamBuy' ? market?.antam?.idr_per_gram : market?.antam?.buyback_idr_per_gram) ?? null;
	const marketCount = (channel: Channel) => (draft ? marketItems.filter((item) => draft![channel].market[item.key]).length : 0);
	// The TV's price slides from the chosen rows, and one full turn. Market data sits on the queue slide, not a slide.
	const tvSlides = $derived.by(() => {
		if (!draft) return 0;
		const chosen = new Set(draft.tv.prices), pick = (id: Group['id']) => groups.find((group) => group.id === id)?.rows.filter((row) => chosen.has(row.key)).map((row) => ({ label: row.label, amount: '0' })) ?? [];
		return priceSlides({ sell: pick('sell'), buyback: pick('buyback'), jewelry: pick('jewelry'), other: pick('other') }, []).length;
	});
	const cycleSeconds = $derived(draft ? tvSlides * (draft.tv.queueSeconds + draft.tv.priceSeconds) : 0);
	// What the draft changes, worded for the review card: names in the sheet's order, market rows, slide seconds.
	const rowLabels = $derived(new Map(groups.flatMap((group) => group.rows.map((row) => [row.key, group.id === 'other' ? row.label : `${group.title} ${row.label}`] as const))));
	const changes = $derived(dirty && saved && draft && formula ? displayChanges(saved.settings, draft, formula) : null);
	const marketLabel = (key: keyof MarketChoice) => marketItems.find((item) => item.key === key)!.label;
	const timingLabel = { queueSeconds: 'Lama slide antrean', priceSeconds: 'Lama setiap slide harga' } as const;
	const savedCount = (channel: Channel) => (saved && formula ? cleanDisplay(saved.settings, formula)[channel].prices.length : 0);
	const savedMarket = (channel: Channel) => (saved ? marketItems.filter((item) => saved!.settings[channel].market[item.key]).length : 0);
	// A review closes when the draft is back to the choice in force.
	$effect(() => { if (!dirty) reviewing = false; });
	async function openReview() {
		message = ''; error = '';
		if (problem) { error = problem; return; }
		reviewing = true;
		await tick();
		reviewHeading?.scrollIntoView({ block: 'start', behavior: 'smooth' });
		reviewHeading?.focus({ preventScroll: true });
	}
	const duration = (seconds: number) => (seconds >= 60 ? `${Math.floor(seconds / 60)} menit${seconds % 60 ? ` ${seconds % 60} detik` : ''}` : `${seconds} detik`);

	function setRow(channel: Channel, key: string, on: boolean) {
		if (!draft) return;
		const list = draft[channel].prices.filter((k) => k !== key);
		draft[channel].prices = on ? [...list, key] : list;
	}
	const allOn = (channel: Channel, group: Group) => !!draft && group.rows.every((row) => draft![channel].prices.includes(row.key));
	function toggleGroup(channel: Channel, group: Group) {
		if (!draft) return;
		const others = draft[channel].prices.filter((key) => !group.rows.some((row) => row.key === key));
		draft[channel].prices = allOn(channel, group) ? others : [...others, ...group.rows.map((row) => row.key)];
	}
	// Seconds typed in a field; anything else keeps the field as it is until it reads as a number.
	function setSeconds(field: 'queueSeconds' | 'priceSeconds', value: string) { if (draft && /^\d{1,3}$/.test(value.trim())) draft.tv[field] = Number(value.trim()); }
	const chosenCount = (channel: Channel) => (draft ? draft[channel].prices.filter((key) => known.has(key)).length : 0);
	function reset() { if (saved && formula) draft = cleanDisplay(saved.settings, formula); message = ''; error = ''; attempt = null; reviewing = false; }

	async function graphql(query: string, variables: Record<string, unknown> = {}) {
		const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) });
		const body = await response.json();
		if (!response.ok || body.errors) throw new Error(body.errors?.[0]?.message ?? 'Unavailable');
		return body.data;
	}
	const displayFields = 'id saved_at saved_by_name settings { website { prices market { gold antamBuy antamBuyback } } tv { prices market { gold antamBuy antamBuyback } queueSeconds priceSeconds } }';
	function useSaved(next: Saved) {
		saved = next;
		// Keys of rows no longer in the table (a weight removed or changed in Ubah susunan) are left out of the draft.
		if (formula) draft = cleanDisplay(next.settings, formula);
	}
	async function load() {
		loading = true; loadError = '';
		try {
			const data = await graphql(`query { adminReferenceFormula { parameters { jewelryPercent jewelryRoundTo pureLabel weights buybackRows { id label } otherRows { id label unit } public tv } } adminPriceDisplay { ${displayFields} } adminReferencePrices { price_table { jewelry { key label purity percent amount } sell { weight perGram amount } buyback { id label perGram } other { id label unit amount } } } }`);
			formula = { version: 3, ...data.adminReferenceFormula.parameters };
			useSaved(data.adminPriceDisplay);
			table = data.adminReferencePrices?.price_table?.sell ? data.adminReferencePrices.price_table : null;
			manualList = !!data.adminReferencePrices && !table;
		} catch { loadError = 'Pengaturan tampilan tidak dapat dimuat. Periksa koneksi dan muat ulang.'; }
		finally { loading = false; }
		// The market values are only a guide here; the page works without them.
		try { market = (await graphql('query { adminMarketPrices { gold { idr_per_gram } antam { idr_per_gram buyback_idr_per_gram } } }')).adminMarketPrices; } catch { market = null; }
	}
	async function save() {
		if (busy || !draft || !saved || !formula) return;
		message = ''; error = '';
		if (problem) { error = problem; return; }
		attempt ??= crypto.randomUUID();
		busy = true;
		try {
			const result = (await graphql(`mutation($id: ID!, $expectedId: ID, $settings: PriceDisplayInput!) { savePriceDisplay(id: $id, expectedId: $expectedId, settings: $settings) { status display { ${displayFields} } } }`,
				{ id: attempt, expectedId: saved.id, settings: cleanDisplay(draft, formula) })).savePriceDisplay;
			attempt = null; reviewing = false;
			useSaved(result.display);
			if (result.status === 'saved') message = 'Tampilan tersimpan. Website dan TV memakai pilihan ini paling lambat satu menit lagi.';
			else error = 'Tampilan sudah diubah di sesi lain. Pilihan di bawah kini versi terbaru; ulangi perubahan Anda bila masih perlu.';
		} catch (problem) {
			error = problem instanceof Error && problem.message !== 'Unavailable' && !problem.message.startsWith('Unexpected') ? problem.message : 'Tampilan belum dapat dipastikan tersimpan. Coba lagi; menyimpan lagi tidak membuat salinan ganda.';
		} finally { busy = false; }
	}
	onMount(() => { void load(); });
</script>

<svelte:head><title>Tampilan harga — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main data-unsaved={dirty}>
	<section class="admin-workspace">
		<h1>Tampilan harga</h1>
		<p>Pilih harga yang tampil di website dan di TV antrean, dan berapa lama TV menampilkan setiap slide. Angkanya tetap dari <a href="/admin/harga">Harga acuan</a> dan data pasar terakhir. Perubahan di sini berlaku setelah ditinjau dan disimpan, tanpa menerbitkan ulang harga.</p>

		{#if loadError}<p class="error" role="alert">{loadError} <button class="secondary inline" onclick={load}>Muat ulang</button></p>
		{:else if loading || !draft || !formula}<p aria-busy="true">Memuat pengaturan tampilan…</p>
		{:else}
			{#if manualList}<p class="note" role="note"><strong>Terbitan yang berlaku diisi manual.</strong> Sampai harga diterbitkan dari lembar harga harian, website dan TV menampilkan daftar manual itu; pilihan harga acuan di sini berlaku mulai terbitan berikutnya. Pilihan data pasar sudah berlaku.</p>
			{:else if !table}<p class="note" role="note">Belum ada harga acuan yang diterbitkan. Pilihan di sini berlaku begitu harga pertama diterbitkan.</p>{/if}

			<div class="summary" aria-label="Ringkasan tampilan">
				{#each channels as channel (channel.id)}
					{@const count = chosenCount(channel.id)}
					<article class="summary-card">
						<h2>{channel.title}</h2>
						<p class="summary-count"><strong>{count}</strong> harga acuan · <strong>{marketCount(channel.id)}</strong> data pasar</p>
						<p class="summary-sub">{channel.id === 'website' ? 'Beranda, bagian harga. Panel CS memakai daftar yang sama. Kalkulator di beranda selalu memakai semua harga.' : `${tvSlides} slide harga, masing-masing diselingi slide antrean; satu putaran ${duration(cycleSeconds)}.`}</p>
						<a class="open-link" href={channel.id === 'website' ? '/' : '/tv'} target="_blank" rel="noopener">Buka {channel.id === 'website' ? 'website' : 'TV'}<span class="sr-only">{' '}di tab baru</span> <span aria-hidden="true">↗</span></a>
					</article>
				{/each}
			</div>
			<!-- Which choice the website and the TV use right now: the saved one, or the formula's own lists. -->
			<p class="status-line" class:is-default={!saved?.id}>
				{#if saved?.id && saved.saved_at}<strong>Berlaku sekarang:</strong> pilihan yang disimpan {wib(saved.saved_at)}{saved.saved_by_name ? ` oleh ${saved.saved_by_name}` : ''}.
				{:else}<strong>Berlaku sekarang:</strong> pilihan awal dari rumus Harga acuan, karena belum pernah disimpan di sini. Sampai disimpan, pilihan ini ikut berubah bila daftar website atau TV di rumus diubah.{/if}
				{#if dirty}<span class="status-pending">Ada perubahan di bawah yang belum disimpan.</span>{/if}
			</p>

			<div class="page-panel">
				<div class="panel-heading"><div><h2>Harga acuan Safar</h2>
				<p>{table ? 'Angka dari terbitan yang berlaku.' : 'Angka tampil setelah harga diterbitkan dari lembar harga harian.'} Berat atau jenis baru dari Ubah susunan belum dipilih sampai Anda mencentangnya di sini.</p></div></div>
				<div class="table-wrap">
					<table class="choice-table">
						<thead><tr><th scope="col">Harga</th><th scope="col" class="num">Terbitan berlaku</th>{#each channels as channel (channel.id)}<th scope="col" class="check-col">{channel.title}</th>{/each}</tr></thead>
						{#each groups as group (group.id)}
							<tbody>
								<tr class="group-row">
									<th scope="colgroup">{group.title} <span>{group.unit}</span></th><td class="num"></td>
									{#each channels as channel (channel.id)}
										{@const on = allOn(channel.id, group)}
										<td class="check-col"><button type="button" class="secondary small" aria-label={`${on ? 'Kosongkan' : 'Pilih semua'} ${group.title} untuk ${channel.short}`} onclick={() => toggleGroup(channel.id, group)}>{on ? 'Kosongkan' : 'Pilih semua'}</button></td>
									{/each}
								</tr>
								{#each group.rows as row (row.key)}
									{@const amount = table ? tableAmount(table, row.key) : null}
									<tr>
										<th scope="row">{row.label}{#if amount}<small class="row-amount">{rupiah(amount)}</small>{/if}</th>
										<td class="num amount">{amount ? rupiah(amount) : '—'}</td>
										{#each channels as channel (channel.id)}
											{@const on = draft[channel.id].prices.includes(row.key)}
											<td class="check-col"><label class="check"><input type="checkbox" checked={on} onchange={(e) => setRow(channel.id, row.key, e.currentTarget.checked)} /><span class="sr-only">Tampil di {channel.short}: {group.title} {row.label}</span></label></td>
										{/each}
									</tr>
								{/each}
							</tbody>
						{/each}
					</table>
				</div>
				<p class="hint">Buyback &amp; jasa lainnya hanya tampil pada hari harganya diisi di Harga acuan.</p>
			</div>

			<div class="page-panel">
				<div class="panel-heading"><div><h2>Data pasar</h2>
				<p>Nilai terakhir yang berhasil diambil di Harga acuan, tampil terpisah sebagai harga pasar. Di TV, data pasar tampil sebagai pita di slide antrean beserta naik atau turunnya, bukan slide tersendiri. Data yang lebih lama dari tiga hari tidak ditampilkan.</p></div></div>
				<div class="table-wrap">
					<table class="choice-table">
						<thead><tr><th scope="col">Data</th><th scope="col" class="num">Nilai terakhir</th>{#each channels as channel (channel.id)}<th scope="col" class="check-col">{channel.title}</th>{/each}</tr></thead>
						<tbody>
							{#each marketItems as item (item.key)}
								{@const amount = marketAmount(item.key)}
								<tr>
									<th scope="row">{item.label}<small>{item.hint}</small>{#if amount}<small class="row-amount">{rupiah(amount)}</small>{/if}</th>
									<td class="num amount">{amount ? rupiah(amount) : '—'}</td>
									{#each channels as channel (channel.id)}
										<td class="check-col"><label class="check"><input type="checkbox" bind:checked={draft[channel.id].market[item.key]} /><span class="sr-only">Tampil di {channel.short}: {item.label}</span></label></td>
									{/each}
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</div>

			<div class="page-panel">
				<div class="panel-heading"><div><h2>Putaran TV antrean</h2>
				<p>TV bergantian menampilkan slide antrean dan satu slide harga. Saat ada panggilan, slide antrean tampil dan bertahan sampai CS membuka sesi (paling lama 2 menit), lalu putaran berlanjut.</p></div></div>
				<div class="timing">
					<label class="seconds">Lama slide antrean<span class="suffix"><input inputmode="numeric" maxlength="3" value={draft.tv.queueSeconds} aria-invalid={draft.tv.queueSeconds < queueSecondsRange[0] || draft.tv.queueSeconds > queueSecondsRange[1]} oninput={(e) => setSeconds('queueSeconds', e.currentTarget.value)} /><span aria-hidden="true">detik</span></span><small>{queueSecondsRange[0]}–{queueSecondsRange[1]} detik</small></label>
					<label class="seconds">Lama setiap slide harga<span class="suffix"><input inputmode="numeric" maxlength="3" value={draft.tv.priceSeconds} aria-invalid={draft.tv.priceSeconds < priceSecondsRange[0] || draft.tv.priceSeconds > priceSecondsRange[1]} oninput={(e) => setSeconds('priceSeconds', e.currentTarget.value)} /><span aria-hidden="true">detik</span></span><small>{priceSecondsRange[0]}–{priceSecondsRange[1]} detik</small></label>
				</div>
			</div>

			{#if message}<p class="success" role="status">{message}</p>{/if}
			{#if reviewing && changes && saved}
				<section class="review-box" aria-labelledby="review-title">
					<h2 id="review-title" tabindex="-1" bind:this={reviewHeading}>Tinjau perubahan</h2>
					<p>Dibandingkan dengan {saved.id ? 'pilihan yang berlaku sekarang' : 'pilihan awal yang berlaku sekarang'}. Website dan TV memakai pilihan baru paling lambat satu menit setelah disimpan.</p>
					<div class="review-grid">
						{#each channels as channel (channel.id)}
							{@const change = changes[channel.id]}
							{@const same = !change.added.length && !change.removed.length && !change.marketOn.length && !change.marketOff.length && !change.timing.length}
							<article class="review-channel">
								<h3>{channel.title}</h3>
								<p class="review-count"><span>{savedCount(channel.id)} → <strong>{chosenCount(channel.id)}</strong> harga acuan</span> · <span>{savedMarket(channel.id)} → <strong>{marketCount(channel.id)}</strong> data pasar</span></p>
								{#if same}<p class="review-same">Tidak berubah.</p>
								{:else}
									<dl class="review-list">
										{#if change.added.length || change.marketOn.length}
											<div class="added"><dt>Ditambahkan</dt><dd><ul>{#each change.added as key (key)}<li>{rowLabels.get(key) ?? key}</li>{/each}{#each change.marketOn as key (key)}<li>Data pasar {marketLabel(key)}</li>{/each}</ul></dd></div>
										{/if}
										{#if change.removed.length || change.marketOff.length}
											<div class="removed"><dt>Tidak tampil lagi</dt><dd><ul>{#each change.removed as key (key)}<li>{rowLabels.get(key) ?? key}</li>{/each}{#each change.marketOff as key (key)}<li>Data pasar {marketLabel(key)}</li>{/each}</ul></dd></div>
										{/if}
										{#if change.timing.length}
											<div><dt>Waktu slide</dt><dd><ul>{#each change.timing as item (item.field)}<li>{timingLabel[item.field]} {item.from} → <strong>{item.to} detik</strong></li>{/each}</ul></dd></div>
										{/if}
									</dl>
								{/if}
								{#if channel.id === 'tv'}<p class="review-cycle">{tvSlides} slide harga; satu putaran {duration(cycleSeconds)}.</p>{/if}
							</article>
						{/each}
					</div>
					{#if error}<p class="error" role="alert">{error}</p>{/if}
					<div class="actions">
						<button type="button" disabled={busy} onclick={save}>{busy ? 'Menyimpan…' : 'Simpan tampilan'}</button>
						<button type="button" class="secondary" disabled={busy} onclick={() => (reviewing = false)}>Kembali ubah</button>
					</div>
				</section>
			{:else if dirty || error}
				<div class="save-bar" role="region" aria-label="Simpan tampilan">
					<div class="save-text">
						<strong>{dirty ? 'Perubahan belum disimpan' : 'Belum tersimpan'}</strong>
						<span>Website {chosenCount('website')} harga acuan · TV {chosenCount('tv')} harga acuan.</span>
						{#if error}<span class="bar-error" role="alert">{error}</span>{:else if problem}<span class="bar-error">{problem}</span>{/if}
					</div>
					<div class="actions">
						<button type="button" disabled={busy || !dirty || !!problem} onclick={openReview}>Tinjau perubahan</button>
						<button type="button" class="secondary" disabled={busy} onclick={reset}>Batalkan perubahan</button>
					</div>
				</div>
			{/if}
		{/if}
	</section>
</main>

<style>
	:global(*) { box-sizing: border-box; }
	:global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	h2 { margin: 0; font-size: 1.2rem; }
	p { color: #526070; line-height: 1.5; overflow-wrap: anywhere; }
	a { color: #71520b; font-weight: 650; text-underline-offset: 3px; }
	button { min-height: 48px; padding: 10px 18px; border: 0; border-radius: 8px; font: inherit; font-weight: 650; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	button.small { min-height: 36px; padding: 4px 10px; font-size: .8rem; white-space: nowrap; }
	button.inline { min-height: 36px; margin-left: 8px; padding: 4px 12px; }
	.actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
	/* Hidden labels inside a scrolling table stay inside it instead of widening the page. */
	.table-wrap { position: relative; }
	.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
	.error { border: 1px solid #dca8a8; background: #fff7f7; color: #8e1e1e; }
	.success { border: 1px solid #b9d9c2; background: #eef7f0; color: #22543a; font-weight: 650; }
	.note { margin: 20px 0 0; padding: 12px 14px; border: 1px solid #e2c873; border-radius: 8px; background: #f6ecd0; color: #4d3808; }
	.note strong { color: #4d3808; }

	/* The two channels side by side: what each shows, and a way to look at it. */
	.summary { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; margin: 24px 0; }
	.summary-card { display: grid; gap: 4px; align-content: start; padding: 18px 20px; border: 1px solid #e9e1d2; border-radius: 12px; background: #fffcf6; }
	.summary-count { margin: 6px 0 0; color: #202b3a; font-size: 1.05rem; font-variant-numeric: tabular-nums; }
	.summary-count strong { color: #182332; font-size: 1.35rem; }
	.summary-sub { margin: 0; font-size: .875rem; }
	.open-link { justify-self: start; display: inline-flex; align-items: center; gap: 4px; min-height: 44px; }
	.page-panel + .page-panel { margin-top: 24px; }

	/* One row per price, a column of checkboxes per channel; each list starts with its own heading row. */
	.choice-table th[scope='row'] { color: #202b3a; font-weight: 600; }
	.choice-table th[scope='row'] small { display: block; color: #526070; font-size: .78rem; font-weight: 500; }
	.choice-table td, .choice-table th { padding-block: 8px !important; }
	.num { text-align: right !important; white-space: nowrap; }
	.amount { color: #526070; font-variant-numeric: tabular-nums; }
	.check-col { width: 8.5rem; text-align: center !important; }
	/* On narrow screens the amount moves under the name, so both checkbox columns stay in view. */
	.choice-table th[scope='row'] small.row-amount { display: none; color: #526070; font-variant-numeric: tabular-nums; white-space: nowrap; }
	.group-row th, .group-row td { background: #f6efe0; }
	.group-row th { color: #182332; font-family: 'Safar Playfair', Georgia, serif; font-size: 1rem; }
	.group-row th span { margin-left: 6px; color: #6b5a33; font-family: 'Safar Manrope', system-ui, sans-serif; font-size: .78rem; font-weight: 600; }
	.check { display: inline-grid; place-items: center; min-width: 44px; min-height: 44px; cursor: pointer; }
	.check input { width: 20px; height: 20px; margin: 0; accent-color: #9b7110; cursor: pointer; }
	.check input:disabled { cursor: not-allowed; }
	.check input:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.hint { margin: 12px 0 0; font-size: .875rem; }
	.timing { display: flex; flex-wrap: wrap; gap: 16px 32px; }
	.seconds { display: grid; gap: 6px; width: 15rem; color: #202b3a; font-weight: 600; }
	.seconds small { color: #526070; font-weight: 500; }
	.suffix { position: relative; display: block; }
	.suffix input { width: 100%; min-height: 48px; padding: 10px 64px 10px 12px; border-radius: 8px; font: inherit; font-variant-numeric: tabular-nums; }
	.suffix > span { position: absolute; top: 50%; right: 12px; color: #526070; transform: translateY(-50%); pointer-events: none; }
	/* The choice in force, under the summary; amber while the formula's own lists apply. */
	.status-line { margin: -8px 0 24px; padding: 12px 14px; border: 1px solid #e9e1d2; border-radius: 8px; background: #fffcf6; color: #202b3a; font-size: .9rem; }
	.status-line strong { color: #182332; }
	.status-line.is-default { border-color: #e2c873; background: #f6ecd0; color: #4d3808; }
	.status-line.is-default strong { color: #4d3808; }
	.status-pending { display: block; margin-top: 4px; color: #8a5a00; font-weight: 650; }

	/* The review before saving: what changes on each channel against the choice in force. */
	.review-box { display: grid; gap: 14px; margin-top: 24px; padding: 20px; border: 1px solid #e2c873; border-radius: 12px; background: #fdf7e7; scroll-margin-top: 96px; }
	.review-box > p { margin: 0; color: #4d3808; }
	.review-box h2:focus-visible { outline: 3px solid #9b7110; outline-offset: 4px; border-radius: 4px; }
	.review-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
	.review-channel { display: grid; gap: 8px; align-content: start; padding: 16px 18px; border: 1px solid #eadfc4; border-radius: 10px; background: #fff; }
	.review-channel h3 { margin: 0; color: #182332; font-size: 1rem; }
	.review-channel p { margin: 0; }
	.review-count { color: #202b3a; font-variant-numeric: tabular-nums; }
	.review-count span { white-space: nowrap; }
	.review-same, .review-cycle { font-size: .875rem; }
	.review-list { display: grid; gap: 10px; margin: 0; }
	.review-list dt { color: #526070; font-size: .78rem; font-weight: 700; letter-spacing: .02em; text-transform: uppercase; }
	.review-list dd { margin: 4px 0 0; }
	.review-list ul { display: grid; gap: 4px; margin: 0; padding: 0; list-style: none; }
	.review-list li { position: relative; padding-left: 20px; color: #202b3a; font-size: .9rem; }
	.review-list li::before { position: absolute; left: 0; color: #526070; font-weight: 800; content: '•'; }
	.review-list .added li::before { color: #1d6b40; content: '+'; }
	.review-list .removed li::before { color: #b3261e; content: '−'; }

	.save-bar { position: sticky; bottom: 12px; z-index: 2; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 20px; margin-top: 20px; padding: 14px 18px; border: 1px solid #c89116; border-radius: 12px; background: #182332; box-shadow: 0 8px 24px rgba(24, 35, 50, .18); }
	.save-text { display: grid; gap: 2px; color: #e7dcc2; font-size: .875rem; }
	.save-text strong { color: #fff; }
	.bar-error { color: #ffb4a8; font-weight: 650; }
	.save-bar button.secondary { border-color: #5b6878 !important; background: transparent !important; color: #fff !important; }

	@container admin-content (max-width: 640px) {
		.summary, .review-grid { grid-template-columns: minmax(0, 1fr); }
		.check-col { width: 4.25rem; }
		.choice-table th, .choice-table td { padding-inline: 6px !important; }
		.choice-table .num { display: none; }
		.choice-table th[scope='row'] small.row-amount { display: block; }
		.group-row th span { display: block; margin-left: 0; }
		button.small { padding: 4px 6px; white-space: normal; line-height: 1.2; }
	}
</style>
