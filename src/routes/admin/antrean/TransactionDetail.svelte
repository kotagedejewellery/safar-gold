<script lang="ts">
	import { getContext, onMount } from 'svelte';
	import { sessionCompleted, sessionReadonly } from '../../../lib/session-readonly';
	import SignatureImage from '#lib/SignatureImage.svelte';
	import { paymentMethodText, paymentMethods, type PaymentMethod } from '../../../lib/payment-method';
	const readonly = sessionReadonly();
	const onCompleted = sessionCompleted();
	const confirmAction = getContext<((message: string) => Promise<boolean>) | undefined>('safar-admin-confirm') ?? (async (message: string) => confirm(message));
	type Inspection = { phase: 'initial' | 'validation'; kind: 'magnet' | 'weight' | 'water' | 'xrf'; status: 'pending' | 'recorded'; weight_grams: string | null; purity_percent: string | null };
	type Item = { id: string; description: string; inspections: Inspection[] };
	type Version = { id: string; version: number; intent: 'customer_buys' | 'customer_sells'; total_rupiah: string; created_at: string; author: string; status: 'current' | 'stale' | 'superseded';
		items: { item_id: string; description: string; amount_rupiah: string; inspections: Inspection[] }[] };
	type PaymentEvent = { action: 'confirmed' | 'cancelled'; method: 'cash' | 'transfer' | null; reference: string | null; note: string | null; reason: string | null; actor_name: string; created_at: string };
	type Payment = { id: string; invoice_number: string; version: number; status: 'pending' | 'paid' | 'outdated' | 'replaced'; submitted_at: string; completed_at: string | null; last_event: PaymentEvent | null };
	type AgreementRequest = { id: string; version_id: string; version: number; created_at: string; with_declaration: boolean; decision: 'agree' | 'decline' | null; declared: boolean | null; decided_at: string | null; signature: string | null; connected: boolean; payout_bank: string | null; payout_account_number: string | null; payout_account_name: string | null; payout_current: boolean; payment_method: 'cash' | 'transfer' | null };
	type Agreement = { akad: { id: string; body: string } | null; declaration: { id: string; body: string } | null; identity_confirmed: boolean; has_payout_account: boolean; request: AgreementRequest | null };
	type ShareLink = { id: string; kind: 'agreement' | 'invoice'; document_id: string; created_at: string; expires_at: string; expired: boolean; access_count: number; last_accessed_at: string | null; created_by_name: string };
	type Detail = { ready: boolean; latest_version: number; versions: Version[]; payment: Payment | null; agreement: Agreement | null; sharing: { whatsapp_ready: boolean; links: ShareLink[] } | null };
	type Pending = { id: string; expectedVersion: number; amounts: { itemId: string; amount: string }[] };
	let { ticketId, intent, items, revision, graphql }: { ticketId: string; intent: 'customer_buys' | 'customer_sells' | null; items: Item[]; revision: number; graphql: (query: string, variables?: Record<string, unknown>) => Promise<any> } = $props();

	const query = 'query($ticketId: ID!) { transactionDetail(ticketId: $ticketId) { ready latest_version versions { id version intent total_rupiah created_at author status items { item_id description amount_rupiah inspections { phase kind status weight_grams purity_percent } } } payment { id invoice_number version status submitted_at completed_at last_event { action method reference note reason actor_name created_at } } agreement { akad { id body } declaration { id body } identity_confirmed has_payout_account request { id version_id version created_at with_declaration decision declared decided_at signature connected payout_bank payout_account_number payout_account_name payout_current payment_method } } sharing { whatsapp_ready links { id kind document_id created_at expires_at expired access_count last_accessed_at created_by_name } } } }';
	const submitMutation = 'mutation($ticketId: ID!, $id: ID!, $versionId: ID!) { submitPayment(ticketId: $ticketId, id: $id, versionId: $versionId) { status invoice_number } }';
	const when = (value: string) => new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' }) + ' WIB';
	const method = (value: string | null) => value === 'transfer' ? 'transfer' : 'tunai';
	const mutation = 'mutation($ticketId: ID!, $id: ID!, $expectedVersion: Int!, $amounts: [TransactionAmountInput!]!) { saveTransactionVersion(ticketId: $ticketId, id: $id, expectedVersion: $expectedVersion, amounts: $amounts) { status version } }';
	const statusLabel = { current: 'Terbaru', stale: 'Tidak sesuai data barang terbaru', superseded: 'Digantikan' };
	const rupiah = (digits: string) => digits ? `Rp ${BigInt(digits).toLocaleString('id-ID')}` : '';
	const grouped = (digits: string) => digits ? BigInt(digits).toLocaleString('id-ID') : '';
	let key = $derived(`safar-transaction-version-${ticketId}`);
	let detail = $state<Detail | null>(null);
	let amounts = $state<Record<string, string>>({});
	let touched = new Set<string>();
	let loading = $state(true), busy = $state(false), error = $state(''), message = $state(''), storageError = $state(false);
	let pending = $state<Pending | null>(null);
	let total = $derived(items.reduce((sum, item) => sum + (amounts[item.id] ? BigInt(amounts[item.id]) : 0n), 0n));
	let complete = $derived(items.length > 0 && items.every((item) => /^[1-9]\d{0,11}$/.test(amounts[item.id] ?? '')));
	// Nothing to save when the newest version still matches the session and holds exactly these amounts.
	let unchanged = $derived(Boolean(detail?.versions[0]?.status === 'current' && detail.versions[0].items.length === items.length &&
		detail.versions[0].items.every((line) => amounts[line.item_id] === line.amount_rupiah)));
	let refreshVersion = 0;
	// Finance's confirmation locks the amounts; a current version not yet with Finance can be submitted.
	let paid = $derived(detail?.payment?.status === 'paid');
	let current = $derived(detail?.versions[0]?.status === 'current' ? detail.versions[0] : null);
	let submittedCurrent = $derived(Boolean(current && detail?.payment && detail.payment.version === current.version && detail.payment.status === 'pending'));
	let submitId: string | null = null, submitting = $state(false), paymentMessage = $state(''), paymentError = $state('');
	// The customer agrees to and signs the current version on the desk tablet before it goes to Finance.
	let agreement = $derived(detail?.agreement ?? null);
	// A request counts for the current version only while the payout account is still the one the customer saw.
	let agreementRequest = $derived(agreement?.request && current && agreement.request.version_id === current.id && agreement.request.payout_current ? agreement.request : null);
	let payoutChanged = $derived(Boolean(agreement?.request && current && agreement.request.version_id === current.id && !agreement.request.payout_current));
	let agreedCurrent = $derived(agreementRequest?.decision === 'agree');
	let needsDeclaration = $derived(current?.intent === 'customer_sells');
	let textsReady = $derived(Boolean(agreement?.akad && (!needsDeclaration || agreement.declaration)));
	// The agreement names how the money moves; the CS chooses it with the customer before sending, and Finance confirms
	// the same way. A payout by transfer needs the customer's account; the identity must be confirmed on the tablet first.
	let payMethod = $state<PaymentMethod | ''>('');
	let transferBlocked = $derived(needsDeclaration && !agreement?.has_payout_account);
	$effect(() => { if (payMethod === 'transfer' && transferBlocked) payMethod = ''; });
	let sendProblem = $derived(!agreement?.identity_confirmed ? 'Minta pelanggan mengonfirmasi datanya di tablet (tab Pelanggan) terlebih dahulu.' : !payMethod ? 'Pilih cara pembayaran terlebih dahulu.' : '');
	let sendId: string | null = null, sending = $state(false), agreementMessage = $state(''), agreementError = $state('');
	async function sendAgreement() {
		if (!current || !agreement?.akad || sending || readonly() || sendProblem || !payMethod) return;
		sending = true; agreementMessage = ''; agreementError = '';
		sendId ??= crypto.randomUUID();
		try {
			const result = (await graphql('mutation($id: ID!, $ticketId: ID!, $versionId: ID!, $akad: ID!, $declaration: ID, $method: String!) { createSaleAgreementRequest(id: $id, ticketId: $ticketId, versionId: $versionId, akadPublicationId: $akad, declarationPublicationId: $declaration, paymentMethod: $method) { status } }',
				{ id: sendId, ticketId, versionId: current.id, akad: agreement.akad.id, declaration: needsDeclaration ? agreement.declaration?.id ?? null : null, method: payMethod })).createSaleAgreementRequest as { status: string };
			sendId = null;
			await refresh();
			const messages: Record<string, string> = {
				sent: `Rincian versi ${current?.version ?? ''} tampil di tablet pelanggan. Bacakan akad, lalu tunggu pelanggan menandatangani.`,
				outdated: 'Rincian berubah sebelum dikirim. Simpan rincian terbaru, lalu kirim lagi.',
				text_changed: 'Admin baru saja menetapkan naskah baru. Baca naskah yang tampil sekarang, lalu kirim lagi.',
				no_text: 'Naskah belum ditetapkan admin, jadi persetujuan belum dapat diminta.',
				no_device: 'Tablet pelanggan belum terhubung ke meja ini. Tempatkan sesi di meja yang memiliki tablet, lalu kirim lagi.',
				paid: 'Pembayaran sudah dikonfirmasi Finance.',
				identity_unconfirmed: 'Pelanggan belum mengonfirmasi data yang tersimpan sekarang. Minta konfirmasi di tab Pelanggan, lalu kirim lagi.',
				account_missing: 'Rekening pelanggan belum dicatat. Isi rekening di tab Pelanggan atau pilih Tunai.'
			};
			if (result.status === 'sent') agreementMessage = messages.sent; else agreementError = messages[result.status] ?? 'Permintaan belum dapat dipastikan. Coba lagi.';
		} catch { agreementError = 'Permintaan belum dapat dipastikan. Coba lagi; sistem tidak akan membuat permintaan ganda.'; }
		finally { sending = false; }
	}
	// WhatsApp: the server makes a private 24-hour link and the wa.me address. The tab is opened on the click itself so
	// the browser does not block it; WhatsApp then sends nothing by itself, so the record only says the CS opened it.
	let sharing = $state(''), shareError = $state<{ kind: string; message: string } | null>(null), shareFallback = $state<{ kind: string; url: string } | null>(null);
	const lastLink = (kind: 'agreement' | 'invoice' | 'report', documentId: string) => detail?.sharing?.links.find((link) => link.kind === kind && link.document_id === documentId) ?? null;
	async function share(kind: 'agreement' | 'invoice' | 'report', documentId: string) {
		if (sharing) return;
		sharing = kind; shareError = null; shareFallback = null;
		const tab = window.open('', '_blank');
		try {
			const result = (await graphql('mutation($ticketId: ID!, $kind: String!, $documentId: ID!) { createDocumentLink(ticketId: $ticketId, kind: $kind, documentId: $documentId) { status whatsapp_url expires_at } }', { ticketId, kind, documentId })).createDocumentLink as { status: string; whatsapp_url: string | null };
			if (result.status === 'created' && result.whatsapp_url) {
				if (tab) { tab.opener = null; tab.location.href = result.whatsapp_url; } else shareFallback = { kind, url: result.whatsapp_url };
			} else {
				tab?.close();
				shareError = { kind, message: result.status === 'no_consent' ? 'Pelanggan belum mengizinkan dihubungi lewat WhatsApp atau nomor HP belum dicatat.' : 'Dokumen belum tersedia untuk dikirim.' };
			}
			await refresh();
		} catch { tab?.close(); shareError = { kind, message: 'Tautan belum dapat dibuat. Coba lagi.' }; }
		finally { sharing = ''; }
	}
	// While the customer still has to answer on the tablet, the status refreshes by itself.
	$effect(() => {
		if (!agreementRequest || agreementRequest.decision) return;
		const timer = setInterval(() => { void refresh(); }, 5000);
		return () => clearInterval(timer);
	});
	async function submit() {
		if (!current || submitting || readonly()) return;
		submitting = true; paymentMessage = ''; paymentError = '';
		// The same id is reused for a retry; the server also returns the existing request for an already submitted version.
		submitId ??= crypto.randomUUID();
		try {
			const result = (await graphql(submitMutation, { ticketId, id: submitId, versionId: current.id })).submitPayment as { status: string; invoice_number: string | null };
			submitId = null;
			await refresh();
			paymentMessage = result.status === 'submitted' ? `Diajukan ke Finance dengan invoice ${result.invoice_number}.` : result.status === 'paid' ? 'Pembayaran sudah dikonfirmasi Finance.'
				: result.status === 'agreement_required' ? 'Pelanggan belum menyetujui dan menandatangani rincian ini di tablet.' : 'Rincian berubah sebelum diajukan. Simpan rincian terbaru, lalu ajukan lagi.';
		} catch { paymentError = 'Pengajuan belum dapat dipastikan. Coba lagi; sistem tidak akan membuat pengajuan ganda.'; }
		finally { submitting = false; }
	}
	// Once paid, the CS completes the service: the session becomes read-only and the desk is released.
	let completing = $state(false);
	async function completeService() {
		if (!detail?.payment || completing || readonly()) return;
		if (!(await confirmAction(`Selesaikan pelayanan ${detail.payment.invoice_number}? Sesi menjadi hanya-baca, meja dan tablet pelanggan dilepas, dan konfirmasi Finance tidak dapat dibatalkan lagi.${intent === 'customer_buys' ? ' Stok barang yang dibeli berkurang sesuai jumlahnya.' : ''}`))) return;
		completing = true; paymentMessage = ''; paymentError = '';
		try {
			const result = (await graphql('mutation($ticketId: ID!) { completeServiceSession(ticketId: $ticketId) { status completed_at short_items } }', { ticketId })).completeServiceSession as { status: string; completed_at: string | null; short_items: string[] | null };
			if (result.status === 'completed' && result.completed_at) { onCompleted(result.completed_at); paymentMessage = 'Pelayanan selesai.'; }
			// The sold quantities leave the stock on completion; a balance that no longer covers them stops it.
			else if (result.status === 'stock_short') paymentError = `Stok tidak cukup untuk menyelesaikan pelayanan: ${(result.short_items ?? []).join(', ')}. Minta admin memeriksa Stok manual, lalu selesaikan lagi.`;
			else paymentError = 'Pembayaran belum berstatus dibayar. Muat ulang untuk melihat status terbaru.';
			await refresh();
		} catch { paymentError = 'Penyelesaian belum dapat dipastikan. Coba lagi; menekan tombol yang sama tidak mencatatnya dua kali.'; }
		finally { completing = false; }
	}
	// While Finance has the request, the status refreshes by itself.
	$effect(() => {
		if (detail?.payment?.status !== 'pending') return;
		const timer = setInterval(() => { void refresh(); }, 15000);
		return () => clearInterval(timer);
	});

	// Latest validation result first, otherwise the initial one: what the amount is based on.
	function basis(inspections: Inspection[]) {
		const pick = (kind: Inspection['kind'], field: 'weight_grams' | 'purity_percent') =>
			(['validation', 'initial'] as const).map((phase) => inspections.find((entry) => entry.phase === phase && entry.kind === kind && entry.status === 'recorded')?.[field]).find((value) => value != null);
		const parts = [pick('weight', 'weight_grams') && `${pick('weight', 'weight_grams')!.replace('.', ',')} gram`, pick('xrf', 'purity_percent') && `kadar ${pick('xrf', 'purity_percent')!.replace('.', ',')}%`].filter(Boolean);
		return parts.length ? parts.join(' · ') : inspections.some((entry) => entry.status === 'pending') ? 'Ada pemeriksaan tertunda' : 'Belum ada berat atau kadar';
	}
	async function refresh() {
		const version = ++refreshVersion;
		try {
			const result = (await graphql(query, { ticketId })).transactionDetail as Detail | null;
			if (version !== refreshVersion) return;
			detail = result;
			// Start from the newest version's amounts for items the CS has not typed in yet.
			const latest = result?.versions[0];
			if (latest) for (const line of latest.items) if (!touched.has(line.item_id) && !amounts[line.item_id]) amounts[line.item_id] = line.amount_rupiah;
			error = '';
		} catch { if (version === refreshVersion) error = 'Rincian transaksi tidak dapat dimuat. Periksa koneksi, lalu muat ulang draf.'; }
		finally { if (version === refreshVersion) loading = false; }
	}
	// Regrouping the digits rewrites the field, so the caret is put back after the same number of digits.
	function type(itemId: string, event: Event & { currentTarget: HTMLInputElement }) {
		const input = event.currentTarget;
		const all = input.value.replace(/\D/g, '');
		const leading = all.length - all.replace(/^0+/, '').length;
		const before = input.value.slice(0, input.selectionStart ?? input.value.length).replace(/\D/g, '').length;
		const digits = all.slice(leading, leading + 12);
		touched.add(itemId); amounts[itemId] = digits; message = '';
		const value = grouped(digits);
		input.value = value;
		let keep = Math.max(0, Math.min(digits.length, before - leading)), caret = 0;
		while (caret < value.length && keep > 0) { if (/\d/.test(value[caret])) keep--; caret++; }
		input.setSelectionRange(caret, caret);
	}
	async function save() {
		if (busy || storageError || (!pending && (!detail?.ready || !complete || unchanged || readonly()))) return;
		error = ''; message = '';
		try {
			if (!pending) {
				const next = { id: crypto.randomUUID(), expectedVersion: detail!.latest_version, amounts: items.map((item) => ({ itemId: item.id, amount: amounts[item.id] })) };
				sessionStorage.setItem(key, JSON.stringify(next)); pending = next;
			}
		} catch { error = 'Penyimpanan browser tidak tersedia. Rincian belum dikirim.'; return; }
		busy = true;
		try {
			const result = (await graphql(mutation, { ticketId, ...pending })).saveTransactionVersion as { status: string; version: number };
			if (!['saved', 'conflict', 'items_changed', 'not_ready', 'paid'].includes(result.status)) throw new Error('Invalid result');
			sessionStorage.removeItem(key); pending = null;
			await refresh();
			message = {
				saved: `Rincian versi ${result.version} tersimpan.`,
				conflict: `Rincian sudah disimpan lebih dulu dari tab lain (versi ${result.version}). Periksa versi terbaru, lalu simpan lagi bila perlu.`,
				items_changed: 'Daftar barang berubah. Periksa nominal setiap barang, lalu simpan lagi.',
				not_ready: 'Rincian belum dapat disimpan: data barang atau pemeriksaan belum lengkap.',
				paid: 'Pembayaran sudah dikonfirmasi Finance, jadi nominal tidak dapat diubah.'
			}[result.status as 'saved'];
		} catch { error = 'Hasil penyimpanan belum dapat dipastikan. Gunakan Coba lagi; sistem tidak akan membuat versi ganda.'; }
		finally { busy = false; }
	}
	$effect(() => { revision; void refresh(); });
	onMount(() => {
		try {
			const saved = sessionStorage.getItem(key);
			if (saved) {
				const value = JSON.parse(saved);
				if (typeof value.id !== 'string' || !Number.isInteger(value.expectedVersion) || !Array.isArray(value.amounts)) throw new Error('Invalid pending detail');
				pending = value;
				error = 'Hasil penyimpanan rincian sebelumnya belum dapat dipastikan. Gunakan Coba lagi; sistem tidak akan membuat versi ganda.';
			}
		} catch { storageError = true; error = 'Permintaan rincian sebelumnya tidak dapat dibaca. Hubungi administrator.'; }
	});
</script>

{#snippet whatsapp(kind: 'agreement' | 'invoice' | 'report', documentId: string)}
	{@const link = lastLink(kind, documentId)}
	<div class="share">
		{#if detail?.sharing?.whatsapp_ready}
			<button type="button" class="secondary secondary-action" disabled={!!sharing} onclick={() => share(kind, documentId)}>{sharing === kind ? 'Menyiapkan…' : link ? 'Kirim ulang lewat WhatsApp' : 'Kirim lewat WhatsApp'}</button>
		{:else}<p class="hint">Pelanggan belum mengizinkan dihubungi lewat WhatsApp atau nomor HP belum dicatat; serahkan PDF dengan cara lain.</p>{/if}
		{#if shareFallback?.kind === kind}<a class="doc" href={shareFallback.url} target="_blank" rel="noopener noreferrer">Browser menahan jendela baru. Buka WhatsApp di sini</a>{/if}
		{#if link}<p class="share-status">WhatsApp dibuka oleh {link.created_by_name}, {when(link.created_at)}. Pastikan pesan terkirim di WhatsApp. {link.expired ? 'Tautan sudah tidak berlaku.' : `Tautan berlaku sampai ${when(link.expires_at)}.`} {link.access_count ? `Tautan diakses ${link.access_count} kali, terakhir ${when(link.last_accessed_at!)}.` : 'Tautan belum diakses.'}</p>{/if}
		{#if shareError?.kind === kind}<p class="error" role="alert">{shareError.message}</p>{/if}
	</div>
{/snippet}

<section class="detail" aria-labelledby="detail-title-{ticketId}">
	<div class="head">
		<h3 id="detail-title-{ticketId}">Rincian transaksi</h3>
		<span class="manual">Nominal manual</span>
	</div>
	<p>Nominal diisi CS per barang karena rumus resmi belum ditetapkan. Setiap simpan menjadi versi baru yang tidak dapat diubah; versi ini belum berarti persetujuan pelanggan atau pembayaran.</p>
	{#if intent}<p class="direction">{intent === 'customer_sells' ? 'Pelanggan menjual: Safar membayar pelanggan.' : 'Pelanggan membeli: pelanggan membayar Safar.'}</p>{/if}
	{#if loading}<p>Memuat rincian…</p>
	{:else if detail}
		{#if items.length === 0}<p>Catat barang terlebih dahulu untuk mengisi nominal.</p>
		{:else}
			<ul class="lines">
				{#each items as item (item.id)}
					<li>
						<div><strong>{item.description}</strong>{#if intent !== 'customer_buys'}<span>{basis(item.inspections)}</span>{/if}</div>
						<label><span class="visually-hidden">Nominal {item.description}</span><span class="currency" aria-hidden="true">Rp</span><input inputmode="numeric" autocomplete="off" placeholder="0" value={grouped(amounts[item.id] ?? '')} oninput={(event) => type(item.id, event)} disabled={busy || !!pending || paid || readonly()} /></label>
					</li>
				{/each}
			</ul>
			<p class="total"><span>Total</span><strong>{rupiah(total.toString()) || 'Rp 0'}</strong></p>
		{/if}
		{#if !detail.ready && !readonly()}<p class="hint" role="status">{intent === 'customer_sells' ? 'Rincian dapat disimpan setelah jumlah barang mencapai "Barang dibawa", setiap barang memiliki hasil validasi ulang, dan tidak ada pemeriksaan tertunda.' : intent === 'customer_buys' ? 'Catat minimal satu barang untuk menyimpan rincian.' : 'Simpan keperluan pelanggan terlebih dahulu.'}</p>{/if}
		{#if message}<p class="message" role="status">{message}</p>{/if}
		{#if error}<p class="error" role="alert">{error}{#if pending && !busy} <button type="button" class="secondary" disabled={storageError || readonly()} onclick={save}>Coba lagi</button>{/if}</p>{/if}
		{#if !readonly() && !paid}<button type="button" disabled={busy || !!pending || !detail.ready || !complete || unchanged} onclick={save}>{busy ? 'Menyimpan…' : `Simpan rincian (versi ${detail.latest_version + 1})`}</button>{#if unchanged && !busy}<span class="saved">Nominal sama dengan versi {detail.latest_version}.</span>{/if}{/if}

		{#if current && !paid}
			<div class="agreement" aria-live="polite">
				<h4>Persetujuan pelanggan</h4>
				{#if !agreement?.akad}<p class="hint">Naskah akad jual beli belum ditetapkan admin, jadi persetujuan pelanggan belum dapat diminta.</p>
				{:else}
					<details open={!agreementRequest}>
						<summary>Naskah akad untuk dibacakan</summary>
						<p class="text">{agreement.akad.body}</p>
						{#if needsDeclaration && agreement.declaration}<p class="label">Pernyataan asal barang yang dicentang pelanggan</p><p class="text">{agreement.declaration.body}</p>{/if}
					</details>
					{#if needsDeclaration && !agreement.declaration}<p class="hint">Pernyataan asal barang belum ditetapkan admin. Penjualan barang pelanggan kepada Safar belum dapat ditandatangani.</p>{/if}
				{/if}
				{#if agreementRequest?.decision === 'agree'}
					{#if agreementRequest.payment_method}<p>Cara pembayaran yang disetujui: {paymentMethodText(agreementRequest.payment_method, needsDeclaration)}</p>{/if}
					{#if agreementRequest.payout_account_number}<p>Rekening yang disetujui: {agreementRequest.payout_bank} {agreementRequest.payout_account_number} a.n. {agreementRequest.payout_account_name}</p>{/if}
					<p class="pay-status paid"><strong>Disetujui dan ditandatangani</strong> · versi {agreementRequest.version}{agreementRequest.decided_at ? ` · ${when(agreementRequest.decided_at)}` : ''}{agreementRequest.declared ? ' · pernyataan asal barang dicentang' : ''}</p>
					<SignatureImage value={agreementRequest.signature} label="Tanda tangan pelanggan untuk versi {agreementRequest.version}" />
					<a class="doc" href="/api/documents/agreement/{agreementRequest.id}" target="_blank" rel="noopener">Buka PDF persetujuan versi {agreementRequest.version}</a>
					{@render whatsapp('agreement', agreementRequest.id)}
				{:else if agreementRequest?.decision === 'decline'}
					<p class="pay-status declined"><strong>Pelanggan tidak setuju</strong> · versi {agreementRequest.version}. Bahas kembali bersama pelanggan; bila rincian diubah, simpan versi baru lalu kirim lagi.</p>
				{:else if agreementRequest}
					<p class="pay-status waiting"><strong>Menunggu jawaban pelanggan di tablet</strong> · versi {agreementRequest.version} · dikirim {when(agreementRequest.created_at)}</p>
					{#if !agreementRequest.connected}<p class="hint">Tablet yang menerima permintaan ini tidak lagi terhubung ke sesi. Kirim ulang setelah tablet terhubung.</p>{/if}
				{:else if payoutChanged}<p>Rekening pelanggan berubah setelah persetujuan versi {agreement?.request?.version} dikirim, jadi persetujuan itu tidak berlaku. Kirim ulang agar pelanggan melihat dan menandatangani rekening terbaru.</p>
				{:else if agreement?.request}<p>Persetujuan sebelumnya untuk versi {agreement.request.version} tidak berlaku untuk rincian terbaru.</p>{/if}
				{#if !readonly() && !agreedCurrent && textsReady}
					<fieldset class="method">
						<legend>Cara pembayaran</legend>
						{#each paymentMethods as value (value)}
							<label><input type="radio" name="method-{ticketId}" {value} bind:group={payMethod} disabled={sending || (value === 'transfer' && transferBlocked)} />{paymentMethodText(value, needsDeclaration)}</label>
						{/each}
						{#if transferBlocked}<p class="hint">Transfer memerlukan rekening pelanggan. Isi rekening di tab Pelanggan untuk memilih transfer.</p>{/if}
					</fieldset>
					{#if sendProblem}<p class="hint">{sendProblem}</p>{/if}
					<button type="button" class="submit" disabled={sending || busy || !!pending || Boolean(sendProblem)} onclick={sendAgreement}>{sending ? 'Mengirim…' : agreementRequest ? `Kirim ulang ke tablet (versi ${current.version})` : `Kirim ke tablet untuk ditandatangani (versi ${current.version})`}</button>
				{/if}
				{#if agreementMessage && agreementRequest && !agreementRequest.decision}<p class="message" role="status">{agreementMessage}</p>{/if}
				{#if agreementError}<p class="error" role="alert">{agreementError}</p>{/if}
			</div>
		{/if}

		{@const payment = detail.payment}
		<div class="payment" aria-live="polite">
			<h4>Pembayaran</h4>
			{#if payment?.status === 'paid' && payment.last_event}
				<p class="pay-status paid"><strong>Dibayar {method(payment.last_event.method)}</strong> · {payment.invoice_number} · dikonfirmasi {payment.last_event.actor_name}, {when(payment.last_event.created_at)}{#if payment.last_event.reference}{' · '}Ref. {payment.last_event.reference}{/if}</p>
				<a class="doc" href="/api/documents/invoice/{payment.id}" target="_blank" rel="noopener">Buka invoice pelanggan (PDF)</a>
				{@render whatsapp('invoice', payment.id)}
				<a class="doc" href="/api/documents/bast/{payment.id}" target="_blank" rel="noopener">Buka berita acara serah terima (PDF)</a>
				<p>Cetak untuk ditandatangani basah oleh pihak yang menyerahkan dan yang menerima. Tata letak belum memakai templat resmi Safar.</p>
				{#if payment.completed_at}<p class="pay-status done"><strong>Pelayanan selesai</strong> · {when(payment.completed_at)}</p>
				{:else}
					<p>Nominal, barang, keperluan dan rekening terkunci. Bila perlu diubah, minta Finance membatalkan konfirmasinya terlebih dahulu.</p>
					{#if !readonly()}<button type="button" class="submit" disabled={completing} onclick={completeService}>{completing ? 'Menyimpan…' : 'Selesaikan pelayanan'}</button>{/if}
				{/if}
			{:else if submittedCurrent && payment}
				<p class="pay-status waiting"><strong>Menunggu Finance</strong> · {payment.invoice_number} · diajukan {when(payment.submitted_at)}</p>
				{#if payment.last_event?.action === 'cancelled'}<p>Konfirmasi sebelumnya dibatalkan {payment.last_event.actor_name}: {payment.last_event.reason}</p>{/if}
			{:else}
				{#if payment && (payment.status === 'outdated' || payment.status === 'replaced')}<p>Pengajuan {payment.invoice_number} (versi {payment.version}) tidak berlaku lagi karena rincian berubah.</p>{/if}
				{#if current}
					{#if !readonly()}<button type="button" class="submit" disabled={submitting || busy || !!pending || !agreedCurrent} onclick={submit}>{submitting ? 'Mengajukan…' : `Ajukan ke Finance (versi ${current.version})`}</button>{/if}
					<p>{agreedCurrent ? 'Pelanggan sudah menandatangani versi ini.' : `Dapat diajukan setelah pelanggan menyetujui dan menandatangani versi ${current.version} di tablet.`} Finance mencatat pembayaran {intent === 'customer_sells' ? 'kepada pelanggan' : 'dari pelanggan'} sebesar {rupiah(current.total_rupiah)}.</p>
				{:else}<p>Simpan rincian terbaru untuk mengajukannya ke Finance.</p>{/if}
			{/if}
			{#if paymentMessage}<p class="message" role="status">{paymentMessage}</p>{/if}
			{#if paymentError}<p class="error" role="alert">{paymentError}</p>{/if}
		</div>

		{#if items.length}
			<div class="report">
				<h4>Laporan hasil uji</h4>
				<p>Barang, foto, dan hasil pemeriksaan yang dicatat untuk pelanggan, beserta foto saat ditetapkan. Catatan internal CS tidak ikut.</p>
				{#if items.some((item) => item.inspections.some((check) => check.status === 'recorded'))}
					<a class="doc" href="/api/documents/report/{ticketId}" target="_blank" rel="noopener">Buka laporan hasil uji (PDF)</a>
					{@render whatsapp('report', ticketId)}
				{:else}<p>Laporan tersedia setelah ada hasil pemeriksaan yang dicatat.</p>{/if}
			</div>
		{/if}

		{#if detail.versions.length}
			<h4>Riwayat versi</h4>
			<ol class="versions">
				{#each detail.versions as version (version.id)}
					<li>
						<details>
							<summary><span class="number">Versi {version.version}</span><strong>{rupiah(version.total_rupiah)}</strong><span class="status {version.status}">{statusLabel[version.status]}</span><span class="meta">{new Date(version.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' })} WIB · {version.author}</span></summary>
							<ul>{#each version.items as line (line.item_id)}<li><span>{line.description}{#if version.intent !== 'customer_buys'} <small>{basis(line.inspections)}</small>{/if}</span><span>{rupiah(line.amount_rupiah)}</span></li>{/each}</ul>
						</details>
					</li>
				{/each}
			</ol>
		{/if}
	{/if}
</section>

<style>
	/* A section of the draft, separated by a rule rather than a nested card. */
	.detail { margin-top: 24px; padding-top: 20px; border-top: 1px solid #e9e1d2; }
	.head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
	h3 { margin: 0; font-size: 1.1rem; color: #182332; }
	h4 { margin: 24px 0 8px; font-size: .95rem; color: #182332; }
	p { margin: 8px 0 0; color: #5d6470; line-height: 1.5; max-width: 72ch; }
	.manual { padding: 2px 10px; border-radius: 999px; background: #f8e2c2; color: #5c3a04; font-size: .78rem; font-weight: 700; }
	.direction { color: #182332; font-weight: 650; }
	.lines { display: grid; gap: 0; margin: 14px 0 0; padding: 0; list-style: none; border-top: 1px solid #ece4d3; }
	.lines > li { display: grid; grid-template-columns: minmax(0, 1fr) 220px; align-items: center; gap: 8px 16px; padding: 12px 0; border-bottom: 1px solid #ece4d3; }
	.lines > li > div { display: grid; gap: 2px; overflow-wrap: anywhere; }
	.lines > li > div span { color: #5d6470; font-size: .85rem; }
	label { position: relative; display: block; }
	.currency { position: absolute; top: 50%; left: 12px; transform: translateY(-50%); color: #5d6470; font-weight: 650; pointer-events: none; }
	input { width: 100%; min-height: 48px; padding: 10px 12px 10px 42px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fff; font: inherit; font-variant-numeric: tabular-nums; text-align: right; }
	input:disabled { background: #f4f1ea; }
	.total { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; max-width: none; padding: 12px 0; color: #182332; }
	.total strong { font-size: 1.25rem; font-variant-numeric: tabular-nums; }
	.hint { padding: 10px 14px; border-radius: 8px; background: #f6f1e6; color: #4a4f57; }
	.message { color: #1f5f3a; font-weight: 600; }
	.error { padding: 10px 12px; border: 1px solid #dca8a8; border-radius: 8px; color: #8e1e1e; background: #fff7f7; }
	button { min-height: 48px; margin-top: 12px; padding: 10px 18px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-weight: 650; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	.secondary { margin: 0 0 0 6px; min-height: 36px; padding: 4px 12px; background: #fff; border: 1px solid #c9c5bb; }
	button:focus-visible, input:focus-visible, summary:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.versions { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
	details { border: 1px solid #e9e1d2; border-radius: 10px; background: #fff; }
	summary { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; min-height: 48px; padding: 10px 14px; cursor: pointer; }
	summary strong { font-variant-numeric: tabular-nums; }
	.number { font-weight: 700; color: #182332; }
	.status { padding: 2px 8px; border-radius: 999px; font-size: .75rem; font-weight: 700; background: #e6e9ee; color: #3f4b5a; }
	.status.current { background: #dcefe2; color: #1f5f3a; }
	.status.stale { background: #f8e2c2; color: #5c3a04; }
	.meta { flex-basis: 100%; color: #5d6470; font-size: .82rem; }
	details ul { margin: 0; padding: 0 14px 12px; list-style: none; }
	details li { display: flex; justify-content: space-between; gap: 12px; padding: 6px 0; border-top: 1px solid #f0ebe0; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
	details small { margin-left: 6px; color: #5d6470; }
	details li > span:last-child { flex: none; white-space: nowrap; }
	.payment { margin-top: 20px; }
	.pay-status { padding: 10px 14px; border-radius: 8px; color: #182332; max-width: none; }
	.pay-status.paid { background: #dcefe2; }
	.pay-status.waiting { background: #f6ecd0; }
	.pay-status.done { background: #e7ecf3; }
	.pay-status.declined { background: #fbe9e7; }
	.doc { display: inline-flex; align-items: center; min-height: 44px; color: #6b4e0b; font-weight: 650; text-decoration: underline; text-underline-offset: 3px; }
	.doc:hover { color: #182332; }
	.share { display: grid; gap: 6px; justify-items: start; }
	.share > * { margin: 0; }
	.secondary-action { margin: 0; min-height: 48px; padding: 10px 18px; background: #fff; border: 1px solid #c9c5bb; }
	.share-status { color: #4a4f57; font-size: .9rem; }
	.doc:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; border-radius: 4px; }
	.method { display: grid; gap: 8px; margin: 0; padding: 12px 14px; border: 1px solid #e3d9c3; border-radius: 10px; justify-self: stretch; }
	.method legend { padding: 0 4px; font-weight: 650; }
	.method label { display: flex; align-items: center; gap: 10px; min-height: 40px; font-weight: 600; } .method input { width: 18px; height: 18px; margin: 0; accent-color: #182332; }
	.method .hint { margin: 0; }
	.agreement, .report { margin-top: 20px; display: grid; gap: 10px; justify-items: start; }
	.report > * { margin-top: 0; }
	.agreement > * { margin-top: 0; }
	.agreement details { justify-self: stretch; }
	.agreement details .text, .agreement details .label { margin: 0; padding: 0 14px 12px; }
	.agreement .label { color: #182332; font-weight: 650; }
	.text { white-space: pre-wrap; overflow-wrap: anywhere; color: #1a1a1a; }
	.saved { display: block; margin-top: 6px; color: #5d6470; font-size: .9rem; }
	.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
	@media (max-width: 600px) {
		.lines > li { grid-template-columns: minmax(0, 1fr); }
	}
</style>
