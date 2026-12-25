<script lang="ts">
	import type { PageData } from './$types';
	let { data }: { data: PageData } = $props();
	type Line = { item_id: string; description: string; amount_rupiah: string; formula_rupiah?: string | null; price_note?: string | null };
	type Event = { action: string; method: string | null; reference: string | null; actor_name: string; created_at: string };
	let payment = $derived(data.payment as typeof data.payment & { items: Line[]; last_event: Event | null; total_rupiah: string; discount_rupiah: string; discount_reason: string | null; status: string; direction: string; invoice_number: string; lane: string; number: number; service_date: string; owner_name: string; submitted_at: string; version: number; customer_name: string | null });
	import { serviceDate } from '../../../../../lib/customer-format';
	const rupiah = (digits: string) => `Rp ${BigInt(digits).toLocaleString('id-ID')}`;
	const when = (value: string) => new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'long', timeStyle: 'short' }) + ' WIB';
	let ticket = $derived(`${payment.lane === 'lm' ? 'LM' : 'P'}-${String(payment.number).padStart(3, '0')}`);
	const statusName: Record<string, string> = { pending: 'Menunggu konfirmasi Finance', paid: 'Dibayar', outdated: 'Tidak berlaku: rincian berubah', replaced: 'Tidak berlaku: diganti pengajuan baru' };
</script>

<svelte:head><title>Invoice internal {payment.invoice_number} — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main>
	<div class="controls"><a href="/admin/pembayaran">Kembali ke pembayaran</a><button onclick={() => window.print()}>Cetak</button></div>
	<article aria-label={`Invoice internal ${payment.invoice_number}`}>
		<header><strong class="brand">Safar Gold</strong><span>Invoice internal · sementara</span></header>
		<h1>{payment.invoice_number}</h1>
		<dl>
			<div><dt>Jenis</dt><dd>{payment.direction === 'receive' ? 'Pelanggan membeli (Safar menerima)' : 'Buyback (Safar membayar pelanggan)'}</dd></div>
			<div><dt>Antrean</dt><dd>{ticket}, {serviceDate(payment.service_date)}</dd></div>
			{#if payment.customer_name}<div><dt>Pelanggan</dt><dd>{payment.customer_name}</dd></div>{/if}
			<div><dt>CS</dt><dd>{payment.owner_name}</dd></div>
			<div><dt>Diajukan</dt><dd>{when(payment.submitted_at)}, rincian versi {payment.version}</dd></div>
			<div><dt>Status</dt><dd>{statusName[payment.status] ?? payment.status}{#if payment.status === 'paid' && payment.last_event}{' '}{payment.last_event.method === 'transfer' ? 'transfer' : 'tunai'}<span class="sub">{payment.last_event.actor_name}, {when(payment.last_event.created_at)}{#if payment.last_event.reference}, ref. {payment.last_event.reference}{/if}</span>{/if}</dd></div>
		</dl>
		<table><thead><tr><th>Barang</th><th class="amount">Nominal</th></tr></thead><tbody>{#each payment.items as line (line.item_id)}<tr><td>{line.description}{#if line.price_note}<span class="sub">Harga acuan {line.formula_rupiah ? rupiah(line.formula_rupiah) : '—'}; alasan CS: {line.price_note}</span>{/if}</td><td class="amount">{rupiah(line.amount_rupiah)}</td></tr>{/each}</tbody>
			<tfoot>{#if payment.discount_rupiah && payment.discount_rupiah !== '0'}<tr><td>Subtotal</td><td class="amount">{rupiah((BigInt(payment.total_rupiah) + BigInt(payment.discount_rupiah)).toString())}</td></tr><tr><td>Diskon<span class="sub">Alasan CS: {payment.discount_reason}</span></td><td class="amount">− {rupiah(payment.discount_rupiah)}</td></tr>{/if}<tr><th>Total</th><th class="amount">{rupiah(payment.total_rupiah)}</th></tr></tfoot></table>
		<p class="note">Nominal sesuai rincian yang disetujui pelanggan. Dokumen internal untuk Finance; bukan nota, akad, atau bukti pembayaran pelanggan. Template resmi belum ditetapkan.</p>
	</article>
</main>

<style>
	:global(*) { box-sizing: border-box; }
	:global(body) { margin: 0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	main { max-width: 760px; padding: 32px 20px; margin: auto; }
	.controls { display: flex; flex-wrap: wrap; gap: 16px; align-items: center; justify-content: space-between; margin-bottom: 24px; }
	a { color: #71520b; text-underline-offset: 4px; }
	button { min-height: 48px; padding: 10px 18px; border: 0; border-radius: 8px; background: #c89116; color: #182332; font: inherit; font-weight: 650; cursor: pointer; }
	button:focus-visible, a:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	article { padding: 32px; border: 1px solid #e8e4d8; background: #fff; }
	header { display: flex; justify-content: space-between; gap: 12px; padding-bottom: 12px; border-bottom: 2px solid #c89116; }
	.brand { font: 700 1.2rem 'Safar Playfair', Georgia, serif; color: #182332; }
	header span { color: #526070; font-size: .85rem; }
	h1 { margin: 20px 0 12px; font: 700 1.6rem 'Safar Playfair', Georgia, serif; color: #182332; font-variant-numeric: lining-nums tabular-nums; }
	dl { display: grid; gap: 6px; margin: 0 0 20px; }
	dl div { display: grid; grid-template-columns: 7rem minmax(0, 1fr); gap: 8px; }
	dt { color: #526070; } dd { margin: 0; overflow-wrap: anywhere; }
	.sub { display: block; color: #526070; font-size: .9rem; }
	table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
	th, td { padding: 10px 0; border-bottom: 1px solid #eeeae2; text-align: left; }
	tfoot th { border-bottom: 0; font-size: 1.1rem; }
	.amount { text-align: right; white-space: nowrap; }
	.note { margin-top: 20px; color: #526070; font-size: .8rem; line-height: 1.5; }
	@media print { :global(body) { background: #fff; } main { padding: 0; max-width: none; } .controls { display: none; } article { border: 0; padding: 0; } }
</style>
