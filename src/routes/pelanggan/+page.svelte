<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import '#lib/tablet/tablet.css';
	import logo from '#lib/assets/safar-logo.webp';
	import QueueIcon from '#lib/QueueIcon.svelte';
	import PasswordInput from '#lib/PasswordInput.svelte';
	import SignaturePad from '#lib/SignaturePad.svelte';
	import SignatureImage from '#lib/SignatureImage.svelte';
	import CameraStream from '#lib/CameraStream.svelte';
	import TabletHeader from '#lib/tablet/TabletHeader.svelte';
	import ItemResults, { type ResultRow } from '#lib/tablet/ItemResults.svelte';
	import CheckStrip, { type StripCheck } from '#lib/tablet/CheckStrip.svelte';
	import DevicePanel, { type DeviceState } from '#lib/tablet/DevicePanel.svelte';
	import TotalCard from '#lib/tablet/TotalCard.svelte';
	import LmBar from '#lib/LmBar.svelte';
	import LmTray from '#lib/tablet/LmTray.svelte';
	import AkadView from '#lib/tablet/AkadView.svelte';
	import ChoicePanel, { type ChoiceQuestion } from '#lib/tablet/ChoicePanel.svelte';
	import PurchaseCalculator, { type Purchase } from '#lib/tablet/PurchaseCalculator.svelte';
	import { checkDone, checkRunning, checksFor, inspectionValue, pmvMismatch, type CustomerInspection } from '../../lib/customer-inspection';
	import { displayStage, type ServiceStage } from '../../lib/service-stage';
	import { tabletStep, tabletSteps } from '../../lib/tablet/tablet-steps';
	import { discoverySources, goldOrigins, goldOwnerships, legacyDiscoverySources, other, splitChoice, storedDiscoverySources } from '../../lib/intake-options';
	import { watchCustomerSession } from '../../lib/customer-session-refresh';
	import { customerNow } from '../../lib/customer-now';
	import { paymentMethodForCustomer } from '../../lib/payment-method';
	import { karatChoiceText, karatOf } from '../../lib/karat';
	import type { ActionData, PageData } from './$types';
	let { data, form }: { data: PageData; form: ActionData } = $props();
	type Item = { description: string; lm_weight?: string | null; quantity?: string | null; category?: string | null; active_at?: number; photos: string[]; inspections: CustomerInspection[] };
	type Removed = { description: string; reason: string; results: string[] };
	type View = { desk_label: string; cs_name: string | null; lane: string; number: number; service_date: string; service_stage: ServiceStage | null; agreed: boolean; transaction_intent: 'customer_buys' | 'customer_sells' | null; item_count: number | null;
		call_name?: string | null; discovery_source?: string | null; gold_ownership?: string | null; gold_origin?: string | null; purchase_place?: string | null; purchase_year?: number | null; items: Item[]; removed?: Removed[]; draft_order: { intent: 'customer_buys' | 'customer_sells' | null } | null; purchase?: Purchase | null;
		/** The signature already drawn in this session on this tablet, offered for the next document (owner, 2026-12-24). */
		session_signature?: string | null;
		inspection_consent_request: { id: string; item_description: string; action_description: string; body: string; decision: 'agree' | 'decline' | null } | null; customer_confirmation: Confirmation; sale_agreement: Agreement | null; device: Device | null;
		// The desk's place in line for a shared device while all units of that kind are in use.
		device_queue?: { kind: 'weight' | 'water' | 'xrf'; offered: boolean; position: number; item_index: number } | null;
		payment: { direction: 'receive' | 'pay'; total_rupiah: string; paid: boolean } | null;
		// Selling: per item (same order) the purity the CS typed for each phase, its karat and the Harga acuan price.
		estimates?: { initial: Estimate; validation: Estimate }[] | null };
	type Estimate = { purity: string | null; karat: number | null; pure?: boolean; amount: string | null; rejected?: boolean };
	// The shared device in use for this service: which item and check, and its live camera while the camera is ready.
	type Device = { item_index: number; phase: string; kind: 'weight' | 'water' | 'xrf'; label: string; camera: 'off' | 'checking' | 'ready' | 'none'; stream: { url: string; name: string; token: string; area?: number[] | null } | null };
	type Agreement = { id: string; intent: 'customer_buys' | 'customer_sells'; version: number; total_rupiah: string; discount_rupiah?: string; items: { description: string; amount_rupiah: string; inspections: CustomerInspection[]; weight_grams?: string | null; purity_percent?: string | null; karat?: string | null; price_key?: string | null; price_label?: string | null; per_gram_rupiah?: string | null; formula_rupiah?: string | null }[]; akad: string; akad_parts?: import('../../lib/akad').AkadPart[][] | null; declaration: string | null; decision: 'agree' | 'decline' | null; payout: { bank: string; account: string; name: string } | null; safar_account?: { bank: string; account: string; name: string } | null; payment_method: 'cash' | 'transfer' | null; customer_name?: string | null };
	type Confirmation = { id: string; status: 'open'; name: string; phone: string; nik_masked: string | null; payout?: { bank: string; account: string; name: string } | null; wording: string } | { id: string; status: 'answered'; identity_correct: boolean; whatsapp_consent: boolean | null; fix_fields: string[] | null } | null;
	type Review = { ticket_id: string; lane: string; number: number; cs_name: string; reviewed: boolean; whatsapp: boolean };
	// The tablet shows the service placed at its desk; with none, the review request for the service just completed there.
	// After a cancelled service it says goodbye for a moment instead of going straight to the idle screen (UAT 2026-12-25, T11).
	type Idle = { review: Review } | { cancelled: { lane: string; number: number } };
	let latest = $state<View | Idle | null>(untrack(() => data.view as View | Idle | null));
	const view = $derived(latest && !('review' in latest) && !('cancelled' in latest) ? latest : null);
	const cancelled = $derived(latest && 'cancelled' in latest ? latest.cancelled : null);
	const review = $derived(latest && 'review' in latest ? latest.review : null);
	const ratings = [[1, 'Sangat kurang'], [2, 'Kurang'], [3, 'Cukup'], [4, 'Baik'], [5, 'Sangat baik']] as const;
	// Three aspects, each 1 to 5; the form field of Pelayanan keeps its name "rating".
	const aspects = [['rating', 'Pelayanan', 'Keramahan dan kejelasan penjelasan petugas'], ['speed', 'Kecepatan', 'Lama pelayanan dari dipanggil sampai selesai'], ['appearance', 'Penampilan', 'Kerapian petugas dan meja layanan']] as const;
	let scores = $state<Record<string, string>>({}), comment = $state(''), reviewFor = $state('');
	const scored = $derived(aspects.every(([field]) => scores[field]));
	$effect(() => { const id = review?.ticket_id ?? ''; if (id !== reviewFor) { reviewFor = id; scores = {}; comment = ''; } });
	let offline = $state(false);
	let verifying = $state(false);
	let reconnecting = $state(false);
	// How the customer gets the invoice and handover record (BAST): the CS sends them by WhatsApp only with consent.
	// Only the invoice is shared by WhatsApp; the handover form is printed at the desk, with the customer's tablet signature on it.
	const documentsNote = (whatsapp: boolean) => whatsapp ? 'Invoice akan dikirim CS ke WhatsApp Anda; bila belum masuk, beri tahu CS. Berita acara serah terima dicetak di meja.' : 'Minta salinan cetak invoice kepada CS. Berita acara serah terima dicetak di meja.';
	function ticketNumber(lane: string, number: number) { return `${lane === 'lm' ? 'LM' : 'P'}-${String(number).padStart(3, '0')}`; }
	const kind = { magnet: 'Magnet', weight: 'Berat', water: 'Timbangan air', xrf: 'XRF', pmv: 'PMV' };
	const dateFormat = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
	function longDate(value: string) {
		const date = new Date(`${String(value).slice(0, 10)}T00:00:00Z`);
		return Number.isNaN(date.getTime()) ? value : dateFormat.format(date);
	}
	// The customer's choices on the identity card; they reset when the CS sends a new request.
	let identityChoice = $state(''), whatsappChoice = $state(''), fixChoice = $state<string[]>([]), choiceFor = $state('');
	$effect(() => { const id = view?.customer_confirmation?.id ?? ''; if (id !== choiceFor) { choiceFor = id; identityChoice = ''; whatsappChoice = ''; fixChoice = []; } });
	const fieldNames: Record<string, string> = { name: 'Nama', phone: 'Nomor HP', nik: 'NIK', account: 'Rekening' };
	// A refusal is final once sent, so on a touch screen it asks once more; agreeing is already guarded by the signature.
	let declining = $state<'consent' | 'agreement' | null>(null);
	// Only one question has the screen at a time: the identity check, then a consent, then the transaction.
	// The customer said their data needs fixing: say which part until the CS asks them to check again.
	const fixAsked = $derived(view?.customer_confirmation?.status === 'answered' && !view.customer_confirmation.identity_correct
		? (view.customer_confirmation.fix_fields ?? []).map((field) => fieldNames[field] ?? field).join(', ') || 'Data Anda' : null);
	const openConfirmation = $derived(view?.customer_confirmation?.status === 'open' ? view.customer_confirmation : null);
	// The customer refused the last action asked for an item still in the sale: say so until the CS asks again.
	const declinedCut = $derived(view?.inspection_consent_request?.decision === 'decline' && view.items.some((item) => item.description === view?.inspection_consent_request?.item_description) ? view.inspection_consent_request.item_description : null);
	// The customer refused the last rincian sent: say so until the CS sends one again.
	const declinedAgreement = $derived(view?.sale_agreement?.decision === 'decline' ? view.sale_agreement : null);
	const openConsent = $derived(view?.inspection_consent_request && !view.inspection_consent_request.decision ? view.inspection_consent_request : null);
	const openAgreement = $derived(view?.sale_agreement && !view.sale_agreement.decision ? view.sale_agreement : null);
	const decidedAgreement = $derived(view?.sale_agreement?.decision ? view.sale_agreement : null);
	// The transaction is read in three steps (details and declaration, the akad, the signature) and sent once.
	let signature = $state(''), declared = $state(false), agreementFor = $state(''), agreementStep = $state<'details' | 'akad' | 'sign'>('details');
	// One signature per session: a later document offers the one already drawn here ("Setuju dengan tanda tangan ini");
	// "Tanda tangan ulang" opens the pad again. The server takes that signature itself, never one from the browser.
	let resign = $state(false);
	const reusing = $derived(Boolean(view?.session_signature) && !resign);
	$effect(() => { const id = openAgreement?.id ?? ''; if (id !== agreementFor) { agreementFor = id; signature = ''; declared = false; agreementStep = 'details'; resign = false; if (declining === 'agreement') declining = null; } });
	let consentSignature = $state(''), consentFor = $state('');
	$effect(() => { const id = openConsent?.id ?? ''; if (id !== consentFor) { consentFor = id; consentSignature = ''; resign = false; if (declining === 'consent') declining = null; } });
	const rupiah = (digits: string) => `Rp ${BigInt(digits).toLocaleString('id-ID')}`;
	const decimal = (value: string) => value.replace('.', ',');
	// The values of one phase of an item's checks, recorded only.
	const recorded = (inspections: CustomerInspection[], phase: 'initial' | 'validation', k: CustomerInspection['kind']) => inspections.find((entry) => entry.phase === phase && entry.kind === k && entry.status === 'recorded');
	// What an amount rests on: the latest validated weight and purity, otherwise the first check's.
	// A version priced from Harga acuan carries the weight and purity it rests on; older ones read their checks.
	// A Kadar final picked as a karat (saved.karat) is named as that karat, without the percent it was priced from.
	function basisOf(inspections: CustomerInspection[], saved?: { weight_grams?: string | null; purity_percent?: string | null; karat?: string | null }) {
		const weight = saved?.weight_grams ?? (recorded(inspections, 'validation', 'weight') ?? recorded(inspections, 'initial', 'weight'))?.weight_grams;
		const purity = saved?.purity_percent ?? (recorded(inspections, 'validation', 'xrf') ?? recorded(inspections, 'initial', 'xrf'))?.purity_percent;
		const karat = karatOf(purity);
		const picked = saved?.karat ? karatChoiceText(saved.karat) : null;
		return { weight: weight ?? null, purity: purity ?? null, karat, text: [weight && `${decimal(weight)} gram`, picked ?? (purity && `kadar ${decimal(purity)}%`), !picked && karat && `${karat}K`].filter(Boolean).join(' · ') };
	}
	// A logam mulia line rests on its weight and the per-gram price of its buyback category, as on the invoice.
	function lineBasis(line: Agreement['items'][number]) {
		const basis = basisOf(line.inspections, line);
		if (!line.price_key?.startsWith('buyback:') || !basis.weight || !line.per_gram_rupiah) return basis.text;
		const category = line.price_label?.replace(/^Buyback\s+/i, '');
		return `${decimal(basis.weight)} gram × ${rupiah(line.per_gram_rupiah)}/gram${category ? ` · ${category}` : ''}`;
	}
	// Questions carry personal data and need the server: they wait while the tablet reconnects.
	const asking = $derived(reconnecting ? null : openConfirmation ? 'identity' : openConsent ? 'consent' : openAgreement ? 'agreement' : null);
	const buying = $derived(view?.transaction_intent === 'customer_buys');
	const sells = $derived(view?.transaction_intent === 'customer_sells');
	// After the signature: the agreed amount and method, and whether Finance has confirmed the money.
	const agreedDeal = $derived(view?.agreed && decidedAgreement?.decision === 'agree' ? decidedAgreement : null);
	const money = $derived(agreedDeal ? { intent: agreedDeal.intent, total: agreedDeal.total_rupiah, method: agreedDeal.payment_method, account: agreedDeal.safar_account ?? null, payout: agreedDeal.payout ?? null, paid: view?.payment?.paid === true && view.payment.total_rupiah === agreedDeal.total_rupiah } : null);
	// Buying logam mulia: the bought sizes and keping, drawn as bars on the thank-you screen.
	const handoverBars = $derived(money?.intent === 'customer_buys' ? (view?.items ?? []).filter((item) => item.lm_weight).map((item) => ({ weight: item.lm_weight, quantity: item.quantity })) : []);
	const stage = $derived(view ? displayStage(view.service_stage, view.agreed, false, view.lane === 'lm' ? 'lm' : 'perhiasan') : null);
	const steps = $derived(tabletSteps(view?.transaction_intent ?? null, view?.lane ?? null));
	// A logam mulia customer whose purpose is not recorded yet: the welcome names no buying or selling steps.
	const undecided = $derived(Boolean(view && view.lane === 'lm' && !view.transaction_intent));
	// Logam mulia is never cut, is checked once by XRF and PMV, and is priced by its buyback category, not by a karat group.
	const lm = $derived(view?.lane === 'lm');
	// The checks of this lane, in the desk's order.
	const checkKinds = $derived(checksFor(lm ? 'lm' : 'perhiasan'));
	// While a buying customer picks on the calculator, the tablet is at "Pilih barang" (the stored stage is still welcome).
	const picking = $derived(Boolean(buying && view?.purchase && view.items.length === 0 && (stage === 'welcome' || stage === 'inspection' || !stage)));
	const step = $derived(picking ? 1 : tabletStep(stage, view?.transaction_intent ?? null, { consent: view?.inspection_consent_request ? (view.inspection_consent_request.decision ?? 'open') : null, paid: money?.paid, lane: view?.lane ?? null }));
	const now = $derived(view ? customerNow(stage, view.items.length, Boolean(asking), view.lane, { intent: view.transaction_intent, ...money }) : null);
	const showService = $derived(!verifying && !offline && Boolean(view));
	const greetingName = $derived(view?.call_name?.trim() || null);

	// The items as the results table: first check, the re-check once there is one, and what is under way.
	const device = $derived(view?.device ?? null);
	const waiting = $derived(device ? null : view?.device_queue ?? null);
	// The check the held device is used for: the water scale gives the dry weight first, then the water test once that
	// item's weight of the phase is recorded (owner, 2026-12-24).
	const deviceCheck = $derived<CustomerInspection['kind'] | null>(!device ? null : device.kind !== 'water' ? device.kind
		: recorded(view?.items[device.item_index]?.inspections ?? [], device.phase === 'validation' ? 'validation' : 'initial', 'weight')?.weight_grams ? 'water' : 'weight');
	// The device camera shows the enlarged display area when the administrator set one; the customer can see the whole picture.
	let fullPicture = $state(false);
	const validationShown = $derived(Boolean(view && (stage === 'validation' || stage === 'review' || stage === 'agreement') && view.items.some((item) => item.inspections.some((entry) => entry.phase === 'validation'))));
	// Under way: the device is at the item, or a check waits without a reason (one put off with a reason is not under way).
	const karatText = (estimate: Estimate | null | undefined) => estimate?.pure ? 'Murni' : estimate?.karat ? `${estimate.karat}K` : null;
	function itemActive(item: Item, index: number) { return (device?.item_index === index) || item.inspections.some(checkRunning); }
	const rows = $derived<ResultRow[]>((view?.items ?? []).map((item, index) => {
		const value = (phase: 'initial' | 'validation', k: 'weight' | 'xrf') => { const entry = recorded(item.inspections, phase, k); return k === 'weight' ? entry?.weight_grams ?? null : entry?.purity_percent ?? null; };
		// An item counts as checked (or validated) once every check of that phase is done, not after the first one; a check put
		// off with a reason counts as done, as on the CS checklist.
		const doneIn = (phase: 'initial' | 'validation') => item.inspections.filter((entry) => entry.phase === phase && checkDone(entry));
		const complete = (phase: 'initial' | 'validation') => (lm ? ['weight', ...checkKinds] : checkKinds).every((k) => doneIn(phase).some((entry) => entry.kind === k));
		const active = itemActive(item, index);
		const status: ResultRow['status'] = active ? (stage === 'validation' ? 'validating' : 'checking') : complete('validation') ? 'validated' : doneIn('validation').length ? 'validating'
			: complete('initial') ? 'checked' : doneIn('initial').length ? 'checking' : 'waiting';
		// The purity the CS typed for the item comes first; older sessions show their XRF result.
		const estimate = view?.estimates?.[index];
		// The phase the price rests on: the validation once it has a price (or is below K6), otherwise the first check.
		const priced = estimate ? (validationShown && (estimate.validation.amount !== null || estimate.validation.rejected) ? estimate.validation : estimate.initial) : null;
		// Below K6 Safar does not buy the item (owner, 2026-12-24): Rp 0, marked "Tidak diterima".
		const price = priced?.rejected ? '0' : priced?.amount ?? null;
		// During validation an item without its Kadar final still shows the first check's estimate, named as such (T6).
		const estimated = !lm && Boolean(price) && !priced?.rejected && validationShown && priced === estimate?.initial;
		return { description: item.description, category: item.category ?? null, status, weight: { initial: value('initial', 'weight'), validation: value('validation', 'weight') },
			purity: { initial: estimate?.initial.purity ?? value('initial', 'xrf'), validation: estimate?.validation.purity ?? value('validation', 'xrf') }, price, estimated,
			// The karat of the latest priced phase: the karat picked as Kadar final, otherwise the one the estimate falls in.
			karat: priced?.rejected && !lm ? 'Di bawah K6' : karatText(estimate && (estimate.validation.karat !== null ? estimate.validation : estimate.initial)), rejected: Boolean(priced?.rejected), pmv: recorded(item.inspections, 'initial', 'pmv')?.customer_result ?? null };
	}));
	// The item in focus: the one at the device, otherwise one with a check under way, otherwise the last recorded.
	const focusIndex = $derived.by(() => {
		const items = view?.items ?? [];
		if (device && items[device.item_index]) return device.item_index;
		if (waiting && items[waiting.item_index]) return waiting.item_index;
		const active = items.findIndex((item, index) => itemActive(item, index));
		if (active >= 0) return active;
		// Otherwise the item the CS worked on last, so a result just recorded is the one on screen.
		let latest = items.length - 1;
		items.forEach((item, index) => { if ((item.active_at ?? 0) > (items[latest].active_at ?? 0)) latest = index; });
		return latest;
	});
	const focus = $derived(focusIndex >= 0 ? view?.items[focusIndex] ?? null : null);
	const focusPhase = $derived<'initial' | 'validation'>(stage === 'validation' || (device?.phase === 'validation') ? 'validation' : 'initial');
	const strip = $derived<StripCheck[]>(focus ? checkKinds.map((k) => {
		const entry = focus.inspections.find((check) => check.phase === focusPhase && check.kind === k);
		const active = (device?.item_index === focusIndex && deviceCheck === k) || checkRunning(entry);
		const state: StripCheck['state'] = active ? 'active' : entry?.status === 'recorded' ? 'done' : entry?.deferred ? 'deferred' : 'waiting';
		const shown = entry?.status === 'recorded' ? inspectionValue(entry) : null;
		return { label: kind[k], state, value: shown === 'Dicatat' ? entry?.customer_result ?? null : shown, device: k, refused: shown === pmvMismatch };
	}) : []);
	// With no device at the item, the middle panel says what the item is at in the desk's order: the check under way drawn
	// at work, otherwise the next check drawn still, otherwise that every check is done.
	const workState = $derived.by<DeviceState>(() => {
		const entry = (k: CustomerInspection['kind']) => focus?.inspections.find((check) => check.phase === focusPhase && check.kind === k);
		const running = checkKinds.find((k) => checkRunning(entry(k)));
		if (running) return { kind: 'idle', text: `${kind[running]} sedang berjalan. Hasilnya dicatat petugas.`, motion: running };
		const next = checkKinds.find((k) => !checkDone(entry(k)));
		if (next) return { kind: 'idle', text: `Berikutnya: ${kind[next]}. Petugas akan memeriksanya untuk barang ini.`, motion: next, still: true };
		return { kind: 'idle', text: focusPhase === 'validation' ? 'Semua pemeriksaan validasi barang ini selesai.' : 'Semua pemeriksaan barang ini selesai.', done: true };
	});
	const drawn = (k: CustomerInspection['kind']) => k;
	const deviceState = $derived<DeviceState>(!device && waiting?.item_index === focusIndex
		? waiting.offered ? { kind: 'idle', text: `${kind[waiting.kind]} sudah siap; petugas segera memakainya.` } : { kind: 'queued', position: waiting.position, note: `Semua ${kind[waiting.kind]} sedang dipakai meja lain.` }
		: !device || device.item_index !== focusIndex ? workState
		: device.camera === 'ready' && device.stream ? { kind: 'live', note: `${kind[deviceCheck ?? device.kind]} · ${focus?.description ?? ''}` }
		: device.camera === 'checking' ? { kind: 'idle', text: 'Menyiapkan kamera alat…', motion: drawn(deviceCheck ?? device.kind) }
		: { kind: 'idle', text: 'Pemeriksaan ini berjalan tanpa kamera. Hasilnya tetap dicatat petugas.', motion: drawn(deviceCheck ?? device.kind) });
	// The latest fixed result of the item in focus that has an evidence photo, shown with that photo: the later steps of
	// the desk's order first (water test, PMV, XRF, then the weight).
	// The first check is not the last word: its results are named as such, only validation (or the single logam mulia
	// check) speaks of a fixed result (owner, UAT 2026-12-25).
	const phaseResult = (phase: 'initial' | 'validation') => phase === 'validation' ? 'Hasil validasi' : lm ? 'Hasil pemeriksaan' : 'Hasil pemeriksaan awal';
	const fixed = $derived.by(() => {
		if (!focus) return null;
		for (const phase of ['validation', 'initial'] as const) for (const k of ['water', 'pmv', 'xrf', 'weight'] as const) {
			const entry = recorded(focus.inspections, phase, k);
			if (entry?.photo_id) return { title: kind[k], value: inspectionValue(entry) === 'Dicatat' ? (entry.customer_result?.trim() || 'Dicatat') : inspectionValue(entry), photo: entry.photo_id, area: entry.photo_area ?? null, phase };
		}
		return null;
	});
	const doneCount = $derived(rows.filter((row) => row.status === (validationShown ? 'validated' : 'checked') || row.status === 'validated').length);

	// The intake answers the CS recorded, shown with every option so the customer sees what was asked.
	const intake = $derived.by<ChoiceQuestion[]>(() => {
		if (!view) return [];
		const pick = (value: string | null | undefined, options: readonly string[]) => { const { choice, detail } = splitChoice(value, options); return { selected: choice || null, detail: detail || null }; };
		// A source from the earlier list is shown as it is, as one more option (P8).
		const legacy = (legacyDiscoverySources as readonly string[]).includes(view.discovery_source ?? '') ? [view.discovery_source!] : [];
		const questions: ChoiceQuestion[] = [{ question: 'Dari mana Anda mengenal Safar Gold?', options: [...discoverySources, ...legacy, other], ...pick(view.discovery_source, storedDiscoverySources) }];
		if (!buying && !undecided) {
			questions.push({ question: 'Emas ini milik siapa?', options: [...goldOwnerships, other], ...pick(view.gold_ownership, goldOwnerships) });
			const origin = pick(view.gold_origin, goldOrigins);
			const bought = [view.purchase_place && `di ${view.purchase_place}`, view.purchase_year && `tahun ${view.purchase_year}`].filter(Boolean).join(', ');
			questions.push({ question: 'Bagaimana emas ini diperoleh?', options: [...goldOrigins, other], selected: origin.selected, detail: origin.selected === 'Beli' ? (bought ? `Dibeli ${bought}` : null) : origin.detail });
			questions.push({ question: 'Jumlah barang yang dibawa', options: ['1', '2', '3', '4', '5', '6 atau lebih'], selected: view.item_count == null ? null : view.item_count >= 6 ? '6 atau lebih' : String(view.item_count) });
		}
		return questions;
	});
	// Photos open large in a dialog; the tablet fetches them only for the service placed at its desk.
	let photoDialog: HTMLDialogElement;
	let shown = $state<{ id: string; label: string } | null>(null);
	function openPhoto(id: string, label: string) { shown = { id, label }; photoDialog.showModal(); }
	// Staff sign the tablet out on the device with the tablet account password; customers cannot by a tap.
	let staffDialog: HTMLDialogElement;
	let staffPassword = $state(''), staffError = $state(''), signingOut = $state(false);
	function openStaff() { staffError = ''; staffPassword = ''; staffDialog.showModal(); }
	function closeStaff() { if (signingOut) return; staffPassword = ''; staffError = ''; staffDialog.close(); }
	async function signOut() {
		if (signingOut || !staffPassword) return;
		signingOut = true; staffError = '';
		try {
			const response = await fetch('/api/auth/kiosk-sign-out', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: staffPassword }), signal: AbortSignal.timeout(8000) });
			staffPassword = '';
			if (response.status === 429) { staffError = 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.'; return; }
			if (response.status === 400 || response.status === 401 || response.status === 403) { staffError = 'Kata sandi tidak sesuai atau sesi tablet sudah berakhir. Periksa kembali kata sandi akun tablet.'; return; }
			if (!response.ok) throw new Error('Unavailable');
			window.location.assign('/login');
		} catch { staffPassword = ''; staffError = 'Koneksi belum dapat dipastikan. Periksa koneksi tablet, lalu coba lagi.'; }
		finally { signingOut = false; }
	}
	// The header clock and the offline screen's last update, in WIB.
	const clockTime = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' });
	let lastUpdate = $state(''), clock = $state('');
	// The desk tablet always follows its desk: an idle screen picks up the next service by itself.
	onMount(() => {
		lastUpdate = clock = clockTime.format(new Date());
		const tick = setInterval(() => { clock = clockTime.format(new Date()); }, 15000);
		const stop = watchCustomerSession<View | Idle>((state) => {
			latest = state.view; offline = state.offline; verifying = state.verifying; reconnecting = state.reconnecting;
			if (!state.offline && !state.verifying && !state.reconnecting) lastUpdate = clockTime.format(new Date());
		});
		return () => { clearInterval(tick); stop?.(); };
	});
	// Long texts read inside a box of limited height; a note under it asks to scroll while more text is below.
	function readable(node: HTMLElement) {
		const update = () => {
			const more = node.scrollHeight - node.clientHeight > 2;
			node.dataset.overflow = !more ? '' : node.scrollTop + node.clientHeight >= node.scrollHeight - 4 ? 'end' : 'more';
			if (more) node.tabIndex = 0; else node.removeAttribute('tabindex');
		};
		const observer = new ResizeObserver(update);
		observer.observe(node);
		node.addEventListener('scroll', update, { passive: true });
		update();
		return { destroy() { observer.disconnect(); node.removeEventListener('scroll', update); } };
	}
	// A new screen opens at its top.
	$effect(() => { void asking; void agreementStep; void step; untrack(() => window.scrollTo({ top: 0 })); });
</script>

<svelte:head><title>Pelayanan pelanggan — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>

<div class="tablet-ui page" class:centered={!showService}>
	{#if showService && view}
		<TabletHeader desk={view.desk_label} cs={view.cs_name} {steps} current={step} customer={greetingName} ticket={ticketNumber(view.lane, view.number)} time={clock} {reconnecting} onStaff={openStaff} />
	{:else}
		<header class="bare"><div class="brand"><img src={logo} alt="" /><strong>Safar Gold</strong></div><button type="button" class="staff-button" onclick={openStaff} aria-label="Petugas" title="Petugas"><QueueIcon name="user" /></button></header>
	{/if}
	<main>
		{#if verifying}
			<div class="notice">
				<h1>Memperbarui informasi</h1>
				<p role="status">Mohon tunggu sebentar, informasi pelayanan sedang diperbarui.</p>
			</div>
		{:else if offline}
			<div class="notice" role="alert">
				<span class="state-icon"><QueueIcon name="wifi-off" /></span>
				<h1>Koneksi terputus</h1>
				<p>Informasi pelayanan belum dapat diperbarui. Tablet akan mencoba lagi dengan sendirinya; bila berlanjut, beri tahu CS.</p>
				{#if lastUpdate}<p class="state-time">Terakhir diperbarui pukul {lastUpdate} WIB</p>{/if}
			</div>
		{:else if view}
			{#if !asking && fixAsked}<p class="note fix-asked" role="status">Jawaban Anda tercatat: {fixAsked} perlu diperbaiki. Petugas akan memperbaikinya bersama Anda, lalu meminta Anda memeriksa kembali.</p>{/if}
			{#if asking === 'identity' && openConfirmation}
				{@const confirmation = openConfirmation}
				{@const missing = !identityChoice ? 'Pilih salah satu jawaban di atas untuk mengirim.' : identityChoice === 'correct' && !whatsappChoice ? 'Pilih Bersedia atau Tidak bersedia untuk mengirim.' : identityChoice === 'fix' && !fixChoice.length ? 'Pilih bagian yang perlu diperbaiki untuk mengirim.' : ''}
				<article class="ask narrow">
					<h1>Periksa data Anda</h1>
					<p class="lead">Data ini dicatat petugas untuk kunjungan hari ini. Mohon periksa sebelum melanjutkan.</p>
					<dl class="identity">
						<div><dt>Nama</dt><dd>{confirmation.name}</dd></div>
						<div><dt>Nomor HP</dt><dd>{confirmation.phone}</dd></div>
						<div><dt>NIK</dt><dd>{confirmation.nik_masked ?? 'Tidak dicatat'}</dd></div>
						{#if confirmation.payout}<div><dt>Rekening tujuan</dt><dd>{confirmation.payout.bank} · <span class="account-number">{confirmation.payout.account}</span><small>Atas nama {confirmation.payout.name}</small></dd></div>{/if}
					</dl>
					{#if form?.confirmMessage}<p class="error" role="alert">{form.confirmMessage}</p>{/if}
					<form method="POST" action="?/confirm"><input type="hidden" name="requestId" value={confirmation.id} />
						<fieldset><legend>Apakah data di atas sudah benar?</legend>
							<div class="choices"><label class:chosen={identityChoice === 'correct'}><input type="radio" name="identity" value="correct" bind:group={identityChoice} required />Data saya sudah benar</label><label class:chosen={identityChoice === 'fix'}><input type="radio" name="identity" value="fix" bind:group={identityChoice} />Perlu diperbaiki</label></div>
						</fieldset>
						{#if identityChoice === 'correct'}
							<fieldset><legend>Izin dihubungi lewat WhatsApp</legend>
								<p class="consent-text">{confirmation.wording}</p>
								<div class="choices"><label class:chosen={whatsappChoice === 'yes'}><input type="radio" name="whatsapp" value="yes" bind:group={whatsappChoice} required />Bersedia</label><label class:chosen={whatsappChoice === 'no'}><input type="radio" name="whatsapp" value="no" bind:group={whatsappChoice} />Tidak bersedia</label></div>
							</fieldset>
						{:else if identityChoice === 'fix'}
							<fieldset><legend>Bagian mana yang perlu diperbaiki?</legend>
								<div class="choices fields">{#each confirmation.payout ? ['name', 'phone', 'nik', 'account'] : ['name', 'phone', 'nik'] as field (field)}<label class:chosen={fixChoice.includes(field)}><input type="checkbox" name="fix" value={field} bind:group={fixChoice} />{fieldNames[field]}</label>{/each}</div>
							</fieldset>
							<p class="decision">Petugas akan memperbaikinya bersama Anda, lalu meminta Anda memeriksa kembali.</p>
						{/if}
						<button class="primary wide" disabled={Boolean(missing)} aria-describedby={missing ? 'confirm-hint' : undefined}>Kirim jawaban</button>
						{#if missing}<p class="why" id="confirm-hint">{missing}</p>{/if}
					</form>
				</article>
			{:else if asking === 'consent' && openConsent}
				{@const request = openConsent}
				<div class="split">
					<div class="read">
						<h1>{sells && !lm ? 'Persetujuan potong' : 'Mohon persetujuan Anda'}</h1>
						<dl class="facts"><div><dt>Barang</dt><dd>{request.item_description}</dd></div><div><dt>Tindakan</dt><dd>{request.action_description}</dd></div></dl>
						<div class="reading" use:readable role="region" aria-label="Penjelasan tindakan">{request.body}</div>
						<p class="read-more" aria-hidden="true">Gulir di dalam kotak untuk membaca seluruh penjelasan.</p>
						<p class="hint">Silakan diskusikan penjelasan ini dengan petugas. Bila setuju, bubuhkan tanda tangan lalu pilih Saya setuju.</p>
					</div>
					<div class="act card">
						{#if form?.message}<p class="error" role="alert">{form.message}</p>{/if}
						<form method="POST" action="?/decide"><input type="hidden" name="requestId" value={request.id} /><input type="hidden" name="signature" value={reusing ? 'session' : consentSignature} />
							<h2>Tanda tangan Anda</h2>
							{#if reusing}{@render earlier()}{:else}<SignaturePad id="consent-signature-{request.id}" bind:value={consentSignature} />{/if}
							{#if declining === 'consent'}
								<div class="confirm-decline" role="group" aria-labelledby="consent-decline-title"><p id="consent-decline-title"><strong>Yakin tidak setuju?</strong> Tindakan ini tidak akan dilakukan pada barang Anda. Jawaban tidak dapat diubah setelah dikirim.</p>
									<div class="buttons"><button class="secondary" type="button" onclick={() => { declining = null; }}>Kembali</button><button class="refuse" name="decision" value="decline">Ya, saya tidak setuju</button></div></div>
							{:else}
								<div class="buttons"><button class="primary" name="decision" value="agree" disabled={!reusing && !consentSignature} aria-describedby={reusing || consentSignature ? undefined : 'consent-hint'}>{reusing ? 'Setuju dengan tanda tangan ini' : 'Saya setuju'}</button><button class="secondary" type="button" onclick={() => { declining = 'consent'; }}>Saya tidak setuju</button></div>
								{#if reusing}<button type="button" class="link" onclick={() => { resign = true; }}>Tanda tangan ulang</button>
								{:else}{#if !consentSignature}<p class="why" id="consent-hint">Bubuhkan tanda tangan untuk mengaktifkan Saya setuju.</p>{/if}
									{#if view?.session_signature}<button type="button" class="link" onclick={() => { resign = false; consentSignature = ''; }}>Pakai tanda tangan sebelumnya</button>{/if}{/if}
							{/if}
						</form>
					</div>
				</div>
			{:else if asking === 'agreement' && openAgreement}
				{@const agreement = openAgreement}
				{@const sale = agreement.intent === 'customer_sells'}
				{@const totalLabel = sale ? 'Total dibayarkan ke Anda' : 'Total yang Anda bayar'}
				{@const count = `${agreement.items.length}${sale ? '' : ' jenis'} barang`}
				{@const discount = !sale && agreement.discount_rupiah && agreement.discount_rupiah !== '0' ? agreement.discount_rupiah : null}
				{@const summary = `${count}${sale ? ` · ${agreement.items.map((line) => line.description).join(', ')}` : ''}${discount ? ` · sudah termasuk diskon ${rupiah(discount)}` : ''}`}
				<form class="agreement" method="POST" action="?/agree">
					<input type="hidden" name="requestId" value={agreement.id} />
					<input type="hidden" name="signature" value={reusing ? 'session' : signature} />
					{#if declared}<input type="hidden" name="declared" value="yes" />{/if}
					{#if form?.agreementMessage}<p class="error" role="alert">{form.agreementMessage}</p>{/if}
					{#if agreementStep === 'details'}
						<div class="split">
							<section class="read card" aria-labelledby="details-title">
								<h1 id="details-title">Rincian transaksi</h1>
								<p class="lead">{sale ? 'Anda menjual barang berikut kepada Safar Gold.' : 'Anda membeli barang berikut dari Safar Gold.'} Periksa rinciannya bersama petugas.</p>
								<table class="lines">
									<thead><tr><th scope="col">Barang</th>{#if sale}<th scope="col">Dasar harga</th>{/if}<th scope="col" class="num">Harga</th></tr></thead>
									<tbody>{#each agreement.items as line, index (index)}<tr><td class="name">{line.description}</td>{#if sale}<td class="basis">{lineBasis(line) || '—'}</td>{/if}<td class="num">{rupiah(line.amount_rupiah)}{#if sale && line.formula_rupiah && line.formula_rupiah !== line.amount_rupiah}<small class="adjusted">Disesuaikan dari Harga acuan {rupiah(line.formula_rupiah)}</small>{/if}</td></tr>{/each}</tbody>
									<!-- A purchase may carry one discount from the CS (owner, 2026-12-24): the items, the discount, then what is paid. -->
									{#if discount}<tfoot><tr><th scope="row">Subtotal</th><td class="num">{rupiah((BigInt(agreement.total_rupiah) + BigInt(discount)).toString())}</td></tr><tr class="discount"><th scope="row">Diskon</th><td class="num">− {rupiah(discount)}</td></tr><tr class="net"><th scope="row">Total yang Anda bayar</th><td class="num">{rupiah(agreement.total_rupiah)}</td></tr></tfoot>{/if}
								</table>
								{#if agreement.payment_method}<p class="pay-line">Cara pembayaran: <strong>{paymentMethodForCustomer(agreement.payment_method, sale)}</strong></p>{/if}
							</section>
							<div class="act">
								<TotalCard label={totalLabel} amount={agreement.total_rupiah} note={summary}
									rows={sale && agreement.payout ? [{ label: 'Bank', value: agreement.payout.bank }, { label: 'Nomor rekening', value: agreement.payout.account }, { label: 'Atas nama', value: agreement.payout.name }]
										: !sale && agreement.safar_account ? [{ label: 'Bank Safar Gold', value: agreement.safar_account.bank }, { label: 'Nomor rekening', value: agreement.safar_account.account }, { label: 'Atas nama', value: agreement.safar_account.name }] : []} />
								{#if sale && agreement.payout}<p class="hint">Pembayaran ditransfer ke rekening ini. Periksa nomor dan namanya; beri tahu petugas bila ada yang tidak sesuai.</p>{/if}
								{#if !sale && agreement.safar_account}<p class="hint">Transfer ke rekening Safar Gold ini setelah Anda menandatangani. Rekening ini juga tercantum pada dokumen persetujuan.</p>{/if}
								{#if agreement.declaration}
									<!-- The statement reads in full first; the one tick below it confirms it (owner, 2026-12-24). -->
									<section class="declaration" aria-labelledby="declaration-title">
										<h2 id="declaration-title">Pernyataan asal barang</h2>
										<p>{agreement.declaration}</p>
										<label class="declare" class:chosen={declared}><input type="checkbox" bind:checked={declared} /><span>Saya menyatakan pernyataan di atas benar.</span></label>
									</section>
								{/if}
								{@render decline('Lanjut ke akad', Boolean(agreement.declaration) && !declared, 'Centang pernyataan untuk melanjutkan.', () => { agreementStep = 'akad'; })}
							</div>
						</div>
					{:else if agreementStep === 'akad'}
						<div class="split">
							<section class="read card akad" aria-label="Akad jual beli"><AkadView parts={agreement.akad_parts ?? null} text={agreement.akad} /></section>
							<div class="act">
								<TotalCard label={totalLabel} amount={agreement.total_rupiah} note={summary} />
								<p class="reading-now"><span class="pulse" aria-hidden="true"></span>Petugas sedang membacakan akad</p>
								<p class="hint">Dengarkan akad dari petugas. Bila setuju, jawab "Iya", lalu lanjutkan ke tanda tangan.</p>
								{@render decline('Saya setuju, lanjut tanda tangan', false, '', () => { agreementStep = 'sign'; })}
								<button type="button" class="link" onclick={() => { agreementStep = 'details'; }}>Kembali ke rincian</button>
							</div>
						</div>
					{:else}
						<div class="sign">
							<div class="sign-head"><h1>Tanda tangan Anda</h1><p>{sale ? 'Menjual' : 'Membeli'} {count} seharga <strong>{rupiah(agreement.total_rupiah)}</strong></p></div>
							<div class="pad card">
								{#if reusing}{@render earlier()}{:else}<SignaturePad id="signature-{agreement.id}" bind:value={signature} />{/if}
								<p class="signer"><strong>{agreement.customer_name ?? openConfirmation?.name ?? greetingName ?? 'Tanda tangan pelanggan'}</strong><span>{longDate(view.service_date)}</span></p>
							</div>
							<div class="buttons sign-buttons">
								<button type="button" class="secondary" onclick={() => { agreementStep = 'akad'; }}>Kembali ke akad</button>
								<button class="primary" name="decision" value="agree" disabled={(!reusing && !signature) || (Boolean(agreement.declaration) && !declared)} aria-describedby={reusing || signature ? undefined : 'agreement-hint'}>{reusing ? 'Setuju dengan tanda tangan ini' : 'Setuju dan tanda tangani'}</button>
							</div>
							{#if reusing}<button type="button" class="link" onclick={() => { resign = true; }}>Tanda tangan ulang</button>
							{:else}{#if !signature}<p class="why" id="agreement-hint">Bubuhkan tanda tangan untuk mengaktifkan Setuju dan tanda tangani.</p>{/if}
								{#if view?.session_signature}<button type="button" class="link" onclick={() => { resign = false; signature = ''; }}>Pakai tanda tangan sebelumnya</button>{/if}{/if}
						</div>
					{/if}
				</form>
			{:else if picking && view.purchase}
				<!-- Buying logam mulia: the customer picks sizes and keping at Harga acuan prices and sends the pick to the CS. -->
				<div class="title"><h1>{greetingName ? `Selamat datang, ${greetingName}` : 'Selamat datang di Safar Gold'}</h1><p>Logam mulia dari stok Safar Gold, dengan harga langsung dari Harga acuan hari ini.</p></div>
				<PurchaseCalculator purchase={view.purchase} message={form && 'pickMessage' in form ? form.pickMessage ?? null : null} retry={form && 'pickLines' in form ? (form.pickLines as { key: string; quantity: number }[] | null) : null} />
			{:else if stage === 'welcome' || !stage}
				<div class="welcome">
					<div class="hello">
						<h1>Selamat datang{#if greetingName},<span>{greetingName}</span>{:else}<span>di Safar Gold</span>{/if}</h1>
						<p class="lead">{undecided ? 'Petugas akan menanyakan keperluan Anda: membeli atau menjual logam mulia. Langkah dan rinciannya tampil di layar ini.' : buying ? 'Petugas akan membantu Anda memilih barang. Rincian dan harganya tampil di layar ini untuk Anda setujui.' : 'Terima kasih telah mempercayakan emas Anda kepada Safar Gold. Seluruh pemeriksaan dilakukan di hadapan Anda, dan hasilnya tampil langsung di layar ini.'}</p>
						<h2>Yang akan kita lakukan</h2>
						<ol class="journey">
							{#if undecided}
								<li><strong>Keperluan Anda</strong><span>Membeli logam mulia dari stok Safar Gold, atau menjual logam mulia Anda</span></li>
								<li><strong>Pilih barang atau cek emas</strong><span>Mengikuti keperluan Anda</span></li>
								<li><strong>Tinjau & akad</strong><span>Rincian, harga dan tanda tangan</span></li>
							{:else if buying}
								<li><strong>Pilih barang</strong><span>Barang dari stok Safar Gold</span></li>
								<li><strong>Tinjau & akad</strong><span>Rincian, harga dan tanda tangan</span></li>
							{:else}
								<li><strong>Cek emas</strong><span>{lm ? 'Satu kali dengan XRF dan PMV, tanpa dipotong' : 'Magnet, berat, XRF dan uji air'}</span></li>
								{#if !lm}<li><strong>Persetujuan potong</strong><span>Bila perhiasan perlu dipotong untuk diperiksa</span></li>
								<li><strong>Validasi emas</strong><span>Pemeriksaan ulang untuk kadar final</span></li>{/if}
								<li><strong>Tinjau & akad</strong><span>Harga final, dokumen dan tanda tangan</span></li>
							{/if}
						</ol>
					</div>
					<ChoicePanel questions={intake} />
				</div>
			{:else if money}
				<div class="done">
					<!-- Buying logam mulia: the bought bars on a tray; once Finance confirms, they lift and the bars are ready to hand over. -->
					{#if handoverBars.length}<div class="done-tray"><LmTray lines={handoverBars} scale={3.4} tall={210} tone={money.paid ? 'ok' : 'gold'} lift={money.paid} /></div>
					{:else}<span class="done-mark"><QueueIcon name="check" /></span>{/if}
					<h1>{handoverBars.length && money.paid ? 'LM Anda siap diserahkan' : greetingName ? `Terima kasih, ${greetingName}` : 'Terima kasih'}</h1>
					<p role="status">{[now?.title, now?.detail].filter(Boolean).join(' ')}</p>
					<ol class="progress">
						<li class="ok">Rincian disetujui dan ditandatangani{money.method ? ` · ${paymentMethodForCustomer(money.method, money.intent === 'customer_sells')}` : ''}</li>
						<li class:ok={money.paid} class:now={!money.paid}>{money.paid ? (money.intent === 'customer_buys' ? 'Pembayaran Anda sudah diterima' : 'Pembayaran kepada Anda sudah dilakukan') : (money.intent === 'customer_buys' ? 'Menunggu pembayaran Anda dikonfirmasi' : 'Safar sedang memproses pembayaran kepada Anda')}</li>
						<li class:now={money.paid}>Petugas menyelesaikan pelayanan</li>
					</ol>
					{#if money.intent === 'customer_buys' && money.method === 'transfer' && money.account && !money.paid}
						<section class="transfer-to" aria-label="Rekening tujuan transfer">
							<h2>Transfer ke rekening Safar Gold</h2>
							<dl><div><dt>Bank</dt><dd>{money.account.bank}</dd></div><div><dt>Nomor rekening</dt><dd class="account">{money.account.account}</dd></div><div><dt>Atas nama</dt><dd>{money.account.name}</dd></div><div><dt>Jumlah</dt><dd>{rupiah(money.total)}</dd></div></dl>
							<p>Tunjukkan bukti transfer kepada petugas setelah mentransfer.</p>
						</section>
					{:else if money.intent === 'customer_sells' && money.method === 'transfer' && money.payout}
						<!-- Signed: the account Safar pays to, masked, since the customer already checked it in full. -->
						<section class="transfer-to" aria-label="Rekening tujuan Anda">
							<h2>{money.paid ? 'Ditransfer ke rekening Anda' : 'Akan ditransfer ke rekening Anda'}</h2>
							<dl><div><dt>Bank</dt><dd>{money.payout.bank}</dd></div><div><dt>Nomor rekening</dt><dd class="account">{money.payout.account}</dd></div><div><dt>Atas nama</dt><dd>{money.payout.name}</dd></div></dl>
						</section>
					{/if}
				</div>
			{:else if buying}
				<div class="title"><h1>{stage === 'inspection' ? 'Barang pilihan Anda' : 'Tinjau barang pilihan Anda'}</h1>{#if now}<p role="status">{now.title}</p>{/if}</div>
				{#if declinedAgreement}<p class="note declined" role="status">Jawaban Anda tercatat: tidak setuju atas rincian versi {declinedAgreement.version}. Transaksi belum dilanjutkan; petugas akan membahasnya kembali bersama Anda.</p>{/if}
				{#if view.items.length === 0}<p class="empty">Belum ada barang yang dipilih. Barang pilihan Anda tampil di sini setelah dicatat petugas.</p>
				{:else}
					{@const amounts = view.purchase?.amounts ?? []}
					{@const priced = view.items.length > 0 && view.items.every((_, index) => amounts[index])}
					<div class:split={priced}>
						<ul class="picked">{#each view.items as item, index (index)}<li>{#if item.lm_weight}<i class="picked-bar"><LmBar weight={item.lm_weight} scale={2} maxHeight={48} /></i>{:else}<span>{index + 1}</span>{/if}{item.description}<strong class="price">{amounts[index] ? rupiah(amounts[index]!) : 'Harga dari petugas'}</strong></li>{/each}</ul>
						{#if priced}<div class="act"><TotalCard label="Perkiraan yang Anda bayar" amount={amounts.reduce((sum, value) => sum + BigInt(value ?? '0'), 0n).toString()} note={`${view.items.length} jenis barang`} /><p class="hint">Harga mengikuti Harga acuan. Rincian final tampil di layar ini untuk Anda setujui.</p></div>{/if}
					</div>
				{/if}
			{:else}
				<div class="title">
					<h1>{stage === 'validation' ? 'Emas Anda sedang divalidasi' : stage === 'inspection' ? 'Emas Anda sedang diperiksa' : 'Hasil pemeriksaan emas Anda'}</h1>
					<p role="status">{view.items.length ? `${view.items.length} barang · ${doneCount} selesai ${validationShown ? 'divalidasi' : 'diperiksa'}` : view.removed?.length ? `${view.removed.length} barang dikeluarkan dari transaksi` : now?.title}</p>
				</div>
				{#if declinedCut && stage !== 'review'}<p class="note declined" role="status">Jawaban Anda tercatat: tidak setuju atas tindakan pada {declinedCut}. Tindakan itu tidak dilakukan; petugas akan menjelaskan pilihan berikutnya.</p>{/if}
				{#if view.items.length === 0}
					<p class="empty">{view.removed?.length ? 'Barang yang diperiksa tidak dapat dilanjutkan ke transaksi. Petugas akan menjelaskan langkah berikutnya.' : 'Belum ada barang yang dicatat. Barang Anda tampil di sini setelah dicatat petugas.'}</p>
				{:else}
					<ItemResults {rows} {lm} validation={validationShown} current={stage === 'review' ? -1 : focusIndex} />
					{#if stage === 'review'}
						<p class="note" role="status">{declinedAgreement ? `Jawaban Anda tercatat: tidak setuju atas rincian versi ${declinedAgreement.version}. Transaksi belum dilanjutkan; petugas akan membahasnya kembali bersama Anda.` : rows.every((row) => row.rejected) ? 'Barang ini tidak dapat Safar beli. Petugas akan menjelaskan hasilnya dan langkah berikutnya.' : 'Petugas sedang menyiapkan rincian harga. Rinciannya tampil di layar ini untuk Anda setujui.'}</p>
					{:else if focus}
						<CheckStrip item={focus.description} checks={strip} />
						<div class="work">
							<section class="photo-card" aria-label="Foto barang">
								<header><h2>Foto barang</h2><span>{focus.description}</span></header>
								{#if focus.photos.length}
									<button type="button" class="photo-fill" onclick={() => openPhoto(focus.photos[0], `Foto ${focus.description}`)} aria-label="Perbesar foto {focus.description}"><img src="/pelanggan/foto/{focus.photos[0]}" alt="" /></button>
								{:else}<div class="photo-fill empty-photo"><span>Foto belum diambil</span></div>{/if}
							</section>
							<DevicePanel title={device && device.item_index === focusIndex ? device.label : waiting && waiting.item_index === focusIndex ? kind[waiting.kind] : 'Alat pemeriksaan'} state={deviceState} bar={lm}>
								{#if device?.stream}
									<CameraStream address={{ base: device.stream.url, name: device.stream.name, token: device.stream.token }} area={fullPicture ? null : device.stream.area ?? null} label={`Siaran langsung ${device.label}`} />
									{#if device.stream.area}<button type="button" class="picture-toggle" aria-pressed={fullPicture} onclick={() => (fullPicture = !fullPicture)}>{fullPicture ? 'Perbesar layar alat' : 'Lihat gambar penuh'}</button>{/if}
								{/if}
							</DevicePanel>
							{#if fixed}
								<DevicePanel title={`${phaseResult(fixed.phase)} · ${fixed.title}`} state={{ kind: 'fixed', settled: lm || fixed.phase === 'validation', value: fixed.value, photo: `/pelanggan/foto/${fixed.photo}`, area: fixed.area, refused: fixed.value === pmvMismatch }} onPhoto={() => openPhoto(fixed.photo, `Foto hasil: ${fixed.title}, ${focus.description}`)} />
							{:else}
								<DevicePanel title={phaseResult(focusPhase)} state={{ kind: 'idle', text: 'Hasil dan fotonya tampil di sini setelah dicatat petugas.' }} />
							{/if}
						</div>
					{/if}
				{/if}
				{#if view.removed?.length}
					<section class="removed" aria-labelledby="removed-title">
						<h2 id="removed-title">Dikeluarkan dari transaksi</h2>
						<ul>{#each view.removed as item, index (index)}<li><strong>{item.description}</strong><span class="reason">{item.reason}</span>{#if item.results.length}<span class="result">{item.results.join(' · ')}</span>{/if}</li>{/each}</ul>
					</section>
				{/if}
			{/if}
		{:else if review?.reviewed}
			<div class="notice">
				<span class="done-mark"><QueueIcon name="check" /></span>
				<h1>Terima kasih</h1>
				<p role="status">Penilaian Anda sudah kami terima. Terima kasih telah berkunjung ke Safar Gold.</p>
				<p class="documents">{documentsNote(review.whatsapp)}</p>
			</div>
		{:else if review}
			<article class="ask review">
				<h1>Bagaimana pelayanan kami hari ini?</h1>
				<p class="lead">Pelayanan nomor {ticketNumber(review.lane, review.number)} oleh {review.cs_name} sudah selesai. Penilaian Anda membantu kami memperbaiki pelayanan.</p>
				<p class="documents">{documentsNote(review.whatsapp)}</p>
				{#if form?.reviewMessage}<p class="error" role="alert">{form.reviewMessage}</p>{/if}
				<form method="POST" action="?/review">
					<input type="hidden" name="ticketId" value={review.ticket_id} />
					{#each aspects as [field, name, hint] (field)}
						<fieldset class="aspect"><legend>{name} <span>{hint}</span></legend>
							<div class="ratings">
								{#each ratings as [value, label] (value)}
									<label class:chosen={scores[field] === String(value)}><input type="radio" name={field} value={String(value)} bind:group={scores[field]} /><strong>{value}</strong><span>{label}</span></label>
								{/each}
							</div>
						</fieldset>
					{/each}
					<label class="comment-label" for="review-comment">Catatan</label>
					<textarea id="review-comment" name="comment" rows="3" maxlength="500" bind:value={comment}></textarea>
					<div class="buttons">
						<button class="primary" disabled={!scored} aria-describedby={scored ? undefined : 'rating-hint'}>Kirim penilaian</button>
						<button class="secondary" name="skip" value="yes" formnovalidate>Lewati</button>
					</div>
					{#if !scored}<p class="why" id="rating-hint">Pilih nilai 1 sampai 5 untuk Pelayanan, Kecepatan dan Penampilan.</p>{/if}
				</form>
			</article>
		{:else if cancelled}
			<div class="notice">
				<h1>Terima kasih telah berkunjung</h1>
				<p role="status">Pelayanan nomor {ticketNumber(cancelled.lane, cancelled.number)} tidak dilanjutkan. Pastikan semua barang Anda sudah Anda terima kembali sebelum meninggalkan meja.</p>
			</div>
		{:else if data.desk}
			<div class="notice idle">
				<h1>Selamat datang di Safar Gold</h1>
				<p class="desk">{data.desk}</p>
				<p role="status">Silakan duduk. Petugas akan segera melayani Anda, dan informasi pelayanan tampil di layar ini.</p>
			</div>
		{:else}
			<div class="notice">
				<h1>Tablet belum ditempatkan</h1>
				<p role="status">Tablet ini belum terhubung ke meja pelayanan. Hubungi admin Safar Gold.</p>
			</div>
		{/if}
	</main>
</div>

{#snippet earlier()}
	<!-- The signature drawn earlier in this session, shown as it will stand on this document. -->
	<div class="earlier"><SignatureImage value={view?.session_signature ?? null} label="Tanda tangan Anda di sesi ini" />
		<p>Tanda tangan yang sudah Anda bubuhkan di sesi ini. Pilih Tanda tangan ulang bila ingin menggantinya.</p></div>
{/snippet}

{#snippet decline(next: string, blocked: boolean, why: string, go: () => void)}
	{#if declining === 'agreement'}
		<div class="confirm-decline" role="group" aria-labelledby="agreement-decline-title"><p id="agreement-decline-title"><strong>Yakin tidak setuju?</strong> Transaksi ini tidak dilanjutkan dan petugas akan membahasnya kembali bersama Anda. Jawaban tidak dapat diubah setelah dikirim.</p>
			<div class="buttons"><button class="secondary" type="button" onclick={() => { declining = null; }}>Kembali</button><button class="refuse" name="decision" value="decline">Ya, saya tidak setuju</button></div></div>
	{:else}
		<div class="buttons"><button type="button" class="primary" disabled={blocked} onclick={go}>{next}</button><button class="secondary" type="button" onclick={() => { declining = 'agreement'; }}>Tidak setuju</button></div>
		{#if blocked && why}<p class="why">{why}</p>{/if}
	{/if}
{/snippet}

<dialog class="photo-view" bind:this={photoDialog} onclose={() => { shown = null; }} aria-label={shown?.label ?? 'Foto'}>
	{#if shown}<img src="/pelanggan/foto/{shown.id}" alt={shown.label} />{/if}
	<form method="dialog"><button class="secondary">Tutup</button></form>
</dialog>
<dialog bind:this={staffDialog} oncancel={(event) => { event.preventDefault(); closeStaff(); }} aria-labelledby="staff-title">
	<form onsubmit={(event) => { event.preventDefault(); void signOut(); }}>
		<h2 id="staff-title">Keluar dari tablet</h2>
		<p>Khusus petugas. Masukkan kata sandi akun tablet ini untuk mengakhiri sesi perangkat. Setelah keluar, tablet perlu masuk kembali agar dapat menampilkan pelayanan.</p>
		<div class="dialog-field"><PasswordInput label="Kata sandi tablet" bind:value={staffPassword} required disabled={signingOut} /></div>
		{#if staffError}<p class="error" role="alert">{staffError}</p>{/if}
		<div class="dialog-actions"><button type="button" class="secondary" disabled={signingOut} onclick={closeStaff}>Batal</button><button type="submit" class="primary" disabled={signingOut || !staffPassword}>{signingOut ? 'Memproses…' : 'Keluar dari tablet'}</button></div>
	</form>
</dialog>

<style>
	/* Tied to this page being on screen: after a client-side move its stylesheet stays, and must not colour the next page. */
	:global(body:has(.tablet-ui)) { margin: 0; background: #faf8f3; }
	.page { display: flex; flex-direction: column; }
	main { display: grid; align-content: start; gap: 18px; width: 100%; max-width: 1440px; margin: 0 auto; padding: 22px clamp(16px, 2.5vw, 32px) 40px; }
	.centered main { flex: 1; align-content: center; justify-items: center; }
	header.bare { display: flex; justify-content: space-between; align-items: center; padding: 12px clamp(16px, 2.5vw, 32px); border-bottom: 1px solid var(--t-line); }
	.brand { display: flex; align-items: center; gap: 12px; } .brand img { width: 36px; height: 36px; object-fit: contain; }
	.brand strong { color: var(--t-ink); font: 700 1.2rem var(--t-serif); }
	.staff-button { display: grid; place-items: center; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 10px; background: transparent; color: var(--t-quiet); cursor: pointer; }
	.staff-button:hover { background: var(--t-tint); color: var(--t-ink); } .staff-button :global(svg) { width: 20px; height: 20px; }
	h1 { margin: 0; color: var(--t-ink); font: 700 clamp(1.7rem, 2.6vw, 2.2rem)/1.15 var(--t-serif); letter-spacing: -.01em; text-wrap: balance; }
	h2 { margin: 0; color: var(--t-ink); font: 700 1.15rem/1.25 var(--t-serif); }
	p { margin: 0; line-height: 1.55; }
	.lead { max-width: 52ch; color: var(--t-muted); font-size: 1.1rem; line-height: 1.6; }
	.hint, .title p, .note { color: var(--t-muted); }
	.picture-toggle { min-height: 48px; margin-top: 10px; padding: 10px 18px; border: 1px solid var(--t-line); border-radius: 12px; background: var(--t-card); color: var(--t-gold-ink); font: inherit; font-weight: 650; cursor: pointer; }
	.picture-toggle:focus-visible { outline: 3px solid var(--t-gold-ink); outline-offset: 2px; }
	.note.declined, .note.fix-asked { margin-bottom: 16px; }
	.note { padding: 14px 18px; border: 1px solid var(--t-line); border-radius: var(--t-radius); background: var(--t-card); }
	.card { padding: 22px 24px; border: 1px solid var(--t-line); border-radius: 18px; background: var(--t-card); }
	.title { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 6px 20px; }
	.removed { margin-top: 16px; padding: 16px 20px; border: 1px solid var(--t-line); border-radius: var(--t-radius); background: var(--t-card); }
	.removed h2 { margin: 0 0 8px; color: var(--t-ink); font-size: 1rem; font-weight: 700; }
	.removed ul { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
	.removed li { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; padding-top: 8px; border-top: 1px solid var(--t-line); }
	.removed li:first-child { padding-top: 0; border-top: 0; }
	.removed .reason { padding: 2px 10px; border-radius: 999px; background: var(--t-tint); color: var(--t-text); font-size: .85rem; font-weight: 600; }
	.removed .result { flex-basis: 100%; color: var(--t-muted); font-size: .9rem; }
	.empty { padding: 20px 24px; border: 1px solid var(--t-line); border-radius: var(--t-radius); background: var(--t-card); color: var(--t-muted); }
	/* Idle, offline and thank-you screens: one centred message. */
	.notice { display: grid; justify-items: center; gap: 16px; max-width: 760px; text-align: center; }
	.notice h1 { font-size: clamp(2.2rem, 4.6vw, 3.6rem); }
	.notice p { max-width: 42ch; color: var(--t-muted); font-size: clamp(1.1rem, 1.8vw, 1.3rem); text-wrap: balance; }
	.notice p.state-time { font-size: 1rem; }
	.state-icon, .done-mark { display: grid; place-items: center; width: 72px; height: 72px; border-radius: 50%; background: var(--t-tint); color: var(--t-gold-ink); }
	.done-mark { background: var(--t-ok-soft); color: var(--t-ok); }
	.state-icon :global(svg), .done-mark :global(svg) { width: 34px; height: 34px; }
	.idle .desk { padding: 10px 28px; border: 1px solid #c7a65d; border-radius: 999px; background: var(--t-card); color: var(--t-ink); font-size: clamp(1.2rem, 2.2vw, 1.6rem); font-weight: 700; }
	.notice p.documents, .review p.documents { color: var(--t-muted); font-size: 1rem; }
	/* Welcome: the greeting and what will happen on the left, the CS's questions on the right. */
	.welcome { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(360px, .9fr); gap: clamp(24px, 4vw, 56px); padding-top: 12px; }
	.hello { display: grid; align-content: start; gap: 16px; }
	.hello h1 { font-size: clamp(2.4rem, 4.4vw, 3.6rem); } .hello h1 span { display: block; color: var(--t-gold-ink); }
	.hello h2 { margin-top: 10px; color: var(--t-muted); font: 700 .95rem var(--t-sans); }
	.journey { display: grid; margin: 0; padding: 0; list-style: none; counter-reset: step; }
	.journey li { display: grid; grid-template-columns: 36px 1fr; column-gap: 14px; padding: 12px 0; border-top: 1px solid var(--t-line); counter-increment: step; }
	.journey li::before { content: counter(step); grid-row: span 2; display: grid; place-items: center; width: 32px; height: 32px; border-radius: 50%; background: var(--t-ink); color: #fff; font-size: .9rem; font-weight: 700; }
	.journey strong { color: var(--t-ink); } .journey span { color: var(--t-muted); font-size: .92rem; }
	/* Checks: photo, the device in use and the latest fixed result side by side. */
	.work { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr) minmax(0, 1fr); gap: 16px; min-height: 300px; }
	.photo-card { display: grid; grid-template-rows: auto 1fr; border: 1px solid var(--t-line); border-radius: var(--t-radius); background: var(--t-card); overflow: hidden; }
	.photo-card header { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 12px 16px; border-bottom: 1px solid var(--t-line); }
	.photo-card h2 { font: 700 1rem var(--t-sans); } .photo-card header span { color: var(--t-muted); font-size: .85rem; }
	.photo-fill { display: grid; place-items: center; width: 100%; min-height: 220px; padding: 0; border: 0; background: var(--t-tint); cursor: zoom-in; }
	.photo-fill img { width: 100%; height: 100%; object-fit: cover; }
	.empty-photo { cursor: default; background: repeating-linear-gradient(135deg, #f3eee3 0 12px, #efe8da 12px 24px); color: var(--t-muted); font-weight: 600; }
	.picked { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
	.picked li { display: flex; align-items: center; gap: 14px; padding: 16px 20px; border: 1px solid var(--t-line); border-radius: var(--t-radius); background: var(--t-card); color: var(--t-ink); font-size: 1.15rem; font-weight: 700; }
	.picked-bar { display: flex; align-items: flex-end; justify-content: center; width: 52px; height: 60px; padding-bottom: 6px; border-radius: 10px; background: var(--t-tint); font-style: normal; flex: none; }
	.done-tray { width: min(100%, 640px); }
	.picked .price { margin-left: auto; color: var(--t-ink); font-variant-numeric: tabular-nums; white-space: nowrap; }
	.picked span { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 50%; background: var(--t-tint); color: var(--t-muted); font-size: .9rem; }
	/* Questions: reading on the left, the decision on the right and held in view. */
	.ask { display: grid; gap: 16px; width: 100%; }
	.ask.narrow, .ask.review { max-width: 860px; margin: 0 auto; }
	.split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(360px, 440px); align-items: start; gap: clamp(20px, 3vw, 40px); }
	.read { display: grid; align-content: start; gap: 16px; }
	.act { position: sticky; top: 92px; display: grid; gap: 14px; }
	.act.card { gap: 12px; }
	.act form { display: grid; gap: 12px; }
	.facts { display: flex; flex-wrap: wrap; gap: 8px 36px; margin: 0; }
	.facts dt { color: var(--t-muted); font-size: .85rem; } .facts dd { margin: 2px 0 0; color: var(--t-ink); font-weight: 700; }
	.reading { max-height: min(18em, 42dvh); overflow-y: auto; overscroll-behavior: contain; padding: 18px 20px; border: 1px solid var(--t-line); border-radius: var(--t-radius); background: var(--t-card); font-size: 1.1rem; line-height: 1.65; white-space: pre-wrap; overflow-wrap: anywhere; }
	.reading + .read-more { display: none; color: var(--t-gold-ink); font-weight: 600; }
	.reading:global([data-overflow='more']) + .read-more { display: block; }
	.identity { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); gap: 12px 32px; margin: 0; padding: 18px 20px; border: 1px solid var(--t-line); border-radius: var(--t-radius); background: var(--t-card); }
	.identity dt { color: var(--t-muted); font-size: .9rem; } .identity dd { margin: 2px 0 0; color: var(--t-ink); font-size: 1.2rem; font-weight: 700; overflow-wrap: anywhere; }
	.identity .account-number { font-variant-numeric: tabular-nums; } .identity dd small { display: block; margin-top: 2px; color: var(--t-muted); font-size: .9rem; font-weight: 400; }
	fieldset { margin: 14px 0 0; padding: 0; border: 0; } legend { margin-bottom: 10px; color: var(--t-ink); font-size: 1.15rem; font-weight: 700; }
	.consent-text { margin-bottom: 12px; color: var(--t-text); white-space: pre-wrap; }
	.choices { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
	.choices.fields { grid-template-columns: repeat(3, minmax(0, 1fr)); }
	.choices label { display: flex; align-items: center; gap: 14px; min-height: 64px; padding: 12px 18px; border: 1px solid #d8ccb3; border-radius: 12px; background: var(--t-card); color: var(--t-ink); font-size: 1.15rem; font-weight: 700; cursor: pointer; }
	.choices label.chosen { border-color: var(--t-ink); background: var(--t-ink); color: #fff; }
	.choices input { flex: none; width: 24px; height: 24px; margin: 0; accent-color: var(--t-gold); }
	.choices label:has(input:focus-visible), .declare:has(input:focus-visible), .ratings label:has(input:focus-visible) { outline: 3px solid var(--t-gold-ink); outline-offset: 3px; }
	.decision { margin-top: 10px; padding: 12px 16px; border-radius: 10px; background: var(--t-tint); color: var(--t-ink); }
	/* The transaction: details, the akad, then the signature. */
	.agreement { display: grid; gap: 14px; }
	.lines { width: 100%; border-collapse: collapse; }
	.lines th { padding: 10px 8px; border-bottom: 1px solid var(--t-line); color: var(--t-muted); font-size: .8rem; text-align: left; }
	.lines td { padding: 12px 8px; border-bottom: 1px solid var(--t-line); vertical-align: top; }
	.lines .name { color: var(--t-ink); font-weight: 700; overflow-wrap: anywhere; } .lines .basis { color: var(--t-muted); }
	.lines .adjusted { display: block; margin-top: 2px; color: var(--t-muted); font-size: 0.8em; font-weight: 400; }
	.lines .num { text-align: right; white-space: nowrap; } .lines td.num { color: var(--t-ink); font-weight: 700; }
	.lines tfoot th { color: var(--t-ink); font-size: 1rem; font-weight: 600; } .lines tfoot td.num { font-weight: 600; }
	.lines tfoot .discount th, .lines tfoot .discount td.num { color: #2f6b45; }
	.lines tfoot .net th, .lines tfoot .net td.num { border-bottom: 0; font-weight: 800; }
	.pay-line { color: var(--t-muted); } .pay-line strong { color: var(--t-ink); }
	.akad { padding: 28px 32px; }
	.declaration { display: grid; gap: 10px; padding: 16px; border: 1px solid var(--t-line); border-radius: 12px; background: var(--t-card); }
	.declaration h2 { margin: 0; color: var(--t-ink); font-size: 1rem; font-weight: 700; }
	.declaration > p { margin: 0; color: var(--t-text); line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; }
	.declare { display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 10px 14px; border: 1px solid #d8ccb3; border-radius: 10px; background: var(--t-paper); color: var(--t-ink); font-weight: 700; cursor: pointer; }
	.declare.chosen { border-color: var(--t-ink); box-shadow: inset 0 0 0 1px var(--t-ink); }
	.declare input { flex: none; width: 24px; height: 24px; margin: 0; accent-color: var(--t-gold); }
	.reading-now { display: flex; align-items: center; gap: 10px; color: var(--t-ok); font-weight: 700; }
	.pulse { width: 10px; height: 10px; border-radius: 50%; background: var(--t-ok); animation: pulse 1.4s ease-in-out infinite; }
	.sign { display: grid; gap: 16px; width: 100%; max-width: 1080px; margin: 0 auto; }
	.sign-head { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 8px 20px; }
	.sign-head p { color: var(--t-muted); } .sign-head strong { color: var(--t-ink); }
	.pad :global(.signature) { max-width: 900px; margin: 0 auto; }
	.earlier { display: grid; gap: 10px; justify-items: center; }
	.earlier :global(svg) { width: min(100%, 900px); border-color: var(--t-line); border-radius: 12px; }
	.earlier p { color: var(--t-muted); text-align: center; }
	.signer { display: flex; justify-content: space-between; gap: 12px; margin-top: 10px; padding-top: 10px; border-top: 1px dashed var(--t-line); color: var(--t-muted); } .signer strong { color: var(--t-ink); }
	.sign-buttons { grid-template-columns: 1fr 2fr; }
	/* Buttons: gold for the next step, ivory for going back, dark red only to confirm a refusal. */
	.buttons { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
	.act .buttons { grid-template-columns: 3fr 2fr; }
	button { min-height: 60px; padding: 12px 20px; border: 1px solid transparent; border-radius: 12px; font: 700 1.1rem var(--t-sans); cursor: pointer; }
	.primary { background: var(--t-gold); color: var(--t-ink); } .primary:hover:not(:disabled) { background: #b78310; }
	.primary.wide { width: 100%; margin-top: 20px; }
	.secondary { border-color: #cfc5b1; background: var(--t-card); color: var(--t-ink); } .secondary:hover:not(:disabled) { background: var(--t-tint); }
	button.refuse { background: #8e2a1e; color: #fff; } button.refuse:hover { background: #a3362a; }
	button.link { justify-self: center; min-height: 44px; padding: 6px 12px; border: 0; background: none; color: var(--t-muted); font-size: 1rem; text-decoration: underline; text-underline-offset: 3px; }
	button:disabled { opacity: .45; cursor: not-allowed; }
	button:active:not(:disabled) { transform: scale(.99); }
	.why { color: var(--t-gold-ink); font-size: .95rem; font-weight: 600; }
	.error { padding: 12px 16px; border: 1px solid #dca8a8; border-radius: 10px; background: #fff7f7; color: #8e1e1e; }
	.confirm-decline { display: grid; gap: 14px; padding: 16px 18px; border: 1px solid #d9b4a6; border-radius: 12px; background: #fdf4f0; }
	.confirm-decline p { color: #4a2a20; }
	/* After the signature: where the money stands. */
	.done { display: grid; justify-items: center; gap: 16px; max-width: 640px; margin: 32px auto 0; text-align: center; }
	.done h1 { font-size: clamp(2.2rem, 4vw, 3rem); } .done > p { color: var(--t-muted); font-size: 1.15rem; }
	.progress { display: grid; gap: 10px; width: 100%; margin: 8px 0 0; padding: 18px 22px; border: 1px solid var(--t-line); border-radius: 16px; background: var(--t-card); list-style: none; text-align: left; }
	.progress li { display: flex; align-items: center; gap: 10px; color: var(--t-quiet); font-weight: 600; }
	.transfer-to { display: grid; gap: 10px; width: 100%; padding: 18px 22px; border: 1px solid var(--t-gold); border-radius: 16px; background: var(--t-gold-soft); text-align: left; }
	.transfer-to h2 { margin: 0; color: var(--t-ink); font: 700 1.2rem/1.2 var(--t-serif); }
	.transfer-to dl { display: grid; gap: 8px; margin: 0; } .transfer-to dl div { display: flex; justify-content: space-between; gap: 16px; }
	.transfer-to dt { color: var(--t-muted); font-weight: 600; } .transfer-to dd { margin: 0; color: var(--t-ink); font-weight: 700; text-align: right; }
	.transfer-to .account { font-size: 1.35rem; letter-spacing: .04em; } .transfer-to p { margin: 0; color: var(--t-text); }
	.progress li::before { content: ''; flex: none; width: 12px; height: 12px; border: 2px solid currentColor; border-radius: 50%; }
	.progress li.ok { color: var(--t-ok); } .progress li.ok::before { background: currentColor; }
	.progress li.now { color: var(--t-gold-ink); } .progress li.now::before { border-color: var(--t-gold); background: var(--t-gold); animation: pulse 1.4s ease-in-out infinite; }
	/* Review after the service. */
	.ratings { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; }
	.aspect + .aspect { margin-top: 18px; }
	.aspect legend span { display: block; margin-top: 2px; color: var(--t-muted); font-size: .95rem; font-weight: 500; }
	.ratings label { position: relative; display: grid; justify-items: center; align-content: center; gap: 4px; min-height: 84px; padding: 12px 8px; border: 1px solid #d8ccb3; border-radius: 12px; background: var(--t-card); color: var(--t-ink); text-align: center; cursor: pointer; }
	.ratings label strong { font-size: clamp(1.8rem, 3vw, 2.4rem); line-height: 1; }
	.ratings label span { font-size: 1rem; font-weight: 600; }
	.ratings label.chosen { border-color: var(--t-ink); background: var(--t-ink); color: #fff; }
	.ratings input { position: absolute; opacity: 0; pointer-events: none; }
	.comment-label { display: block; margin: 20px 0 8px; color: var(--t-ink); font-size: 1.1rem; font-weight: 700; }
	textarea { width: 100%; padding: 14px 16px; border: 1px solid #d8ccb3; border-radius: 12px; background: var(--t-card); color: var(--t-text); font: inherit; font-size: 1.1rem; line-height: 1.5; resize: vertical; }
	.review .buttons { margin-top: 16px; }
	dialog { width: min(440px, calc(100% - 32px)); padding: 28px; border: 1px solid #e0d5c1; border-radius: 16px; background: #fffcf6; color: #202b3a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	dialog::backdrop { background: rgb(15 23 35 / .6); }
	dialog h2 { margin-bottom: 10px; } dialog p { font-size: 1rem; color: #475467; }
	.dialog-field { margin-top: 18px; }
	.dialog-actions { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 10px; margin-top: 22px; }
	.dialog-actions button { min-height: 48px; padding: 10px 18px; font-size: 1rem; }
	dialog .primary { background: #c89116; color: #182332; } dialog .secondary { border-color: #cfc5b1; background: #fff; color: #182332; }
	dialog.photo-view { width: min(960px, calc(100% - 32px)); padding: 16px; }
	.photo-view img { display: block; width: 100%; max-height: 72vh; object-fit: contain; border-radius: 10px; background: #f6f1e6; }
	.photo-view form { display: flex; justify-content: flex-end; margin-top: 12px; }
	@keyframes pulse { 50% { opacity: .35; } }
	@media (max-width: 1100px) { .welcome, .split { grid-template-columns: 1fr; } .act { position: static; } }
	@media (max-width: 960px) { .work { grid-template-columns: 1fr 1fr; } .work > :global(:last-child) { grid-column: 1 / -1; } }
	@media (max-width: 700px) {
		.work { grid-template-columns: 1fr; }
		.buttons, .sign-buttons, .choices, .choices.fields { grid-template-columns: 1fr; }
		.ratings { gap: 8px; } .ratings label { min-height: 76px; } .ratings label span { font-size: .85rem; }
	}
</style>
