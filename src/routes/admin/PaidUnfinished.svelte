<script lang="ts">
	import { onMount } from 'svelte';
	type Item = { id: string; invoice_number: string; direction: 'receive' | 'pay'; total_rupiah: string; lane: 'lm' | 'perhiasan'; number: number; service_date: string; owner_name: string; last_event: { created_at: string } | null };
	const query = '{ paidUnfinishedServices { id invoice_number direction total_rupiah lane number service_date owner_name last_event { created_at } } }';
	const rupiah = (digits: string) => `Rp ${BigInt(digits).toLocaleString('id-ID')}`;
	const day = (value: string) => new Date(value.length === 10 ? `${value}T00:00:00+07:00` : value).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric' });
	const ticket = (item: Item) => `${item.lane === 'lm' ? 'LM' : 'P'}-${String(item.number).padStart(3, '0')}`;
	let items = $state<Item[]>([]);

	async function load() {
		try {
			const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(8000), body: JSON.stringify({ query }) });
			const result = await response.json();
			if (response.ok && !result.errors && result.data) items = result.data.paidUnfinishedServices;
		} catch { /* The list is a reminder; the next refresh tries again. */ }
	}
	onMount(() => {
		void load();
		const refresh = () => { if (document.visibilityState === 'visible') void load(); };
		const timer = setInterval(refresh, 60000);
		document.addEventListener('visibilitychange', refresh);
		return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
	});
</script>

{#if items.length}
	<section class="unfinished" aria-labelledby="unfinished-title">
		<h2 id="unfinished-title">Dibayar, belum diselesaikan</h2>
		<p>Pembayaran sudah dikonfirmasi, tetapi pelayanannya belum diselesaikan, sehingga barangnya masih ditahan dari stok. Minta CS pemilik sesi membuka sesi dari Riwayat pelayanan (Buka sesi), lalu menyelesaikannya.</p>
		<ul>
			{#each items as item (item.id)}
				<li>
					<a href={`/admin/pembayaran?buka=${item.id}`}><strong>{item.invoice_number}</strong></a>
					<span>{ticket(item)}, {day(item.service_date)}, {item.owner_name}</span>
					<span class="amount">{item.direction === 'receive' ? 'Diterima' : 'Dibayarkan'} {rupiah(item.total_rupiah)}</span>
					{#if item.last_event}<small>dikonfirmasi {day(item.last_event.created_at)}</small>{/if}
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	.unfinished { display: grid; gap: 8px; margin-bottom: 20px; padding: 14px 18px; border: 1px solid #e2c873; border-radius: 10px; background: #f6ecd0; color: #4d3808; }
	h2 { margin: 0; color: #4d3808; font-size: 1rem; }
	p { margin: 0; line-height: 1.5; max-width: 75ch; }
	ul { display: grid; gap: 6px; margin: 4px 0 0; padding: 0; list-style: none; }
	li { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 14px; padding-top: 6px; border-top: 1px solid #e8d49a; }
	a { color: #4d3808; text-underline-offset: 4px; }
	a:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.amount { font-variant-numeric: tabular-nums; white-space: nowrap; }
	small { color: #6b4e0c; }
</style>
