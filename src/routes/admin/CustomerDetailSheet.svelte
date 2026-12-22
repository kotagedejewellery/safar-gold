<script lang="ts">
	import { tick } from 'svelte';
	import { intentLabels, serviceDate as day, ticketNumber } from '../../lib/customer-format';
	type Lane = 'lm' | 'perhiasan';
	type Visit = { ticket_id: string; lane: Lane; number: number; service_date: string; transaction_intent: string | null; status: 'open' | 'completed' | 'cancelled'; item_count: number; total_rupiah: string | null; version: number | null; payment: { invoice_number: string; direction: 'receive' | 'pay'; paid: boolean } | null;
		items: string[]; completed_at: string | null; completed_by: string | null; cancelled_at: string | null; cancel_reason: string | null; documents: { payment_id: string | null; agreement_id: string | null } };
	type ConsentEntry = { consent: boolean | null; recorded_at: string; recorded_by: string; wording_version: string | null; on_tablet: boolean; ticket: { lane: Lane; number: number } | null };
	type Detail = {
		name: string | null; phone: string | null; nik_masked: string | null; nik_ticket_id: string | null; whatsapp_consent: boolean | null;
		summary: { visits: number; first_date: string; last_date: string; completed: number; cancelled: number; paid_buys_rupiah: string; paid_sells_rupiah: string };
		intake: { discovery_source: string | null; gold_ownership: string | null };
		payout: { bank: string; account_name: string; account_masked: string } | null;
		confirmation: { state: 'pending' | 'confirmed' | 'needs_fix' | 'stale' | 'changed'; answered_at: string | null } | null;
		whatsapp_history: ConsentEntry[]; visits: Visit[];
	};
	// open: switch to a running session in place (Antrean); without it, "Lanjutkan sesi" links to the session.
	// A finished or cancelled visit is read in place ("Lihat rincian"), not reopened.
	// onErased: offers erasure on request (Pelanggan page only, where no session form is open).
	let { open, onErased }: { open?: (ticketId: string) => void; onErased?: (erased: number) => void } = $props();

	let dialog: HTMLDialogElement;
	let ticketId = $state<string | null>(null), detail = $state<Detail | null>(null), busy = $state(false), error = $state('');
	let nik = $state<string | null>(null), nikBusy = $state(false), nikError = $state('');
	let expanded = $state<string[]>([]);
	let allVisits = $state(false), erasing = $state(false), eraseReason = $state(''), eraseBusy = $state(false), eraseError = $state('');

	export async function show(id: string) {
		ticketId = id; detail = null; nik = null; nikError = ''; allVisits = false; expanded = []; erasing = false; eraseError = '';
		await tick();
		if (!dialog.open) dialog.showModal();
		await load();
	}
	async function load() {
		if (!ticketId || busy) return;
		busy = true; error = '';
		try {
			const response = await fetch(`/api/customer-identity/customers/detail?ticketId=${encodeURIComponent(ticketId)}`, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
			if (!response.ok) throw new Error();
			detail = await response.json();
		} catch { detail = null; error = 'Detail pelanggan tidak dapat dimuat. Periksa koneksi atau sesi Anda, lalu coba lagi.'; }
		finally { busy = false; }
	}
	async function toggleNik() {
		if (nik) { nik = null; return; }
		if (nikBusy || !detail?.nik_ticket_id) return;
		nikBusy = true; nikError = '';
		try {
			const response = await fetch(`/api/customer-identity?ticketId=${encodeURIComponent(detail.nik_ticket_id)}`, { cache: 'no-store' });
			if (!response.ok) throw new Error();
			const identity = await response.json();
			if (!identity.nik) throw new Error();
			nik = identity.nik;
		} catch { nikError = 'NIK tidak dapat ditampilkan. Muat ulang detail dan coba lagi.'; }
		finally { nikBusy = false; }
	}
	// Customer-requested erasure (UU PDP): rare and irreversible, so it needs a written reason and a second button.
	async function erase() {
		if (eraseBusy || !detail) return;
		if (eraseReason.trim().length < 3) { eraseError = 'Isi alasan penghapusan.'; return; }
		eraseBusy = true; eraseError = '';
		try {
			const response = await fetch('/api/customer-identity/erase', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ticketId: detail.visits[0].ticket_id, reason: eraseReason.trim() }) });
			if (response.status === 409) { eraseError = 'Selesaikan atau batalkan sesi yang masih berjalan terlebih dahulu.'; return; }
			if (!response.ok) throw new Error();
			const { erased } = await response.json();
			dialog.close();
			onErased?.(erased);
		} catch { eraseError = 'Penghapusan belum dapat dipastikan. Muat ulang detail dan periksa sebelum mencoba lagi.'; }
		finally { eraseBusy = false; }
	}
	function openSession(id: string) { dialog.close(); open?.(id); }

	const rupiah = (value: string) => `Rp ${BigInt(value).toLocaleString('id-ID')}`;
	const moment = (value: string) => new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
	const statusName = { open: 'Berjalan', completed: 'Selesai', cancelled: 'Dibatalkan' };
	const confirmationName = { confirmed: 'Dikonfirmasi pelanggan', pending: 'Menunggu jawaban di tablet', needs_fix: 'Pelanggan meminta perbaikan', changed: 'Data berubah setelah dikonfirmasi', stale: 'Permintaan tidak berlaku lagi' };
	const consentName = (value: boolean | null) => value === true ? 'Bersedia dihubungi' : value === false ? 'Tidak bersedia' : 'Belum ditanyakan';
	const toggle = (id: string) => { expanded = expanded.includes(id) ? expanded.filter((other) => other !== id) : [...expanded, id]; };
	const itemsLine = (visit: Visit) => visit.transaction_intent === 'customer_buys' ? (visit.item_count ? `${visit.item_count} barang dibeli` : 'belum ada barang dipilih') : `${visit.item_count} barang dicatat`;
	const paid = (value: string) => value === '0' ? 'Belum ada' : rupiah(value);
	// Cards and sections follow what this customer actually did: a buyer is never asked about gold ownership or an account.
	const did = (intent: string) => detail?.visits.some((visit) => visit.transaction_intent === intent) ?? false;
	const showBuys = $derived(did('customer_buys') || detail?.summary.paid_buys_rupiah !== '0');
	const showSells = $derived(did('customer_sells') || detail?.summary.paid_sells_rupiah !== '0');
	const askedOwnership = $derived(detail?.visits.some((visit) => visit.transaction_intent !== 'customer_buys') ?? false);
	const running = $derived(detail?.visits.some((visit) => visit.status === 'open') ?? false);
	// An answer that never changed is already said by the answer line, so only its latest record is noted; the list is kept for changes.
	const singleAnswer = $derived(detail?.whatsapp_history.length && new Set(detail.whatsapp_history.map((entry) => entry.consent)).size === 1 && detail.whatsapp_history[0].consent === detail.whatsapp_consent ? detail.whatsapp_history[0] : null);
	const answeredBy = (entry: ConsentEntry) => `${entry.on_tablet ? 'dijawab di tablet' : `dicatat ${entry.recorded_by}`}${entry.wording_version ? ` (naskah ${entry.wording_version})` : ''}`;
	const amountNote = (visit: Visit) => visit.payment ? (visit.payment.paid ? `Dibayar, ${visit.payment.invoice_number}` : `Diajukan ke Finance, ${visit.payment.invoice_number}`) : `Rincian versi ${visit.version}`;
</script>

<dialog class="customer-sheet" bind:this={dialog} aria-labelledby="customer-detail-title" onclose={() => { ticketId = null; detail = null; nik = null; }}>
	<button type="button" class="secondary sheet-close" onclick={() => dialog.close()}>Tutup</button>
	{#if detail}
		<header>
			<h2 id="customer-detail-title">{detail.name ?? 'Nama belum dicatat'}</h2>
			<p>{detail.phone ?? 'Nomor HP belum dicatat'}</p>
			{#if detail.summary.visits > 1}<span class="badge">Pelanggan kembali</span>{/if}
		</header>

		<section aria-labelledby="cd-summary">
			<h3 id="cd-summary">Ringkasan</h3>
			<dl class="figures">
				<div><dt>Kunjungan</dt><dd>{detail.summary.visits}</dd></div>
				<div><dt>Selesai</dt><dd>{detail.summary.completed}</dd></div>
				{#if showBuys}<div><dt>Pembelian lunas</dt><dd class="money" class:none={detail.summary.paid_buys_rupiah === '0'}>{paid(detail.summary.paid_buys_rupiah)}</dd></div>{/if}
				{#if showSells}<div><dt>Penjualan dibayar</dt><dd class="money" class:none={detail.summary.paid_sells_rupiah === '0'}>{paid(detail.summary.paid_sells_rupiah)}</dd></div>{/if}
			</dl>
			<p class="note">{detail.summary.visits > 1 ? `Kunjungan pertama ${day(detail.summary.first_date)}, terakhir ${day(detail.summary.last_date)}.` : `Kunjungan ${day(detail.summary.last_date)}.`}{detail.summary.cancelled ? ` ${detail.summary.cancelled} kunjungan dibatalkan.` : ''}{showBuys || showSells ? ' Nominal hanya dari pembayaran yang sudah dikonfirmasi Finance.' : ''}</p>
		</section>

		<section aria-labelledby="cd-identity">
			<h3 id="cd-identity">Identitas</h3>
			<dl class="rows">
				<div><dt>NIK</dt><dd>{#if detail.nik_masked}<span class="digits">{nik ?? detail.nik_masked}</span> <button type="button" class="link" disabled={nikBusy} aria-pressed={Boolean(nik)} onclick={toggleNik}>{nikBusy ? 'Memuat…' : nik ? 'Sembunyikan' : 'Tampilkan'}<span class="sr-only">{' '}NIK</span></button>{:else}Belum dicatat{/if}</dd></div>
				<div><dt>Konfirmasi tablet</dt><dd>{detail.confirmation ? confirmationName[detail.confirmation.state] : 'Belum diminta'}{#if detail.confirmation?.answered_at}<span class="sub">{moment(detail.confirmation.answered_at)}</span>{/if}</dd></div>
			</dl>
			{#if nikError}<p class="message" role="alert">{nikError}</p>{/if}
		</section>

		<section aria-labelledby="cd-whatsapp">
			<h3 id="cd-whatsapp">Izin WhatsApp</h3>
			<p class="answer" class:yes={detail.whatsapp_consent === true}>{consentName(detail.whatsapp_consent)}</p>
			{#if singleAnswer}<p class="note">{[moment(singleAnswer.recorded_at), singleAnswer.ticket && ticketNumber(singleAnswer.ticket), answeredBy(singleAnswer)].filter(Boolean).join(' · ')}</p>
			{:else if detail.whatsapp_history.length}
				<ol class="history">{#each detail.whatsapp_history as entry, index (index)}<li><strong>{consentName(entry.consent)}</strong><span>{moment(entry.recorded_at)}{#if entry.ticket}, {ticketNumber(entry.ticket)}{/if}</span><span>{entry.on_tablet ? 'Dijawab di tablet' : `Dicatat ${entry.recorded_by}`}{entry.wording_version ? ` (naskah ${entry.wording_version})` : ''}</span></li>{/each}</ol>
			{:else}<p class="note">{detail.whatsapp_consent === null ? 'Belum ada jawaban yang dicatat.' : 'Riwayat perubahan jawaban belum tercatat.'}</p>{/if}
		</section>

		<section aria-labelledby="cd-intake">
			<h3 id="cd-intake">Data awal terakhir</h3>
			<dl class="rows">
				<div><dt>Sumber mengenal Safar</dt><dd>{detail.intake.discovery_source ?? 'Belum diketahui'}</dd></div>
				{#if askedOwnership}<div><dt>Kepemilikan emas</dt><dd>{detail.intake.gold_ownership ?? 'Belum diketahui'}</dd></div>{/if}
			</dl>
		</section>

		{#if detail.payout || did('customer_sells')}<section aria-labelledby="cd-payout">
			<h3 id="cd-payout">Rekening pelanggan</h3>
			{#if detail.payout}
				<dl class="rows">
					<div><dt>Bank</dt><dd>{detail.payout.bank}</dd></div>
					<div><dt>Nomor rekening</dt><dd class="digits">{detail.payout.account_masked}</dd></div>
					<div><dt>Nama pemilik</dt><dd>{detail.payout.account_name}</dd></div>
				</dl>
			{:else}<p class="note">Belum dicatat.</p>{/if}
		</section>{/if}

		<section aria-labelledby="cd-visits">
			<h3 id="cd-visits">Riwayat kunjungan</h3>
			<ol class="visits">
				{#each allVisits ? detail.visits : detail.visits.slice(0, 5) as visit (visit.ticket_id)}
					<li>
						<div class="visit-head"><span class="ticket">{ticketNumber(visit)}</span><span>{day(visit.service_date)}</span><span class="status status-{visit.status}">{statusName[visit.status]}</span></div>
						<p>{visit.transaction_intent ? intentLabels[visit.transaction_intent] : 'Keperluan belum dicatat'}, {itemsLine(visit)}</p>
						{#if visit.total_rupiah}<p class="amount" class:void={visit.status === 'cancelled'}><span class="money">{rupiah(visit.total_rupiah)}</span> <span class:paid={visit.payment?.paid}>{visit.status === 'cancelled' ? 'Tidak dilanjutkan' : amountNote(visit)}</span></p>{/if}
						{#if visit.status === 'open'}
							{#if open}<button type="button" class="link" onclick={() => openSession(visit.ticket_id)}>Lanjutkan sesi<span class="sr-only">{' '}{ticketNumber(visit)}</span></button>
							{:else}<a href={`/admin/antrean?sesi=${visit.ticket_id}`}>Lanjutkan sesi<span class="sr-only">{' '}{ticketNumber(visit)}</span></a>{/if}
						{:else}
							<button type="button" class="link" aria-expanded={expanded.includes(visit.ticket_id)} aria-controls="visit-{visit.ticket_id}" onclick={() => toggle(visit.ticket_id)}>{expanded.includes(visit.ticket_id) ? 'Tutup rincian' : 'Lihat rincian'}<span class="sr-only">{' '}{ticketNumber(visit)}</span></button>
							{#if expanded.includes(visit.ticket_id)}
								<div class="visit-detail" id="visit-{visit.ticket_id}">
									{#if visit.status === 'completed' && visit.completed_at}<p>Diselesaikan {visit.completed_by ?? 'CS'}, {moment(visit.completed_at)}</p>{/if}
									{#if visit.status === 'cancelled'}<p>{`Dibatalkan${visit.cancelled_at ? ` ${moment(visit.cancelled_at)}` : ''}${visit.cancel_reason ? `. Alasan: ${visit.cancel_reason}` : ''}`}</p>{/if}
									<p class="label">{visit.transaction_intent === 'customer_buys' ? 'Barang dibeli' : 'Barang dicatat'}</p>
									{#if visit.items.length}<ul>{#each visit.items as item, index (index)}<li>{item}</li>{/each}</ul>{#if visit.item_count > visit.items.length}<p>dan {visit.item_count - visit.items.length} barang lain</p>{/if}
									{:else}<p>Tidak ada barang dicatat.</p>{/if}
									{#if visit.status === 'completed' && (visit.documents.payment_id || visit.documents.agreement_id)}
										<p class="label">Dokumen</p>
										<ul class="docs">
											{#if visit.documents.agreement_id}<li><a href="/api/documents/agreement/{visit.documents.agreement_id}" target="_blank" rel="noopener">Persetujuan pelanggan (PDF)</a></li>{/if}
											{#if visit.documents.payment_id}<li><a href="/api/documents/invoice/{visit.documents.payment_id}" target="_blank" rel="noopener">Invoice (PDF)</a></li><li><a href="/api/documents/bast/{visit.documents.payment_id}" target="_blank" rel="noopener">Berita acara serah terima (PDF)</a></li>{/if}
										</ul>
									{/if}
								</div>
							{/if}
						{/if}
					</li>
				{/each}
			</ol>
			{#if detail.visits.length > 5}<button type="button" class="secondary more" aria-expanded={allVisits} onclick={() => allVisits = !allVisits}>{allVisits ? 'Tampilkan 5 terbaru' : `Tampilkan semua (${detail.visits.length})`}</button>{/if}
		</section>

		{#if onErased}
			<section class="erase-zone" aria-label="Hapus identitas">
				{#if running}<p class="note">Hapus identitas atas permintaan pelanggan tersedia setelah sesi yang berjalan diselesaikan atau dibatalkan.</p>
				{:else if erasing}
					<div class="erase" role="group" aria-label={`Hapus identitas ${detail.name ?? ''}`}>
						<p><strong>Hapus identitas dari {detail.summary.visits} sesi?</strong> Nama, nomor HP, NIK, izin WhatsApp dan rekening dihapus permanen. Lakukan hanya atas permintaan pelanggan; data barang, pemeriksaan dan dokumen tidak ikut terhapus.</p>
						<label>Alasan<input bind:value={eraseReason} maxlength="200" disabled={eraseBusy} /></label>
						{#if eraseError}<p class="message" role="alert">{eraseError}</p>{/if}
						<div class="erase-actions"><button type="button" class="danger" disabled={eraseBusy} onclick={erase}>{eraseBusy ? 'Menghapus…' : 'Hapus identitas permanen'}</button><button type="button" class="secondary" disabled={eraseBusy} onclick={() => erasing = false}>Batal</button></div>
					</div>
				{:else}<button type="button" class="link erase-start" onclick={() => { erasing = true; eraseReason = 'Permintaan pelanggan'; eraseError = ''; }}>Hapus identitas atas permintaan pelanggan</button>{/if}
			</section>
		{/if}
	{:else if error}
		<h2 id="customer-detail-title">Detail pelanggan</h2>
		<p class="message" role="alert">{error}</p>
		<button type="button" class="secondary" disabled={busy} onclick={load}>Coba lagi</button>
	{:else}
		<h2 id="customer-detail-title">Detail pelanggan</h2>
		<p role="status">Memuat detail pelanggan…</p>
	{/if}
</dialog>

<style>
	.customer-sheet { position: fixed; inset: 0 0 0 auto; width: min(480px, 100vw); max-width: 100vw; height: 100dvh; max-height: 100dvh; margin: 0; padding: 28px 24px 40px; border: 0; border-left: 1px solid #e9e1d2; background: #fffcf6; box-shadow: -16px 0 40px #18233226; overflow-y: auto; color: #182332; text-align: left; }
	.customer-sheet::backdrop { background: #1823324d; }
	button { min-height: 44px; padding: 8px 16px; border-radius: 8px; font: inherit; font-weight: 650; cursor: pointer; } button:disabled { opacity: .55; cursor: not-allowed; }
	.customer-sheet.customer-sheet button.secondary.sheet-close { position: absolute; top: 20px; right: 20px; min-height: 40px; padding: 8px 14px; font-size: .875rem; }
	h2 { margin: 8px 96px 4px 0; font-family: 'Safar Playfair', Georgia, serif; font-size: 1.6rem; line-height: 1.2; overflow-wrap: anywhere; }
	header p { margin: 0 0 8px; color: #526070; }
	.badge { display: inline-block; padding: 3px 10px; border-radius: 99px; background: #f6e7b4; color: #5c4208; font-size: .75rem; font-weight: 700; }
	section { margin-top: 22px; padding-top: 16px; border-top: 1px solid #eee7d9; }
	h3 { margin: 0 0 10px; font-size: 1rem; }
	dl { margin: 0; }
	.figures { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
	.figures div { padding: 10px 12px; border: 1px solid #e9e1d2; border-radius: 10px; background: #fff; }
	.figures dt { color: #526070; font-size: .8rem; } .figures dd { margin: 2px 0 0; font-size: 1.25rem; font-weight: 700; font-variant-numeric: tabular-nums; } .figures dd.money { font-size: 1.05rem; }
	.rows div { display: grid; grid-template-columns: 10rem minmax(0, 1fr); gap: 8px; padding: 6px 0; } .rows dt { color: #526070; font-size: .875rem; } .rows dd { margin: 0; overflow-wrap: anywhere; }
	.sub { display: block; color: #526070; font-size: .8rem; }
	.note { margin: 8px 0 0; color: #526070; font-size: .85rem; line-height: 1.5; }
	.digits, .money, .ticket { font-variant-numeric: tabular-nums; }
	.answer { margin: 0; font-weight: 700; } .answer.yes { color: #22543a; }
	ol { margin: 8px 0 0; padding: 0; list-style: none; }
	.history li { display: grid; gap: 2px; padding: 8px 0; border-top: 1px dashed #e9e1d2; font-size: .85rem; color: #526070; } .history strong { color: #182332; }
	.visits li { display: grid; gap: 4px; padding: 12px 0; border-top: 1px dashed #e9e1d2; font-size: .875rem; color: #526070; }
	.visits p { margin: 0; }
	.visit-head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; } .ticket { color: #182332; font-weight: 700; }
	.status { padding: 2px 9px; border-radius: 99px; font-size: .75rem; font-weight: 700; } .status-open { background: #f6e7b4; color: #5c4208; } .status-completed { background: #dcefe0; color: #22543a; } .status-cancelled { background: #f6dcdc; color: #8e1e1e; }
	.figures dd.none { color: #66707c; font-size: .95rem; font-weight: 600; }
	.visit-detail { display: grid; gap: 4px; margin: 2px 0 4px; padding: 10px 12px; border: 1px solid #ece2c9; background: #fbf6ea; border-radius: 8px; color: #3d4957; }
	.visit-detail .label { margin-top: 4px; color: #182332; font-weight: 700; } .visit-detail .label:first-child { margin-top: 0; }
	.visit-detail ul { margin: 0; padding-left: 18px; } .visit-detail li { display: list-item; padding: 0; border: 0; color: #3d4957; } .visit-detail .docs { padding: 0; list-style: none; display: grid; gap: 2px; }
	.visit-detail a { color: #71520b; font-weight: 700; text-underline-offset: 3px; }
	.amount .money { color: #182332; font-weight: 700; } .amount .paid { color: #22543a; font-weight: 600; }
	.amount.void .money { color: #7a8593; font-weight: 600; text-decoration: line-through; }
	.customer-sheet.customer-sheet button.secondary.more { margin-top: 10px; min-height: 40px; padding: 6px 14px; font-size: .875rem; }
	.customer-sheet.customer-sheet button.link { justify-self: start; min-height: 32px; padding: 2px 0; border: 0; background: none; color: #71520b; font-size: .875rem; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; }
	.visits a { justify-self: start; color: #71520b; font-weight: 700; text-underline-offset: 4px; }
	.customer-sheet button.link:focus-visible, .visits a:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.message { margin: 8px 0; color: #8e1e1e; }
	.customer-sheet.customer-sheet button.link.erase-start { color: #8e1e1e; }
	.erase { display: grid; gap: 10px; padding: 14px 16px; border: 1px solid #dca8a8; border-radius: 12px; background: #fff7f7; }
	.erase p { margin: 0; color: #5a1f1f; font-size: .875rem; line-height: 1.5; } .erase label { display: grid; gap: 6px; font-weight: 600; font-size: .875rem; }
	.erase input { min-height: 44px; padding: 8px 12px; font: inherit; }
	.erase-actions { display: flex; flex-wrap: wrap; gap: 10px; }
	.customer-sheet.customer-sheet button.danger { border: 1px solid #8e1e1e; background: #8e1e1e; color: #fff; } .customer-sheet.customer-sheet button.danger:hover:not(:disabled) { background: #a32626; }
	.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
	@media (max-width: 480px) { .customer-sheet { padding: 24px 16px 32px; } .rows div { grid-template-columns: minmax(0, 1fr); gap: 0; } }
</style>
