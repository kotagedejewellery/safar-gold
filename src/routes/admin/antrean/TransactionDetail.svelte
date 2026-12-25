<script lang="ts" module>
	/** Where the transaction stands, for the hint at the bottom of the tab (UAT 2026-12-25, T8). */
	export type TransactionState = 'not_ready' | 'unsaved' | 'ask_customer' | 'waiting_customer' | 'declined' | 'submit' | 'waiting_finance' | 'account_changed' | 'paid' | 'done';
</script>

<script lang="ts">
	import { getContext, onMount } from 'svelte';
	import SectionCard from './SectionCard.svelte';
	import type { StepStatus } from './StepHeading.svelte';
	import { sessionCompleted, sessionReadonly } from '../../../lib/session-readonly';
	import SignatureImage from '#lib/SignatureImage.svelte';
	import LmTray from '#lib/tablet/LmTray.svelte';
	import { paymentMethodText, paymentMethods, type PaymentMethod } from '../../../lib/payment-method';
	import { akadValues, fillAkad, hasAkadPlaceholder, salutations, type AkadPart } from '../../../lib/akad';
	import AkadView from '#lib/tablet/AkadView.svelte';
	import { karatChoiceText } from '../../../lib/karat';
	import { belowK6 } from '../../../lib/item-price';
	const readonly = sessionReadonly();
	const onCompleted = sessionCompleted();
	const confirmAction = getContext<((message: string) => Promise<boolean>) | undefined>('safar-admin-confirm') ?? (async (message: string) => confirm(message));
	type Inspection = { phase: 'initial' | 'validation'; kind: 'magnet' | 'weight' | 'water' | 'xrf' | 'pmv'; status: 'pending' | 'recorded'; weight_grams: string | null; purity_percent: string | null };
	type Item = { id: string; description: string; inspections: Inspection[] };
	type Version = { id: string; version: number; intent: 'customer_buys' | 'customer_sells'; total_rupiah: string; discount_rupiah: string; discount_reason: string | null; created_at: string; author: string; status: 'current' | 'stale' | 'superseded';
		items: { item_id: string; description: string; amount_rupiah: string; inspections: Inspection[]; weight_grams: string | null; purity_percent: string | null; formula_rupiah: string | null; price_note: string | null }[] };
	type PaymentEvent = { action: 'confirmed' | 'cancelled'; method: 'cash' | 'transfer' | null; reference: string | null; note: string | null; reason: string | null; actor_name: string; created_at: string };
	type Payment = { id: string; invoice_number: string; version: number; status: 'pending' | 'paid' | 'outdated' | 'replaced' | 'service_cancelled' | 'payout_changed'; submitted_at: string; completed_at: string | null; last_event: PaymentEvent | null };
	type AgreementRequest = { id: string; version_id: string; version: number; created_at: string; with_declaration: boolean; decision: 'agree' | 'decline' | null; declared: boolean | null; decided_at: string | null; signature: string | null; connected: boolean; payout_bank: string | null; payout_account_number: string | null; payout_account_name: string | null; payout_current: boolean; payment_method: 'cash' | 'transfer' | null; akad_text: string | null; akad_parts: AkadPart[][] | null };
	type Agreement = { akad: { id: string; body: string } | null; declaration: { id: string; body: string } | null; identity_confirmed: boolean; has_payout_account: boolean; payout_bank: string | null; payout_account_name: string | null; customer_name: string | null; request: AgreementRequest | null };
	type ShareLink = { id: string; kind: 'agreement' | 'invoice'; document_id: string; created_at: string; expires_at: string; expired: boolean; access_count: number; last_accessed_at: string | null; created_by_name: string };
	type Detail = { ready: boolean; latest_version: number; versions: Version[]; payment: Payment | null; agreement: Agreement | null; sharing: { whatsapp_ready: boolean; links: ShareLink[] } | null };
	type Pending = { id: string; expectedVersion: number; amounts: { itemId: string; amount: string; note?: string | null }[]; discount?: { amount: string; reason: string } | null };
	// What Harga acuan gives each item (final weight and purity, otherwise the first check's), from sessionPricing.
	type Formula = { weight: string | null; purity: string | null; karat?: string | null; price: { ok: boolean; key?: string | null; label: string | null; karat: number | null; per_gram: string | null; amount: string | null; problem: string | null } };
	// When the customer buys, logam mulia from stock is locked to Harga acuan: price per keping × keping (purchasePricing).
	type BuyLine = { item_id: string; locked: boolean; quantity: string | null; price: { label: string; per_unit: string } | null; amount: string | null; lm_weight?: string | null };
	let { ticketId, lane = null, intent, items, revision, graphql, onState }: { onState?: (state: TransactionState | null) => void; ticketId: string; lane?: string | null; intent: 'customer_buys' | 'customer_sells' | null; items: Item[]; revision: number; graphql: (query: string, variables?: Record<string, unknown>) => Promise<any> } = $props();

	const query = 'query($ticketId: ID!) { transactionDetail(ticketId: $ticketId) { ready latest_version versions { id version intent total_rupiah discount_rupiah discount_reason created_at author status items { item_id description amount_rupiah weight_grams purity_percent formula_rupiah price_note inspections { phase kind status weight_grams purity_percent } } } payment { id invoice_number version status submitted_at completed_at last_event { action method reference note reason actor_name created_at } } agreement { akad { id body } declaration { id body } identity_confirmed has_payout_account payout_bank payout_account_name customer_name request { salutation akad_text akad_parts { text value } id version_id version created_at with_declaration decision declared decided_at signature connected payout_bank payout_account_number payout_account_name payout_current payment_method } } sharing { whatsapp_ready links { id kind document_id created_at expires_at expired access_count last_accessed_at created_by_name } } } }';
	const submitMutation = 'mutation($ticketId: ID!, $id: ID!, $versionId: ID!) { submitPayment(ticketId: $ticketId, id: $id, versionId: $versionId) { status invoice_number } }';
	const when = (value: string) => new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' }) + ' WIB';
	const method = (value: string | null) => value === 'transfer' ? 'transfer' : 'tunai';
	const mutation = 'mutation($ticketId: ID!, $id: ID!, $expectedVersion: Int!, $amounts: [TransactionAmountInput!]!, $discount: TransactionDiscountInput) { saveTransactionVersion(ticketId: $ticketId, id: $id, expectedVersion: $expectedVersion, amounts: $amounts, discount: $discount) { status version } }';
	const statusLabel = { current: 'Terbaru', stale: 'Tidak sesuai data barang terbaru', superseded: 'Digantikan' };
	const rupiah = (digits: string) => digits ? `Rp ${BigInt(digits).toLocaleString('id-ID')}` : '';
	const grouped = (digits: string) => digits ? BigInt(digits).toLocaleString('id-ID') : '';
	let key = $derived(`safar-transaction-version-${ticketId}`);
	let detail = $state<Detail | null>(null);
	let amounts = $state<Record<string, string>>({});
	let notes = $state<Record<string, string>>({});
	let formulas = $state<Record<string, Formula>>({}), pmvRejected = $state<string[]>([]);
	let pricedAt = $state<string | null>(null);
	let bought = $state<Record<string, BuyLine>>({});
	const locked = (itemId: string) => Boolean(bought[itemId]?.locked);
	const lmSale = $derived(items.length > 0 && items.every((item) => formulas[item.id]?.price.key?.startsWith('buyback:')));
	// An item below K6, or logam mulia PMV finds not matching, is not bought: Rp 0, no amount can be typed, and it must leave the transaction.
	const refusedByPmv = (itemId: string) => pmvRejected.includes(itemId);
	const rejected = (itemId: string) => refusedByPmv(itemId) || Boolean(formulas[itemId] && belowK6(formulas[itemId].price));
	const anyRejected = $derived(items.some((item) => rejected(item.id)));
	const formulaAmount = (itemId: string) => formulas[itemId]?.price.ok ? formulas[itemId].price.amount : null;
	// An amount other than the Harga acuan price needs the CS's reason (P3).
	const needsReason = (itemId: string) => Boolean(formulaAmount(itemId) && amounts[itemId] && amounts[itemId] !== formulaAmount(itemId));
	let touched = new Set<string>();
	let loading = $state(true), busy = $state(false), error = $state(''), message = $state(''), storageError = $state(false);
	let pending = $state<Pending | null>(null);
	let subtotal = $derived(items.reduce((sum, item) => sum + (amounts[item.id] ? BigInt(amounts[item.id]) : 0n), 0n));
	// Customer buying (owner, 2026-12-24): one discount on the whole transaction, typed by the CS in whole thousands with a
	// reason; the prices per keping stay those of Harga acuan. The total is what the customer pays.
	let discount = $state(''), discountReason = $state(''), discountTouched = false;
	const discountValue = $derived(intent === 'customer_buys' && discount ? BigInt(discount) : 0n);
	const discountProblem = $derived(discountValue === 0n ? '' : discountValue % 1000n !== 0n ? 'Diskon harus kelipatan Rp 1.000.'
		: discountValue >= subtotal ? 'Diskon harus lebih kecil dari subtotal.' : !discountReason.trim() ? 'Isi alasan diskon.' : '');
	let total = $derived(subtotal - discountValue);
	let complete = $derived(items.length > 0 && items.every((item) => /^[1-9]\d{0,11}$/.test(amounts[item.id] ?? '') && (!needsReason(item.id) || (notes[item.id] ?? '').trim().length > 0)
		&& (!locked(item.id) || amounts[item.id] === bought[item.id].amount)) && !discountProblem);
	// Nothing to save when the newest version still matches the session and holds exactly these amounts.
	let unchanged = $derived(Boolean(detail?.versions[0]?.status === 'current' && detail.versions[0].items.length === items.length &&
		detail.versions[0].items.every((line) => amounts[line.item_id] === line.amount_rupiah && ((notes[line.item_id] ?? '').trim() || null) === (line.price_note ?? null)) &&
		discountValue.toString() === detail.versions[0].discount_rupiah && (discountValue === 0n || discountReason.trim() === (detail.versions[0].discount_reason ?? ''))));
	let refreshVersion = 0;
	// Finance's confirmation locks the amounts; a current version not yet with Finance can be submitted.
	let paid = $derived(detail?.payment?.status === 'paid');
	let current = $derived(detail?.versions[0]?.status === 'current' ? detail.versions[0] : null);
	let submittedCurrent = $derived(Boolean(current && detail?.payment && detail.payment.version === current.version && detail.payment.status === 'pending'));
	let submitId: string | null = null, submitting = $state(false), paymentMessage = $state(''), paymentError = $state('');
	// The payment status a message was written for: once Finance moves it on, the message no longer applies.
	let messageFor: string | null = null;
	// The customer agrees to and signs the current version on the desk tablet before it goes to Finance.
	let agreement = $derived(detail?.agreement ?? null);
	// A request counts for the current version only while the payout account is still the one the customer saw.
	let agreementRequest = $derived(agreement?.request && current && agreement.request.version_id === current.id && agreement.request.payout_current ? agreement.request : null);
	let payoutChanged = $derived(Boolean(agreement?.request && current && agreement.request.version_id === current.id && !agreement.request.payout_current));
	let agreedCurrent = $derived(agreementRequest?.decision === 'agree');
	// The steps' states: each card's chip and the hint at the bottom of the tab read the same one.
	const progress = $derived.by<TransactionState | null>(() => {
		if (!detail) return null;
		if (detail.payment?.completed_at) return 'done';
		if (paid) return 'paid';
		if (!current) return detail.ready ? 'unsaved' : 'not_ready';
		if (detail.payment?.status === 'payout_changed') return 'account_changed';
		if (submittedCurrent) return 'waiting_finance';
		if (agreementRequest?.decision === 'agree') return 'submit';
		if (agreementRequest?.decision === 'decline') return 'declined';
		return agreementRequest ? 'waiting_customer' : 'ask_customer';
	});
	$effect(() => { onState?.(progress); });
	const detailStatus = $derived<StepStatus>(!detail ? { label: 'Memuat', tone: 'muted' } : current || paid ? { label: `Versi ${detail.latest_version} tersimpan`, tone: 'ok' } : progress === 'not_ready' ? { label: 'Belum siap', tone: 'warn' } : { label: 'Belum disimpan', tone: 'warn' });
	const agreementStatus = $derived<StepStatus>(agreedCurrent ? { label: 'Ditandatangani', tone: 'ok' } : progress === 'waiting_customer' ? { label: 'Menunggu pelanggan', tone: 'warn' } : progress === 'declined' ? { label: 'Tidak setuju', tone: 'warn' } : current ? { label: 'Belum diminta', tone: 'warn' } : { label: 'Menunggu rincian', tone: 'muted' });
	const paymentStatus = $derived<StepStatus>(progress === 'done' ? { label: 'Pelayanan selesai', tone: 'ok' } : paid ? { label: 'Dibayar', tone: 'ok' } : progress === 'waiting_finance' ? { label: 'Menunggu Finance', tone: 'warn' } : progress === 'account_changed' ? { label: 'Ditahan', tone: 'warn' } : agreedCurrent ? { label: 'Siap diajukan', tone: 'warn' } : { label: 'Menunggu persetujuan', tone: 'muted' });
	let needsDeclaration = $derived(current?.intent === 'customer_sells');
	let textsReady = $derived(Boolean(agreement?.akad && (!needsDeclaration || agreement.declaration)));
	// The agreement names how the money moves; the CS chooses it with the customer before sending, and Finance confirms
	// the same way. A payout by transfer needs the customer's account; the identity must be confirmed on the tablet first.
	let payMethod = $state<PaymentMethod | ''>('');
	// The salutation in the akad ({sapaan}); the akad below is filled from the current version as it will be sent.
	let salutation = $state<string>('Bapak/Ibu');
	let akadFilled = $derived(agreement?.akad && current && hasAkadPlaceholder(agreement.akad.body) ? fillAkad(agreement.akad.body, akadValues({
		salutation, name: agreement.customer_name, total: current.total_rupiah, method: payMethod || null,
		payout: { bank: agreement.payout_bank, name: agreement.payout_account_name }, buys: intent === 'customer_buys',
		items: current.items.map((line) => ({ description: line.description, weight: line.weight_grams ?? pickBasis(line.inspections, 'weight', 'weight_grams'), purity: line.purity_percent ?? pickBasis(line.inspections, 'xrf', 'purity_percent') }))
	})) : null);
	// "Bacakan akad" (owner, 2026-12-24): the CS reads from the same view the tablet shows. Once sent for the current
	// version, the akad of that request as the server filled it for the tablet; before, the preview of what will be sent.
	let readDialog = $state<HTMLDialogElement>();
	let reading = $derived(agreementRequest ? { parts: agreementRequest.akad_parts, text: agreementRequest.akad_text, sent: true } : { parts: akadFilled, text: agreement?.akad?.body ?? null, sent: false });
	// A purchase paid by transfer goes to the Safar account an admin set (Keuangan → Rekening Safar).
	let safarAccount = $state<{ bank: string; account_number: string; account_name: string } | null>(null);
	let transferBlocked = $derived(needsDeclaration ? !agreement?.has_payout_account : intent === 'customer_buys' && !safarAccount);
	$effect(() => { if (payMethod === 'transfer' && transferBlocked) payMethod = ''; });
	// The customer's confirmation of their data, asked from here as well as from the Pelanggan tab.
	const askConfirmation = getContext<(() => Promise<{ sent: boolean; message: string }>) | undefined>('safar-request-confirmation');
	let confirmAsking = $state(false), confirmNote = $state(''), confirmSent = $state(false);
	async function requestConfirmation() {
		if (!askConfirmation || confirmAsking) return;
		confirmAsking = true;
		try { const result = await askConfirmation(); confirmNote = result.message; confirmSent = result.sent; }
		finally { confirmAsking = false; }
	}
	let sendProblem = $derived(!agreement?.identity_confirmed ? (confirmSent ? 'Menunggu pelanggan mengonfirmasi datanya di tablet.' : 'Minta pelanggan mengonfirmasi datanya di tablet terlebih dahulu.') : !payMethod ? 'Pilih cara pembayaran terlebih dahulu.' : '');
	let sendId: string | null = null, sending = $state(false), agreementMessage = $state(''), agreementError = $state('');
	async function sendAgreement() {
		if (!current || !agreement?.akad || sending || readonly() || sendProblem || !payMethod) return;
		sending = true; agreementMessage = ''; agreementError = '';
		sendId ??= crypto.randomUUID();
		try {
			const result = (await graphql('mutation($id: ID!, $ticketId: ID!, $versionId: ID!, $akad: ID!, $declaration: ID, $method: String!, $salutation: String) { createSaleAgreementRequest(id: $id, ticketId: $ticketId, versionId: $versionId, akadPublicationId: $akad, declarationPublicationId: $declaration, paymentMethod: $method, salutation: $salutation) { status } }',
				{ id: sendId, ticketId, versionId: current.id, akad: agreement.akad.id, declaration: needsDeclaration ? agreement.declaration?.id ?? null : null, method: payMethod, salutation })).createSaleAgreementRequest as { status: string };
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
				account_missing: 'Rekening pelanggan belum dicatat. Isi rekening di tab Pelanggan atau pilih Tunai.',
				safar_account_missing: 'Rekening Safar belum diisi admin. Minta admin mengisinya di Keuangan → Rekening Safar, atau pilih Tunai.'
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
			messageFor = detail?.payment?.status ?? null;
			paymentMessage = result.status === 'submitted' ? `Diajukan ke Finance dengan invoice ${result.invoice_number}.` : result.status === 'paid' ? 'Pembayaran sudah dikonfirmasi Finance.'
				: result.status === 'agreement_required' ? 'Pelanggan belum menyetujui dan menandatangani rincian ini di tablet.' : 'Rincian berubah sebelum diajukan. Simpan rincian terbaru, lalu ajukan lagi.';
		} catch { paymentError = 'Pengajuan belum dapat dipastikan. Coba lagi; sistem tidak akan membuat pengajuan ganda.'; }
		finally { submitting = false; }
	}
	// Once paid, the CS completes the service: the session becomes read-only and the desk is released.
	let completing = $state(false);
	async function completeService() {
		if (!detail?.payment || completing || readonly()) return;
		// The tablet told the customer how the documents arrive: say so while the invoice was not sent yet (UAT 2026-12-25, T5).
		const unsent = !detail.sharing?.links.some((link) => link.kind === 'invoice' && link.document_id === detail!.payment!.id);
		const invoice = !unsent ? '' : detail.sharing?.whatsapp_ready ? 'Invoice belum dikirim lewat WhatsApp. Pilih Batal untuk mengirimnya dulu. ' : 'Pastikan invoice sudah diserahkan kepada pelanggan. ';
		if (!(await confirmAction(`${invoice}Selesaikan pelayanan ${detail.payment.invoice_number}? Sesi menjadi hanya-baca, meja dan tablet pelanggan dilepas, dan konfirmasi Finance tidak dapat dibatalkan lagi.${intent === 'customer_buys' ? ' Stok barang yang dibeli berkurang sesuai jumlahnya.' : ''}`))) return;
		completing = true; paymentMessage = ''; paymentError = '';
		try {
			const result = (await graphql('mutation($ticketId: ID!) { completeServiceSession(ticketId: $ticketId) { status completed_at short_items } }', { ticketId })).completeServiceSession as { status: string; completed_at: string | null; short_items: string[] | null };
			if (result.status === 'completed' && result.completed_at) { onCompleted(result.completed_at); messageFor = detail?.payment?.status ?? null; paymentMessage = 'Pelayanan selesai.'; }
			// The sold quantities leave the stock on completion; a balance that no longer covers them stops it.
			else if (result.status === 'stock_short') paymentError = `Stok tidak cukup untuk menyelesaikan pelayanan: ${(result.short_items ?? []).join(', ')}. Minta admin memeriksa menu Stok, lalu selesaikan lagi.`;
			else paymentError = 'Pembayaran belum berstatus dibayar. Muat ulang untuk melihat status terbaru.';
			await refresh();
		} catch { paymentError = 'Penyelesaian belum dapat dipastikan. Coba lagi; menekan tombol yang sama tidak mencatatnya dua kali.'; }
		finally { completing = false; }
	}
	// While Finance has the request, the status refreshes by itself; also while it is paid but not completed, since Finance
	// may still cancel its confirmation, and while it is held for a changed account until the customer signs again.
	$effect(() => {
		const payment = detail?.payment;
		if (!payment || readonly() || !(payment.status === 'pending' || payment.status === 'payout_changed' || (payment.status === 'paid' && !payment.completed_at))) return;
		const timer = setInterval(() => { void refresh(); }, 15000);
		return () => clearInterval(timer);
	});

	const pickBasis = (inspections: Inspection[], kind: Inspection['kind'], field: 'weight_grams' | 'purity_percent') =>
		(['validation', 'initial'] as const).map((phase) => inspections.find((entry) => entry.phase === phase && entry.kind === kind && entry.status === 'recorded')?.[field]).find((value) => value != null) ?? null;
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
			const [result, pricing] = await Promise.all([graphql(query, { ticketId }).then((data) => data.transactionDetail as Detail | null),
				intent === 'customer_sells' ? graphql(`query($ticketId: ID!) { sessionPricing(ticketId: $ticketId) { publication { published_at } items { item_id rejected basis { weight purity karat price { ok key label karat per_gram amount problem } } } } }`, { ticketId })
					.then((data) => data.sessionPricing).catch(() => null)
				: intent === 'customer_buys' ? graphql(`query($ticketId: ID!) { purchasePricing(ticketId: $ticketId) { publication { published_at } items { item_id locked quantity price { label per_unit } amount lm_weight } } }`, { ticketId })
					.then((data) => data.purchasePricing).catch(() => null) : Promise.resolve(null)]);
			if (intent === 'customer_buys') safarAccount = await graphql('{ safarAccount { bank account_number account_name } }').then((data) => data.safarAccount).catch(() => safarAccount);
			if (version !== refreshVersion) return;
			detail = result;
			if (paymentMessage && messageFor !== null && result?.payment?.status !== messageFor) paymentMessage = '';
			formulas = intent === 'customer_sells' ? Object.fromEntries((pricing?.items ?? []).map((entry: { item_id: string; basis: Formula }) => [entry.item_id, entry.basis])) : {};
			pmvRejected = intent === 'customer_sells' ? (pricing?.items ?? []).filter((entry: { rejected: boolean }) => entry.rejected).map((entry: { item_id: string }) => entry.item_id) : [];
			bought = intent === 'customer_buys' ? Object.fromEntries((pricing?.items ?? []).map((entry: BuyLine) => [entry.item_id, entry])) : {};
			pricedAt = pricing?.publication?.published_at ?? null;
			// A locked amount is always the Harga acuan amount; the CS cannot type another.
			for (const line of Object.values(bought)) if (line.locked) { amounts[line.item_id] = line.amount ?? ''; notes[line.item_id] = ''; }
			// Start from the newest version's amounts (and reasons) for items the CS has not typed in yet, otherwise from
			// the Harga acuan price.
			const latest = result?.versions[0];
			if (latest) for (const line of latest.items) if (!touched.has(line.item_id) && !amounts[line.item_id]) { amounts[line.item_id] = line.amount_rupiah; if (line.price_note) notes[line.item_id] = line.price_note; }
			for (const item of items) if (!touched.has(item.id) && !amounts[item.id] && formulaAmount(item.id)) amounts[item.id] = formulaAmount(item.id)!;
			for (const item of items) if (rejected(item.id)) { amounts[item.id] = ''; notes[item.id] = ''; }
			// The discount starts from the newest version's until the CS changes it.
			if (latest && !discountTouched) { discount = latest.discount_rupiah === '0' ? '' : latest.discount_rupiah; discountReason = latest.discount_reason ?? ''; }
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
				const next = { id: crypto.randomUUID(), expectedVersion: detail!.latest_version, amounts: items.map((item) => ({ itemId: item.id, amount: amounts[item.id], note: (notes[item.id] ?? '').trim() || null })),
					discount: discountValue > 0n ? { amount: discountValue.toString(), reason: discountReason.trim() } : null };
				sessionStorage.setItem(key, JSON.stringify(next)); pending = next;
			}
		} catch { error = 'Penyimpanan browser tidak tersedia. Rincian belum dikirim.'; return; }
		busy = true;
		try {
			const result = (await graphql(mutation, { ticketId, discount: null, ...pending })).saveTransactionVersion as { status: string; version: number };
			if (!['saved', 'conflict', 'items_changed', 'not_ready', 'paid', 'reason_required', 'price_fixed', 'price_missing', 'below_k6', 'discount_too_large'].includes(result.status)) throw new Error('Invalid result');
			sessionStorage.removeItem(key); pending = null;
			if (result.status === 'saved') discountTouched = false;
			await refresh();
			message = {
				saved: `Rincian versi ${result.version} tersimpan.`,
				conflict: `Rincian sudah disimpan lebih dulu dari tab lain (versi ${result.version}). Periksa versi terbaru, lalu simpan lagi bila perlu.`,
				items_changed: 'Daftar barang berubah. Periksa nominal setiap barang, lalu simpan lagi.',
				not_ready: 'Rincian belum dapat disimpan: data barang atau pemeriksaan belum lengkap.',
				paid: 'Pembayaran sudah dikonfirmasi Finance, jadi nominal tidak dapat diubah.',
				reason_required: 'Harga acuan berubah atau kadar diperbarui. Periksa nominal yang berbeda dari Harga acuan dan isi alasannya, lalu simpan lagi.',
				price_fixed: 'Nominal logam mulia mengikuti Harga acuan dan sudah diperbarui. Periksa, lalu simpan lagi.',
				price_missing: 'Harga acuan yang dipakai sesi ini belum memuat harga jual untuk salah satu ukuran logam mulia. Minta admin menerbitkan harganya.',
				below_k6: 'Ada barang dengan kadar di bawah K6. Safar tidak menerima barang tersebut: keluarkan dari transaksi, lalu simpan lagi.',
				discount_too_large: 'Diskon harus lebih kecil dari subtotal barang. Periksa diskon, lalu simpan lagi.'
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

<div class="detail">
<SectionCard step={1} id="detail-title-{ticketId}" title="Rincian transaksi" status={detailStatus}>
	{#snippet extra()}<span class="manual">{intent === 'customer_sells' || (intent === 'customer_buys' && items.length > 0 && items.every((item) => locked(item.id))) ? 'Harga acuan' : intent === 'customer_buys' && items.some((item) => locked(item.id)) ? 'Harga acuan dan nominal CS' : 'Nominal manual'}</span>{/snippet}
	<p>{intent === 'customer_sells' ? `Nominal terisi dari Harga acuan${pricedAt ? ` terbitan ${when(pricedAt)}` : ''}: ${lmSale ? "berat × harga buyback per gram kategori logam mulianya (kadar XRF dan hasil PMV dicatat sebagai bukti, tidak mengubah harga)" : "berat × harga per gram sesuai karatnya (memakai kadar final)"}. Nominal lain perlu alasan.` : intent === 'customer_buys' ? `Nominal logam mulia mengikuti Harga acuan${pricedAt ? ` terbitan ${when(pricedAt)}` : ''}: harga jual per keping × jumlah keping, tanpa nominal lain. Barang stok lainnya diisi CS.` : 'Nominal diisi CS per barang.'} Setiap simpan menjadi versi baru yang tidak dapat diubah; versi ini belum berarti persetujuan pelanggan atau pembayaran.</p>
	{#if intent}<p class="direction">{intent === 'customer_sells' ? 'Pelanggan menjual: Safar membayar pelanggan.' : 'Pelanggan membeli: pelanggan membayar Safar.'}</p>{/if}
	{#if loading}<p>Memuat rincian…</p>
	{:else if detail}
		{#if items.length === 0}<p>Catat barang terlebih dahulu untuk mengisi nominal.</p>
		{:else}
			<ul class="lines">
				{#each items as item (item.id)}
					{@const formula = formulas[item.id]}
					<li>
						<div><strong>{item.description}</strong>{#if intent !== 'customer_buys'}<span>{formula && (formula.weight || formula.purity) ? [formula.weight && `${formula.weight.replace('.', ',')} gram`, (formula.karat ? (formula.karat === 'below' ? karatChoiceText(formula.karat) : karatChoiceText(formula.karat).toLowerCase()) : formula.purity && `kadar ${formula.purity.replace('.', ',')}%`)].filter(Boolean).join(' · ') : basis(item.inspections)}</span>
							{#if formula?.price.ok && !refusedByPmv(item.id)}<span class="formula">{formula.price.label} · {rupiah(formula.price.per_gram ?? '')}/gram = {rupiah(formula.price.amount ?? '')}{#if needsReason(item.id) && !readonly() && !paid} <button type="button" class="link" disabled={busy || !!pending} onclick={() => { touched.add(item.id); amounts[item.id] = formula.price.amount!; notes[item.id] = ''; message = ''; }}>Pakai harga acuan</button>{/if}</span>
							{:else if formula && intent === 'customer_sells' && rejected(item.id)}<span class="formula rejected"><strong>Tidak diterima · Rp 0.</strong> {refusedByPmv(item.id) ? 'Hasil PMV tidak sesuai: keluarkan barang ini dari transaksi di tab Cek emas.' : 'Kadar di bawah K6: keluarkan barang ini dari transaksi di tab Cek emas atau Validasi.'}</span>
							{:else if formula && intent === 'customer_sells'}<span class="formula">Tanpa harga otomatis: {formula.price.problem === 'no_purity' ? 'kadar belum diisi' : formula.price.problem === 'no_weight' ? 'berat belum dicatat' : 'harga karat ini belum ada'}. Isi nominal manual.</span>{/if}
						{:else if bought[item.id]?.locked}{@const line = bought[item.id]}{#if line.price && line.amount}<span class="formula">{line.price.label} · {rupiah(line.price.per_unit)} per keping × {line.quantity} = {rupiah(line.amount)}</span>{:else}<span class="formula">Harga acuan sesi ini belum memuat harga jual ukuran ini. Minta admin menerbitkan harganya.</span>{/if}{/if}</div>
						<label><span class="visually-hidden">Nominal {item.description}</span><span class="currency" aria-hidden="true">Rp</span><input inputmode="numeric" autocomplete="off" placeholder="0" value={grouped(amounts[item.id] ?? '')} oninput={(event) => type(item.id, event)} disabled={busy || !!pending || paid || readonly() || locked(item.id) || rejected(item.id)} /></label>
						{#if needsReason(item.id) || (notes[item.id] ?? '').trim()}<label class="reason">Alasan nominal berbeda dari Harga acuan<input maxlength="200" bind:value={notes[item.id]} oninput={() => { touched.add(item.id); message = ''; }} required={needsReason(item.id)} disabled={busy || !!pending || paid || readonly()} placeholder="Contoh: disepakati dengan pelanggan" /></label>{/if}
					</li>
				{/each}
			</ul>
			{#if intent === 'customer_buys'}
				<div class="discount-box">
					<p class="subtotal"><span>Subtotal</span><span>{rupiah(subtotal.toString()) || 'Rp 0'}</span></p>
					<div class="discount-fields">
						<label>Diskon<span class="amount-field"><span class="currency" aria-hidden="true">Rp</span><input inputmode="numeric" autocomplete="off" placeholder="0" value={grouped(discount)} aria-describedby="discount-hint-{ticketId}"
							oninput={(event) => { const digits = event.currentTarget.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 12); discount = digits; discountTouched = true; message = ''; event.currentTarget.value = grouped(digits); }}
							disabled={busy || !!pending || paid || readonly()} /></span></label>
						{#if discountValue > 0n}<label class="reason">Alasan diskon<input maxlength="200" bind:value={discountReason} oninput={() => { discountTouched = true; message = ''; }} required disabled={busy || !!pending || paid || readonly()} placeholder="Contoh: pelanggan tetap, pembelian 5 keping" /></label>{/if}
					</div>
					<p class="hint" id="discount-hint-{ticketId}">{discountProblem || 'Diskon untuk seluruh transaksi, kelipatan Rp 1.000. Harga per keping tetap mengikuti Harga acuan; kosongkan bila tidak ada diskon.'}</p>
					{#if discountValue > 0n && !discountProblem}<p class="subtotal discount"><span>Diskon</span><span>− {rupiah(discountValue.toString())}</span></p>{/if}
				</div>
			{/if}
			<p class="total"><span>Total</span><strong>{rupiah(total.toString()) || 'Rp 0'}</strong></p>
		{/if}
		{#if anyRejected && !readonly() && !paid}<p class="hint" role="status">Rincian dapat disimpan setelah {pmvRejected.length ? 'barang yang tidak sesuai menurut PMV' : 'barang dengan kadar di bawah K6'} dikeluarkan dari transaksi.</p>{/if}
		{#if !detail.ready && !readonly()}<p class="hint" role="status">{intent === 'customer_sells' ? 'Rincian dapat disimpan setelah jumlah barang mencapai "Barang dibawa" (barang yang dikeluarkan ikut dihitung, kecuali salah catat), ' + (lane === 'lm' ? 'dan setiap barang memiliki berat, kadar XRF dan hasil PMV yang sesuai.' : 'keempat pemeriksaan validasi dan kadar final setiap barang sudah dicatat, dan tidak ada pemeriksaan tertunda.') : intent === 'customer_buys' ? 'Catat minimal satu barang untuk menyimpan rincian.' : 'Simpan keperluan pelanggan terlebih dahulu.'}</p>{/if}
		{#if message}<p class="message" role="status">{message}</p>{/if}
		{#if error}<p class="error" role="alert">{error}{#if pending && !busy} <button type="button" class="secondary" disabled={storageError || readonly()} onclick={save}>Coba lagi</button>{/if}</p>{/if}
		{#if !readonly() && !paid}<button type="button" disabled={busy || !!pending || !detail.ready || !complete || unchanged} onclick={save}>{busy ? 'Menyimpan…' : `Simpan rincian (versi ${detail.latest_version + 1})`}</button>{#if unchanged && !busy}<span class="saved">Nominal sama dengan versi {detail.latest_version}.</span>{/if}{/if}

	{/if}
</SectionCard>
	{#if detail}
		<SectionCard step={2} id="agreement-title-{ticketId}" title="Persetujuan pelanggan" status={agreementStatus}>
		{#if !current}<p>Simpan rincian transaksi pada langkah 1, lalu bacakan akad dan kirim ke tablet pelanggan.</p>
		{:else}
			<div class="agreement" aria-live="polite">
				{#if !agreement?.akad}<p class="hint">Naskah {intent === 'customer_buys' ? 'akad pelanggan membeli' : 'akad pelanggan menjual'} belum ditetapkan admin, jadi persetujuan pelanggan belum dapat diminta.</p>
				{:else}
					<div class="read-akad">
						<button type="button" class="read-open" onclick={() => readDialog?.showModal()}>Bacakan akad</button>
						<p class="hint">{reading.sent ? 'Tampil sama persis dengan akad di tablet pelanggan.' : 'Pratinjau akad yang akan tampil di tablet; nilainya mengikuti rincian, cara pembayaran dan sapaan yang dipilih.'}</p>
					</div>
					<dialog class="akad-dialog" bind:this={readDialog} aria-labelledby="akad-dialog-title-{ticketId}" onclick={(event) => { if (event.target === readDialog) readDialog?.close(); }}>
						<div class="akad-head">
							<div><h2 id="akad-dialog-title-{ticketId}">Akad jual beli</h2><p>{reading.sent ? `Versi ${agreementRequest?.version} · sama dengan tampilan tablet pelanggan` : 'Pratinjau · belum dikirim ke tablet'}</p></div>
							<button type="button" class="akad-close" aria-label="Tutup akad" onclick={() => readDialog?.close()}>✕</button>
						</div>
						<div class="akad-body">
							<AkadView parts={reading.parts ?? null} text={reading.text} />
							{#if needsDeclaration && agreement.declaration}<div class="akad-declaration"><p class="label">Pernyataan asal barang yang dicentang pelanggan</p><p class="text">{agreement.declaration.body}</p></div>{/if}
						</div>
					</dialog>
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
				{#if !readonly() && !paid && !agreedCurrent && textsReady}
					<fieldset class="method">
						<legend>Cara pembayaran</legend>
						{#each paymentMethods as value (value)}
							<label><input type="radio" name="method-{ticketId}" {value} bind:group={payMethod} disabled={sending || (value === 'transfer' && transferBlocked)} />{paymentMethodText(value, needsDeclaration)}</label>
						{/each}
						{#if transferBlocked}<p class="hint">{needsDeclaration ? 'Transfer memerlukan rekening pelanggan. Isi rekening di tab Pelanggan untuk memilih transfer.' : 'Transfer memerlukan rekening Safar. Minta admin mengisinya di Keuangan → Rekening Safar.'}</p>{/if}
						{#if !needsDeclaration && payMethod === 'transfer' && safarAccount}<p class="hint">Pelanggan mentransfer ke <strong>{safarAccount.bank} {safarAccount.account_number}</strong> atas nama {safarAccount.account_name}. Rekening ini tampil di tablet dan tercetak pada dokumen.</p>{/if}
					</fieldset>
					<label class="salutation">Sapaan dalam akad<select bind:value={salutation} disabled={sending}>{#each salutations as value (value)}<option {value}>{value}</option>{/each}</select></label>
					{#if sendProblem}<p class="hint">{sendProblem}</p>{/if}
					{#if !agreement?.identity_confirmed && askConfirmation && !readonly()}
						<button type="button" class="secondary-action" disabled={confirmAsking} onclick={requestConfirmation}>{confirmAsking ? 'Mengirim…' : confirmSent ? 'Kirim ulang konfirmasi ke tablet' : 'Minta konfirmasi di tablet'}</button>
						{#if confirmNote && !confirmSent}<p class="error" role="alert">{confirmNote}</p>{:else if confirmNote}<p class="hint" role="status">{confirmNote}</p>{/if}
					{/if}
					<button type="button" class="submit" disabled={sending || busy || !!pending || Boolean(sendProblem)} onclick={sendAgreement}>{sending ? 'Mengirim…' : agreementRequest ? `Kirim ulang ke tablet (versi ${current.version})` : `Kirim ke tablet untuk ditandatangani (versi ${current.version})`}</button>
				{/if}
				{#if agreementMessage && agreementRequest && !agreementRequest.decision}<p class="message" role="status">{agreementMessage}</p>{/if}
				{#if agreementError}<p class="error" role="alert">{agreementError}</p>{/if}
			</div>
		{/if}
		</SectionCard>

		{@const payment = detail.payment}
		<SectionCard step={3} id="payment-title-{ticketId}" title="Pembayaran" status={paymentStatus}>
		<div class="payment" aria-live="polite">
			{#if payment?.status === 'paid' && payment.last_event}
				<p class="pay-status paid"><strong>Dibayar {method(payment.last_event.method)}</strong> · {payment.invoice_number} · dikonfirmasi {payment.last_event.actor_name}, {when(payment.last_event.created_at)}{#if payment.last_event.reference}{' · '}Ref. {payment.last_event.reference}{/if}</p>
				<a class="doc" href="/api/documents/invoice/{payment.id}" target="_blank" rel="noopener">Buka invoice pelanggan (PDF)</a>
				{@render whatsapp('invoice', payment.id)}
				<a class="doc" href="/api/documents/bast/{payment.id}" target="_blank" rel="noopener">Buka berita acara serah terima (PDF)</a>
				<p>Tanda tangan pelanggan dari tablet sudah tercetak pada berita acara. Cetak untuk ditandatangani petugas Safar.</p>
				{#if payment.completed_at}<p class="pay-status done"><strong>Pelayanan selesai</strong> · {when(payment.completed_at)}</p>
				{:else}
					<p>Nominal, barang, keperluan dan rekening terkunci. Bila perlu diubah, minta Finance membatalkan konfirmasinya terlebih dahulu.</p>
					<!-- The tablet tells a customer who agreed to WhatsApp that the invoice comes there; remind the CS until it is sent. -->
					{#if detail?.sharing?.whatsapp_ready && !detail.sharing.links.some((link) => link.kind === 'invoice' && link.document_id === payment.id)}<p class="hint">Tablet memberi tahu pelanggan bahwa invoice dikirim ke WhatsApp-nya. Kirim invoice lewat WhatsApp sebelum menyelesaikan pelayanan.</p>{/if}
					{@const handover = intent === 'customer_buys' ? Object.values(bought).filter((line) => line.lm_weight).map((line) => ({ weight: line.lm_weight, quantity: line.quantity })) : []}
					{#if handover.length}<div class="handover"><h5>Serahkan LM</h5><LmTray lines={handover} scale={2.2} tall={120} tone="ok" lift /><p>Periksa kepingnya bersama pelanggan sesuai rincian, lalu selesaikan pelayanan.</p></div>{/if}
					{#if !readonly()}<button type="button" class="submit" disabled={completing} onclick={completeService}>{completing ? 'Menyimpan…' : 'Selesaikan pelayanan'}</button>{/if}
				{/if}
			{:else if submittedCurrent && payment}
				<p class="pay-status waiting"><strong>Menunggu Finance</strong> · {payment.invoice_number} · diajukan {when(payment.submitted_at)}</p>
				{#if payment.last_event?.action === 'cancelled'}<p>Konfirmasi sebelumnya dibatalkan {payment.last_event.actor_name}: {payment.last_event.reason}</p>{/if}
			{:else}
				{#if payment && (payment.status === 'outdated' || payment.status === 'replaced')}<p>Pengajuan {payment.invoice_number} (versi {payment.version}) tidak berlaku lagi karena rincian berubah.</p>{/if}
				{#if payment?.status === 'payout_changed'}<p>Pengajuan {payment.invoice_number} ditahan karena rekening pelanggan berubah setelah ditandatangani. Kirim ulang persetujuan; setelah pelanggan menandatangani rekening terbaru, pengajuan ini kembali menunggu Finance.</p>{/if}
				{#if current}
					{#if !readonly()}<button type="button" class="submit" disabled={submitting || busy || !!pending || !agreedCurrent} onclick={submit}>{submitting ? 'Mengajukan…' : `Ajukan ke Finance (versi ${current.version})`}</button>{/if}
					<p>{agreedCurrent ? 'Pelanggan sudah menandatangani versi ini.' : `Dapat diajukan setelah pelanggan menyetujui dan menandatangani versi ${current.version} di tablet.`} Finance mencatat pembayaran {intent === 'customer_sells' ? 'kepada pelanggan' : 'dari pelanggan'} sebesar {rupiah(current.total_rupiah)}.</p>
				{:else}<p>Simpan rincian terbaru untuk mengajukannya ke Finance.</p>{/if}
			{/if}
			{#if paymentMessage}<p class="message" role="status">{paymentMessage}</p>{/if}
			{#if paymentError}<p class="error" role="alert">{paymentError}</p>{/if}
		</div>
		</SectionCard>

		<!-- A purchase from stock has no checks, so there is no test report. -->
		{#if items.length && intent !== 'customer_buys'}
			<SectionCard step={4} id="report-title-{ticketId}" title="Laporan hasil uji" status={items.some((item) => item.inspections.some((check) => check.status === 'recorded')) ? { label: 'Tersedia', tone: 'ok' } : { label: 'Belum tersedia', tone: 'muted' }}>
			<div class="report">
				<p>Barang, foto, dan hasil pemeriksaan yang dicatat untuk pelanggan, beserta foto saat ditetapkan. Catatan internal CS tidak ikut.</p>
				{#if items.some((item) => item.inspections.some((check) => check.status === 'recorded'))}
					<a class="doc" href="/api/documents/report/{ticketId}" target="_blank" rel="noopener">Buka laporan hasil uji (PDF)</a>
					{@render whatsapp('report', ticketId)}
				{:else}<p>Laporan tersedia setelah ada hasil pemeriksaan yang dicatat.</p>{/if}
			</div>
			</SectionCard>
		{/if}

		{#if detail.versions.length}
			<SectionCard folded id="versions-title-{ticketId}" title="Riwayat versi" status={{ label: `${detail.versions.length} versi`, tone: 'muted' }}>
			<ol class="versions">
				{#each detail.versions as version (version.id)}
					<li>
						<details>
							<summary><span class="number">Versi {version.version}</span><strong>{rupiah(version.total_rupiah)}</strong><span class="status {version.status}">{statusLabel[version.status]}</span><span class="meta">{new Date(version.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' })} WIB · {version.author}</span></summary>
							<ul>{#each version.items as line (line.item_id)}<li><span>{line.description}{#if version.intent !== 'customer_buys'} <small>{basis(line.inspections)}</small>{/if}</span><span>{rupiah(line.amount_rupiah)}</span></li>{/each}{#if version.discount_rupiah !== '0'}<li class="discount-line"><span>Diskon <small>{version.discount_reason}</small></span><span>− {rupiah(version.discount_rupiah)}</span></li>{/if}</ul>
						</details>
					</li>
				{/each}
			</ol>
			</SectionCard>
		{/if}
	{/if}
</div>

<style>
	/* Each step of the tab is its own card (SectionCard). */
	.detail > :global(:first-child) { margin-top: 0; }
	p { margin: 8px 0 0; color: #5d6470; line-height: 1.5; max-width: 72ch; }
	.manual { padding: 2px 10px; border-radius: 999px; background: #f8e2c2; color: #5c3a04; font-size: .78rem; font-weight: 700; }
	.direction { color: #182332; font-weight: 650; }
	.lines { display: grid; gap: 0; margin: 14px 0 0; padding: 0; list-style: none; border-top: 1px solid #ece4d3; }
	.lines > li { display: grid; grid-template-columns: minmax(0, 1fr) 220px; align-items: center; gap: 8px 16px; padding: 12px 0; border-bottom: 1px solid #ece4d3; }
	.lines > li > div { display: grid; gap: 2px; overflow-wrap: anywhere; }
	.lines > li > div span { color: #5d6470; font-size: .85rem; }
	.lines > li > div span.formula { color: #182332; } .lines > li > div span.formula.rejected { color: #8e1e1e; }
	.lines .reason { grid-column: 1 / -1; display: grid; gap: 4px; color: #182332; font-size: .9rem; font-weight: 700; }
	.lines .reason input { min-height: 40px; padding: 6px 10px; border: 1px solid #cfc5b1; border-radius: 8px; font: inherit; font-weight: 400; }
	button.link { min-height: 0; padding: 0; border: 0; background: none; color: #8a5f00; font: inherit; font-weight: 700; text-decoration: underline; cursor: pointer; }
	label { position: relative; display: block; }
	.currency { position: absolute; top: 50%; left: 12px; transform: translateY(-50%); color: #5d6470; font-weight: 650; pointer-events: none; }
	input { width: 100%; min-height: 48px; padding: 10px 12px 10px 42px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fff; font: inherit; font-variant-numeric: tabular-nums; text-align: right; }
	input:disabled { background: #f4f1ea; }
	.discount-box { display: grid; gap: 8px; margin-top: 12px; padding: 12px 14px; border: 1px solid #e9e1d2; border-radius: 10px; background: #fffcf5; }
	.discount-box .hint { margin: 0; }
	.subtotal { display: flex; justify-content: space-between; gap: 12px; max-width: none; margin: 0; color: #3d4a5a; font-variant-numeric: tabular-nums; }
	.subtotal.discount > span:last-child, .discount-line > span:last-child { color: #2f6b45; font-weight: 650; }
	.discount-fields { display: grid; grid-template-columns: minmax(160px, 220px) 1fr; gap: 10px 14px; align-items: end; }
	.discount-fields > label { display: grid; gap: 6px; font-size: .875rem; font-weight: 650; color: #202b3a; }
	.amount-field { position: relative; display: block; }
	.discount-fields .reason input { padding-left: 12px; text-align: left; font-weight: 400; }
	@media (max-width: 640px) { .discount-fields { grid-template-columns: 1fr; } }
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
	details { border-bottom: 1px solid #ece4d3; }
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
	.handover { display: grid; gap: 10px; max-width: 520px; margin: 12px 0; padding: 16px; border: 1px solid #bcdcc6; border-radius: 12px; background: #eef7f0; }
	.handover h5 { margin: 0; color: #183f28; font-size: 1rem; }
	.handover p { margin: 0; color: #24553a; font-size: .9rem; }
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
	.agreement, .report { margin-top: 12px; display: grid; gap: 10px; justify-items: start; }
	.report > * { margin-top: 0; }
	.agreement > * { margin-top: 0; }
	/* "Bacakan akad": the tablet's akad view (AkadView) in a large dialog, with the tablet's colours and type. */
	.read-akad { display: grid; gap: 4px; justify-items: start; }
	.agreement button.read-open { min-height: 44px; padding: 8px 18px; }
	.akad-dialog { --t-ink: #182332; --t-text: #2a3442; --t-muted: #5f6876; --t-line: #e8e1d3; --t-gold: #c89116; --t-gold-soft: #f8efd8; --t-sans: 'Safar Manrope', system-ui, sans-serif;
		width: min(920px, calc(100vw - 32px)); max-width: none; max-height: calc(100dvh - 48px); margin: auto; padding: 0; border: 1px solid #e2c873; border-radius: 16px; background: #fffcf6; color: var(--t-text); box-shadow: 0 24px 64px rgb(15 23 35 / .28); }
	.akad-dialog[open] { display: flex; flex-direction: column; }
	.akad-dialog::backdrop { background: rgb(15 23 35 / .5); }
	.akad-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 20px 26px 14px; border-bottom: 1px solid #efe6d2; }
	.akad-head h2 { margin: 0; color: #182332; font: 700 1.45rem 'Safar Playfair', Georgia, serif; }
	.akad-head p { margin: 4px 0 0; color: #5f6876; font-size: .875rem; }
	.akad-dialog button.akad-close { flex: none; width: 44px; height: 44px; padding: 0; border: 1px solid #d8ccb3; border-radius: 10px; background: #fff; color: #182332; font-size: 1.1rem; }
	.akad-body { display: grid; gap: 24px; justify-items: center; padding: 28px 32px 32px; overflow: auto; overscroll-behavior: contain; }
	.akad-declaration { display: grid; gap: 6px; width: 100%; max-width: 62ch; padding-top: 18px; border-top: 1px solid #efe6d2; }
	.akad-declaration p { margin: 0; }
	@media (max-width: 640px) { .akad-dialog { width: 100vw; height: 100dvh; max-height: none; border: 0; border-radius: 0; } .akad-body { padding: 20px; } }
	.agreement .label { color: #182332; font-weight: 650; }
	.text { white-space: pre-wrap; overflow-wrap: anywhere; color: #1a1a1a; }
	.salutation { display: grid; gap: 4px; max-width: 260px; margin: 8px 0; font-weight: 650; }
	.salutation select { min-height: 44px; padding: 6px 10px; border: 1px solid #cfc5b1; border-radius: 8px; font: inherit; font-weight: 400; }
	.saved { display: block; margin-top: 6px; color: #5d6470; font-size: .9rem; }
	.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
	@media (max-width: 600px) {
		.lines > li { grid-template-columns: minmax(0, 1fr); }
	}
</style>
