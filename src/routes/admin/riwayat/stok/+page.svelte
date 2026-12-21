<script lang="ts">
	import '#lib/admin-workspace.css';
	import '../riwayat.css';
	import { onMount } from 'svelte';
	import { formatAmount } from '../../../tv/price-format';
	import { daysBefore, downloadCsv, graphql, rangeProblem, shortDate, ticketLabel, today, dateTime } from '../riwayat';
	type Movement = { id: string; created_at: string; kind: string; direction: 'in' | 'out'; quantity: string; balance: string; reason: string; item_id: string; item_name: string; unit: string; actor_name: string;
		lane: 'lm' | 'perhiasan' | null; number: number | null; service_date: string | null };

	// The same names as the history drawer of each item in Stok.
	const kinds: Record<string, string> = { reversal: 'Pembalik koreksi', replacement: 'Pengganti koreksi', sale: 'Penjualan', processing: 'Hasil pengolahan', stock_in: 'Stok masuk', count: 'Opname', stock_out: 'Keluar' };
	// Only logam mulia (keping) and fine gold (gram) are counted; fine gold is weighed again, so its count reads "Timbang ulang".
	const kindLabel = (movement: Movement) => movement.kind === 'count' && movement.unit === 'gram' ? 'Timbang ulang' : kinds[movement.kind] ?? (movement.direction === 'in' ? 'Tambah' : 'Kurangi');
	const filters = [['', 'Semua jenis'], ['stock_in', 'Stok masuk'], ['count', 'Opname / timbang ulang'], ['stock_out', 'Keluar'], ['sale', 'Penjualan'], ['processing', 'Hasil pengolahan'], ['correction', 'Koreksi'], ['manual', 'Tambah / kurangi manual']] as const;
	const qty = (value: string) => formatAmount(value);

	let to = $state(today()), from = $state(daysBefore(today(), 29)), kind = $state(''), search = $state('');
	let movements = $state<Movement[]>([]);
	let cursors = $state<(string | null)[]>([null]), nextCursor = $state<string | null>(null);
	let loading = $state(true), loadError = $state(''), problem = $state(''), exporting = $state(false);
	let shown = $state({ from: '', to: '' });

	const query = `query($from: String, $to: String, $kind: String, $q: String, $after: ID) { stockMovementHistory(from: $from, to: $to, kind: $kind, q: $q, after: $after) {
		movements { id created_at kind direction quantity balance reason item_id item_name unit actor_name lane number service_date } nextCursor from to } }`;
	const variables = (after: string | null) => ({ from, to, kind: kind || null, q: search.trim() || null, after });
	let request = 0;
	async function load(next: (string | null)[]) {
		problem = rangeProblem(from, to);
		if (problem) return;
		const mine = ++request;
		loading = true; loadError = '';
		try {
			const result = (await graphql<{ stockMovementHistory: { movements: Movement[]; nextCursor: string | null; from: string; to: string } }>(query, variables(next[next.length - 1]))).stockMovementHistory;
			if (mine !== request) return;
			movements = result.movements; nextCursor = result.nextCursor; cursors = next; shown = { from: result.from, to: result.to };
		} catch { if (mine === request) { movements = []; nextCursor = null; loadError = 'Riwayat stok tidak dapat dimuat. Periksa koneksi dan coba lagi.'; } }
		finally { if (mine === request) loading = false; }
	}
	async function exportCsv() {
		exporting = true; loadError = '';
		try {
			const rows: Movement[] = [];
			let after: string | null = null;
			do {
				const page: { movements: Movement[]; nextCursor: string | null } = (await graphql<{ stockMovementHistory: { movements: Movement[]; nextCursor: string | null } }>(query, variables(after))).stockMovementHistory;
				rows.push(...page.movements); after = page.nextCursor;
			} while (after && rows.length < 5000);
			downloadCsv(`riwayat-stok-${shown.from}-${shown.to}.csv`, ['Waktu', 'Barang', 'Satuan', 'Jenis', 'Arah', 'Jumlah', 'Saldo', 'Keterangan', 'Antrean', 'Oleh'],
				rows.map((row) => [row.created_at, row.item_name, row.unit, kindLabel(row), row.direction === 'in' ? 'Masuk' : 'Keluar', row.quantity, row.balance, row.reason,
					row.lane && row.number ? ticketLabel(row.lane, row.number) : null, row.actor_name]));
		} catch { loadError = 'File CSV belum dapat dibuat. Periksa koneksi dan coba lagi.'; }
		finally { exporting = false; }
	}
	onMount(() => { void load([null]); });
</script>

<svelte:head><title>Riwayat stok — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main>
	<section class="admin-workspace riwayat">
		<h1>Riwayat stok</h1>
		<p>Setiap pergerakan stok dari semua barang: stok masuk, opname, penjualan, hasil pengolahan, barang keluar dan koreksi. Koreksi tetap dilakukan dari Riwayat di setiap barang pada halaman Stok.</p>

		<form class="filter-bar" onsubmit={(event) => { event.preventDefault(); void load([null]); }}>
			<label>Dari<input type="date" max={to || today()} bind:value={from} /></label>
			<label>Sampai<input type="date" max={today()} bind:value={to} /></label>
			<label>Jenis<select bind:value={kind}>{#each filters as [value, label] (value)}<option {value}>{label}</option>{/each}</select></label>
			<label class="grow">Nama barang<input type="search" maxlength="80" placeholder="Misalnya LM 1 gram" autocomplete="off" bind:value={search} /></label>
			<button type="submit" disabled={loading}>Tampilkan</button>
			<button type="button" class="secondary push" disabled={loading || exporting || !movements.length} onclick={exportCsv}>{exporting ? 'Menyiapkan…' : 'Unduh CSV'}</button>
		</form>
		{#if problem}<p class="filter-problem" role="alert">{problem}</p>{/if}
		{#if shown.from}<p class="range-note">Pergerakan {shortDate(shown.from)} – {shortDate(shown.to)}, terbaru lebih dulu.</p>{/if}

		<div class="page-panel">
			{#if loadError}<p class="error" role="alert">{loadError}</p>{/if}
			{#if loading}<p>Memuat riwayat…</p>
			{:else if movements.length === 0}<p class="empty">Tidak ada pergerakan stok yang cocok dengan filter ini.</p>
			{:else}
				<div class="table-wrap"><table class="history-list"><thead><tr><th>Waktu</th><th>Barang</th><th>Jenis</th><th class="num">Jumlah</th><th class="num">Saldo</th><th>Keterangan</th><th>Oleh</th></tr></thead><tbody>
					{#each movements as movement (movement.id)}<tr>
						<td><strong>{dateTime(movement.created_at)}</strong></td>
						<td>{movement.item_name}</td>
						<td><span class="badge {movement.direction}">{kindLabel(movement)}</span></td>
						<td class="num" data-side>{movement.direction === 'in' ? '+' : '−'}{qty(movement.quantity)} {movement.unit}</td>
						<td class="num" data-side>{qty(movement.balance)} {movement.unit}</td>
						<td class="row-cell">{movement.reason}{#if movement.lane && movement.number}<small>Antrean {ticketLabel(movement.lane, movement.number)}{movement.service_date ? `, ${shortDate(movement.service_date)}` : ''}</small>{/if}</td>
						<td class="row-cell">{movement.actor_name}</td>
					</tr>{/each}
				</tbody></table></div>
			{/if}
			{#if cursors.length > 1 || nextCursor}<nav class="pages" aria-label="Halaman riwayat stok">
				<button type="button" class="secondary" disabled={loading || cursors.length === 1} onclick={() => load(cursors.slice(0, -1))}>Halaman sebelumnya</button>
				<span>Halaman {cursors.length}</span>
				<button type="button" class="secondary" disabled={loading || !nextCursor} onclick={() => nextCursor && load([...cursors, nextCursor])}>Halaman berikutnya</button>
			</nav>{/if}
		</div>
	</section>
</main>

<style>
	:global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
</style>
