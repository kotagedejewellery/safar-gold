<script lang="ts">
	import { formatAmount } from '../../tv/price-format';
	import { byKey, changeOf, groupEntries, type Entry, type GroupId } from './price-groups';
	// A published list laid out as the daily sheet: one column per group (Jual LM, Buyback LM, Buyback perhiasan,
	// Lainnya) side by side, so 36 prices read as about 13 rows. With `before`, each price shows its earlier amount and
	// change, and `onlyChanged` keeps only prices that moved or are new. `tv` marks the prices the TV shows too. On a
	// narrow container the groups become tabs.
	let { entries, before = null, tv = null, onlyChanged = false, label }: { entries: Entry[]; before?: Entry[] | null; tv?: Set<string> | null; onlyChanged?: boolean; label: string } = $props();
	const earlier = $derived(before ? byKey(before) : null);
	const groups = $derived(groupEntries(entries).map((group) => ({
		...group,
		rows: group.rows.map((row) => ({ ...row, change: earlier ? changeOf(row.entry, earlier) : null })).filter((row) => !onlyChanged || !row.change || row.change.tone !== 'same')
	})).filter((group) => group.rows.length));
	let chosen = $state<GroupId | null>(null);
	const active = $derived(groups.some((group) => group.id === chosen) ? chosen : groups[0]?.id ?? null);
	const shown = (amount: string) => `Rp ${formatAmount(amount)}`;
</script>

<div class="price-groups" class:compare={!!before}>
	{#if groups.length === 0}
		<p class="empty">{onlyChanged ? 'Tidak ada harga yang berubah.' : 'Belum ada harga.'}</p>
	{:else}
		{#if groups.length > 1}<div class="group-tabs" role="group" aria-label={`Kelompok ${label}`}>{#each groups as group (group.id)}<button type="button" class="secondary chip" aria-pressed={active === group.id} onclick={() => chosen = group.id}>{group.title} <span>{group.rows.length}</span></button>{/each}</div>{/if}
		<div class="groups">
			{#each groups as group (group.id)}
				<section class="group" class:active={active === group.id} aria-label={`${group.title}, ${label}`}>
					<h3>{group.title}{#if group.unit}<small>per {group.unit}</small>{/if}</h3>
					<table>
						{#if before}<thead><tr><th scope="col"><span class="sr-only">Harga</span></th><th scope="col" class="num">Sebelum</th><th scope="col" class="num">Sesudah</th></tr></thead>{/if}
						<tbody>
							{#each group.rows as row (row.key)}
								<tr class={row.change?.tone ?? ''}>
									<th scope="row">{row.label}{#if !group.unit}<small>per {row.entry.unit}</small>{/if}{#if tv?.has(row.key)}<span class="tv" title="Juga tampil di TV">TV<span class="sr-only">, juga tampil di TV</span></span>{/if}</th>
									{#if before}<td class="num was">{row.change?.before ? shown(row.change.before) : '—'}</td>{/if}
									<td class="num amount">{shown(row.entry.amount)}
										{#if row.change && row.change.tone !== 'same'}<span class="change {row.change.tone}">{#if row.change.tone === 'new'}Baru{:else}<span aria-hidden="true">{row.change.tone === 'up' ? '+' : '−'}</span><span class="sr-only">{row.change.tone === 'up' ? 'naik' : 'turun'}{' '}</span>{row.change.text}{/if}</span>{/if}
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</section>
			{/each}
		</div>
	{/if}
</div>

<style>
	.price-groups { container: price-groups / inline-size; }
	.groups { display: grid; grid-template-columns: repeat(auto-fit, minmax(13.5rem, 1fr)); max-width: calc(4 * 22rem + 3 * 24px); gap: 12px 24px; align-items: start; }
	/* Columns keep a readable width: a list does not stretch over a wide panel, and one compared group stays half width. */
	.compare .groups { grid-template-columns: repeat(auto-fill, minmax(19rem, 1fr)); max-width: none; }
	.group { min-width: 0; }
	h3 { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 2px 8px; margin: 0; padding-bottom: 6px; border-bottom: 2px solid #c89116; color: #182332; font: 700 1rem/1.3 'Safar Playfair', Georgia, serif; }
	h3 small { color: #526070; font: 500 .75rem 'Safar Manrope', system-ui, sans-serif; }
	table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
	.price-groups .group thead th { padding: 6px 0 4px; color: #526070; font-size: .72rem; font-weight: 650; text-align: left; }
	.price-groups .group :is(th, td) { padding: 7px 0; border-bottom: 1px solid #eee7d9; vertical-align: baseline; }
	.price-groups tbody tr:last-child :is(th, td) { border-bottom: 0; }
	.price-groups .group tbody th { padding-right: 10px; color: #1a1a1a; font-size: .875rem; font-weight: 600; text-align: left; }
	tbody th small { display: block; color: #526070; font-size: .72rem; font-weight: 500; }
	.price-groups .group .num { text-align: right; white-space: nowrap; }
	td.amount { color: #1a1a1a; font-size: .9rem; font-weight: 700; }
	.price-groups .group td.was { padding-right: 12px; color: #6b6458; font-size: .8rem; }
	.change { display: block; font-size: .72rem; font-weight: 700; }
	.change.up { color: #6b4e0c; } .change.down { color: #8a3a12; } .change.new { color: #24406f; }
	.tv { display: inline-block; margin-left: 6px; padding: 0 6px; border-radius: 4px; background: #182332; color: #f0d79c; font-size: .62rem; font-weight: 750; letter-spacing: .04em; vertical-align: 2px; }
	.empty { margin: 0; color: #526070; }
	.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
	/* Tabs only where two columns no longer fit side by side (2 × 13.5rem + 24px). */
	.group-tabs { display: none; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
	.chip { min-height: 40px; padding: 4px 12px; border: 1px solid #c9c5bb; border-radius: 99px; background: #fff; color: #182332; font: inherit; font-size: .85rem; font-weight: 600; cursor: pointer; }
	.chip span { color: #526070; font-weight: 500; }
	.price-groups .chip.secondary[aria-pressed='true'] { border-color: #182332; background: #182332; color: #fff9ef; }
	.price-groups .chip.secondary[aria-pressed='true'] span { color: #e7dcc2; }
	.chip:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	@container price-groups (max-width: 455px) {
		.group-tabs { display: flex; }
		.groups { grid-template-columns: minmax(0, 1fr); }
		.group:not(.active) { display: none; }
	}
</style>
