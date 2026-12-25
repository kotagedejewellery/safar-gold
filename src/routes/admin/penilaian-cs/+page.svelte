<script lang="ts">
	import '#lib/admin-workspace.css';
	import { tick } from 'svelte';
	import type { PageData } from './$types';
	import { average, fewScores, reviewTime, storeSummary } from './review-format';
	let { data }: { data: PageData } = $props();
	const ticket = (lane: string, number: number) => `${lane === 'lm' ? 'LM' : 'P'}-${String(number).padStart(3, '0')}`;
	const ratingNames = ['', 'Sangat kurang', 'Kurang', 'Cukup', 'Baik', 'Sangat baik'];
	const tone = (rating: number) => rating <= 2 ? 'low' : rating === 3 ? 'mid' : 'high';
	type Entry = PageData['latest'][number];
	// A review is low when any aspect is 1 or 2; older reviews have a Pelayanan score only.
	const scoresOf = (entry: Entry) => ([['Pelayanan', entry.rating], ['Kecepatan', entry.speed_rating], ['Penampilan', entry.appearance_rating]] as [string, number | null][]).filter((pair): pair is [string, number] => pair[1] !== null);
	const isLow = (entry: Entry) => scoresOf(entry).some(([, value]) => value <= 2);
	type Filter = 'all' | 'low' | 'comment';
	let filter = $state<Filter>('all'), csFilter = $state(''), latestPanel = $state<HTMLElement>();
	const summary = $derived(storeSummary(data.people));
	const now = new Date();
	// Filters work on the 50 reviews already loaded; the CS list follows who appears in them.
	const csNames = $derived([...new Set(data.latest.map((entry) => entry.cs_name))].sort((a, b) => a.localeCompare(b, 'id')));
	const byCs = $derived(csFilter ? data.latest.filter((entry) => entry.cs_name === csFilter) : data.latest);
	const counts = $derived({ all: byCs.length, low: byCs.filter(isLow).length, comment: byCs.filter((entry) => entry.comment).length });
	const shown = $derived(byCs.filter((entry) => filter === 'low' ? isLow(entry) : filter === 'comment' ? Boolean(entry.comment) : true));
	const filters: [Filter, string][] = [['all', 'Semua'], ['low', 'Nilai rendah (1–2)'], ['comment', 'Ada catatan']];
	const spreadText = (spread: number[]) => spread.map((count, index) => `nilai ${index + 1}: ${count}`).reverse().join(', ');
	async function showLow() { filter = 'low'; csFilter = ''; await tick(); latestPanel?.scrollIntoView({ behavior: 'smooth', block: 'start' }); latestPanel?.focus({ preventScroll: true }); }
</script>

<svelte:head><title>Penilaian CS — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main>
	<section class="admin-workspace">
		<h1>Penilaian CS</h1>
		<p>Nilai 1 sampai 5 untuk Pelayanan, Kecepatan dan Penampilan, serta catatan pelanggan dari tablet meja setelah pelayanan selesai. <small class="note">Hanya admin yang dapat melihat halaman ini.</small></p>

		<section class="summary" aria-label="Ringkasan 30 hari terakhir">
			<div class="tile"><span class="label">Rata-rata Pelayanan 30 hari</span><strong>{summary.average}</strong><small>Kecepatan {summary.speedAverage} · Penampilan {summary.appearanceAverage}</small></div>
			<div class="tile"><span class="label">Penilaian 30 hari</span><strong>{summary.scored}</strong><small>{summary.skipped} dilewati pelanggan</small></div>
			{#if summary.low > 0}
				<button type="button" class="tile alert" onclick={showLow}><span class="label">Nilai rendah 30 hari</span><strong>{summary.low}</strong><small>Lihat penilaian rendah</small></button>
			{:else}
				<div class="tile"><span class="label">Nilai rendah 30 hari</span><strong>0</strong><small>Tidak ada aspek bernilai 1 atau 2</small></div>
			{/if}
			<div class="tile"><span class="label">Tingkat respons</span><strong>{summary.responseRate}</strong><small>{summary.completed ? `${summary.answered} dari ${summary.completed} pelayanan selesai` : 'Belum ada pelayanan selesai'}</small></div>
		</section>

		<div class="page-panel">
			<div class="panel-heading"><div><h2>Rekap per CS</h2><p>Rata-rata dari penilaian yang diberi nilai. Nilai rendah berarti ada aspek bernilai 1 atau 2. Kecepatan dan Penampilan dinilai sejak 24 Des 2026.</p></div></div>
			{#if data.people.length === 0}<p class="empty">Belum ada penilaian atau pelayanan selesai dalam 30 hari terakhir.</p>{:else}
				<div class="table-wrap"><table class="recap"><thead><tr><th>CS</th><th>Pelayanan 30 hari</th><th>Sebaran Pelayanan</th><th class="number">Kecepatan</th><th class="number">Penampilan</th><th>Pelayanan seluruhnya</th><th class="number">Nilai rendah (30 hari)</th><th class="number">Dilewati (30 hari)</th><th class="number">Respons (30 hari)</th></tr></thead><tbody>
					{#each data.people as person (person.id)}
						{@const peak = Math.max(1, ...person.spread)}
						<tr>
							<td class="name"><strong>{person.name}</strong></td>
							<td data-label="Pelayanan 30 hari"><span class="val"><span class="avg">{average(person.recent_average)}</span> <span class="muted of">dari {person.recent_count} nilai</span>{#if person.recent_count > 0 && person.recent_count < fewScores}<span class="few">sedikit data</span>{/if}</span></td>
							<td data-label="Sebaran Pelayanan">
								<span class="spread" role="img" aria-label={`Sebaran: ${spreadText(person.spread)}`}>
									{#each person.spread as count, index (index)}<span class="bar-col" title={`Nilai ${index + 1}: ${count}`}><span class="bar {tone(index + 1)}" style:height={`${count ? Math.max(3, Math.round((count / peak) * 26)) : 0}px`}></span><span class="digit">{index + 1}</span></span>{/each}
								</span>
							</td>
							<td class="number" data-label="Kecepatan (30 hari)"><span class="avg small">{average(person.recent_speed_average)}</span></td>
							<td class="number" data-label="Penampilan (30 hari)"><span class="avg small">{average(person.recent_appearance_average)}</span></td>
							<td data-label="Pelayanan seluruhnya"><span class="val"><span class="avg small">{average(person.total_average)}</span> <span class="muted of">dari {person.total_count} nilai</span></span></td>
							<td class="number" data-label="Nilai rendah (30 hari)">{#if person.low_count}<span class="low-count">{person.low_count}</span>{:else}0{/if}</td>
							<td class="number" data-label="Dilewati (30 hari)">{person.skipped_count}</td>
							<td class="number" data-label="Respons (30 hari)">{person.completed_count ? `${person.recent_count + person.skipped_count} / ${person.completed_count}` : '–'}</td>
						</tr>
					{/each}
				</tbody></table></div>
				<p class="foot">Respons: penilaian yang diberi nilai atau dilewati, dibanding pelayanan yang diselesaikan CS dalam 30 hari terakhir.</p>
			{/if}
		</div>

		<div class="page-panel latest-panel" bind:this={latestPanel} tabindex="-1" aria-labelledby="latest-title">
			<div class="panel-heading"><div><h2 id="latest-title">Penilaian terbaru</h2><p>50 penilaian terakhir yang diberi nilai.</p></div></div>
			{#if data.latest.length === 0}<p class="empty">Belum ada penilaian yang diberi nilai.</p>{:else}
				<div class="toolbar">
					<div class="filters" role="group" aria-label="Saring penilaian">
						{#each filters as [value, name] (value)}<button type="button" class="secondary filter" aria-pressed={filter === value} onclick={() => filter = value}>{name} <span>{counts[value]}</span></button>{/each}
					</div>
					{#if csNames.length > 1}<label class="cs-filter">CS<select bind:value={csFilter}><option value="">Semua CS</option>{#each csNames as name (name)}<option value={name}>{name}</option>{/each}</select></label>{/if}
				</div>
				{#if shown.length === 0}
					<p class="empty">Tidak ada penilaian yang cocok. <button type="button" class="link" onclick={() => { filter = 'all'; csFilter = ''; }}>Tampilkan semua</button></p>
				{:else}
					<div class="table-wrap"><table class="latest"><thead><tr><th>Waktu</th><th>Antrean</th><th>CS</th><th>Nilai</th><th>Catatan</th></tr></thead><tbody>
						{#each shown as entry (entry.ticket_id)}<tr class:low={isLow(entry)}>
							<td class="nowrap when"><time datetime={entry.created_at}>{reviewTime(entry.created_at, now)}</time></td>
							<td class="nowrap" data-label="Antrean">{ticket(entry.lane, entry.number)}</td>
							<td class="name" data-label="CS">{entry.cs_name}</td>
							<td data-label="Nilai"><span class="scores">{#each scoresOf(entry) as [name, value] (name)}<span class="rating {tone(value)}" title={ratingNames[value]}>{name} <strong>{value}</strong></span>{/each}</span></td>
							<td class="comment">{#if entry.comment}{entry.comment}{:else}<span class="muted">Tanpa catatan</span>{/if}</td>
						</tr>{/each}
					</tbody></table></div>
				{/if}
			{/if}
		</div>
	</section>
</main>

<style>
	:global(body) { margin: 0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	:global(*) { box-sizing: border-box; }
	.note { display: block; margin-top: 4px; color: #6a7482; font-size: .85rem; }
	.page-panel { margin-top: 24px; }
	.latest-panel { scroll-margin-top: 110px; }
	.latest-panel:focus { outline: none; }
	p { color: #526070; line-height: 1.5; }
	.summary { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-top: 24px; }
	.tile { display: grid; gap: 4px; align-content: start; min-width: 0; padding: 16px 18px; border: 1px solid #e9e1d2; border-radius: 14px; background: #fffcf6; color: #182332; text-align: left; font: inherit; }
	.tile .label { color: #526070; font-size: .82rem; font-weight: 650; }
	.tile strong { font-size: 1.8rem; line-height: 1.15; font-variant-numeric: tabular-nums; }
	.tile small { color: #526070; font-size: .85rem; }
	.admin-workspace.admin-workspace button.tile.alert { border: 1px solid #dca8a8; background: #fff3f3; color: #6e1a1a; cursor: pointer; }
	.admin-workspace.admin-workspace button.tile.alert:hover { background: #fde8e8; }
	button.tile.alert .label, button.tile.alert small { color: #8e1e1e; }
	button.tile.alert small { text-decoration: underline; text-underline-offset: 3px; font-weight: 650; }
	.admin-workspace .number { text-align: right; }
	.name { min-width: 9rem; }
	.nowrap { white-space: nowrap; }
	.comment { min-width: 12rem; white-space: pre-wrap; overflow-wrap: anywhere; }
	.muted { color: #6b6b6b; }
	.avg { color: #182332; font-size: 1.15rem; font-weight: 700; font-variant-numeric: tabular-nums; }
	.avg.small { font-size: 1rem; }
	.of { white-space: nowrap; }
	.few { display: inline-block; margin-left: 6px; padding: 1px 8px; border-radius: 99px; background: #efe9da; color: #5c4a20; font-size: .75rem; font-weight: 650; }
	.low-count { padding: 2px 10px; border-radius: 99px; background: #f6dede; color: #6e1a1a; font-weight: 700; }
	.spread { display: inline-flex; align-items: flex-end; gap: 4px; }
	.bar-col { display: grid; justify-items: center; gap: 2px; }
	.bar { display: block; width: 12px; border-radius: 3px 3px 0 0; }
	.bar.low { background: #c0504d; } .bar.mid { background: #b9b2a2; } .bar.high { background: #4f8a5f; }
	.digit { color: #6a7482; font-size: .7rem; line-height: 1; }
	.foot { margin: 10px 0 0; font-size: .85rem; }
	.toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; margin: 0 0 16px; }
	.filters { display: flex; flex-wrap: wrap; gap: 8px; }
	.admin-workspace.admin-workspace .filters button.filter { display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 8px 14px; border-color: #ded6c4; border-radius: 99px; font: inherit; font-size: .875rem; font-weight: 650; cursor: pointer; }
	.admin-workspace.admin-workspace .filters button.filter[aria-pressed='true'] { border-color: #182332; background: #182332; color: #fffcf5; }
	.filters span { font-variant-numeric: tabular-nums; opacity: .75; }
	.cs-filter { display: inline-flex; align-items: center; gap: 8px; color: #202b3a; font-size: .875rem; font-weight: 650; }
	.cs-filter select { min-height: 40px; padding: 6px 10px; font: inherit; }
	.admin-workspace.admin-workspace button.link { padding: 0; border: 0; background: none; color: #71520b; font: inherit; font-weight: 650; text-decoration: underline; text-underline-offset: 4px; cursor: pointer; }
	tr.low td { background: #fff5f5; }
	.scores { display: flex; flex-wrap: wrap; gap: 6px; }
	.rating { white-space: nowrap; display: inline-flex; align-items: baseline; gap: 6px; padding: 3px 10px; border-radius: 99px; font-size: .875rem; }
	.rating strong { font-size: 1rem; }
	.rating.high { background: #e3f1e6; color: #22543a; }
	.rating.mid { background: #efe9da; color: #4a4030; }
	.rating.low { background: #f6dede; color: #6e1a1a; }
	@container admin-content (max-width: 640px) { .summary { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
	/* Narrow content: each row becomes a card, labels taken from the column names. */
	@container admin-content (max-width: 760px) {
		.admin-workspace.admin-workspace .table-wrap { overflow: visible; border: 0; background: none; }
		table, tbody, tr, td { display: block; }
		thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
		.admin-workspace.admin-workspace tr { margin: 0 0 10px; padding: 12px 14px; border: 1px solid #e9e1d2; border-radius: 12px; background: #fff; }
		.admin-workspace.admin-workspace tr.low { background: #fff5f5; }
		tr.low td { background: none; }
		.admin-workspace.admin-workspace td { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 6px 0; border: 0; text-align: left; }
		.admin-workspace.admin-workspace td[data-label]::before { content: attr(data-label); color: #526070; font-size: .8rem; font-weight: 650; }
		.recap td.name, .latest td.when { padding-bottom: 8px; border-bottom: 1px solid #f0e9da; }
		.latest td.when { color: #526070; font-size: .875rem; }
		.admin-workspace.admin-workspace .latest td.comment { display: block; min-width: 0; padding-top: 8px; }
		.name { min-width: 0; }
		.val { text-align: right; }
		.scores { justify-content: flex-end; }
	}
</style>
