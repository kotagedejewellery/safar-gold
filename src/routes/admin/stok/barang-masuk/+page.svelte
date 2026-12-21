<script lang="ts">
	import '#lib/admin-workspace.css';
	import { onMount, tick } from 'svelte';
	import { goto } from '$app/navigation';
	import StockTabs from '../StockTabs.svelte';
	import { graphql, grams, grams2, purity, rupiah, wib, RequestError } from '../processing-client';
	import { estimateGrams, karatGroup, karatGroups, readDecimal, sumDecimals } from '../../../../lib/processing';

	type Item = { item_id: string; source_label: string; lane: 'lm' | 'perhiasan'; completed_at: string; cs_name: string; description: string; amount_rupiah: string; weight_grams: string | null; purity_percent: string | null; estimate_grams: string | null; recorded_weight: string | null; recorded_purity: string | null; fix: { reason: string; actor_name: string; created_at: string } | null; buyback_key: string | null; buyback_label: string | null };
	type Category = { key: string; label: string; per_gram: string | null };
	let { data } = $props();

	// Barang masuk: what Safar bought from customers and still holds. Items are chosen here for a handover
	// (Serah terima pengolahan): fill in its details, review, then publish; the handover opens on its own page.
	const itemFields = 'item_id source_label lane completed_at cs_name description amount_rupiah weight_grams purity_percent estimate_grams recorded_weight recorded_purity fix { reason actor_name created_at } buyback_key buyback_label';
	let items = $state<Item[]>([]), truncated = $state(false), loading = $state(true), loadError = $state('');
	let lane = $state(''), karat = $state(''), category = $state(''), search = $state(''), onlyIncomplete = $state(false);
	let categories = $state<Category[]>([]), allKarats = $state(false), fixCategory = $state('');
	let chosen = $state<string[]>([]);
	let fixing = $state<Item | null>(null), fixWeight = $state(''), fixPurity = $state(''), fixReason = $state(''), fixId: string | null = null, fixError = $state(''), fixBusy = $state(false);
	let notice = $state(''), noticeOk = $state(false);
	let step = $state<'pick' | 'form' | 'review'>('pick');
	let purpose = $state('Pemurnian perhiasan'), giver = $state(''), receiver = $state(''), seal = $state(''), packages = $state(''), note = $state('');
	let formError = $state(''), publishing = $state(false), publishId: string | null = null, receivers = $state<string[]>([]);
	let formHeading = $state<HTMLElement | null>(null), reviewHeading = $state<HTMLElement | null>(null);

	const complete = (item: Item) => Boolean(item.weight_grams && item.purity_percent);
	// Kadar groups as in Harga acuan (K24 99,99%, K24 … K6), from the XRF purity; '' while an item has no purity yet.
	const karatOf = (item: Item) => (item.purity_percent ? karatGroup(item.purity_percent).key : '');
	const karatName = (key: string) => karatGroups.find((group) => group.key === key)?.label ?? 'Belum ada kadar';
	// Logam mulia items carry the buyback row of Harga acuan they were bought under; 'none' when not chosen yet.
	const categoryOf = (item: Item) => (item.lane === 'lm' ? item.buyback_key ?? 'none' : '');
	const hasLm = $derived(items.some((item) => item.lane === 'lm'));
	const shown = $derived(items.filter((item) => (!lane || item.lane === lane) && (!karat || karatOf(item) === karat) && (!category || categoryOf(item) === category) && (!onlyIncomplete || !complete(item))
		&& (!search.trim() || `${item.description} ${item.source_label}`.toLowerCase().includes(search.trim().toLowerCase()))));
	const picked = $derived(items.filter((item) => chosen.includes(item.item_id)));
	const totals = (list: Item[]) => ({ weight: sumDecimals(list.flatMap((item) => (item.weight_grams ? [item.weight_grams] : []))), estimate: sumDecimals(list.flatMap((item) => (item.estimate_grams ? [item.estimate_grams] : []))), amount: list.reduce((sum, item) => sum + BigInt(item.amount_rupiah), 0n).toString() });
	const all = $derived(totals(items)), pickedTotals = $derived(totals(picked));
	const incomplete = $derived(items.filter((item) => !complete(item)).length);
	// Per kadar in Harga acuan's order (highest first), only the groups that hold something unless all are asked for;
	// items without a purity yet last.
	const byKarat = $derived([...karatGroups.map((group) => group.key), '']
		.map((key) => { const list = items.filter((item) => karatOf(item) === key); return { key, label: key ? karatName(key) : 'Belum ada kadar', count: list.length, ...totals(list) }; })
		.filter((group) => group.count > 0 || (allKarats && group.key !== '' && group.key !== 'below')));
	// Per buyback row for logam mulia, in Harga acuan's order, then rows no longer listed, then items without one.
	const byCategory = $derived.by(() => {
		const lm = items.filter((item) => item.lane === 'lm');
		const keys = [...new Set([...categories.map((row) => row.key), ...lm.flatMap((item) => (item.buyback_key ? [item.buyback_key] : [])), 'none'])];
		return keys.map((key) => {
			const list = lm.filter((item) => categoryOf(item) === key), listed = categories.find((row) => row.key === key);
			return { key, label: key === 'none' ? 'Belum ada kategori' : listed?.label ?? list[0]?.buyback_label ?? key, per_gram: listed?.per_gram ?? null, count: list.length, ...totals(list) };
		}).filter((group) => group.count > 0);
	});
	const shownChoosable = $derived(shown.filter(complete));
	const allShownChosen = $derived(shownChoosable.length > 0 && shownChoosable.every((item) => chosen.includes(item.item_id)));
	const unsaved = $derived(chosen.length > 0 || Boolean(fixing && (fixReason.trim() || fixWeight !== (fixing.weight_grams ?? '') || fixPurity !== (fixing.purity_percent ?? '') || fixCategory !== (fixing.buyback_key ?? ''))));

	async function load() {
		loading = true; loadError = '';
		try {
			const result = (await graphql(`query { adminStockIntake { items { ${itemFields} } truncated } }`)).adminStockIntake;
			items = result.items; truncated = result.truncated;
			// A choice keeps only items still in the store and complete.
			chosen = chosen.filter((id) => items.some((item) => item.item_id === id && complete(item)));
		} catch { loadError = 'Barang masuk tidak dapat dimuat. Periksa koneksi dan muat ulang.'; }
		finally { loading = false; }
	}
	function toggle(item: Item, on: boolean) { chosen = on ? [...chosen.filter((id) => id !== item.item_id), item.item_id] : chosen.filter((id) => id !== item.item_id); }
	function toggleShown(on: boolean) { const ids = shownChoosable.map((item) => item.item_id); chosen = on ? [...new Set([...chosen, ...ids])] : chosen.filter((id) => !ids.includes(id)); }

	function openFix(item: Item) { fixing = item; fixWeight = (item.weight_grams ?? '').replace('.', ','); fixPurity = (item.purity_percent ?? '').replace('.', ','); fixReason = ''; fixError = ''; fixId = null; fixCategory = categories.some((row) => row.key === item.buyback_key) ? item.buyback_key! : ''; }
	async function saveFix() {
		if (!fixing || fixBusy) return;
		const weight = readDecimal(fixWeight, 4), percent = readDecimal(fixPurity, 3);
		if (!weight || Number(weight) <= 0) { fixError = 'Isi berat dalam gram, lebih dari 0 (paling banyak 4 angka desimal).'; return; }
		if (!percent || Number(percent) <= 0 || Number(percent) > 100) { fixError = 'Isi kadar XRF dalam persen, lebih dari 0 sampai 100 (paling banyak 3 angka desimal).'; return; }
		if (fixing.lane === 'lm' && !fixCategory) { fixError = 'Pilih kategori buyback logam mulia sesuai Harga acuan.'; return; }
		if (fixReason.trim().length < 3) { fixError = 'Tulis alasan, minimal 3 karakter.'; return; }
		fixBusy = true; fixError = ''; fixId ??= crypto.randomUUID();
		try {
			const saved = (await graphql(`mutation($input: IntakeFixInput!) { fixStockIntake(input: $input) { ${itemFields} } }`, { input: { id: fixId, itemId: fixing.item_id, weight, purity: percent, reason: fixReason.trim(), buybackKey: fixing.lane === 'lm' ? fixCategory : null } })).fixStockIntake;
			items = items.map((item) => (item.item_id === saved.item_id ? saved : item));
			notice = `Data ${saved.description} disimpan: ${grams(saved.weight_grams)} gram, kadar ${purity(saved.purity_percent)}${saved.buyback_label ? `, kategori ${saved.buyback_label}` : ''}.`; noticeOk = true;
			fixing = null; fixId = null;
		} catch (error) {
			if (error instanceof RequestError && error.code === 'ITEM_UNAVAILABLE') { fixError = 'Barang ini sudah tidak di toko (mungkin baru diserahkan). Daftar dimuat ulang.'; fixId = null; await load(); }
			else fixError = 'Data belum dapat dipastikan tersimpan. Coba lagi; menyimpan lagi tidak membuat catatan ganda.';
		} finally { fixBusy = false; }
	}

	async function openForm() {
		notice = ''; formError = ''; giver ||= data.user.name; step = 'form';
		await tick(); formHeading?.scrollIntoView({ block: 'start', behavior: 'smooth' }); formHeading?.focus({ preventScroll: true });
	}
	async function openReview() {
		formError = '';
		if (!purpose.trim() || !giver.trim() || !receiver.trim()) { formError = 'Isi keperluan, pihak penyerah dan pihak penerima.'; return; }
		if (packages.trim() && !/^\d{1,3}$/.test(packages.trim()) || packages.trim() === '0') { formError = 'Jumlah kemasan berupa angka 1 sampai 999, atau kosongkan.'; return; }
		step = 'review';
		await tick(); reviewHeading?.scrollIntoView({ block: 'start', behavior: 'smooth' }); reviewHeading?.focus({ preventScroll: true });
	}
	async function publish() {
		if (publishing) return;
		publishing = true; formError = ''; publishId ??= crypto.randomUUID();
		try {
			const created = (await graphql('mutation($input: ProcessingHandoverInput!) { createProcessingHandover(input: $input) { id number } }', { input: {
				id: publishId, purpose: purpose.trim(), giverName: giver.trim(), receiverName: receiver.trim(), sealNumber: seal.trim() || null,
				packageCount: packages.trim() ? Number(packages.trim()) : null, note: note.trim() || null, itemIds: picked.map((item) => item.item_id) } })).createProcessingHandover;
			chosen = []; publishId = null;
			await goto(`/admin/stok/serah-terima/${created.id}?baru=1`);
		} catch (error) {
			const code = error instanceof RequestError ? error.code : null;
			if (code === 'ITEMS_UNAVAILABLE' || code === 'ITEMS_INCOMPLETE') {
				publishId = null; step = 'form'; await load();
				formError = code === 'ITEMS_UNAVAILABLE' ? 'Sebagian barang sudah tidak di toko (mungkin baru diserahkan di tab lain). Pilihan disesuaikan dengan daftar terbaru; tinjau lagi.' : 'Sebagian barang belum lengkap beratnya atau kadarnya. Lengkapi dulu, lalu tinjau lagi.';
			} else formError = 'Serah terima belum dapat dipastikan terbit. Coba lagi; menerbitkan lagi tidak membuat nomor ganda.';
		} finally { publishing = false; }
	}
	onMount(() => {
		void load();
		graphql('query { buybackCategories { key label per_gram } }').then((result) => { categories = result.buybackCategories; }).catch(() => {});
		// Earlier receivers are offered as suggestions.
		graphql('query { adminProcessingHandovers { handovers { receiver_name } } }').then((result) => { receivers = [...new Set<string>(result.adminProcessingHandovers.handovers.map((handover: { receiver_name: string }) => handover.receiver_name))]; }).catch(() => {});
	});
</script>

<svelte:head><title>Barang masuk — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main data-unsaved={unsaved}>
	<section class="admin-workspace">
		<StockTabs />
		<h1>Barang masuk</h1>
		<p>Barang yang Safar beli dari pelanggan, logam mulia dan perhiasan, masuk ke sini setelah CS menyelesaikan pelayanan yang sudah dibayar Finance. Kadar dan kategori logam mulia mengikuti Harga acuan. Pilih barang untuk diserahkan ke pengolahan.</p>

		{#if loadError}<p class="error" role="alert">{loadError} <button class="secondary inline" onclick={load}>Muat ulang</button></p>
		{:else if loading && !items.length}<p aria-busy="true">Memuat barang masuk…</p>
		{:else}
			<div class="figures" aria-label="Ringkasan barang di toko">
				<div class="figure"><span>Di toko</span><strong>{items.length} barang</strong></div>
				<div class="figure"><span>Total berat</span><strong class="num">{grams(all.weight)} gram</strong></div>
				<div class="figure"><span>Estimasi murni</span><strong class="num">{grams2(all.estimate)} gram</strong></div>
				<div class="figure"><span>Nilai transaksi</span><strong class="num">{rupiah(all.amount)}</strong></div>
			</div>
			{#if incomplete}<p class="note" role="note"><strong>{incomplete} barang belum lengkap.</strong> Berat atau kadar XRF-nya tidak tercatat saat pelayanan, jadi belum bisa diserahkan. Gunakan "Lengkapi" pada barisnya. <button type="button" class="link-like" onclick={() => { onlyIncomplete = true; lane = ''; karat = ''; search = ''; }}>Tampilkan yang belum lengkap</button></p>{/if}
			{#if truncated}<p class="note" role="note">Ditampilkan 2.000 barang terlama. Serahkan sebagian dulu untuk melihat sisanya.</p>{/if}
			{#if notice}<p class={noticeOk ? 'success' : 'error'} role="status">{notice}</p>{/if}

			{#if items.length}
				<div class="page-panel">
					<div class="panel-heading"><div><h2>Per kadar</h2><p>Kadar dari XRF, dikelompokkan seperti Harga acuan (75,00%–79,16% adalah K18; 99,99% ke atas adalah K24 99,99%).</p></div><label class="check-line"><input type="checkbox" bind:checked={allKarats} /> Tampilkan semua kadar</label></div>
					<div class="table-wrap">
						<table class="karat-table">
							<thead><tr><th scope="col">Kadar</th><th scope="col" class="num">Barang</th><th scope="col" class="num">Berat</th><th scope="col" class="num">Estimasi murni</th><th scope="col" class="num">Nilai transaksi</th></tr></thead>
							<tbody>{#each byKarat as group (group.key)}<tr class:empty-row={group.count === 0}><th scope="row">{#if group.count}<button type="button" class="link-like" onclick={() => { karat = group.key; lane = ''; category = ''; }}>{group.label}</button>{:else}{group.label}{/if}</th><td class="num">{group.count}</td><td class="num">{group.count === 0 || (group.key === '' && group.weight === '0') ? '—' : `${grams(group.weight)} g`}</td><td class="num">{group.count === 0 || group.key === '' ? '—' : `${grams2(group.estimate)} g`}</td><td class="num">{group.count === 0 ? '—' : rupiah(group.amount)}</td></tr>{/each}</tbody>
						</table>
					</div>
				</div>
			{/if}
			{#if hasLm}
				<div class="page-panel">
					<div class="panel-heading"><div><h2>Logam mulia per kategori</h2><p>Kategori buyback dari Harga acuan, dipilih CS saat pelayanan atau dilengkapi di sini. Harga acuan per gram dari terbitan terakhir, sebagai rujukan.</p></div></div>
					<div class="table-wrap">
						<table class="karat-table">
							<thead><tr><th scope="col">Kategori</th><th scope="col" class="num">Barang</th><th scope="col" class="num">Berat</th><th scope="col" class="num">Harga acuan/gram</th><th scope="col" class="num">Nilai transaksi</th></tr></thead>
							<tbody>{#each byCategory as group (group.key)}<tr><th scope="row"><button type="button" class="link-like" onclick={() => { category = group.key; lane = 'lm'; karat = ''; }}>{group.label}</button></th><td class="num">{group.count}</td><td class="num">{group.weight === '0' ? '—' : `${grams(group.weight)} g`}</td><td class="num">{group.per_gram ? rupiah(group.per_gram) : '—'}</td><td class="num">{rupiah(group.amount)}</td></tr>{/each}</tbody>
						</table>
					</div>
				</div>
			{/if}

			<div class="page-panel">
				<div class="panel-heading"><div><h2>Barang di toko</h2><p>Terlama di atas. Centang barang untuk serah terima; barang yang belum lengkap tidak dapat dipilih.</p></div><button class="secondary" disabled={loading} onclick={load}>Muat ulang</button></div>
				<div class="filters">
					<label>Layanan<select bind:value={lane} onchange={() => { if (lane === 'perhiasan') category = ''; }}><option value="">Semua</option><option value="perhiasan">Perhiasan</option><option value="lm">Logam mulia</option></select></label>
					<label>Kadar<select bind:value={karat}><option value="">Semua</option>{#each karatGroups as group (group.key)}{@const count = items.filter((item) => karatOf(item) === group.key).length}<option value={group.key}>{group.label}{count ? ` (${count})` : ''}</option>{/each}</select></label>
					{#if hasLm && lane !== 'perhiasan'}<label>Kategori LM<select bind:value={category}><option value="">Semua</option>{#each categories as row (row.key)}<option value={row.key}>{row.label}</option>{/each}<option value="none">Belum ada kategori</option></select></label>{/if}
					<label class="grow">Cari<input type="search" bind:value={search} placeholder="Barang atau nomor antrean" /></label>
					<label class="check-line"><input type="checkbox" bind:checked={onlyIncomplete} /> Hanya yang belum lengkap</label>
				</div>
				{#if !items.length}<p class="empty">Belum ada barang masuk. Barang tampil di sini setelah pelayanan pelanggan menjual dibayar dan diselesaikan.</p>
				{:else if !shown.length}<p class="empty">Tidak ada barang yang cocok dengan saringan ini.</p>
				{:else}
					<div class="table-wrap">
						<table class="intake-table">
							<thead><tr>
								<th scope="col" class="pick"><label class="check"><input type="checkbox" checked={allShownChosen} disabled={!shownChoosable.length || step !== 'pick'} onchange={(event) => toggleShown(event.currentTarget.checked)} /><span class="sr-only">Pilih semua barang lengkap yang tampil</span></label></th>
								<th scope="col">Barang</th><th scope="col">Kadar</th><th scope="col" class="num">Berat</th><th scope="col" class="num">Nilai</th><th scope="col" class="num">Estimasi murni</th><th scope="col"><span class="sr-only">Tindakan</span></th>
							</tr></thead>
							<tbody>
								{#each shown as item (item.item_id)}
									{@const ok = complete(item)}
									<tr class:chosen={chosen.includes(item.item_id)} class:incomplete={!ok}>
										<td class="pick"><label class="check"><input type="checkbox" checked={chosen.includes(item.item_id)} disabled={!ok || step !== 'pick'} onchange={(event) => toggle(item, event.currentTarget.checked)} /><span class="sr-only">Pilih {item.description}, {item.source_label}</span></label></td>
										<td class="item"><strong>{item.description}</strong><span class="sub">{item.source_label} · {item.lane === 'lm' ? 'Logam mulia' : 'Perhiasan'}{#if item.lane === 'lm'}{' · '}{#if item.buyback_label}{item.buyback_label}{:else}<span class="missing">Belum ada kategori</span>{/if}{/if} · CS {item.cs_name}</span>{#if item.fix}<span class="sub fixed">Dilengkapi {item.fix.actor_name}, {wib(item.fix.created_at)}: {item.fix.reason}</span>{/if}</td>
										<td class="karat" data-label="Kadar">{#if item.purity_percent}{purity(item.purity_percent)}{:else}<span class="missing">Belum ada</span>{/if}</td>
										<td class="num" data-label="Berat">{#if item.weight_grams}{grams(item.weight_grams)} g{:else}<span class="missing">Belum ada</span>{/if}</td>
										<td class="num" data-label="Nilai">{rupiah(item.amount_rupiah)}</td>
										<td class="num" data-label="Estimasi murni">{item.estimate_grams ? `${grams2(item.estimate_grams)} g` : '—'}</td>
										<td class="act">{#if fixing?.item_id !== item.item_id}<button type="button" class="secondary small" disabled={step !== 'pick'} aria-label={`${ok ? 'Ubah data' : 'Lengkapi'} ${item.description}`} onclick={() => openFix(item)}>{ok ? 'Ubah data' : 'Lengkapi'}</button>{/if}</td>
									</tr>
									{#if fixing?.item_id === item.item_id}
										<tr class="fix-row"><td colspan="7">
											<form class="fix" onsubmit={(event) => { event.preventDefault(); void saveFix(); }}>
												<h3>{ok ? 'Ubah' : 'Lengkapi'} data {item.description}</h3>
												<p class="quiet">Tercatat saat pelayanan: berat {item.recorded_weight ? `${grams(item.recorded_weight)} gram` : 'tidak ada'}, kadar XRF {item.recorded_purity ? `${formatPercent(item.recorded_purity)}%` : 'tidak ada'}. Perubahan disimpan dengan nama Anda dan alasannya; data pelayanan tidak berubah.</p>
												<div class="fix-fields">
													<label>Berat (gram)<input inputmode="decimal" maxlength="12" bind:value={fixWeight} disabled={fixBusy} /></label>
													<label>Kadar XRF (%)<input inputmode="decimal" maxlength="8" bind:value={fixPurity} disabled={fixBusy} /></label>
													{#if item.lane === 'lm'}<label class="wide">Kategori buyback (Harga acuan)<select bind:value={fixCategory} disabled={fixBusy}><option value="">Pilih kategori</option>{#each categories as row (row.key)}<option value={row.key}>{row.label}{row.per_gram ? ` · ${rupiah(row.per_gram)}/gram` : ''}</option>{/each}</select></label>{/if}
													<label class="wide">Alasan<input maxlength="500" bind:value={fixReason} disabled={fixBusy} placeholder="Contoh: XRF ulang di gudang" /></label>
												</div>
												{#if fixError}<p class="error" role="alert">{fixError}</p>{/if}
												<div class="actions"><button disabled={fixBusy}>{fixBusy ? 'Menyimpan…' : 'Simpan data'}</button><button type="button" class="secondary" disabled={fixBusy} onclick={() => (fixing = null)}>Batal</button></div>
											</form>
										</td></tr>
									{/if}
								{/each}
							</tbody>
						</table>
					</div>
				{/if}
			</div>

			{#if step === 'pick' && chosen.length}
				<div class="select-bar" role="region" aria-label="Barang dipilih">
					<div class="bar-text"><strong>{picked.length} barang dipilih</strong><span class="num">{grams(pickedTotals.weight)} gram · estimasi murni {grams2(pickedTotals.estimate)} gram · {rupiah(pickedTotals.amount)}</span></div>
					<div class="actions"><button type="button" onclick={openForm}>Buat serah terima</button><button type="button" class="secondary" onclick={() => (chosen = [])}>Kosongkan pilihan</button></div>
				</div>
			{/if}

			{#if step === 'form'}
				<section class="page-panel handover-form" aria-labelledby="form-title">
					<div class="panel-heading"><div><h2 id="form-title" tabindex="-1" bind:this={formHeading}>Serah terima pengolahan</h2><p>{picked.length} barang · {grams(pickedTotals.weight)} gram · estimasi murni {grams2(pickedTotals.estimate)} gram. Nomor dokumen diberikan saat diterbitkan.</p></div></div>
					<form class="handover-fields" onsubmit={(event) => { event.preventDefault(); void openReview(); }}>
						<label>Keperluan<input list="purposes" maxlength="100" bind:value={purpose} required /></label>
						<datalist id="purposes"><option value="Pemurnian perhiasan"></option><option value="Pemurnian logam mulia"></option><option value="Lebur"></option></datalist>
						<label>Pihak penyerah<input maxlength="120" bind:value={giver} required /></label>
						<label>Pihak penerima<input list="receivers" maxlength="120" bind:value={receiver} required placeholder="Nama orang atau tempat pengolahan" /></label>
						<datalist id="receivers">{#each receivers as name (name)}<option value={name}></option>{/each}</datalist>
						<label><span>No. segel/kemasan <span class="optional">(opsional)</span></span><input maxlength="100" bind:value={seal} /></label>
						<label><span>Jumlah kemasan <span class="optional">(opsional)</span></span><input inputmode="numeric" maxlength="3" bind:value={packages} /></label>
						<label class="wide"><span>Catatan <span class="optional">(opsional)</span></span><input maxlength="500" bind:value={note} /></label>
						{#if formError}<p class="error wide" role="alert">{formError}</p>{/if}
						<div class="actions wide"><button>Tinjau serah terima</button><button type="button" class="secondary" onclick={() => { step = 'pick'; formError = ''; }}>Kembali pilih barang</button></div>
					</form>
				</section>
			{/if}

			{#if step === 'review'}
				<section class="review-box" aria-labelledby="review-title">
					<h2 id="review-title" tabindex="-1" bind:this={reviewHeading}>Tinjau serah terima</h2>
					<p>Setelah diterbitkan, barang ini berstatus dalam pengolahan dan tidak dapat dipilih lagi. Data barang disalin tetap ke dokumen; serah terima hanya dapat dibatalkan sebelum hasilnya dicatat.</p>
					<dl class="review-meta">
						<div><dt>Keperluan</dt><dd>{purpose.trim()}</dd></div><div><dt>Pihak penyerah</dt><dd>{giver.trim()}</dd></div><div><dt>Pihak penerima</dt><dd>{receiver.trim()}</dd></div>
						<div><dt>No. segel/kemasan</dt><dd>{seal.trim() || '—'}</dd></div><div><dt>Jumlah kemasan</dt><dd>{packages.trim() || '—'}</dd></div>{#if note.trim()}<div><dt>Catatan</dt><dd>{note.trim()}</dd></div>{/if}
					</dl>
					<div class="table-wrap">
						<table class="review-table">
							<thead><tr><th scope="col" class="num">No.</th><th scope="col">Barang</th><th scope="col">Kadar</th><th scope="col" class="num">Berat</th><th scope="col" class="num">Nilai</th><th scope="col" class="num">Estimasi murni</th></tr></thead>
							<tbody>{#each [...picked].sort((a, b) => Number(a.purity_percent) - Number(b.purity_percent) || a.completed_at.localeCompare(b.completed_at) || a.item_id.localeCompare(b.item_id)) as item, index (item.item_id)}<tr><td class="num">{index + 1}</td><td class="item"><strong>{item.description}</strong><span class="sub">{item.source_label}</span></td><td class="karat">{purity(item.purity_percent!)}</td><td class="num">{grams(item.weight_grams!)} g</td><td class="num">{rupiah(item.amount_rupiah)}</td><td class="num">{grams2(estimateGrams(item.weight_grams!, item.purity_percent!))} g</td></tr>{/each}</tbody>
							<tfoot><tr><th scope="row" colspan="3">Total {picked.length} barang</th><td class="num">{grams(pickedTotals.weight)} g</td><td class="num">{rupiah(pickedTotals.amount)}</td><td class="num">{grams2(pickedTotals.estimate)} g</td></tr></tfoot>
						</table>
					</div>
					{#if formError}<p class="error" role="alert">{formError}</p>{/if}
					<div class="actions"><button disabled={publishing} onclick={publish}>{publishing ? 'Menerbitkan…' : 'Terbitkan serah terima'}</button><button type="button" class="secondary" disabled={publishing} onclick={() => (step = 'form')}>Kembali ubah</button></div>
				</section>
			{/if}
		{/if}
	</section>
</main>

<script module lang="ts">
	const formatPercent = (value: string) => value.replace('.', ',');
</script>

<style>
	:global(*) { box-sizing: border-box; }
	:global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	h2 { margin: 0; font-size: 1.2rem; }
	input:not([type='checkbox']), select { width: 100%; min-height: 48px; padding: 10px 12px; font: inherit; }
	h3 { margin: 0; color: #182332; font-size: 1rem; }
	p { color: #526070; line-height: 1.5; overflow-wrap: anywhere; }
	button { min-height: 48px; padding: 10px 18px; border: 0; border-radius: 8px; font: inherit; font-weight: 650; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	button.small { min-height: 40px; padding: 6px 14px; font-size: .85rem; white-space: nowrap; }
	button.inline { min-height: 36px; margin-left: 8px; padding: 4px 12px; }
	.link-like { min-height: 0; padding: 0; border-color: transparent !important; background: none !important; color: #71520b !important; font: inherit; text-align: left; text-decoration: underline; text-underline-offset: 3px; }
	.karat-table .link-like { min-height: 32px; font-weight: 700; }
	.karat-table .empty-row th, .karat-table .empty-row td { color: #8a94a0; font-weight: 500; }
	/* On a narrow screen the figures scroll sideways under the karat or category, which stays in view. */
	.karat-table :is(thead th, tbody th):first-child { position: sticky; left: 0; z-index: 1; background: #fff; box-shadow: inset -1px 0 0 #eeeae2; }
	.panel-heading .check-line { display: flex; align-items: center; gap: 8px; min-height: 44px; font-size: .9rem; font-weight: 600; cursor: pointer; } .panel-heading .check-line input { width: 18px; height: 18px; accent-color: #9b7110; }
	.actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
	.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
	.table-wrap { position: relative; }
	.error { border: 1px solid #dca8a8; background: #fff7f7; color: #8e1e1e; }
	.success { border: 1px solid #b9d9c2; background: #eef7f0; color: #22543a; font-weight: 650; }
	.note { margin: 16px 0 0; padding: 12px 14px; border: 1px solid #e2c873; border-radius: 8px; background: #f6ecd0; color: #4d3808; }
	.note strong { color: #4d3808; }
	.num { text-align: right !important; white-space: nowrap; font-variant-numeric: tabular-nums; }
	.quiet { margin: 4px 0 12px; font-size: .875rem; }
	.optional { color: #6b7684; font-weight: 500; }

	/* Key figures of what the store holds. */
	.figures { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin: 20px 0 0; }
	.figure { display: grid; gap: 4px; padding: 14px 16px; border: 1px solid #e9e1d2; border-radius: 12px; background: #fffcf6; }
	.figure span { color: #526070; font-size: .8rem; font-weight: 650; }
	.figure strong { color: #182332; font-size: 1.25rem; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
	.page-panel { margin-top: 24px; }

	.filters { display: flex; flex-wrap: wrap; align-items: end; gap: 12px 16px; margin: 0 0 14px; }
	.filters label { display: grid; gap: 6px; min-width: 9rem; color: #202b3a; font-size: .85rem; font-weight: 650; }
	.filters label.grow { flex: 1 1 14rem; }
	.filters .check-line { display: flex; align-items: center; gap: 8px; min-height: 48px; min-width: 0; }
	.filters .check-line input { width: 20px; height: 20px; accent-color: #9b7110; }

	/* The items: a checkbox column, the item with where it came from, its figures, and its action. */
	.intake-table .pick { width: 52px; }
	.check { display: inline-grid; place-items: center; min-width: 44px; min-height: 44px; cursor: pointer; }
	.check input { width: 20px; height: 20px; margin: 0; accent-color: #9b7110; cursor: pointer; }
	.check input:disabled { cursor: not-allowed; }
	.item strong { display: block; color: #1a1a1a; font-weight: 650; }
	.sub { display: block; color: #526070; font-size: .8rem; }
	.sub.fixed { color: #71520b; }
	.karat { white-space: nowrap; }
	.missing { padding: 2px 8px; border-radius: 99px; background: #f6ecd0; color: #6a4b05; font-size: .75rem; font-weight: 700; white-space: nowrap; }
	tr.chosen td { background: #fdf6e3; }
	.act { width: 1%; text-align: right; }
	.fix-row td { background: #fffdf8; }
	.fix { display: grid; gap: 10px; padding: 6px 0; }
	.fix-fields { display: grid; grid-template-columns: minmax(0, 10rem) minmax(0, 10rem) minmax(0, 1fr); gap: 12px; }
	.fix-fields label, .handover-fields label { display: grid; gap: 6px; color: #202b3a; font-weight: 650; }

	/* The choice so far, kept in view while scrolling the list. */
	.select-bar { position: sticky; bottom: 12px; z-index: 2; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 20px; margin-top: 20px; padding: 14px 18px; border: 1px solid #c89116; border-radius: 12px; background: #182332; box-shadow: 0 8px 24px rgba(24, 35, 50, .18); }
	.bar-text { display: grid; gap: 2px; min-width: 0; color: #e7dcc2; font-size: .875rem; }
	.bar-text .num { white-space: normal; text-align: left !important; }
	.bar-text strong { color: #fff; font-size: 1rem; }
	.select-bar button.secondary { border: 1px solid #5b6878 !important; background: transparent !important; color: #fff !important; }

	.handover-form h2:focus-visible, .review-box h2:focus-visible { outline: 3px solid #9b7110; outline-offset: 4px; border-radius: 4px; }
	.handover-form, .review-box { scroll-margin-top: 96px; }
	.handover-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px 20px; }
	.handover-fields .wide, .fix-fields .wide { grid-column: 1 / -1; }
	.review-box { display: grid; gap: 14px; margin-top: 24px; padding: 20px; border: 1px solid #e2c873; border-radius: 12px; background: #fdf7e7; }
	.review-box > p { margin: 0; color: #4d3808; }
	.review-meta { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px 20px; margin: 0; }
	.review-meta dt { color: #6b5a33; font-size: .78rem; font-weight: 700; }
	.review-meta dd { margin: 2px 0 0; color: #182332; font-weight: 650; overflow-wrap: anywhere; }
	.review-table { background: #fff; }
	.review-table tfoot th, .review-table tfoot td { background: #f6efe0; color: #182332; font-weight: 700; }

	@container admin-content (max-width: 760px) {
		.figures { grid-template-columns: repeat(2, minmax(0, 1fr)); }
		.handover-fields, .fix-fields, .review-meta { grid-template-columns: minmax(0, 1fr); }
		/* Items as cards: checkbox and item on top, figures beneath. */
		.intake-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
		.intake-table, .intake-table tbody { display: block; }
		.intake-table tr { display: grid; grid-template-columns: 52px minmax(0, 1fr); gap: 2px 8px; padding: 10px 6px; border-bottom: 1px solid #eeeae2; }
		.admin-workspace.admin-workspace .intake-table td { padding: 0; border: 0; text-align: left !important; }
		.intake-table td.pick { grid-row: 1 / span 6; }
		.intake-table td.item { grid-column: 2 / -1; }
		.intake-table td:not(.pick):not(.item):not(.act) { grid-column: 2; display: flex; justify-content: space-between; gap: 12px; }
		.intake-table td[data-label]::before { content: attr(data-label); color: #526070; font-size: .8rem; font-weight: 600; }
		.admin-workspace.admin-workspace .intake-table tr.chosen td { background: transparent; }
		.intake-table tr.chosen { background: #fdf6e3; }
		.select-bar .actions { width: 100%; }
		.select-bar .actions button { flex: 1 1 10rem; }
		.intake-table td.act { grid-column: 2; justify-self: start; width: auto; margin-top: 6px; }
		.intake-table tr.fix-row { display: block; }
		.intake-table tr.fix-row td { display: block; padding: 8px 0; }
	}
</style>
