<script lang="ts">
	import '#lib/admin-workspace.css';
	import { getContext, onMount, tick } from 'svelte';
	import { replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import { serviceDate } from '../../../lib/customer-format';
	const confirmAction = getContext<(message: string) => Promise<boolean>>('safar-admin-confirm');
	// Opening a request stops the Finance alarm for it.
	const markSeen = getContext<((id: string) => void) | undefined>('safar-finance-seen');
	let { data } = $props();
	type Lane = 'lm' | 'perhiasan';
	type Event = { id?: string; action: 'confirmed' | 'cancelled'; method: 'cash' | 'transfer' | null; reference: string | null; note: string | null; reason: string | null; actor_name: string; created_at: string };
	type Payment = { agreed_method?: 'cash' | 'transfer' | null; id: string; ticket_id: string; invoice_number: string; direction: 'receive' | 'pay'; total_rupiah: string; discount_rupiah: string; discount_reason: string | null; submitted_at: string; lane: Lane; number: number; service_date: string; version: number;
		owner_name: string; submitter_name: string; status: 'pending' | 'paid' | 'outdated' | 'replaced' | 'service_cancelled' | 'payout_changed'; completed_at: string | null; cancel_reason?: string | null; customer_name: string | null; last_event: Event | null };
	type Detail = Payment & { agreed_method: 'cash' | 'transfer' | null; payout_bank: string | null; payout_account_number: string | null; payout_account_name: string | null; payout_version: number | null; safar_account: { bank: string; account_number: string; account_name: string } | null;
		items: { item_id: string; description: string; amount_rupiah: string; formula_rupiah: string | null; price_note: string | null }[]; events: Event[] };
	type Summary = { date: string; pending: number; paid: number; receive_cash: string; receive_transfer: string; pay_cash: string; pay_transfer: string };

	const finance = $derived(data.user.role === 'finance');
	const fields = 'id ticket_id invoice_number direction total_rupiah discount_rupiah discount_reason submitted_at lane number service_date version owner_name submitter_name status completed_at customer_name agreed_method last_event { action method reference note reason actor_name created_at }';
	const listQuery = `query($status: String, $date: String, $after: ID, $q: String) { financePayments(status: $status, date: $date, after: $after, q: $q) { requests { ${fields} } nextCursor } }`;
	const detailQuery = `query($id: ID!) { financePayment(id: $id) { ${fields} cancel_reason agreed_method payout_bank payout_account_number payout_account_name payout_version safar_account { bank account_number account_name } items { item_id description amount_rupiah formula_rupiah price_note } events { id action method reference note reason actor_name created_at } } }`;
	const summaryQuery = 'query($date: String) { financeSummary(date: $date) { date pending paid receive_cash receive_transfer pay_cash pay_transfer } financeCashDay { closed } }';
	const statusName = { pending: 'Menunggu', paid: 'Dibayar', outdated: 'Rincian berubah', replaced: 'Diganti', service_cancelled: 'Pelayanan dibatalkan', payout_changed: 'Rekening berubah' } as const;
	const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
	const rupiah = (digits: string) => `Rp ${BigInt(digits).toLocaleString('id-ID')}`;
	const when = (value: string) => new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' }) + ' WIB';
	const time = (value: string) => new Date(value).toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' });
	// A request from an earlier day shows its date too, so an old request is not mistaken for today's.
	const stamp = (value: string) => new Date(value).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }) === today ? time(value) : `${new Date(value).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric' })}, ${time(value)}`;
	const number = (payment: { lane: Lane; number: number }) => `${payment.lane === 'lm' ? 'LM' : 'P'}-${String(payment.number).padStart(3, '0')}`;
	const methodName = (method: string | null) => method === 'transfer' ? 'Transfer' : 'Tunai';

	let status = $state<'pending' | 'paid' | 'all'>('pending');
	let date = $state(today);
	let search = $state(''), q = $state('');
	let payments = $state<Payment[]>([]);
	let cursors = $state<(string | null)[]>([null]);
	let nextCursor = $state<string | null>(null);
	let summary = $state<Summary | null>(null);
	// Today's cash closed: no confirmation can be recorded until tomorrow, so the form is not offered.
	let todayClosed = $state(false);
	let loading = $state(true), listError = $state('');
	let sheet: HTMLDialogElement;
	let detail = $state<Detail | null>(null), detailError = $state(''), detailLoading = $state(false);
	let method = $state<'cash' | 'transfer'>('cash'), reference = $state(''), note = $state(''), reason = $state('');
	let actionId: string | null = null, busy = $state(false), message = $state(''), actionError = $state(''), cancelling = $state(false);

	async function graphql(query: string, variables: Record<string, unknown> = {}) {
		const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) });
		const result = await response.json();
		if (!response.ok || result.errors || !result.data) throw new Error('Request failed');
		return result.data;
	}
	let loadVersion = 0;
	async function load(next = cursors) {
		const version = ++loadVersion;
		loading = payments.length === 0; listError = '';
		try {
			const [list, totals] = await Promise.all([graphql(listQuery, { status, date, after: next[next.length - 1], q: q || null }), graphql(summaryQuery, { date })]);
			if (version !== loadVersion) return;
			payments = list.financePayments.requests; nextCursor = list.financePayments.nextCursor; cursors = next; summary = totals.financeSummary; todayClosed = totals.financeCashDay.closed;
		} catch { if (version === loadVersion) listError = 'Daftar pembayaran tidak dapat dimuat. Periksa koneksi, lalu muat ulang.'; }
		finally { if (version === loadVersion) loading = false; }
	}
	function filter(next: typeof status) { status = next; payments = []; void load([null]); }

	async function open(payment: { id: string }) {
		detail = null; detailError = ''; message = ''; actionError = ''; cancelling = false; actionId = null;
		method = 'cash'; reference = ''; note = ''; reason = '';
		sheet.showModal();
		markSeen?.(payment.id);
		await reloadDetail(payment.id);
		// The customer signed for a method: Finance confirms that one. Older agreements carry none; then a payout to a
		// recorded bank account is usually a transfer, and the Finance officer can still choose cash.
		const loaded = detail as Detail | null;
		if (loaded?.agreed_method) method = loaded.agreed_method;
		else if (loaded?.status === 'pending' && loaded.direction === 'pay' && loaded.payout_account_number) method = 'transfer';
	}
	async function reloadDetail(id: string) {
		detailLoading = true;
		try { detail = (await graphql(detailQuery, { id })).financePayment; if (!detail) detailError = 'Pembayaran tidak ditemukan.'; }
		catch { detailError = 'Rincian pembayaran tidak dapat dimuat. Periksa koneksi dan coba lagi.'; }
		finally { detailLoading = false; }
	}
	const results: Record<string, string> = {
		confirmed: 'Pembayaran dikonfirmasi.',
		paid: 'Pembayaran ini sudah dikonfirmasi petugas lain.',
		outdated: 'Rincian berubah setelah diajukan. Pengajuan menunggu CS mengajukan ulang.',
		replaced: 'CS sudah mengajukan rincian yang lebih baru. Buka pengajuan terbaru.',
		service_cancelled: 'CS membatalkan pelayanan ini, jadi pengajuan tidak dapat dikonfirmasi.',
		payout_changed: 'Rekening pelanggan berubah setelah pelanggan menandatangani. Tunggu pelanggan menandatangani rekening terbaru.',
		reference_required: 'Isi nomor referensi atau keterangan transfer.',
		method_mismatch: 'Metode berbeda dari yang disetujui pelanggan. Konfirmasi dengan metode pada persetujuan, atau minta CS mengirim ulang persetujuan dengan metode lain.',
		account_missing: 'Rekening pelanggan belum dicatat CS. Gunakan tunai atau minta CS mencatat rekening.',
		account_changed: 'Rekening pelanggan baru saja diubah CS. Periksa rekening terbaru di bawah, lalu konfirmasi lagi.',
		cancelled: 'Konfirmasi dibatalkan. Pengajuan kembali menunggu.',
		not_paid: 'Pembayaran ini sudah tidak berstatus dibayar.',
		reason_required: 'Tulis alasan pembatalan, minimal 3 karakter.',
		day_closed: 'Kas pada hari tersebut sudah ditutup, jadi konfirmasi tidak dapat dicatat atau dibatalkan untuk hari itu.',
		service_completed: 'Pelayanan sudah diselesaikan CS, jadi konfirmasi tidak dapat dibatalkan.'
	};
	async function confirm() {
		if (!detail || busy) return;
		actionError = ''; message = '';
		if (method === 'transfer' && !reference.trim() && !note.trim()) { actionError = results.reference_required; return; }
		const target = detail.direction === 'receive' ? `penerimaan ${rupiah(detail.total_rupiah)} dari pelanggan` : `pembayaran ${rupiah(detail.total_rupiah)} kepada pelanggan`;
		if (!actionId && !(await confirmAction(`Konfirmasi ${target} secara ${methodName(method).toLowerCase()} untuk ${detail.invoice_number}?`))) return;
		await act('mutation($r: ID!, $id: ID!, $m: String!, $ref: String, $note: String, $v: Int) { confirmPayment(requestId: $r, id: $id, method: $m, reference: $ref, note: $note, expectedPayoutVersion: $v) { status } }',
			{ m: method, ref: method === 'transfer' ? reference : null, note: note || null, v: detail.payout_version }, 'confirmPayment');
	}
	async function cancelConfirmation() {
		if (!detail || busy) return;
		actionError = ''; message = '';
		if (reason.trim().length < 3) { actionError = results.reason_required; return; }
		if (!actionId && !(await confirmAction(`Batalkan konfirmasi ${detail.invoice_number}? Riwayat tetap tersimpan dan pengajuan kembali menunggu.`))) return;
		await act('mutation($r: ID!, $id: ID!, $reason: String!) { cancelPaymentConfirmation(requestId: $r, id: $id, reason: $reason) { status } }', { reason }, 'cancelPaymentConfirmation');
	}
	// The same action id is kept for a retry after an unclear result, so the server never records it twice.
	async function act(mutation: string, variables: Record<string, unknown>, field: string) {
		if (!detail) return;
		busy = true; actionId ??= crypto.randomUUID();
		try {
			const result = (await graphql(mutation, { r: detail.id, id: actionId, ...variables }))[field] as { status: string };
			actionId = null;
			if (result.status === 'confirmed' || result.status === 'cancelled') { reference = ''; note = ''; reason = ''; cancelling = false; }
			// Only a recorded result reads as success; a refusal is an error (UAT 2026-12-25, T13).
			const text = results[result.status] ?? 'Status pembayaran berubah. Periksa rincian terbaru.';
			if (result.status === 'confirmed' || result.status === 'cancelled') message = text; else actionError = text;
			await reloadDetail(detail.id);
			void load();
		} catch { actionError = 'Hasilnya belum dapat dipastikan. Tekan tombol yang sama sekali lagi; sistem tidak akan mencatatnya dua kali.'; }
		finally { busy = false; }
	}

	onMount(() => {
		void load([null]);
		// The Finance dashboard links straight to one request (?buka=<id>); the address is then cleaned so a reload
		// shows the list again.
		const requested = page.url.searchParams.get('buka');
		if (requested && /^[0-9a-f-]{36}$/i.test(requested)) {
			void tick().then(() => {
				const url = new URL(page.url.href); url.searchParams.delete('buka');
				replaceState(url, {});
				return open({ id: requested });
			});
		}
		// New submissions from CS appear by themselves while the sheet is closed.
		const timer = setInterval(() => { if (!sheet?.open) void load(); }, 20000);
		return () => clearInterval(timer);
	});
</script>

<svelte:head><title>Pembayaran — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main data-unsaved={Boolean(reference || note || reason)}>
	<section class="admin-workspace">
		<h1>Pembayaran</h1>
		<p>{finance ? 'Konfirmasi pembayaran yang diajukan CS. Satu konfirmasi selalu mencakup seluruh total; transfer memerlukan nomor referensi atau keterangan.' : 'Pantau pengajuan dan konfirmasi pembayaran. Hanya Finance yang dapat mengonfirmasi; nama dan rekening pelanggan tidak ditampilkan untuk admin.'}</p>

		{#if finance && todayClosed}<p class="closed-note" role="status">Kas hari ini sudah ditutup. Pembayaran yang menunggu baru dapat dikonfirmasi besok.</p>{/if}
		<div class="summary-head">
			<h2>Ringkasan {date === today ? 'hari ini' : serviceDate(date)}</h2>
			<label class="date">Tanggal<input type="date" max={today} bind:value={date} onchange={() => { payments = []; void load([null]); }} /></label>
		</div>
		<div class="summary" aria-live="polite">
			<div class="figure" class:attention={Boolean(summary?.pending)}><span>Menunggu konfirmasi</span><strong>{summary?.pending ?? '–'}</strong><small>semua tanggal</small></div>
			<div class="figure"><span>Diterima dari pelanggan</span><strong>{summary ? rupiah((BigInt(summary.receive_cash) + BigInt(summary.receive_transfer)).toString()) : '–'}</strong><small>{summary ? `Tunai ${rupiah(summary.receive_cash)}, transfer ${rupiah(summary.receive_transfer)}` : ''}</small></div>
			<div class="figure"><span>Dibayarkan ke pelanggan</span><strong>{summary ? rupiah((BigInt(summary.pay_cash) + BigInt(summary.pay_transfer)).toString()) : '–'}</strong><small>{summary ? `Tunai ${rupiah(summary.pay_cash)}, transfer ${rupiah(summary.pay_transfer)}` : ''}</small></div>
			<div class="figure"><span>Dikonfirmasi</span><strong>{summary?.paid ?? '–'}</strong><small>menurut tanggal konfirmasi</small></div>
		</div>

		<div class="page-panel">
			<div class="toolbar">
				<nav class="filters" aria-label="Status pembayaran">
					{#each [['pending', 'Menunggu'], ['paid', 'Dibayar'], ['all', 'Semua']] as const as [value, label] (value)}<button type="button" class="secondary" aria-pressed={status === value} onclick={() => filter(value)}>{label}</button>{/each}
				</nav>
				<form class="search" role="search" onsubmit={(event) => { event.preventDefault(); q = search.trim(); payments = []; void load([null]); }}>
					<label>Cari invoice atau nomor antrean<input type="search" maxlength="40" placeholder="J-20261208-001 atau LM-012" autocomplete="off" bind:value={search} /></label>
					<button type="submit" class="secondary">Cari</button>
					{#if q}<button type="button" class="secondary" onclick={() => { search = ''; q = ''; payments = []; void load([null]); }}>Hapus pencarian</button>{/if}
				</form>
				<button type="button" class="secondary reload" disabled={loading} onclick={() => load()}>Muat ulang</button>
			</div>
			<p class="filter-note">{q ? `Hasil pencarian "${q}" dari semua tanggal.` : status === 'pending' ? 'Semua pengajuan yang belum dikonfirmasi, dari tanggal mana pun.' : status === 'paid' ? `Pembayaran yang dikonfirmasi tanggal ${serviceDate(date)}, sama dengan ringkasan dan Tutup kas. Ubah tanggal di ringkasan.` : `Pengajuan tanggal ${serviceDate(date)}. Ubah tanggal di ringkasan.`}</p>
			{#if listError}<p class="error" role="alert">{listError}</p>{/if}
			{#if loading}<p>Memuat pembayaran…</p>
			{:else if payments.length === 0}<p class="empty">{q ? 'Tidak ada pembayaran yang cocok dengan pencarian.' : status === 'pending' ? 'Tidak ada pembayaran yang menunggu konfirmasi.' : status === 'paid' ? 'Tidak ada pembayaran yang dikonfirmasi pada tanggal ini.' : 'Tidak ada pembayaran pada tanggal ini.'}</p>
			{:else}
				<div class="table-wrap"><table class="pay-table"><thead><tr><th>Invoice</th><th>Antrean</th><th>CS</th><th>Arah</th><th class="amount">Total</th><th>Status</th><th class="actions-head">Tindakan</th></tr></thead><tbody>
					{#each payments as payment (payment.id)}<tr>
						<td><strong>{payment.invoice_number}</strong><small>{stamp(payment.submitted_at)}</small></td>
						<td>{number(payment)}{#if payment.customer_name}<small>{payment.customer_name}</small>{/if}</td>
						<td>{payment.owner_name}</td>
						<td><span class="direction {payment.direction}">{payment.direction === 'receive' ? 'Diterima' : 'Dibayarkan'}</span>{#if payment.status === 'pending' && payment.agreed_method}<small>{methodName(payment.agreed_method)}, disetujui pelanggan</small>{/if}</td>
						<td class="amount">{rupiah(payment.total_rupiah)}</td>
						<td><span class="status status-{payment.status}">{statusName[payment.status]}</span>{#if payment.status === 'paid' && payment.last_event}<small>{methodName(payment.last_event.method)}, {stamp(payment.last_event.created_at)}</small>{/if}</td>
						<td><div class="row-actions"><button type="button" class:secondary={!(finance && !todayClosed && payment.status === 'pending')} aria-label={`${finance && !todayClosed && payment.status === 'pending' ? 'Konfirmasi' : 'Lihat'} ${payment.invoice_number}`} onclick={() => open(payment)}>{finance && !todayClosed && payment.status === 'pending' ? 'Konfirmasi' : 'Lihat'}</button></div></td>
					</tr>{/each}
				</tbody></table></div>
			{/if}
			{#if cursors.length > 1 || nextCursor}<nav class="pages" aria-label="Halaman pembayaran">
				<button type="button" class="secondary" disabled={loading || cursors.length === 1} onclick={() => load(cursors.slice(0, -1))}>Halaman sebelumnya</button>
				<span>Halaman {cursors.length}</span>
				<button type="button" class="secondary" disabled={loading || !nextCursor} onclick={() => nextCursor && load([...cursors, nextCursor])}>Halaman berikutnya</button>
			</nav>{/if}
		</div>

		<dialog class="sheet" bind:this={sheet} aria-labelledby="payment-title" onclose={() => { detail = null; actionId = null; }}>
			<button type="button" class="secondary sheet-close" onclick={() => sheet.close()}>Tutup</button>
			{#if detailLoading && !detail}<p>Memuat rincian…</p>
			{:else if detailError}<p class="error" role="alert">{detailError}</p>
			{:else if detail}
				<h2 id="payment-title">{detail.invoice_number}</h2>
				<p class="sheet-status"><span class="status status-{detail.status}">{statusName[detail.status]}</span> <span class="direction {detail.direction}">{detail.direction === 'receive' ? 'Diterima dari pelanggan' : 'Dibayarkan ke pelanggan'}</span></p>
				<dl class="facts">
					<div><dt>Antrean</dt><dd>{number(detail)}, {serviceDate(detail.service_date)}</dd></div>
					<div><dt>CS</dt><dd>{detail.owner_name}</dd></div>
					<div><dt>Diajukan</dt><dd>{when(detail.submitted_at)}<span class="sub">Rincian versi {detail.version}</span></dd></div>
					{#if finance}<div><dt>Pelanggan</dt><dd>{detail.customer_name ?? 'Nama belum dicatat'}</dd></div>{/if}
				</dl>
				<ul class="lines">{#each detail.items as line (line.item_id)}<li><span>{line.description}{#if line.price_note}<small class="price-note">Harga acuan {line.formula_rupiah ? rupiah(line.formula_rupiah) : '—'}; alasan CS: {line.price_note}</small>{/if}</span><span>{rupiah(line.amount_rupiah)}</span></li>{/each}</ul>
				<!-- A purchase may carry one discount from the CS: the items' subtotal, the discount with its reason, then the total. -->
				{#if detail.discount_rupiah !== '0'}
					<p class="subtotal"><span>Subtotal</span><span>{rupiah((BigInt(detail.total_rupiah) + BigInt(detail.discount_rupiah)).toString())}</span></p>
					<p class="subtotal discount"><span>Diskon<small>Alasan CS: {detail.discount_reason}</small></span><span>− {rupiah(detail.discount_rupiah)}</span></p>
				{/if}
				<p class="total"><span>Total</span><strong>{rupiah(detail.total_rupiah)}</strong></p>
				<p class="manual">Nominal sesuai rincian versi {detail.version} yang disetujui dan ditandatangani pelanggan.</p>
				<!-- What a buyback amount rests on: the session's check report, as the CS recorded it. -->
				{#if finance && detail.direction === 'pay'}<p class="report"><a href="/api/documents/report/{detail.ticket_id}" target="_blank" rel="noopener">Laporan hasil uji (PDF)</a><span>Hasil Magnet, Berat, XRF, Timbangan air dan kadar final tiap barang, beserta fotonya.</span></p>{/if}
				<!-- A payout the customer agreed to take in cash needs no account. -->
				{#if finance && detail.direction === 'pay' && detail.agreed_method !== 'cash'}
					<div class="account"><h3>Rekening tujuan transfer</h3>{#if detail.payout_account_number}<dl class="account-card"><div><dt>Bank</dt><dd>{detail.payout_bank}</dd></div><div><dt>Nomor rekening</dt><dd class="account-number">{detail.payout_account_number}</dd></div><div><dt>Atas nama</dt><dd>{detail.payout_account_name}</dd></div></dl>{:else}<p>Belum dicatat CS. Transfer tidak dapat dikonfirmasi sebelum rekening dicatat.</p>{/if}</div>
				{/if}
				{#if detail.direction === 'receive' && detail.safar_account}
					<div class="account"><h3>Rekening Safar tujuan transfer pelanggan</h3><dl class="account-card"><div><dt>Bank</dt><dd>{detail.safar_account.bank}</dd></div><div><dt>Nomor rekening</dt><dd class="account-number">{detail.safar_account.account_number}</dd></div><div><dt>Atas nama</dt><dd>{detail.safar_account.account_name}</dd></div></dl><p class="hint">Rekening pada persetujuan yang ditandatangani pelanggan. Cocokkan transfer masuk di mutasi rekening ini.</p></div>
				{/if}

				{#if message}<p class="success" role="status">{message}</p>{/if}
				{#if actionError}<p class="error" role="alert">{actionError}</p>{/if}

				{#if finance && detail.status === 'pending' && todayClosed}
					<p class="hint">Kas hari ini sudah ditutup, jadi pembayaran ini belum dapat dikonfirmasi. Konfirmasi dapat dicatat besok dan masuk ke kas tanggal itu.</p>
				{:else if finance && detail.status === 'pending'}
					<form class="confirm" onsubmit={(event) => { event.preventDefault(); void confirm(); }}>
						<h3>Konfirmasi pembayaran</h3>
						<fieldset><legend>Metode</legend>
							<label class="choice"><input type="radio" name="method" value="cash" bind:group={method} disabled={busy || (Boolean(detail.agreed_method) && detail.agreed_method !== 'cash')} /> Tunai</label>
							<label class="choice"><input type="radio" name="method" value="transfer" bind:group={method} disabled={busy || (Boolean(detail.agreed_method) && detail.agreed_method !== 'transfer')} /> Transfer</label>
							{#if detail.agreed_method}<p class="agreed-method">Disetujui pelanggan: {methodName(detail.agreed_method)}.</p>{/if}
						</fieldset>
						{#if method === 'transfer'}<label>Nomor referensi transfer<input maxlength="100" autocomplete="off" bind:value={reference} disabled={busy} /></label>{/if}
						<label>Keterangan {method === 'transfer' ? '(wajib bila referensi kosong)' : '(opsional)'}<textarea maxlength="500" rows="2" bind:value={note} disabled={busy}></textarea></label>
						<button type="submit" disabled={busy}>{busy ? 'Menyimpan…' : `Konfirmasi ${rupiah(detail.total_rupiah)}`}</button>
					</form>
				{:else if detail.status === 'paid' && detail.last_event}
					<div class="paid-box"><strong>Dibayar {methodName(detail.last_event.method).toLowerCase()}</strong><span>{detail.last_event.actor_name}, {when(detail.last_event.created_at)}</span>{#if detail.last_event.reference}<span>Ref. {detail.last_event.reference}</span>{/if}{#if detail.last_event.note}<span>{detail.last_event.note}</span>{/if}</div>
					{#if detail.completed_at}<p class="hint">Pelayanan diselesaikan CS {when(detail.completed_at)}; konfirmasi tidak dapat dibatalkan lagi.</p>
					{:else if finance}
						{#if cancelling}
							<form class="confirm" onsubmit={(event) => { event.preventDefault(); void cancelConfirmation(); }}>
								<label>Alasan pembatalan konfirmasi<textarea maxlength="500" rows="2" required bind:value={reason} disabled={busy}></textarea></label>
								<div class="form-actions"><button type="submit" class="danger" disabled={busy}>{busy ? 'Menyimpan…' : 'Batalkan konfirmasi'}</button><button type="button" class="secondary" disabled={busy} onclick={() => { cancelling = false; reason = ''; actionError = ''; }}>Kembali</button></div>
							</form>
						{:else}<button type="button" class="secondary quiet-danger" onclick={async () => { cancelling = true; await tick(); sheet.querySelector('textarea')?.focus(); }}>Batalkan konfirmasi…</button>{/if}
					{/if}
				{:else if detail.status === 'outdated'}<p class="hint">Rincian di sesi berubah setelah diajukan. Finance menunggu CS menyimpan dan mengajukan rincian terbaru.</p>
				{:else if detail.status === 'payout_changed'}<p class="hint">CS mengubah rekening pelanggan setelah pelanggan menandatangani rekening sebelumnya. Pengajuan dapat dikonfirmasi lagi setelah pelanggan menandatangani rekening terbaru.</p>
				{:else if detail.status === 'replaced'}<p class="hint">Pengajuan ini digantikan oleh pengajuan yang lebih baru dari CS.</p>
				{:else if detail.status === 'service_cancelled'}<p class="hint">CS membatalkan pelayanan ini{detail.cancel_reason ? ` dengan alasan: ${detail.cancel_reason}` : ''}. Pengajuan tidak perlu dikonfirmasi.</p>{/if}

				<p><a href={`/admin/pembayaran/${detail.id}/invoice`} target="_blank" rel="noopener">Cetak invoice internal</a></p>
				{#if detail.events.length}
					<h3>Riwayat</h3>
					<ol class="events">{#each detail.events as event, index (event.id ?? index)}<li><strong>{event.action === 'confirmed' ? `Dikonfirmasi (${methodName(event.method).toLowerCase()})` : 'Konfirmasi dibatalkan'}</strong><span>{event.actor_name}, {when(event.created_at)}</span>{#if event.reference}<span>Ref. {event.reference}</span>{/if}{#if event.note}<span>{event.note}</span>{/if}{#if event.reason}<span>Alasan: {event.reason}</span>{/if}</li>{/each}</ol>
				{/if}
			{/if}
		</dialog>
	</section>
</main>

<style>
	:global(body) { margin: 0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	:global(*) { box-sizing: border-box; }
	p { color: #526070; line-height: 1.5; }
	button { min-height: 44px; padding: 8px 16px; border-radius: 8px; font: inherit; font-weight: 650; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	.summary-head { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: 12px; margin: 24px 0 12px; }
	.admin-workspace.admin-workspace .summary-head h2 { margin: 0; }
	.summary { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin: 0 0 24px; }
	.figure { display: grid; gap: 4px; padding: 16px 18px; border: 1px solid #e9e1d2; border-radius: 12px; background: #fffcf6; }
	.figure span { color: #526070; font-size: .85rem; font-weight: 650; }
	.figure strong { color: #182332; font-size: 1.35rem; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
	.figure small { color: #526070; font-size: .8rem; }
	.figure.attention { border-color: #e2c873; background: #f6ecd0; }
	.toolbar { display: flex; flex-wrap: wrap; align-items: end; gap: 12px; }
	.filters { display: flex; gap: 8px; }
	.admin-workspace .filters button.secondary { min-height: 40px; border-radius: 99px; }
	.admin-workspace .filters button.secondary[aria-pressed='true'] { border-color: #182332; background: #182332; color: #fffcf5; }
	.date { display: grid; gap: 4px; color: #202b3a; font-size: .85rem; font-weight: 650; }
	.date input { min-height: 44px; padding: 8px 10px; font: inherit; }
	.closed-note { margin: 0 0 16px; padding: 12px 14px; border: 1px solid #e2c873; border-radius: 8px; background: #f6ecd0; color: #4d3808; }
	.filter-note { margin: 10px 0 16px; font-size: .85rem; }
	.search { display: flex; flex-wrap: wrap; align-items: end; gap: 8px 12px; flex: 1 1 420px; }
	.toolbar .reload { margin-left: auto; }
	.search label { display: grid; gap: 4px; flex: 1 1 190px; max-width: 420px; color: #202b3a; font-size: .85rem; font-weight: 650; }
	.search input { min-height: 44px; padding: 8px 10px; font: inherit; }
	.pay-table td { vertical-align: middle; }
	.pay-table td small { display: block; color: #526070; font-size: .8rem; }
	.pay-table td strong { white-space: nowrap; }
	.admin-workspace.admin-workspace .pay-table :is(th, td).amount { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
	th.actions-head { text-align: right; }
	.row-actions { display: flex; justify-content: flex-end; }
	.admin-workspace .row-actions button { min-height: 40px; padding: 8px 14px; font-size: .875rem; }
	.status, .direction { display: inline-block; padding: 3px 10px; border-radius: 99px; font-size: .8rem; font-weight: 700; white-space: nowrap; }
	.status-pending { background: #f6ecd0; color: #6b4e0c; }
	.status-paid { background: #dcefe2; color: #1f5f3a; }
	.status-outdated, .status-replaced, .status-service_cancelled, .status-payout_changed { background: #ece9e2; color: #4c4a45; }
	.direction.receive { background: #dfe7f4; color: #24406f; }
	.direction.pay { background: #f3e3d3; color: #6a3b12; }
	.pages { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-top: 16px; }
	.error, .success { padding: 10px 14px; border-radius: 8px; }
	.error { border: 1px solid #dca8a8; color: #8e1e1e; background: #fff7f7; }
	.success { border: 1px solid #a9c5ab; color: #28542e; background: #f4fbf4; }
	.sheet { position: fixed; inset: 0 0 0 auto; width: min(480px, 100vw); max-width: 100vw; height: 100dvh; max-height: 100dvh; margin: 0; padding: 28px 24px; border: 0; border-left: 1px solid #e9e1d2; background: #fffcf6; box-shadow: -16px 0 40px #18233226; overflow-y: auto; }
	.sheet::backdrop { background: #1823324d; }
	.admin-workspace .sheet button.secondary.sheet-close { position: absolute; top: 20px; right: 20px; min-height: 40px; padding: 8px 14px; font-size: .875rem; }
	.sheet h2 { margin: 8px 96px 8px 0; font-variant-numeric: lining-nums tabular-nums; }
	.sheet h3 { margin: 20px 0 8px; color: #182332; font-size: 1rem; }
	.sheet-status { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; }
	.facts { display: grid; gap: 6px; margin: 16px 0; }
	.facts div { display: grid; grid-template-columns: 7rem minmax(0, 1fr); gap: 8px; }
	.facts dt { color: #526070; } .facts dd { margin: 0; color: #182332; overflow-wrap: anywhere; }
	.facts .sub { display: block; color: #526070; font-size: .85rem; }
	.lines { margin: 0; padding: 0; list-style: none; border-top: 1px solid #ece4d3; }
	.lines li { display: flex; justify-content: space-between; gap: 12px; padding: 10px 0; border-bottom: 1px solid #ece4d3; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
	.lines li span:last-child { flex: none; white-space: nowrap; }
	.price-note { display: block; margin-top: 2px; color: #6b5a33; font-size: 0.85rem; }
	.subtotal { display: flex; justify-content: space-between; gap: 12px; margin: 6px 0 0; color: #3d4a5a; font-variant-numeric: tabular-nums; }
	.subtotal small { display: block; color: #526070; font-size: .8rem; }
	.subtotal.discount > span:last-child { color: #2f6b45; font-weight: 650; white-space: nowrap; }
	.total { display: flex; justify-content: space-between; margin: 8px 0 0; color: #182332; }
	.total strong { font-size: 1.3rem; font-variant-numeric: tabular-nums; }
	.manual { margin: 4px 0 0; font-size: .8rem; }
	.report { display: grid; gap: 2px; margin: 12px 0 0; }
	.report a { display: inline-flex; align-items: center; justify-self: start; min-height: 44px; color: #6b4e0b; font-weight: 650; text-underline-offset: 3px; }
	.report a:hover { color: #182332; }
	.report span { color: #526070; font-size: .8rem; line-height: 1.4; }
	.account { margin-top: 8px; }
	.account p { margin: 0; color: #182332; overflow-wrap: anywhere; }
	.account-card { display: grid; gap: 8px; margin: 0; padding: 14px 16px; border: 1px solid #e2c873; border-radius: 10px; background: #fff; }
	.account-card div { display: grid; grid-template-columns: 8rem minmax(0, 1fr); gap: 8px; align-items: baseline; }
	.account-card dt { color: #526070; font-size: .875rem; } .account-card dd { margin: 0; color: #182332; font-weight: 600; overflow-wrap: anywhere; }
	.account-card .account-number { font-size: 1.25rem; font-weight: 700; letter-spacing: .04em; font-variant-numeric: tabular-nums; }
	.confirm { display: grid; gap: 12px; margin-top: 16px; padding-top: 16px; border-top: 1px solid #e9e1d2; }
	.confirm h3 { margin: 0; }
	fieldset { display: flex; flex-wrap: wrap; gap: 8px 20px; margin: 0; padding: 0; border: 0; }
	legend { margin-bottom: 6px; color: #202b3a; font-weight: 650; }
	.choice { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; font-weight: 600; }
	.agreed-method { flex-basis: 100%; margin: 0; color: #526070; font-size: .875rem; }
	.choice input { width: 20px; height: 20px; accent-color: #182332; }
	.confirm label:not(.choice) { display: grid; gap: 6px; color: #202b3a; font-weight: 650; }
	.confirm input:not([type='radio']), textarea { width: 100%; min-height: 44px; padding: 10px 12px; border: 1px solid #bfc6ce; border-radius: 8px; background: #fff; font: inherit; }
	.confirm button[type='submit'] { justify-self: start; min-height: 48px; }
	.form-actions { display: flex; flex-wrap: wrap; gap: 8px; }
	.admin-workspace .confirm button.danger { border-color: #a32020; background: #a32020; color: #fff; }
	.admin-workspace button.secondary.quiet-danger { margin-top: 12px; border-color: transparent; background: transparent; color: #8e1e1e; padding-inline: 4px; }
	.paid-box { display: grid; gap: 2px; margin-top: 16px; padding: 12px 14px; border-radius: 8px; background: #dcefe2; color: #1f5f3a; }
	.paid-box span { color: #28542e; font-size: .875rem; overflow-wrap: anywhere; }
	.hint { padding: 10px 14px; border-radius: 8px; background: #f6f1e6; }
	.sheet a { color: #71520b; font-weight: 650; text-underline-offset: 4px; }
	.events { margin: 0; padding-left: 20px; }
	.events li { display: grid; gap: 2px; padding: 6px 0; }
	.events span { color: #526070; font-size: .85rem; overflow-wrap: anywhere; }
	@container admin-content (max-width: 900px) { .summary { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
	/* Rows become cards once the seven columns no longer fit the content width (tablets with the drawer, phones). */
	@container admin-content (max-width: 800px) {
		.pay-table thead { display: none; }
		.pay-table tr { display: grid; grid-template-columns: 1fr auto; gap: 4px 12px; padding: 14px 16px; border-bottom: 1px solid #eeeae2; }
		.pay-table td { padding: 0; border: 0; }
		.pay-table td:nth-child(2) { grid-row: 2; } .pay-table td:nth-child(3) { display: none; }
		.pay-table td:nth-child(4) { grid-row: 2; grid-column: 2; justify-self: end; }
		.pay-table td:nth-child(5) { grid-row: 1; grid-column: 2; }
		.pay-table td:nth-child(6) { grid-row: 3; }
		.pay-table td:last-child { grid-row: 3; grid-column: 2; }
	}
	@media (max-width: 720px) {
		.summary { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
		.figure { padding: 12px 14px; } .figure strong { font-size: 1.1rem; }
		.toolbar .reload { margin-left: 0; }
	}
</style>
