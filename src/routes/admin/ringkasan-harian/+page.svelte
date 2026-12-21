<script lang="ts">
	import '#lib/admin-workspace.css';
	import { tick } from 'svelte';
	import { gpRupiah, parseGp } from '../../../lib/gp-input';
	import type { ActionData, PageData } from './$types';
	let { data, form }: { data: PageData; form: ActionData } = $props();
	const s = $derived(data.summary);
	const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
	const rupiah = (digits: string | bigint) => `Rp ${BigInt(digits).toLocaleString('id-ID')}`;
	const signed = (value: bigint) => value < 0n ? `− ${rupiah(-value)}` : rupiah(value);
	const grams = (value: string) => `${Number(value).toLocaleString('id-ID', { maximumFractionDigits: 4 })} gram`;
	const at = (value: string) => new Date(`${value}T00:00:00+07:00`);
	const longDate = (value: string) => at(value).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
	const shortDate = (value: string) => at(value).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short' });
	const fullShortDate = (value: string) => at(value).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric' });
	const time = (value: string) => new Date(value).toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' });
	const shift = (value: string, days: number) => new Date(Date.parse(`${value}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

	const isToday = $derived(s.date === today);
	const previous = $derived(s.trend[s.trend.length - 2]);
	// Turnover against the day before, in words.
	const change = $derived.by(() => {
		const diff = BigInt(s.sales.total) - BigInt(previous.sales_total);
		return diff === 0n ? 'Sama dengan hari sebelumnya' : `${diff > 0n ? 'Naik' : 'Turun'} ${rupiah(diff > 0n ? diff : -diff)} dari hari sebelumnya`;
	});
	const peak = $derived(s.trend.reduce((max, entry) => BigInt(entry.sales_total) > max ? BigInt(entry.sales_total) : max, 0n));
	const barHeight = (total: string) => peak === 0n ? 0 : Number((BigInt(total) * 1000n) / peak) / 10;
	const nothing = $derived(s.sales.count === 0 && s.buyback.count === 0);

	// GP editing: one transaction at a time. A refused save reopens its editor with what was typed; a saved one
	// marks its row. Every editor opening gets a new request id, so a resent form is saved only once.
	const ticket = (lane: string, number: number) => `${lane === 'lm' ? 'LM' : 'P'}-${String(number).padStart(3, '0')}`;
	const when = (value: string) => new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' WIB';
	let editing = $state<string | null>(null), gpValue = $state(''), noteValue = $state(''), startValue = $state('');
	let attemptId = $state(crypto.randomUUID()), gpInvalid = $state(false), submitting = $state(false);
	// After a save the page reloads; focus goes back to the saved row's button.
	$effect(() => { if (form?.gpMessage && form.gpRequest) document.getElementById(`gp-open-${form.gpRequest}`)?.focus(); });
	$effect(() => {
		if (!form?.gpError) return;
		editing = form.gpRequest; gpValue = form.gp ?? ''; noteValue = form.note ?? ''; startValue = ''; attemptId = crypto.randomUUID();
	});
	const typed = $derived(parseGp(gpValue));
	// A valid save sends the page on purpose, so the form no longer counts as unsaved once it is submitted.
	const dirty = $derived(editing !== null && !submitting && (gpValue !== startValue || noteValue !== ''));
	async function openEditor(id: string, current: string | null) {
		editing = id; gpValue = current === null ? '' : BigInt(current).toLocaleString('id-ID'); startValue = gpValue; noteValue = ''; gpInvalid = false; attemptId = crypto.randomUUID();
		await tick(); document.getElementById(`gp-input-${id}`)?.focus();
	}
	// The row's button only exists again after the editor is gone, so focus waits for the update.
	async function closeEditor(id: string) { editing = null; gpInvalid = false; await tick(); document.getElementById(`gp-open-${id}`)?.focus(); }
	function checkBeforeSave(event: SubmitEvent) {
		if (parseGp(gpValue) !== null && noteValue.trim().length <= 300) { submitting = true; return; }
		event.preventDefault(); gpInvalid = true; document.getElementById(`gp-input-${editing}`)?.focus();
	}
</script>

<svelte:head><title>Ringkasan harian — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main>
	<section class="admin-workspace">
		<h1>Ringkasan harian</h1>
		<p>Omzet penjualan, buyback dan pelayanan per hari, dari pembayaran yang dikonfirmasi Finance pada tanggal itu. <small class="note">Hanya admin yang dapat melihat halaman ini.</small></p>

		<div class="day-bar">
			<div class="day-title">
				<h2>{isToday ? 'Hari ini, ' : ''}{longDate(s.date)}</h2>
				<p class="closing">
					{#if s.closing.closed}<span class="pill closed">Kas ditutup</span> <span>pukul {time(s.closing.closed_at!)} WIB oleh {s.closing.closed_by_name}</span>
					{:else}<span class="pill open">Kas belum ditutup</span>{/if}
					<a href={`/admin/tutup-kas?tanggal=${s.date}`}>Buka Tutup kas</a>
				</p>
			</div>
			<form method="get" class="day-form">
				<a class="step" href={`?tanggal=${shift(s.date, -1)}`}>Hari sebelumnya</a>
				{#if s.date < today}<a class="step" href={`?tanggal=${shift(s.date, 1)}`}>Hari berikutnya</a>{/if}
				<label>Tanggal<input type="date" name="tanggal" max={today} value={s.date} required /></label>
				<button type="submit">Tampilkan</button>
			</form>
		</div>

		{#if isToday && s.pending_payments > 0}
			<p class="callout">{s.pending_payments} pembayaran masih menunggu konfirmasi Finance. {s.closing.closed ? 'Kas hari ini sudah ditutup, jadi pembayaran itu masuk ke tanggal saat dikonfirmasi, bukan ke hari ini.' : 'Angka hari ini bertambah begitu pembayaran itu dikonfirmasi.'} <a href="/admin/pembayaran">Buka Pembayaran</a></p>
		{/if}

		<div class="groups">
			<section class="group sales" aria-labelledby="sales-title">
				<h3 id="sales-title">Penjualan (omzet)</h3>
				<div class="figures">
					<div class="figure key"><span>Omzet</span><strong>{rupiah(s.sales.total)}</strong><small>{change}</small></div>
					<div class="figure"><span>Transaksi</span><strong>{s.sales.count}</strong><small>Tunai {rupiah(s.sales.cash)}, transfer {rupiah(s.sales.transfer)}</small></div>
					<div class="figure"><span>Emas terjual</span><strong>{grams(s.sales.grams)}</strong><small>{s.sales.items} barang{#if s.sales.items_without_weight}, {s.sales.items_without_weight} tanpa gramasi{/if}</small></div>
					<div class="figure"><span>Rata-rata per gram</span><strong>{s.sales.per_gram ? rupiah(s.sales.per_gram) : '–'}</strong><small>dari barang yang gramasinya diketahui</small></div>
				</div>
			</section>
			<section class="group" aria-labelledby="buyback-title">
				<h3 id="buyback-title">Buyback</h3>
				<div class="figures">
					<div class="figure"><span>Total buyback</span><strong>{rupiah(s.buyback.total)}</strong><small>Tunai {rupiah(s.buyback.cash)}, transfer {rupiah(s.buyback.transfer)}</small></div>
					<div class="figure"><span>Transaksi</span><strong>{s.buyback.count}</strong><small>{s.buyback.items} barang</small></div>
					<div class="figure"><span>Emas dibeli</span><strong>{grams(s.buyback.grams)}</strong><small>{s.buyback.items_without_weight ? `${s.buyback.items_without_weight} barang tanpa gramasi` : 'Semua barang ditimbang'}</small></div>
					<div class="figure"><span>Rata-rata per gram</span><strong>{s.buyback.per_gram ? rupiah(s.buyback.per_gram) : '–'}</strong><small>dari barang yang gramasinya diketahui</small></div>
				</div>
			</section>
			<section class="group" aria-labelledby="gp-title">
				<h3 id="gp-title">GP (diisi admin)</h3>
				<div class="figures three">
					<div class="figure"><span>GP</span><strong>{gpRupiah(s.gp.total)}</strong><small>Penjualan {gpRupiah(s.gp.sales)}, buyback {gpRupiah(s.gp.buyback)}</small></div>
					<div class="figure"><span>Margin penjualan</span><strong>{s.gp.sales_margin === null ? '–' : `${s.gp.sales_margin.replace('-', '−').replace('.', ',')}%`}</strong><small>GP penjualan dibanding omzetnya, dari transaksi yang GP-nya terisi</small></div>
					<div class="figure" class:attention={s.gp.filled < s.gp.count}><span>GP terisi</span><strong>{s.gp.filled} dari {s.gp.count}</strong>
						<small>{#if s.gp.count === 0}Belum ada transaksi dibayar{:else if s.gp.filled < s.gp.count}<a href="#gp-panel">Isi GP {s.gp.count - s.gp.filled} transaksi</a>{:else}Semua transaksi sudah terisi{/if}</small></div>
				</div>
			</section>
			<section class="group" aria-labelledby="ops-title">
				<h3 id="ops-title">Kas dan pelayanan</h3>
				<div class="figures three">
					<div class="figure"><span>Selisih tunai</span><strong>{signed(BigInt(s.net_cash))}</strong><small>diterima tunai dikurangi dibayarkan tunai</small></div>
					<div class="figure"><span>Pelayanan selesai</span><strong>{s.services.completed}</strong></div>
					<div class="figure"><span>Pelayanan dibatalkan</span><strong>{s.services.cancelled}</strong>
						{#if s.services.cancel_reasons.length}<ul class="reasons" aria-label="Alasan batal">{#each s.services.cancel_reasons as entry (entry.reason)}<li><span>{entry.reason}</span><span class="count">{entry.count}</span></li>{/each}</ul>{/if}</div>
				</div>
			</section>
		</div>

		<div class="page-panel gp-panel" id="gp-panel">
			<div class="panel-heading"><div><h2>Transaksi dan GP</h2><p>Transaksi yang dikonfirmasi Finance pada tanggal ini. GP diisi admin dalam rupiah bulat, negatif untuk rugi, dan hanya terlihat oleh admin.</p></div></div>
			{#if form?.gpMessage}<p class="success" role="status">{form.gpMessage}</p>{/if}
			{#if s.transactions.length === 0}<p class="empty">Belum ada transaksi yang dikonfirmasi Finance pada tanggal ini.</p>{:else}
				<div class="table-wrap"><table class="gp-table"><thead><tr><th>Waktu</th><th>Invoice</th><th>Jenis</th><th>CS</th><th class="number">Total</th><th class="number">GP</th><th><span class="visually-hidden">Tindakan</span></th></tr></thead><tbody>
					{#each s.transactions as t (t.id)}
						<tr class:saved={form?.gpMessage && form.gpRequest === t.id} class:open={editing === t.id}>
							<td class="name"><span class="when">{time(t.confirmed_at)}</span></td>
							<td data-label="Invoice"><span class="stack"><span class="invoice">{t.invoice_number}</span><small class="sub">{ticket(t.lane, t.number)}</small></span></td>
							<td data-label="Jenis"><span class="kind {t.direction}">{t.direction === 'receive' ? 'Penjualan' : 'Buyback'}</span></td>
							<td data-label="CS">{t.cs_name}</td>
							<td class="number" data-label="Total">{rupiah(t.total)}</td>
							<td class="number" data-label="GP">{#if t.gp === null}<span class="missing">Belum diisi</span>{:else}<span class:loss={BigInt(t.gp) < 0n}>{gpRupiah(t.gp)}</span>{/if}</td>
							<td class="action">{#if editing !== t.id}<button type="button" class="secondary" id="gp-open-{t.id}" onclick={() => openEditor(t.id, t.gp)}>{t.gp === null ? 'Isi GP' : 'Ubah GP'}</button>{/if}</td>
						</tr>
						{#if editing === t.id}
							<tr class="editor"><td colspan="7">
								<form method="POST" class="gp-form" novalidate data-unsaved={dirty ? 'true' : 'false'} onsubmit={checkBeforeSave}>
									<input type="hidden" name="requestId" value={t.id} /><input type="hidden" name="id" value={attemptId} /><input type="hidden" name="expectedSequence" value={t.gp_sequence} />
									<div class="field">
										<label for="gp-input-{t.id}">GP {t.invoice_number}</label>
										<div class="money"><span aria-hidden="true">Rp</span><input id="gp-input-{t.id}" name="gp" inputmode="numeric" autocomplete="off" bind:value={gpValue} oninput={() => gpInvalid = false}
											aria-invalid={gpInvalid || Boolean(form?.gpError && form.gpRequest === t.id) ? 'true' : undefined} aria-describedby="gp-read-{t.id}"
											onkeydown={(event) => { if (event.key === 'Escape') { event.preventDefault(); closeEditor(t.id); } }} /></div>
										<p class="read" id="gp-read-{t.id}" class:bad={gpInvalid}>{#if gpInvalid || (gpValue.trim() && typed === null)}Isi rupiah bulat, misalnya 150.000, atau -50.000 untuk rugi.{:else if typed !== null}Terbaca: {gpRupiah(typed)}{:else}Contoh: 150.000, atau -50.000 untuk rugi.{/if}</p>
									</div>
									<div class="field note-field">
										<label for="gp-note-{t.id}">Catatan (opsional)</label>
										<input id="gp-note-{t.id}" name="note" maxlength="300" bind:value={noteValue} placeholder="Misalnya dasar perhitungan modal" />
									</div>
									<div class="buttons"><button type="submit">Simpan GP</button><button type="button" class="secondary" onclick={() => closeEditor(t.id)}>Batal</button></div>
									{#if form?.gpError && form.gpRequest === t.id}<p class="error" role="alert">{form.gpError}</p>{/if}
									{#if t.gp_history.length}
										<div class="history"><h4>Riwayat GP</h4><ul>
											{#each t.gp_history as entry, index (index)}<li><strong>{gpRupiah(entry.gp)}</strong> oleh {entry.actor_name}, {when(entry.created_at)}{#if index === 0} <span class="current">Berlaku</span>{/if}{#if entry.note}<span class="entry-note">{entry.note}</span>{/if}</li>{/each}
										</ul></div>
									{/if}
								</form>
							</td></tr>
						{/if}
					{/each}
				</tbody></table></div>
			{/if}
		</div>

		<div class="page-panel">
			<div class="panel-heading"><div><h2 id="trend-title">Omzet 30 hari</h2><p>Sampai {fullShortDate(s.date)}{peak > 0n ? `, tertinggi ${rupiah(peak)} per hari` : ''}. Pilih batang untuk membuka tanggalnya.</p></div></div>
			{#if peak === 0n}<p class="empty">Belum ada penjualan yang dikonfirmasi dalam 30 hari ini.</p>{:else}
				<div class="chart" role="group" aria-labelledby="trend-title">
					{#each s.trend as entry (entry.date)}
						{@const selected = entry.date === s.date}
						<a class="col" class:selected href={`?tanggal=${entry.date}`} aria-current={selected ? 'date' : undefined}
							aria-label={`${fullShortDate(entry.date)}: omzet ${rupiah(entry.sales_total)}, ${entry.sales_count} penjualan`}>
							{#if selected}<span class="value">{rupiah(entry.sales_total)}</span>{/if}
							<span class="bar" style:height={`${barHeight(entry.sales_total)}%`}></span>
							<span class="tip" aria-hidden="true"><strong>{fullShortDate(entry.date)}</strong>{rupiah(entry.sales_total)}<br />{entry.sales_count} penjualan</span>
						</a>
					{/each}
				</div>
				<div class="axis" aria-hidden="true"><span>{shortDate(s.trend[0].date)}</span><span>{shortDate(s.trend[14].date)}</span><span>{shortDate(s.date)}</span></div>
				<details class="table-view">
					<summary>Lihat sebagai tabel</summary>
					<div class="table-wrap"><table class="cards days"><thead><tr><th>Tanggal</th><th class="number">Penjualan</th><th class="number">Omzet</th><th class="number">Buyback</th></tr></thead><tbody>
						{#each [...s.trend].reverse() as entry (entry.date)}<tr><td class="name">{fullShortDate(entry.date)}</td><td class="number" data-label="Penjualan">{entry.sales_count}</td><td class="number" data-label="Omzet">{rupiah(entry.sales_total)}</td><td class="number" data-label="Buyback">{rupiah(entry.buyback_total)}</td></tr>{/each}
					</tbody></table></div>
				</details>
			{/if}
		</div>

		<div class="page-panel">
			<div class="panel-heading"><div><h2>Per CS</h2><p>CS yang mengajukan transaksi ke Finance, omzet tertinggi lebih dulu.</p></div></div>
			{#if nothing}<p class="empty">Belum ada transaksi yang dikonfirmasi Finance pada tanggal ini.</p>{:else}
				<div class="table-wrap"><table class="cards by-cs"><thead><tr><th>CS</th><th class="number">Penjualan</th><th class="number">Omzet</th><th class="number">Buyback</th><th class="number">Total buyback</th></tr></thead><tbody>
					{#each s.by_cs as person (person.id)}<tr>
						<td class="name"><strong>{person.name}</strong></td>
						<td class="number" data-label="Penjualan">{person.sales_count}</td>
						<td class="number" data-label="Omzet">{rupiah(person.sales_total)}</td>
						<td class="number" data-label="Buyback">{person.buyback_count}</td>
						<td class="number" data-label="Total buyback">{rupiah(person.buyback_total)}</td>
					</tr>{/each}
				</tbody></table></div>
			{/if}
		</div>
	</section>
</main>

<style>
	:global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	:global(*) { box-sizing: border-box; }
	.note { display: block; margin-top: 4px; color: #6a7482; font-size: .85rem; }
	p { color: #526070; line-height: 1.5; }
	a { color: #71520b; font-weight: 650; text-underline-offset: 4px; }
	.page-panel { margin-top: 24px; }

	.day-bar { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 16px 24px; margin-top: 24px; }
	.day-title h2 { margin: 0; }
	.closing { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin: 8px 0 0; font-size: .9rem; }
	.pill { padding: 3px 10px; border-radius: 99px; font-size: .8rem; font-weight: 700; }
	.pill.closed { background: #e3f1e6; color: #22543a; }
	.pill.open { background: #fdf3e1; color: #6b4a0c; }
	.day-form { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 10px; }
	.day-form label { display: grid; gap: 4px; color: #202b3a; font-size: .875rem; font-weight: 650; }
	.admin-workspace.admin-workspace .day-form input { min-height: 44px; }
	.admin-workspace.admin-workspace .day-form button { min-height: 44px; padding: 8px 18px; border-radius: 10px; font: inherit; font-weight: 700; cursor: pointer; }
	.step { display: inline-flex; align-items: center; min-height: 44px; padding: 8px 14px; border: 1px solid #c9c5bb; border-radius: 10px; background: #fffdf6; color: #202b3a; text-decoration: none; font-size: .9rem; }
	.step:hover { background: #f5efe2; }

	.callout { margin: 16px 0 0; padding: 12px 16px; border: 1px solid #e2b25c; border-radius: 10px; background: #fdf3e1; color: #5b3f08; }

	.groups { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; margin-top: 20px; }
	.group { min-width: 0; padding: 20px; border: 1px solid #e9e1d2; border-radius: 16px; background: #fffcf6; }
	.group h3 { margin: 0 0 12px; color: #182332; font: 700 1.05rem/1.3 'Safar Playfair', Georgia, serif; }
	.figures { display: grid; grid-template-columns: repeat(var(--cols, 4), minmax(0, 1fr)); gap: 12px; }
	.figures.three { --cols: 3; }
	.figure { display: grid; align-content: start; gap: 4px; min-width: 0; padding: 14px 16px; border: 1px solid #e9e1d2; border-radius: 12px; background: #fff; }
	.figure span { color: #526070; font-size: .85rem; font-weight: 650; }
	.figure strong { color: #182332; font-size: 1.25rem; line-height: 1.25; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
	.figure small { color: #526070; font-size: .8rem; line-height: 1.4; }
	.reasons { display: grid; gap: 2px; margin: 4px 0 0; padding: 0; list-style: none; color: #526070; font-size: .8rem; line-height: 1.4; }
	.reasons li { display: flex; justify-content: space-between; gap: 12px; }
	.reasons .count { color: #182332; font-weight: 700; font-variant-numeric: tabular-nums; }
	.figure.key { border-color: #182332; background: #182332; }
	.figure.key span, .figure.key small { color: #e7c77f; }
	.figure.key strong { color: #fffcf5; font: 700 1.6rem/1.2 'Safar Playfair', Georgia, serif; font-variant-numeric: lining-nums tabular-nums; }
	.figure.attention { border-color: #e2b25c; background: #fdf3e1; }
	.figure.attention span, .figure.attention small { color: #5b3f08; }

	.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
	.gp-panel { scroll-margin-top: 110px; }
	.gp-panel .success { margin: 0 0 14px; border: 1px solid #b9dcc3; background: #e3f1e6; color: #22543a; }
	.gp-table .when { font-variant-numeric: tabular-nums; }
	.invoice { display: block; font-weight: 650; font-variant-numeric: lining-nums tabular-nums; white-space: nowrap; }
	.sub { display: block; color: #526070; font-size: .8rem; }
	.kind { display: inline-block; padding: 3px 10px; border-radius: 99px; font-size: .8rem; font-weight: 700; white-space: nowrap; }
	.kind.receive { background: #f6e7b4; color: #5b3f08; }
	.kind.pay { background: #dbe4f5; color: #1f3561; }
	.missing { padding: 3px 10px; border-radius: 99px; background: #fdf3e1; color: #6b4a0c; font-size: .8rem; font-weight: 700; white-space: nowrap; }
	.loss { color: #8e1e1e; }
	.action { text-align: right; white-space: nowrap; }
	.admin-workspace.admin-workspace .action button { min-height: 40px; padding: 6px 14px; border-radius: 10px; font: inherit; font-size: .875rem; font-weight: 650; cursor: pointer; }
	tr.saved td { animation: saved 2.4s ease-out; }
	@keyframes saved { from { background: #f6e7b4; } to { background: transparent; } }
	@media (prefers-reduced-motion: reduce) { tr.saved td { animation: none; background: #fbf3dc; } }
	tr.open td { background: #fffaf0; }
	.admin-workspace.admin-workspace tr.editor td { padding: 0 16px 18px; background: #fffaf0; }
	.gp-form { display: grid; grid-template-columns: minmax(12rem, 18rem) minmax(0, 1fr) auto; gap: 12px 16px; align-items: start; padding: 16px; border: 1px solid #e9e1d2; border-radius: 12px; background: #fff; }
	.field { display: grid; gap: 6px; min-width: 0; }
	.field label { color: #202b3a; font-size: .875rem; font-weight: 650; }
	.money { display: flex; align-items: stretch; }
	.money span { display: grid; place-items: center; padding: 0 12px; border: 1px solid #c9c5bb; border-right: 0; border-radius: 10px 0 0 10px; background: #f5efe2; color: #526070; font-weight: 650; }
	.admin-workspace.admin-workspace .money input { width: 100%; min-height: 44px; border-radius: 0 10px 10px 0; text-align: right; font-variant-numeric: tabular-nums; }
	.admin-workspace.admin-workspace .note-field input { width: 100%; min-height: 44px; }
	.read { margin: 0; color: #22543a; font-size: .82rem; font-variant-numeric: tabular-nums; }
	.read.bad { color: #8e1e1e; font-weight: 650; }
	.buttons { display: flex; gap: 8px; align-self: end; padding-bottom: 26px; }
	.admin-workspace.admin-workspace .buttons button { min-height: 44px; padding: 8px 16px; border-radius: 10px; font: inherit; font-weight: 700; cursor: pointer; white-space: nowrap; }
	.gp-form .error { grid-column: 1 / -1; margin: 0; border: 1px solid #e3b4b4; background: #fff3f3; color: #6e1a1a; }
	.history { grid-column: 1 / -1; padding-top: 12px; border-top: 1px solid #f0e9da; }
	.history h4 { margin: 0 0 6px; color: #182332; font-size: .875rem; }
	.history ul { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; color: #526070; font-size: .85rem; }
	.history strong { color: #182332; font-variant-numeric: tabular-nums; }
	.current { margin-left: 6px; padding: 1px 8px; border-radius: 99px; background: #e3f1e6; color: #22543a; font-size: .75rem; font-weight: 700; }
	.entry-note { display: block; color: #3d4a5a; }

	.chart { display: grid; grid-template-columns: repeat(30, minmax(0, 1fr)); gap: 2px; height: 200px; padding-top: 28px; border-bottom: 1px solid #b9b2a2; }
	.col { position: relative; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; min-width: 0; height: 100%; border-radius: 4px 4px 0 0; text-decoration: none; }
	.col:hover, .col:focus-visible { background: #f5efe2; }
	.bar { display: block; width: min(100%, 22px); min-height: 0; border-radius: 4px 4px 0 0; background: #9b7110; }
	.col.selected .bar { background: #182332; }
	.value { position: absolute; top: -24px; color: #182332; font-size: .78rem; font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }
	.col:first-child .value, .col:nth-child(-n+4) .value { left: 0; }
	.col:last-child .value, .col:nth-last-child(-n+4) .value { right: 0; }
	.tip { position: absolute; bottom: calc(100% + 6px); z-index: 2; display: none; padding: 8px 10px; border-radius: 8px; background: #182332; color: #fffcf5; font-size: .78rem; font-weight: 500; line-height: 1.4; white-space: nowrap; box-shadow: 0 6px 16px rgba(24, 35, 50, .2); }
	.tip strong { display: block; color: #e7c77f; }
	.col:nth-child(-n+4) .tip { left: 0; }
	.col:nth-last-child(-n+4) .tip { right: 0; }
	.col:hover .tip, .col:focus-visible .tip { display: block; }
	.axis { display: flex; justify-content: space-between; margin-top: 6px; color: #526070; font-size: .8rem; }
	.table-view { margin-top: 16px; }
	.table-view summary { color: #71520b; font-weight: 650; cursor: pointer; }
	.table-view .table-wrap { margin-top: 10px; max-height: 360px; overflow-y: auto; }
	.admin-workspace .number { text-align: right; white-space: nowrap; }
	.name { min-width: 9rem; }

	@container admin-content (max-width: 1100px) { .figures { --cols: 2; } .figures.three { --cols: 3; } .gp-form { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } .buttons { grid-column: 1 / -1; padding-bottom: 0; } }
	@container admin-content (max-width: 640px) { .figures, .figures.three { --cols: 1; } .gp-form { grid-template-columns: minmax(0, 1fr); } .buttons button { flex: 1; } .chart { height: 160px; } .value { display: none; } }
	/* Narrow content: each CS or day row becomes a card, labels taken from the column names. */
	@container admin-content (max-width: 760px) {
		.admin-workspace.admin-workspace .table-wrap:has(.cards) { max-height: none; overflow: visible; border: 0; background: none; }
		.cards, .cards tbody, .cards tr, .cards td { display: block; }
		.cards thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
		.admin-workspace.admin-workspace .cards tr { margin: 0 0 10px; padding: 12px 14px; border: 1px solid #e9e1d2; border-radius: 12px; background: #fff; }
		.admin-workspace.admin-workspace .cards td { display: flex; justify-content: space-between; gap: 12px; padding: 6px 0; border: 0; }
		.admin-workspace.admin-workspace .cards td[data-label]::before { content: attr(data-label); color: #526070; font-size: .8rem; font-weight: 650; }
		.cards td.name { padding-bottom: 8px; border-bottom: 1px solid #f0e9da; }
	}
	/* The GP table has more columns, so its rows become cards earlier. */
	@container admin-content (max-width: 960px) {
		.admin-workspace.admin-workspace .table-wrap:has(.gp-table) { overflow: visible; border: 0; background: none; }
		.gp-table, .gp-table tbody, .gp-table tr, .gp-table td { display: block; }
		.gp-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
		.admin-workspace.admin-workspace .gp-table tr { margin: 0 0 10px; padding: 12px 14px; border: 1px solid #e9e1d2; border-radius: 12px; background: #fff; }
		.admin-workspace.admin-workspace .gp-table td { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 6px 0; border: 0; }
		.admin-workspace.admin-workspace .gp-table td[data-label]::before { content: attr(data-label); color: #526070; font-size: .8rem; font-weight: 650; }
		.gp-table td.name { padding-bottom: 8px; border-bottom: 1px solid #f0e9da; }
		.gp-table .stack { text-align: right; }
		.admin-workspace.admin-workspace .gp-table td.action { padding-top: 10px; }
		.admin-workspace.admin-workspace .gp-table td.action:empty { display: none; }
		.admin-workspace.admin-workspace .gp-table .action button { width: 100%; }
		.admin-workspace.admin-workspace .gp-table tr.open { border-bottom-left-radius: 0; border-bottom-right-radius: 0; margin-bottom: 0; }
		.admin-workspace.admin-workspace .gp-table tr.editor { margin: 0 0 10px; padding: 0; border: 0; background: none; }
		.admin-workspace.admin-workspace .gp-table tr.editor td { display: block; padding: 0; background: none; }
		.gp-form { border-top: 0; border-radius: 0 0 12px 12px; }
	}
</style>
