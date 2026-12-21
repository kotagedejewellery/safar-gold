<script lang="ts">
	import { onMount } from 'svelte';
	type Summary = { pending: number; paid: number; receive_cash: string; receive_transfer: string; pay_cash: string; pay_transfer: string };
	type Waiting = { id: string; invoice_number: string; direction: 'receive' | 'pay'; total_rupiah: string; submitted_at: string; lane: 'lm' | 'perhiasan'; number: number; owner_name: string; earlier: boolean; waiting_minutes: number };
	type Activity = { id: string; action: 'confirmed' | 'cancelled'; method: 'cash' | 'transfer' | null; created_at: string; actor_name: string; invoice_number: string; direction: 'receive' | 'pay'; total_rupiah: string };
	type Cash = { date: string; closed: boolean; receive_cash: string; receive_transfer: string; pay_cash: string; pay_transfer: string; closed_at: string | null; closed_by_name: string | null };
	type Board = { waiting: Waiting[]; unclosed_days: string[]; activity: Activity[]; today: Cash };

	// A request waiting this long is marked, so the customer at the desk is not forgotten.
	const longWait = 15;
	const query = `{ financeSummary { pending paid receive_cash receive_transfer pay_cash pay_transfer }
		financeDashboard { waiting { id invoice_number direction total_rupiah submitted_at lane number owner_name earlier waiting_minutes } unclosed_days
			activity { id action method created_at actor_name invoice_number direction total_rupiah } today { date closed receive_cash receive_transfer pay_cash pay_transfer closed_at closed_by_name } } }`;
	const rupiah = (digits: string | bigint) => `Rp ${BigInt(digits).toLocaleString('id-ID')}`;
	const sum = (a: string, b: string) => (BigInt(a) + BigInt(b)).toString();
	const signed = (value: bigint) => value < 0n ? `− ${rupiah(-value)}` : rupiah(value);
	const time = (value: string) => new Date(value).toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' });
	const shortDate = (value: string) => new Date(value.length === 10 ? `${value}T00:00:00+07:00` : value).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short' });
	const age = (minutes: number) => minutes < 1 ? 'baru saja' : minutes < 60 ? `${minutes} mnt` : `${Math.floor(minutes / 60)} j ${minutes % 60} mnt`;
	const ticket = (item: Waiting) => `${item.lane === 'lm' ? 'LM' : 'P'}-${String(item.number).padStart(3, '0')}`;
	let summary = $state<Summary | null>(null), board = $state<Board | null>(null), failed = $state(false), inFlight = false;

	async function load() {
		if (inFlight) return;
		inFlight = true;
		try {
			const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(8000), body: JSON.stringify({ query }) });
			const result = await response.json();
			if (!response.ok || result.errors || !result.data) throw new Error('Request failed');
			summary = result.data.financeSummary; board = result.data.financeDashboard; failed = false;
		} catch { failed = true; }
		finally { inFlight = false; }
	}
	// Refreshes every 30 seconds, and at once when the tab is shown again so the figures are not stale.
	onMount(() => {
		void load();
		const refresh = () => { if (document.visibilityState === 'visible') void load(); };
		const timer = setInterval(refresh, 30000);
		document.addEventListener('visibilitychange', refresh);
		return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
	});
</script>

<section class="finance" aria-labelledby="finance-title">
	<div class="head">
		<div><h2 id="finance-title">Pembayaran hari ini</h2><p>Pengajuan dari Customer Service menunggu konfirmasi Anda.</p></div>
		<a class="open-list" href="/admin/pembayaran">Buka daftar pembayaran <span aria-hidden="true">→</span></a>
	</div>
	{#if failed}<p class="error" role="alert">{summary ? 'Data terbaru belum dapat dimuat; angka di bawah dari pemuatan sebelumnya.' : 'Ringkasan pembayaran tidak dapat dimuat. Muat ulang halaman ini.'}</p>{/if}
	{#if board?.unclosed_days.length}
		<div class="warning" role="status">
			<strong>Kas belum ditutup</strong>
			<span>Ada konfirmasi pada tanggal berikut yang kasnya belum ditutup:</span>
			<span class="days">{#each board.unclosed_days as day (day)}<a href={`/admin/tutup-kas?tanggal=${day}`}>Tutup kas {shortDate(day)}</a>{/each}</span>
		</div>
	{/if}
	{#if summary || !failed}
		<div class="figures" aria-live="polite">
			<a class="figure" class:attention={Boolean(summary?.pending)} href="/admin/pembayaran"><span>Menunggu konfirmasi</span><strong>{summary?.pending ?? '–'}</strong><small>semua tanggal</small></a>
			<div class="figure"><span>Diterima dari pelanggan</span><strong>{summary ? rupiah(sum(summary.receive_cash, summary.receive_transfer)) : '–'}</strong><small>{summary ? `Tunai ${rupiah(summary.receive_cash)}, transfer ${rupiah(summary.receive_transfer)}` : ''}</small></div>
			<div class="figure"><span>Dibayarkan ke pelanggan</span><strong>{summary ? rupiah(sum(summary.pay_cash, summary.pay_transfer)) : '–'}</strong><small>{summary ? `Tunai ${rupiah(summary.pay_cash)}, transfer ${rupiah(summary.pay_transfer)}` : ''}</small></div>
			<div class="figure"><span>Dikonfirmasi</span><strong>{summary?.paid ?? '–'}</strong><small>hari ini</small></div>
		</div>
	{/if}

	{#if board}
		<div class="columns">
			<section class="panel" aria-labelledby="waiting-title">
				<div class="panel-head"><h3 id="waiting-title">Menunggu konfirmasi</h3><small>terlama di atas</small></div>
				{#if board.waiting.length === 0}<p class="empty">Tidak ada pembayaran yang menunggu.</p>
				{:else}
					<ul class="waiting">
						{#each board.waiting as item (item.id)}
							{@const late = item.earlier || item.waiting_minutes >= longWait}
							<li>
								<div class="who"><strong>{item.invoice_number}</strong><span>{ticket(item)}, {item.owner_name}</span></div>
								<span class="direction {item.direction}">{item.direction === 'receive' ? 'Diterima' : 'Dibayarkan'}</span>
								<span class="amount">{rupiah(item.total_rupiah)}</span>
								<span class="age" class:late>{item.earlier ? `sejak ${shortDate(item.submitted_at)}` : item.waiting_minutes < 1 ? 'baru saja' : `menunggu ${age(item.waiting_minutes)}`}</span>
								<a class="act" href={`/admin/pembayaran?buka=${item.id}`} aria-label={`${board.today.closed ? 'Lihat' : 'Konfirmasi'} ${item.invoice_number}`}>{board.today.closed ? 'Lihat' : 'Konfirmasi'}</a>
							</li>
						{/each}
					</ul>
					{#if (summary?.pending ?? 0) > board.waiting.length}<a class="more" href="/admin/pembayaran">dan {(summary?.pending ?? 0) - board.waiting.length} lainnya di daftar pembayaran</a>{/if}
				{/if}
			</section>

			<div class="side">
				<section class="panel cash" aria-labelledby="cash-title">
					<div class="panel-head"><h3 id="cash-title">Kas hari ini</h3>{#if board.today.closed}<span class="cash-state closed">Ditutup</span>{:else}<span class="cash-state open">Belum ditutup</span>{/if}</div>
					<span class="label">Selisih tunai</span>
					<strong class="net">{signed(BigInt(board.today.receive_cash) - BigInt(board.today.pay_cash))}</strong>
					<small>Transfer diterima {rupiah(board.today.receive_transfer)}, dibayarkan {rupiah(board.today.pay_transfer)}</small>
					{#if board.today.closed && board.today.closed_at}<small>Ditutup {board.today.closed_by_name} pukul {time(board.today.closed_at)}</small>{/if}
					<a class="link" href="/admin/tutup-kas">{board.today.closed ? 'Lihat rekap kas' : 'Buka Tutup kas'}</a>
				</section>

				<section class="panel" aria-labelledby="activity-title">
					<div class="panel-head"><h3 id="activity-title">Aktivitas hari ini</h3></div>
					{#if board.activity.length === 0}<p class="empty">Belum ada konfirmasi hari ini.</p>
					{:else}
						<ol class="activity">
							{#each board.activity as event (event.id)}
								<li><span class="time">{time(event.created_at)}</span><span><strong>{event.action === 'confirmed' ? `Dikonfirmasi ${event.method === 'transfer' ? 'transfer' : 'tunai'}` : 'Konfirmasi dibatalkan'}</strong><span class="nowrap">{event.invoice_number}</span>, <span class="nowrap">{rupiah(event.total_rupiah)}</span><small>{event.actor_name}</small></span></li>
							{/each}
						</ol>
					{/if}
				</section>
			</div>
		</div>
	{/if}
</section>

<style>
	.finance { display: grid; gap: 20px; }
	.head { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: 12px; }
	h2 { margin: 0; font: 600 1.35rem 'Safar Playfair', Georgia, serif; color: #182332; }
	h3 { margin: 0; color: #182332; font-size: 1rem; }
	p { margin: 6px 0 0; color: #526070; line-height: 1.5; }
	.open-list { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 8px 16px; border-radius: 8px; background: #182332; color: #fffcf5; font-weight: 650; text-decoration: none; }
	.open-list:hover { background: #2a3a4f; }
	.warning { display: grid; gap: 4px; padding: 12px 16px; border: 1px solid #e2c873; border-radius: 10px; background: #f6ecd0; color: #4d3808; }
	.days { display: flex; flex-wrap: wrap; gap: 6px 16px; }
	.days a { color: #4d3808; font-weight: 700; text-underline-offset: 4px; }
	.figures { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
	.figure { display: grid; gap: 4px; padding: 16px 18px; border: 1px solid #e9e1d2; border-radius: 12px; background: #fffcf6; color: inherit; text-decoration: none; }
	.figure span { color: #526070; font-size: .85rem; font-weight: 650; }
	.figure strong { color: #182332; font-size: 1.35rem; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
	.figure small { color: #526070; font-size: .8rem; }
	.figure.attention { border-color: #e2c873; background: #f6ecd0; }
	a.figure:hover { border-color: #c9a63f; }
	.columns { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(280px, 1fr); gap: 16px; align-items: start; }
	.side { display: grid; gap: 16px; align-items: start; }
	.panel { display: grid; align-content: start; gap: 10px; padding: 18px 20px; border: 1px solid #e9e1d2; border-radius: 12px; background: #fffcf6; }
	.panel-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 8px; }
	.panel-head small { color: #526070; font-size: .8rem; }
	.empty { margin: 0; padding: 14px; border: 1px dashed #d9cfbd; border-radius: 8px; }
	.waiting, .activity { margin: 0; padding: 0; list-style: none; }
	.waiting li { display: grid; grid-template-columns: minmax(0, 1fr) auto auto auto auto; align-items: center; gap: 6px 14px; padding: 12px 0; border-top: 1px solid #eee6d6; }
	.who { display: grid; gap: 2px; min-width: 0; }
	.who strong { color: #182332; overflow-wrap: anywhere; }
	.who span, .activity small { color: #526070; font-size: .82rem; }
	.amount { color: #182332; font-variant-numeric: tabular-nums; white-space: nowrap; }
	.age { color: #526070; font-size: .82rem; white-space: nowrap; }
	.age.late { padding: 2px 8px; border-radius: 99px; background: #f6dede; color: #6e1a1a; font-weight: 700; }
	.direction { display: inline-block; padding: 3px 10px; border-radius: 99px; font-size: .78rem; font-weight: 700; white-space: nowrap; }
	.direction.receive { background: #dfe7f4; color: #24406f; }
	.direction.pay { background: #f3e3d3; color: #6a3b12; }
	.act { display: inline-flex; align-items: center; min-height: 40px; padding: 8px 14px; border: 1px solid #c89116; border-radius: 8px; background: #c89116; color: #182332; font-size: .875rem; font-weight: 700; text-decoration: none; }
	.act:hover { border-color: #d9a42e; background: #d9a42e; }
	.more, .link { color: #71520b; font-weight: 650; text-underline-offset: 4px; }
	.cash { gap: 6px; }
	.cash .label { margin-top: 4px; color: #526070; font-size: .85rem; font-weight: 650; }
	.net { color: #182332; font-size: 1.6rem; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
	.cash small { color: #526070; font-size: .82rem; }
	.cash .link { margin-top: 6px; }
	.cash-state { flex: none; padding: 3px 10px; border-radius: 99px; font-size: .78rem; font-weight: 700; line-height: 1.4; }
	.cash-state.closed { background: #dcefe2; color: #1f5f3a; }
	.cash-state.open { background: #f6ecd0; color: #6b4e0c; }
	.activity li { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 10px; padding: 9px 0; border-top: 1px solid #eee6d6; color: #182332; font-size: .88rem; }
	.activity .time { color: #526070; font-variant-numeric: tabular-nums; }
	.activity small, .activity strong { display: block; }
	.nowrap { white-space: nowrap; }
	a:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.error { padding: 12px 14px; border: 1px solid #e3b4ac; border-radius: 8px; background: #fbeeea; color: #8a2f22; }
	@container dashboard (max-width: 1100px) { .columns { grid-template-columns: minmax(0, 1fr); } .side { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
	@container dashboard (max-width: 900px) { .figures { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
	@container dashboard (max-width: 640px) {
		.side { grid-template-columns: minmax(0, 1fr); }
		.waiting li { grid-template-columns: minmax(0, 1fr) auto; }
		.waiting .direction { grid-row: 1; grid-column: 2; justify-self: end; }
		.waiting .amount { grid-column: 1; }
		.waiting .age { grid-column: 1; justify-self: start; }
		.waiting .act { grid-row: 2 / span 2; grid-column: 2; align-self: end; }
	}
	@container dashboard (max-width: 480px) { .figures { grid-template-columns: minmax(0, 1fr); } .open-list { width: 100%; justify-content: center; } }
</style>
