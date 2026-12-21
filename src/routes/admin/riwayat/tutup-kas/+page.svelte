<script lang="ts">
	import '#lib/admin-workspace.css';
	import '../riwayat.css';
	import { onMount } from 'svelte';
	import { serviceDate } from '../../../../lib/customer-format';
	import { graphql, rupiah, dateTime } from '../riwayat';
	type Closing = { id: string; date: string; receive_count: number; pay_count: number; receive_cash: string; receive_transfer: string; pay_cash: string; pay_transfer: string; pending_count: number; note: string | null; closed_at: string; closed_by_name: string };

	const net = (day: Closing) => BigInt(day.receive_cash) - BigInt(day.pay_cash);
	const signed = (value: bigint) => value < 0n ? `− ${rupiah(-value)}` : rupiah(value);
	let closings = $state<Closing[]>([]), loading = $state(true), loadError = $state('');
	async function load() {
		loading = true; loadError = '';
		try { closings = (await graphql<{ financeCashClosings: Closing[] }>('{ financeCashClosings { id date receive_count pay_count receive_cash receive_transfer pay_cash pay_transfer pending_count note closed_at closed_by_name } }')).financeCashClosings; }
		catch { closings = []; loadError = 'Riwayat tutup kas tidak dapat dimuat. Periksa koneksi dan coba lagi.'; }
		finally { loading = false; }
	}
	onMount(() => { void load(); });
</script>

<svelte:head><title>Riwayat tutup kas — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main>
	<section class="admin-workspace riwayat">
		<h1>Riwayat tutup kas</h1>
		<p>Rekap setiap hari kas yang sudah ditutup. Lihat membuka rekap tanggal itu di Tutup kas, lengkap dengan rinciannya, cetak dan CSV.</p>

		<div class="page-panel">
			<div class="panel-heading"><div><h2>Kas yang sudah ditutup</h2><p>Terbaru lebih dulu. Selisih tunai: diterima tunai dikurangi dibayarkan tunai.</p></div><button type="button" class="secondary" disabled={loading} onclick={load}>Muat ulang</button></div>
			{#if loadError}<p class="error" role="alert">{loadError}</p>{/if}
			{#if loading}<p>Memuat riwayat…</p>
			{:else if closings.length === 0}<p class="empty">Belum ada kas yang ditutup.</p>
			{:else}
				<div class="table-wrap"><table class="history-list"><thead><tr><th>Tanggal</th><th class="num">Diterima</th><th class="num">Dibayarkan</th><th class="num">Selisih tunai</th><th>Ditutup oleh</th><th class="actions-head">Tindakan</th></tr></thead><tbody>
					{#each closings as closing (closing.id)}<tr>
						<td><strong>{serviceDate(closing.date)}</strong><small>{closing.receive_count + closing.pay_count} transaksi{closing.pending_count ? `, ${closing.pending_count} menunggu saat ditutup` : ''}</small></td>
						<td class="num">{rupiah(BigInt(closing.receive_cash) + BigInt(closing.receive_transfer))}</td>
						<td class="num">{rupiah(BigInt(closing.pay_cash) + BigInt(closing.pay_transfer))}</td>
						<td class="num" data-side>{signed(net(closing))}</td>
						<td>{closing.closed_by_name}<small>{dateTime(closing.closed_at)}</small>{#if closing.note}<small>{closing.note}</small>{/if}</td>
						<td class="row-cell"><div class="row-actions"><a href={`/admin/tutup-kas?tanggal=${closing.date}`} aria-label={`Lihat tutup kas ${serviceDate(closing.date)}`}>Lihat</a></div></td>
					</tr>{/each}
				</tbody></table></div>
			{/if}
		</div>
	</section>
</main>

<style>
	:global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
</style>
