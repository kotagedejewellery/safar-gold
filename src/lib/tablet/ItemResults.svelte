<script lang="ts" module>
	export type ResultRow = {
		description: string;
		status: 'waiting' | 'checking' | 'checked' | 'validating' | 'validated';
		weight: { initial: string | null; validation?: string | null };
		purity: { initial: string | null; validation?: string | null };
		price?: string | null;
		/** Logam mulia: its buyback category, which sets the price in place of a karat. */
		category?: string | null;
		/** The karat the price rests on ("17K", "Murni"); otherwise it is read from the latest purity. */
		karat?: string | null;
		/** Logam mulia: the PMV verdict (Sesuai or Tidak sesuai) once recorded. */
		pmv?: string | null;
		/** Still the first check's estimate while the item is being validated. */
		estimated?: boolean;
		/** Below K6, or refused by PMV: Safar does not buy the item, its price is Rp 0 (owner, 2026-12-24). */
		rejected?: boolean;
	};
</script>

<script lang="ts">
	import { karatOf } from '../karat';
	// The items as one compact table. In validation the weight reads "first check → re-check" and the purity is shown only
	// as the karat (Kadar final is picked as a karat, owner 2026-12-24); before it, the estimated purity in percent. The
	// karat column follows the latest priced purity. Logam mulia (lm) shows its XRF percent, its PMV verdict and its buyback
	// category in place of the karat. A price column shows once prices are known.
	let { rows, validation = false, current = -1, lm = false }: { rows: ResultRow[]; validation?: boolean; current?: number; lm?: boolean } = $props();
	const labels: Record<ResultRow['status'], string> = { waiting: 'Menunggu', checking: 'Sedang diperiksa', checked: 'Diperiksa', validating: 'Sedang divalidasi', validated: 'Divalidasi' };
	const decimal = (value: string) => value.replace('.', ',');
	const grams = (value: string | null | undefined) => value ? `${decimal(value)} g` : null;
	const percent = (value: string | null | undefined) => value ? `${decimal(value)}%` : null;
	const rupiah = (digits: string) => `Rp ${BigInt(digits).toLocaleString('id-ID')}`;
	const showPrice = $derived(rows.some((row) => row.price));
</script>

{#snippet pair(initial: string | null, recheck: string | null)}
	<td class="num">
		{#if validation}
			<span class="was">{initial ?? '—'}</span><span class="arrow" aria-hidden="true">→</span><span class="visually-hidden">, validasi{' '}</span><strong class:quiet={!recheck}>{recheck ?? 'menunggu'}</strong>
		{:else}<strong class:quiet={!initial}>{initial ?? '—'}</strong>{/if}
	</td>
{/snippet}

<div class="results"role="region" aria-label="Barang dan hasil pemeriksaan">
	<table>
		<thead>
			<tr><th scope="col" class="no">No</th><th scope="col">Barang</th><th scope="col">Status</th>
				<th scope="col" class="num">{validation ? 'Berat awal → validasi' : 'Berat'}</th>
				{#if !validation}<th scope="col" class="num">{lm ? 'Kadar XRF' : 'Estimasi kadar'}</th>{/if}
				{#if lm}<th scope="col" class="num">PMV</th>{/if}
				<th scope="col" class="num">{lm ? 'Kategori' : 'Karat'}</th>
				{#if showPrice}<th scope="col" class="num">{validation || lm ? 'Harga' : 'Perkiraan harga'}</th>{/if}</tr>
		</thead>
		<tbody>
			{#each rows as row, index}
				{@const latestPurity = row.purity.validation ?? row.purity.initial}
				{@const karat = row.karat ?? (karatOf(latestPurity) ? `${karatOf(latestPurity)}K` : null)}
				<tr class:current={index === current}>
					<td class="no">{index + 1}</td>
					<td class="name">{row.description}</td>
					<td><span class="status {row.status}">{labels[row.status]}</span></td>
					{@render pair(grams(row.weight.initial), grams(row.weight.validation))}
					{#if !validation}{@render pair(percent(row.purity.initial), null)}{/if}
					{#if lm}<td class="num"><strong class:quiet={!row.pmv} class:refused-value={row.rejected}>{row.pmv ?? '—'}</strong></td>{/if}
					<td class="num">{#if row.category}<span class="karat">{row.category}</span>{:else if karat}<span class="karat" class:rejected={row.rejected}>{karat}</span>{:else}<span class="quiet">—</span>{/if}</td>
					{#if showPrice}<td class="num"><strong>{row.price ? rupiah(row.price) : '—'}</strong>{#if row.rejected}<small class="refused">Tidak diterima</small>{:else if row.estimated}<small class="estimate">Perkiraan</small>{/if}</td>{/if}
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<style>
	/* position: relative keeps the absolutely positioned screen-reader text inside the scroller, so it cannot widen the page. */
	.results { position: relative; overflow-x: auto; border: 1px solid var(--t-line); border-radius: var(--t-radius); background: var(--t-card); }
	table { width: 100%; border-collapse: collapse; font-size: 1rem; }
	th { padding: 12px 16px; border-bottom: 1px solid var(--t-line); color: var(--t-muted); font-size: .8rem; font-weight: 700; letter-spacing: .02em; text-align: left; white-space: nowrap; }
	td { padding: 14px 16px; border-bottom: 1px solid var(--t-line); color: var(--t-text); white-space: nowrap; }
	tr:last-child td { border-bottom: 0; }
	tr.current td { background: #fdfaf2; }
	.no { width: 48px; color: var(--t-muted); }
	/* break-word, not anywhere: the column keeps its longest word whole (the table scrolls), and only a word too long for any width is broken. */
	.name { color: var(--t-ink); font-weight: 700; white-space: normal; overflow-wrap: break-word; }
	.num { text-align: right; }
	strong { color: var(--t-ink); font-weight: 700; }
	.quiet, strong.quiet { color: var(--t-quiet); font-weight: 500; }
	.was { color: var(--t-muted); }
	.arrow { margin: 0 8px; color: var(--t-gold-ink); }
	.status { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 999px; background: var(--t-tint); color: var(--t-muted); font-size: .85rem; font-weight: 700; }
	.status::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
	.status.checking, .status.validating { background: var(--t-gold-soft); color: var(--t-gold-ink); }
	.status.checking::before, .status.validating::before { animation: blink 1.4s ease-in-out infinite; }
	.status.checked { background: #e8edf4; color: #22406a; }
	.status.validated { background: var(--t-ok-soft); color: var(--t-ok); }
	.karat { display: inline-block; min-width: 44px; padding: 3px 10px; border-radius: 999px; background: var(--t-ink); color: #fff; font-size: .85rem; font-weight: 700; text-align: center; }
	.karat.rejected { background: #f6e3df; color: #8e1e1e; }
	.refused-value { color: #8e1e1e; }
	.estimate { display: block; margin-top: 2px; color: var(--t-muted); font-size: .8rem; font-weight: 600; }
	.refused { display: block; margin-top: 2px; color: #8e1e1e; font-size: .8rem; font-weight: 700; }
	@keyframes blink { 50% { opacity: .3; } }
</style>
