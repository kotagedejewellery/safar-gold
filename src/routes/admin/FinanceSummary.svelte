<script lang="ts">
	import { onMount } from 'svelte';
	type Summary = { pending: number; paid: number; receive_cash: string; receive_transfer: string; pay_cash: string; pay_transfer: string };
	const rupiah = (digits: string) => `Rp ${BigInt(digits).toLocaleString('id-ID')}`;
	const sum = (a: string, b: string) => (BigInt(a) + BigInt(b)).toString();
	let summary = $state<Summary | null>(null), failed = $state(false);

	async function load() {
		try {
			const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: '{ financeSummary { pending paid receive_cash receive_transfer pay_cash pay_transfer } }' }) });
			const result = await response.json();
			if (!response.ok || result.errors || !result.data) throw new Error('Request failed');
			summary = result.data.financeSummary; failed = false;
		} catch { failed = true; }
	}
	onMount(() => {
		void load();
		const timer = setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 30000);
		return () => clearInterval(timer);
	});
</script>

<section class="finance" aria-labelledby="finance-title">
	<div class="head">
		<div><h2 id="finance-title">Pembayaran hari ini</h2><p>Pengajuan dari Customer Service menunggu konfirmasi Anda.</p></div>
		<a class="open" href="/admin/pembayaran">Buka daftar pembayaran <span aria-hidden="true">→</span></a>
	</div>
	{#if failed && !summary}
		<p class="error" role="alert">Ringkasan pembayaran tidak dapat dimuat. Muat ulang halaman ini.</p>
	{:else}
		<div class="figures" aria-live="polite">
			<a class="figure" class:attention={Boolean(summary?.pending)} href="/admin/pembayaran"><span>Menunggu konfirmasi</span><strong>{summary?.pending ?? '–'}</strong><small>semua tanggal</small></a>
			<div class="figure"><span>Diterima dari pelanggan</span><strong>{summary ? rupiah(sum(summary.receive_cash, summary.receive_transfer)) : '–'}</strong><small>{summary ? `Tunai ${rupiah(summary.receive_cash)} · Transfer ${rupiah(summary.receive_transfer)}` : ''}</small></div>
			<div class="figure"><span>Dibayarkan ke pelanggan</span><strong>{summary ? rupiah(sum(summary.pay_cash, summary.pay_transfer)) : '–'}</strong><small>{summary ? `Tunai ${rupiah(summary.pay_cash)} · Transfer ${rupiah(summary.pay_transfer)}` : ''}</small></div>
			<div class="figure"><span>Dikonfirmasi</span><strong>{summary?.paid ?? '–'}</strong><small>hari ini</small></div>
		</div>
	{/if}
</section>

<style>
	.finance { display: grid; gap: 20px; }
	.head { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: 12px; }
	h2 { margin: 0; font: 600 1.35rem 'Safar Playfair', Georgia, serif; color: #182332; }
	p { margin: 6px 0 0; color: #526070; line-height: 1.5; }
	.open { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 8px 16px; border-radius: 8px; background: #182332; color: #fffcf5; font-weight: 650; text-decoration: none; }
	.open:hover { background: #2a3a4f; }
	.figures { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
	.figure { display: grid; gap: 4px; padding: 16px 18px; border: 1px solid #e9e1d2; border-radius: 12px; background: #fffcf6; color: inherit; text-decoration: none; }
	.figure span { color: #526070; font-size: .85rem; font-weight: 650; }
	.figure strong { color: #182332; font-size: 1.35rem; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
	.figure small { color: #526070; font-size: .8rem; }
	.figure.attention { border-color: #e2c873; background: #f6ecd0; }
	a.figure:hover { border-color: #c9a63f; }
	a:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.error { padding: 12px 14px; border: 1px solid #e3b4ac; border-radius: 8px; background: #fbeeea; color: #8a2f22; }
	@container dashboard (max-width: 900px) { .figures { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
	@container dashboard (max-width: 480px) { .figures { grid-template-columns: minmax(0, 1fr); } .open { width: 100%; justify-content: center; } }
</style>
