<script lang="ts">
	import '#lib/admin-workspace.css';
	import { getContext, setContext } from 'svelte';
	const confirmAction = getContext<(message: string) => Promise<boolean>>('safar-admin-confirm');
	import { onMount, tick } from 'svelte';
	import { REMIND_SECONDS, callRefusalText, callSummary, waitedSeconds } from '../../../lib/queue-call';
	import { goto } from '$app/navigation';
	const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
	import { cancelReasons, discoverySources, goldOrigins, goldOwnerships, joinChoice, legacyDiscoverySources, maxDetailLength, other, pmvMismatchReason, splitChoice, storedDiscoverySources } from '../../../lib/intake-options';
	import ServiceItems from './ServiceItems.svelte';
	import DeskAssignment from './DeskAssignment.svelte';
	import QueueHistory from './QueueHistory.svelte';
	import OrderDraft from './OrderDraft.svelte';
	import ReferencePrices from './ReferencePrices.svelte';
	import ServiceStage from './ServiceStage.svelte';
	import CustomerIdentity from './CustomerIdentity.svelte';
	import CustomerDetailSheet from '../CustomerDetailSheet.svelte';
	import CustomerSessionSearch from './CustomerSessionSearch.svelte';
	import CustomerPayout from './CustomerPayout.svelte';
	import StepHeading, { type StepStatus } from './StepHeading.svelte';
	import type { DisplayStage } from '../../../lib/service-stage';
	import type { TransactionState } from './TransactionDetail.svelte';
	import { rememberClosedService } from '../../../lib/closed-service';
	import { provideSessionCompleted, provideSessionReadonly } from '../../../lib/session-readonly';
	let { data } = $props();
	type Lane = 'lm' | 'perhiasan';
	type Ticket = { id: string; lane: Lane; number: number; service_date: string; status: 'waiting' | 'called' | 'absent' | 'cancelled'; call_name?: string | null; issued_time?: string | null; service_cancelled?: boolean; service_completed?: boolean; can_open_service: boolean; can_start_service: boolean; can_change_absence: boolean; session_started?: boolean | null; recall_count?: number | null; called_seconds_ago?: number | null; is_next?: boolean | null };
	// A cancelled or completed service is over: no recall, no ticket print, the session opens read-only.
	const ended = (ticket: Ticket) => Boolean(ticket.service_cancelled || ticket.service_completed);
	type ServiceSession = { ticket_id: string; lane: Lane; number: number; service_date: string; cancelled?: boolean; completed?: boolean };
	type Intake = ServiceSession & { call_name: string | null; discovery_source: string | null; gold_ownership: string | null; gold_origin: string | null; purchase_place: string | null; purchase_year: number | null; item_count: number | null; intake_version: number; transaction_intent: string | null; cancelled_at: string | null; cancel_reason: string | null; completed_at: string | null };
	type PendingInspection = ServiceSession & { id: string; description: string; phase: string; kind: string; created_at: string };
	let tickets = $state<Ticket[]>([]);
	let historyTicket = $state<Ticket | null>(null);
	let historyDialog: HTMLDialogElement;
	let customerSheet = $state<CustomerDetailSheet>();
	// One shared "Lainnya" menu, placed with fixed coordinates so the scrolling table does not clip it.
	let moreFor = $state<Ticket | null>(null);
	let moreMenu = $state<HTMLDivElement>();
	let moreButton: HTMLButtonElement | null = null;
	let morePosition = $state<{ top: string | undefined; bottom: string | undefined; right: string }>({ top: undefined, bottom: undefined, right: '0px' });
	async function toggleMore(ticket: Ticket, event: MouseEvent) {
		if (moreFor?.id === ticket.id) { closeMore(); return; }
		moreButton = event.currentTarget as HTMLButtonElement;
		const box = moreButton.getBoundingClientRect();
		const right = `${Math.max(8, window.innerWidth - box.right)}px`;
		morePosition = window.innerHeight - box.bottom > 240 ? { top: `${box.bottom + 6}px`, bottom: undefined, right } : { top: undefined, bottom: `${window.innerHeight - box.top + 6}px`, right };
		moreFor = ticket;
		await tick();
		moreMenu?.querySelector<HTMLElement>('[role=menuitem]:not(:disabled)')?.focus();
	}
	function closeMore(returnFocus = false) { moreFor = null; if (returnFocus) moreButton?.focus(); }
	function menuKeys(event: KeyboardEvent) {
		if (event.key === 'Escape') { event.preventDefault(); closeMore(true); return; }
		if (event.key === 'Tab') { closeMore(); return; }
		if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
		event.preventDefault();
		const items = [...(moreMenu?.querySelectorAll<HTMLElement>('[role=menuitem]:not(:disabled)') ?? [])];
		const index = items.indexOf(document.activeElement as HTMLElement);
		items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
	}
	async function showHistory(ticket: Ticket) { closeMore(); historyTicket = ticket; await tick(); historyDialog.showModal(); }
	$effect(() => {
		if (!moreFor) return;
		const close = (event: Event) => { if (event.type !== 'pointerdown' || (!moreMenu?.contains(event.target as Node) && !moreButton?.contains(event.target as Node))) closeMore(); };
		window.addEventListener('pointerdown', close, true); window.addEventListener('scroll', close, true); window.addEventListener('resize', close);
		return () => { window.removeEventListener('pointerdown', close, true); window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close); };
	});
	let loading = $state(true);
	let saving = $state(false);
	let callingId = $state<string | null>(null);
	let message = $state('');
	let serviceMessage = $state('');
	let issued = $state<Ticket | null>(null);
	let pending = $state<{ id: string; lane: Lane } | null>(null);
	let pendingRecall = $state<{ requestId: string; ticketId: string } | null>(null);
	let pendingAbsence = $state<{ requestId: string; ticketId: string; action: 'absent' | 'restore' } | null>(null);
	let pendingCancellation = $state<{ requestId: string; ticketId: string; action: 'cancel' | 'restore' } | null>(null);
	let storageError = $state(false);
	let cursors = $state<(string | null)[]>([null]);
	let nextCursor = $state<string | null>(null);
	let sessions = $state<ServiceSession[]>([]);
	let sessionCursors = $state<(string | null)[]>([null]);
	// Sesi saya shows the five newest; the rest (and its pages) open on request, so the list does not repeat today's table.
	let showAllSessions = $state(false);
	let nextSessionCursor = $state<string | null>(null);
	let sessionsLoading = $state(true);
	let sessionsError = $state('');
	let searchDate = $state(''), searchLane = $state<Lane>('lm'), searchNumber = $state<number | undefined>();
	let searchResult = $state<ServiceSession | null>(null), searchDone = $state(false), searchBusy = $state(false), searchError = $state('');
	let inspections = $state<PendingInspection[]>([]), inspectionCursors = $state<(string | null)[]>([null]);
	let nextInspectionCursor = $state<string | null>(null), inspectionsLoading = $state(true), inspectionsError = $state('');
	let inspectionRequest = 0;
	const inspectionKinds: Record<string, string> = { magnet: 'Magnet', weight: 'Berat', water: 'Timbangan air', xrf: 'XRF', pmv: 'PMV' };
	let selected = $state<Intake | null>(null);
	let identityDirty = $state(false);
	let itemRevision = $state(0);
	// Actions that may move the service stage forward ask the stage strip to read it again at once.
	let stageRevision = $state(0);
	// Intake uses fixed options with an optional "Lainnya" detail; the stored value is the joined text.
	let sourceChoice = $state(''), sourceDetail = $state(''), ownershipChoice = $state(''), ownershipDetail = $state('');
	let originChoice = $state(''), originDetail = $state(''), purchasePlace = $state(''), purchaseYear = $state<number | undefined>(undefined);
	let source = $derived(joinChoice(sourceChoice, sourceDetail) ?? '');
	let ownership = $derived(joinChoice(ownershipChoice, ownershipDetail) ?? '');
	let origin = $derived(joinChoice(originChoice, originDetail) ?? '');
	// A source from the earlier list (P8) stays selectable, as itself, only on the session that holds it.
	const legacySource = $derived((legacyDiscoverySources as readonly string[]).includes(selected?.discovery_source ?? '') ? selected!.discovery_source! : null);
	// Legacy free text reads as "Lainnya: …"; compare against that so an untouched session is not marked unsaved.
	const normalized = (value: string | null, options: readonly string[]) => { const parts = splitChoice(value, options); return joinChoice(parts.choice, parts.detail) ?? ''; };
	let itemCount = $state<number | undefined>(undefined);
	let intent = $state('');
	let intentError = $state('');
	const intakeDirty = $derived(Boolean(selected && (source !== normalized(selected.discovery_source, storedDiscoverySources) || ownership !== normalized(selected.gold_ownership, goldOwnerships) || (itemCount ?? null) !== selected.item_count
		|| origin !== normalized(selected.gold_origin, goldOrigins) || purchasePlace.trim() !== (selected.purchase_place ?? '') || (purchaseYear ?? null) !== selected.purchase_year)));
	const intentDirty = $derived(Boolean(selected && intent !== (selected.transaction_intent ?? '')));
	let intakeBusy = $state(false);
	let intakeSaveError = $state('');
	let intakeError = $state('');
	// Cancelling a session the customer will not continue: reason required, the session then becomes read-only.
	// The open session is its own workspace: its steps as tabs, with stage, desk and prices beside them.
	// Cek emas and Validasi share one panel (items and inspection), which shows the phase of the tab.
	type SessionTab = 'customer' | 'items' | 'validation' | 'draft';
	// A buying session has no inspection, so its items tab is named after what it holds and has no validation.
	const buying = $derived(selected?.transaction_intent === 'customer_buys');
	// Logam mulia the customer sells is checked once, without cutting or validation (owner, 2026-12-25).
	const singleCheck = $derived(selected?.lane === 'lm' && !buying);
	const itemsLabel = $derived(buying ? 'Barang' : 'Cek emas');
	const sessionTabs: { id: SessionTab; label: string }[] = $derived([{ id: 'customer', label: 'Pelanggan' }, { id: 'items', label: itemsLabel }, ...(buying || singleCheck ? [] : [{ id: 'validation' as const, label: 'Validasi emas' }]), { id: 'draft', label: 'Tinjau & akad' }]);
	let tab = $state<SessionTab>('customer');
	$effect(() => { if ((buying || singleCheck) && tab === 'validation') tab = 'items'; });
	// Height of the session title bar; the tab row sticks right below it.
	let barHeight = $state(0);
	let customerName = $state('');
	let payoutDirty = $state(false), cancelOpen = $state(false), cancelChoice = $state(''), cancelDetail = $state(''), cancelError = $state('');
	// The reason is one of the fixed choices or "Lainnya: <detail>" (specs/modul-cs-pelanggan.md, bagian 7).
	// The form is a dialog in the middle of the screen, wherever the CS scrolled to (UAT 2026-12-25, T4). From the item
	// list, once every item was taken out, it opens with the reason when that is clear.
	async function openCancel(reason: string | null) {
		cancelOpen = true; cancelError = ''; cancelChoice = reason ?? '';
		await tick(); (document.querySelector<HTMLInputElement>('.cancel-reasons input:checked') ?? document.querySelector<HTMLInputElement>('.cancel-reasons input'))?.focus();
	}
	const modal = (node: HTMLDialogElement) => { node.showModal(); };
	function closeCancel() { if (intakeBusy) return; cancelOpen = false; cancelError = ''; }
	const cancelReason = $derived(cancelChoice === other ? (cancelDetail.trim() ? `${other}: ${cancelDetail.trim()}` : '') : cancelChoice);
	const customerDirty = $derived(identityDirty || payoutDirty || intakeDirty || intentDirty);
	// Pelanggan tab steps: their states for the step headings, and the required ones (purpose, identity, tablet
	// confirmation) counted in the save bar. Identity and confirmation report from the profile panel.
	const isCs = $derived(data.user.role === 'cs');
	let payoutShown = $state(false), identityComplete = $state(false), customerConfirmed = $state(false);
	const intentStatus = $derived<StepStatus>(intentDirty ? { label: 'Belum disimpan', tone: 'warn' } : selected?.transaction_intent ? { label: 'Lengkap', tone: 'ok' } : { label: 'Wajib · belum ditentukan', tone: 'warn' });
	const intakeStatus = $derived<StepStatus>(intakeDirty ? { label: 'Belum disimpan', tone: 'warn' } : { label: 'Opsional', tone: 'muted' });
	// Every tab after Pelanggan ends in the same bottom bar: where the work stands and one "Lanjut ke …" to the next tab.
	// It never locks; an unfinished step only says so (owner decision, UAT 24 December 2026). Tinjau & akad is last and has no next tab.
	let itemsProgress = $state<{ total: number; done: number | null } | null>(null);
	let stageNow = $state<{ key: DisplayStage | null; name: string } | null>(null);
	const itemsNext = $derived<SessionTab>(tab === 'items' && !buying && !singleCheck ? 'validation' : 'draft');
	const itemsBar = $derived.by<{ text: string; warn: boolean }>(() => {
		if (!itemsProgress) return { text: 'Memuat barang…', warn: false };
		const { total, done } = itemsProgress;
		if (buying) return total ? { text: `${total} barang dipilih.`, warn: false } : { text: 'Belum ada barang yang dipilih.', warn: true };
		if (!total) return { text: 'Belum ada barang yang dicatat.', warn: true };
		const verb = tab === 'validation' ? 'divalidasi' : 'dicek';
		if (done === null) return { text: `${total} barang dalam sesi.`, warn: false };
		return done >= total ? { text: `Semua barang selesai ${verb} (${total} barang).`, warn: false }
			: { text: `${done} dari ${total} barang selesai ${verb}. Lengkapi checklist setiap barang.`, warn: true };
	});
	// The hint follows the transaction itself (details, signature, Finance), so it never asks for a step already done (UAT 2026-12-25, T8).
	let transactionState = $state<TransactionState | null>(null);
	const draftHints: Record<TransactionState, string> = {
		not_ready: '', unsaved: 'Periksa rincian bersama pelanggan, lalu simpan.', ask_customer: 'Bacakan akad, lalu kirim ke tablet untuk ditandatangani.',
		waiting_customer: 'Menunggu pelanggan menandatangani di tablet.', declined: 'Pelanggan tidak setuju. Bahas kembali, lalu kirim ulang.', submit: 'Pelanggan sudah menandatangani. Ajukan ke Finance.',
		waiting_finance: 'Menunggu Finance mengonfirmasi pembayaran. Halaman ini diperbarui otomatis.', account_changed: 'Rekening pelanggan berubah. Kirim ulang persetujuan ke tablet.',
		paid: 'Pembayaran dikonfirmasi. Kirim invoice, lalu tekan Selesaikan pelayanan.', done: 'Pelayanan selesai.'
	};
	const draftBar = $derived(!stageNow ? 'Memuat tahap pelayanan…' : selected?.cancelled_at ? 'Pelayanan ini dibatalkan.' : (transactionState && draftHints[transactionState]) || `Tahap pelayanan: ${stageNow.name}. ${(buying ? 'Rincian ditinjau setelah barang dipilih.' : singleCheck ? 'Rincian ditinjau setelah pemeriksaan XRF dan PMV selesai.' : 'Lengkapi validasi dan kadar final setiap barang dulu.')}`);
	const requiredDone = $derived(Number(Boolean(selected?.transaction_intent) && !intentDirty) + Number(identityComplete) + Number(customerConfirmed));
	provideSessionReadonly(() => Boolean(selected?.cancelled_at || selected?.completed_at));
	provideSessionCompleted(() => { void leaveClosedService('completed'); });
	// A finished or cancelled service is left at once: a CS returns to the dashboard for the next number, an admin to the
	// list. The address is replaced, so neither a reload nor Back opens the closed session again.
	async function leaveClosedService(outcome: 'completed' | 'cancelled') {
		if (!selected) return;
		const label = number(selected);
		if (isCs) rememberClosedService({ ticket_id: selected.ticket_id, label, outcome });
		leaveSession();
		await tick(); // the session's forms are gone before the page asks about unsaved changes
		await goto(isCs ? '/admin' : '/admin/antrean', { replaceState: true }).catch(() => undefined);
		if (isCs) return;
		serviceMessage = `Pelayanan ${label} ${outcome === 'completed' ? 'selesai' : 'dibatalkan'}. Datanya tetap dapat dilihat dari Sesi saya.`;
		void loadSessions(sessionCursors); void loadPendingInspections([null]); void refresh();
		window.scrollTo({ top: 0 });
	}
	const cancelledAt = (value: string) => new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
	const storageKey = 'safar-queue-pending';
	const recallStorageKey = 'safar-queue-recall-pending';
	const absenceStorageKey = 'safar-queue-absence-pending';
	const cancellationStorageKey = 'safar-queue-cancellation-pending';

	async function graphql(query: string, variables: Record<string, unknown> = {}) {
		const response = await fetch('/api/graphql', {
			method: 'POST', headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ query, variables })
		});
		const result = await response.json();
		// The error code (for example PAYMENT_CONFIRMED) lets a caller explain a refusal.
		if (!response.ok || result.errors || !result.data) throw new Error(result.errors?.[0]?.extensions?.code ?? 'Request failed');
		return result.data;
	}

	async function loadPage(nextCursors: (string | null)[]) {
		loading = true;
		try {
			const after = nextCursors[nextCursors.length - 1];
			const result = await graphql('query($after: ID) { todayTicketPage(after: $after) { tickets { id lane number service_date status call_name issued_time service_cancelled service_completed can_open_service can_start_service can_change_absence session_started recall_count called_seconds_ago is_next } nextCursor } }', after ? { after } : {});
			tickets = result.todayTicketPage.tickets; moreFor = null; ticketsLoadedAt = Date.now(); ticketClock = ticketsLoadedAt;
			nextCursor = result.todayTicketPage.nextCursor;
			cursors = nextCursors;
		} catch {
			message = 'Daftar antrean tidak dapat dimuat. Periksa koneksi atau sesi Anda, lalu coba lagi.';
		} finally {
			loading = false;
		}
	}

	async function refresh() { await loadPage(cursors); }

	const intentMutation = 'mutation($ticketId: ID!, $intent: TransactionIntent, $version: Int!) { saveTransactionIntent(ticketId: $ticketId, intent: $intent, version: $version) { transaction_intent intake_version } }';
	async function selectSession(ticketId: string, openTab: SessionTab = 'customer', confirmed = false) {
		if (intakeBusy) return;
		if (!confirmed && selected && document.querySelector('[data-unsaved="true"]') && !(await confirmAction('Perubahan belum disimpan. Muat sesi dan buang perubahan tersebut?'))) return;
		intakeBusy = true;
		intakeError = ''; intakeSaveError = ''; intentError = '';
		try {
			const result = await graphql('query($ticketId: ID!) { serviceIntake(ticketId: $ticketId) { ticket_id lane number service_date call_name discovery_source gold_ownership gold_origin purchase_place purchase_year item_count intake_version transaction_intent cancelled_at cancel_reason completed_at } }', { ticketId });
			if (!result.serviceIntake) throw new Error('Session unavailable');
			// Jewellery is only ever sold to Safar, so its purpose is recorded by itself (UAT 2026-12-25, T10), before the
			// session shows, so it never counts as an unsaved change. If that fails, the CS chooses it as before.
			const loaded = result.serviceIntake;
			if (loaded.lane === 'perhiasan' && !loaded.transaction_intent && !loaded.cancelled_at && !loaded.completed_at) {
				try { Object.assign(loaded, (await graphql(intentMutation, { ticketId, intent: 'customer_sells', version: loaded.intake_version })).saveTransactionIntent); } catch { /* left for the CS */ }
			}
			const changed = selected?.ticket_id !== ticketId;
			if (changed) { identityDirty = false; payoutDirty = false; cancelOpen = false; cancelChoice = ''; cancelDetail = ''; cancelError = ''; tab = openTab; customerName = ''; }
			selected = result.serviceIntake;
			if (changed) { if (linkedSession() !== ticketId) void goto(`/admin/antrean?sesi=${ticketId}`, { shallow: true, state: {} }).catch(() => { /* the address stays as it was */ }); window.scrollTo({ top: 0 }); }
			({ choice: sourceChoice, detail: sourceDetail } = splitChoice(selected!.discovery_source, storedDiscoverySources));
			({ choice: ownershipChoice, detail: ownershipDetail } = splitChoice(selected!.gold_ownership, goldOwnerships));
			({ choice: originChoice, detail: originDetail } = splitChoice(selected!.gold_origin, goldOrigins));
			purchasePlace = selected!.purchase_place ?? ''; purchaseYear = selected!.purchase_year ?? undefined;
			itemCount = selected!.item_count ?? undefined;
			intent = selected!.transaction_intent ?? '';
		} catch {
			intakeError = 'Sesi tidak dapat dimuat. Periksa koneksi atau akses Anda, lalu coba lagi.';
		} finally { intakeBusy = false; }
	}

	function leaveSession() {
		selected = null; identityDirty = false; payoutDirty = false; cancelOpen = false; cancelChoice = ''; cancelDetail = ''; cancelError = ''; intakeError = ''; customerName = '';
	}

	// Browser Back and Forward move between the list and opened sessions; unsaved changes are confirmed first.
	// Shallow history entries do not change SvelteKit's page URL, so the address bar is read directly.
	const linkedSession = () => new URL(location.href).searchParams.get('sesi');
	function onHistory() {
		const linked = linkedSession();
		if (linked !== (selected?.ticket_id ?? null)) void followHistory(linked);
	}

	async function followHistory(linked: string | null) {
		if (selected && document.querySelector('[data-unsaved="true"]') && !(await confirmAction('Perubahan belum disimpan. Tinggalkan sesi ini dan buang perubahan tersebut?'))) {
			await goto(`/admin/antrean?sesi=${selected.ticket_id}`, { shallow: true, state: {} }).catch(() => undefined);
			return;
		}
		if (!linked) { leaveSession(); void refresh(); void loadSessions(sessionCursors); void loadPendingInspections([null]); }
		else if (uuidPattern.test(linked)) await selectSession(linked, 'customer', true);
	}

	async function closeSession() {
		if (!selected || intakeBusy) return;
		if (document.querySelector('[data-unsaved="true"]') && !(await confirmAction('Perubahan belum disimpan. Kembali ke daftar antrean dan buang perubahan tersebut?'))) return;
		leaveSession();
		if (linkedSession()) void goto('/admin/antrean', { shallow: true, state: {} }).catch(() => { /* the address stays as it was */ });
		void refresh(); void loadSessions(sessionCursors); void loadPendingInspections([null]);
		window.scrollTo({ top: 0 });
	}

	// A tab opens at its top: switching while scrolled down would land mid-panel, under the sticky header.
	function openTab(id: SessionTab) {
		if (tab === id) return;
		tab = id;
		window.scrollTo({ top: 0 });
	}

	function tabKey(event: KeyboardEvent) {
		const index = sessionTabs.findIndex((item) => item.id === tab);
		const next = event.key === 'ArrowRight' ? index + 1 : event.key === 'ArrowLeft' ? index - 1 : event.key === 'Home' ? 0 : event.key === 'End' ? sessionTabs.length - 1 : null;
		if (next === null) return;
		event.preventDefault();
		openTab(sessionTabs[(next + sessionTabs.length) % sessionTabs.length].id);
		void tick().then(() => document.getElementById(`tab-${tab}`)?.focus());
	}

	async function cancelSession() {
		if (!selected || intakeBusy) return;
		if (!cancelReason) { cancelError = cancelChoice === other ? 'Tulis alasan lainnya.' : 'Pilih alasan pembatalan.'; return; }
		if (!(await confirmAction(`Batalkan pelayanan ${number(selected)}? Meja dilepas, tablet pelanggan terputus, dan data sesi tidak dapat diubah lagi.`))) return;
		intakeBusy = true; cancelError = '';
		try {
			await graphql('mutation($ticketId: ID!, $reason: String!) { cancelServiceSession(ticketId: $ticketId, reason: $reason) { cancelled_at cancel_reason } }', { ticketId: selected.ticket_id, reason: cancelReason });
			await leaveClosedService('cancelled');
		} catch (cause) { cancelError = cause instanceof Error && cause.message === 'PAYMENT_CONFIRMED' ? 'Pelayanan tidak dapat dibatalkan karena pembayarannya sudah dikonfirmasi Finance. Minta Finance membatalkan konfirmasi terlebih dahulu.' : 'Pembatalan belum dapat dipastikan. Muat ulang sesi dan periksa statusnya sebelum mencoba lagi.'; }
		finally { intakeBusy = false; }
	}

	async function saveIntent(): Promise<'saved' | 'skipped' | 'failed'> {
		if (!selected) return 'failed';
		if (!intentDirty) return 'skipped';
		intentError = '';
		try {
			const result = await graphql(intentMutation, { ticketId: selected.ticket_id, intent: intent || null, version: selected.intake_version });
			selected = { ...selected, ...result.saveTransactionIntent };
			return 'saved';
		} catch (cause) { intentError = cause instanceof Error && cause.message === 'PAYMENT_CONFIRMED' ? 'Pembayaran sudah dikonfirmasi Finance, jadi keperluan tidak dapat diubah. Minta Finance membatalkan konfirmasinya terlebih dahulu.' : cause instanceof Error && cause.message === 'ITEMS_RECORDED' ? 'Keperluan tidak dapat diubah antara membeli dan menjual setelah barang dicatat, karena barang tidak dapat dihapus. Bila keperluan pelanggan berubah, batalkan pelayanan ini lalu buat nomor antrean baru.' : 'Jenis transaksi belum dapat dipastikan tersimpan atau sesi berubah di tab lain. Muat ulang dan periksa sebelum mencoba lagi.'; return 'failed'; }
	}

	async function saveIntake(): Promise<'saved' | 'skipped' | 'failed'> {
		if (!selected) return 'failed';
		if (!intakeDirty) return 'skipped';
		// Old free text can be longer than a "Lainnya" detail allows; ask the CS to shorten it rather than cut it.
		if (sourceDetail.trim().length > maxDetailLength || ownershipDetail.trim().length > maxDetailLength) { intakeSaveError = `Keterangan "Lainnya" maksimal ${maxDetailLength} karakter. Persingkat keterangan sebelum menyimpan.`; return 'failed'; }
		intakeSaveError = '';
		try {
			const result = await graphql('mutation($ticketId: ID!, $input: ServiceIntakeInput!) { saveServiceIntake(ticketId: $ticketId, input: $input) { discovery_source gold_ownership gold_origin purchase_place purchase_year item_count intake_version } }', {
				ticketId: selected.ticket_id, input: { discovery_source: source || null, gold_ownership: ownership || null, gold_origin: origin || null, purchase_place: purchasePlace.trim() || null, purchase_year: purchaseYear ?? null, item_count: itemCount ?? null, intake_version: selected.intake_version }
			});
			selected = { ...selected, ...result.saveServiceIntake };
			stageRevision++; itemRevision++; // "Barang dibawa" decides when Tinjau & akad and the transaction detail are ready.
			return 'saved';
		} catch {
			intakeSaveError = 'Data awal belum dapat dipastikan tersimpan atau telah berubah di tab lain. Catat perubahan Anda, lalu muat ulang sesi dan periksa data sebelum menyimpan kembali.';
			return 'failed';
		}
	}

	// One save for the whole Pelanggan tab. Only changed sections are saved, in this order: the intent first (the
	// account section follows it), then the profile, the intake and the account. Each section keeps its own endpoint and
	// checks; a failed section shows its reason in place, the others are still saved, and the tab only moves on when
	// everything is saved.
	let identityPanel = $state<{ save: () => Promise<'saved' | 'skipped' | 'failed'>; load: (confirmDiscard?: boolean) => Promise<void>; problem: () => string; requestConfirmation: () => Promise<{ sent: boolean; message: string }> } | undefined>();
	// Tinjau & akad asks the customer to confirm their data through the profile panel, without leaving the tab.
	setContext('safar-request-confirmation', () => identityPanel?.requestConfirmation() ?? Promise.resolve({ sent: false, message: 'Identitas pelanggan belum dimuat. Buka tab Pelanggan.' }));
	let payoutPanel = $state<{ save: () => Promise<'saved' | 'skipped' | 'failed'>; load: (confirmDiscard?: boolean) => Promise<void> } | undefined>();
	let saveSummary = $state(''), saveFailed = $state(false);
	async function saveCustomerTab(next: boolean) {
		if (!selected || intakeBusy) return;
		intakeBusy = true; saveSummary = ''; saveFailed = false;
		const sections: [string, () => Promise<'saved' | 'skipped' | 'failed'>][] = [
			['jenis transaksi', saveIntent], ['identitas pelanggan', () => identityPanel?.save() ?? Promise.resolve('skipped')],
			['pertanyaan awal', saveIntake], ['rekening', () => payoutPanel?.save() ?? Promise.resolve('skipped')]
		];
		const saved: string[] = [], failed: string[] = [];
		try {
			for (const [name, save] of sections) {
				const result = await save();
				if (result === 'saved') saved.push(name); else if (result === 'failed') failed.push(name);
			}
		} finally { intakeBusy = false; }
		const list = (names: string[]) => names.length > 1 ? `${names.slice(0, -1).join(', ')} dan ${names[names.length - 1]}` : names[0];
		if (failed.length) {
			saveFailed = true;
			// The profile names its reason (such as a short NIK) here; other sections show theirs in place.
			const reason = failed.includes('identitas pelanggan') ? identityPanel?.problem() ?? '' : '';
			saveSummary = `${saved.length ? `Tersimpan: ${list(saved)}. ` : ''}Belum tersimpan: ${list(failed)}. ${reason || 'Periksa keterangan pada bagian tersebut.'}`;
			return;
		}
		saveSummary = saved.length ? `Tersimpan: ${list(saved)}.` : 'Tidak ada perubahan untuk disimpan.';
		if (next) { tab = 'items'; saveSummary = ''; window.scrollTo({ top: 0 }); }
	}
	async function reloadCustomerTab() {
		if (!selected || intakeBusy) return;
		if (customerDirty && !(await confirmAction('Ada isian yang belum disimpan. Muat ulang data pelanggan dan buang perubahan?'))) return;
		saveSummary = ''; saveFailed = false;
		await Promise.all([identityPanel?.load(), payoutPanel?.load(), selectSession(selected.ticket_id, tab, true)]);
	}

	async function loadSessions(nextCursors: (string | null)[]) {
		sessionsLoading = true;
		sessionsError = '';
		try {
			const after = nextCursors[nextCursors.length - 1];
			const result = await graphql('query($after: ID) { myServiceSessions(after: $after) { sessions { ticket_id lane number service_date cancelled completed } nextCursor } }', after ? { after } : {});
			sessions = result.myServiceSessions.sessions;
			nextSessionCursor = result.myServiceSessions.nextCursor;
			sessionCursors = nextCursors;
		} catch {
			sessionsError = 'Sesi tidak dapat dimuat. Periksa koneksi atau sesi Anda, lalu coba lagi.';
		} finally {
			sessionsLoading = false;
		}
	}

	async function searchSession() {
		if (searchBusy || !searchDate || !searchNumber) return;
		searchBusy = true; searchError = ''; searchDone = false; searchResult = null;
		try {
			const result = await graphql('query($date: String!, $lane: QueueLane!, $number: Int!) { myServiceSessionByTicket(date: $date, lane: $lane, number: $number) { ticket_id lane number service_date cancelled completed } }', { date: searchDate, lane: searchLane, number: searchNumber });
			searchResult = result.myServiceSessionByTicket; searchDone = true;
		} catch { searchError = 'Pencarian tidak dapat dilakukan. Periksa koneksi atau sesi Anda, lalu coba lagi.'; }
		finally { searchBusy = false; }
	}
	function clearSearchResult() { searchDone = false; searchResult = null; searchError = ''; }

	async function loadPendingInspections(next: (string | null)[]) {
		const request = ++inspectionRequest;
		inspectionsLoading = true; inspectionsError = '';
		try {
			const result = await graphql('query($after: ID) { myPendingInspections(after: $after) { inspections { id ticket_id lane number service_date description phase kind created_at } nextCursor } }', { after: next[next.length - 1] });
			if (request !== inspectionRequest) return;
			inspections = result.myPendingInspections.inspections; nextInspectionCursor = result.myPendingInspections.nextCursor; inspectionCursors = next;
		} catch { if (request === inspectionRequest) { inspections = []; nextInspectionCursor = null; inspectionsError = 'Pemeriksaan tertunda tidak dapat dimuat. Periksa koneksi atau sesi Anda, lalu coba lagi.'; } }
		finally { if (request === inspectionRequest) inspectionsLoading = false; }
	}

	async function issue(lane: Lane) {
		if (saving || storageError || (pending && pending.lane !== lane)) return;
		message = '';
		issued = null;
		try {
			if (!pending) {
				const next = { id: crypto.randomUUID(), lane };
				sessionStorage.setItem(storageKey, JSON.stringify(next));
				pending = next;
			}
		} catch {
			message = 'Penyimpanan browser tidak tersedia. Nomor belum diminta; hubungi administrator.';
			return;
		}
		saving = true;
		try {
			const result = await graphql(
				'mutation($id: ID!, $lane: QueueLane!) { issueTicket(id: $id, lane: $lane) { id lane number service_date status } }',
				{ id: pending.id, lane: pending.lane }
			);
			issued = result.issueTicket;
			sessionStorage.removeItem(storageKey);
			pending = null;
			await loadPage([null]);
		} catch {
			message = 'Hasil permintaan belum dapat dipastikan. Gunakan tombol coba lagi untuk nomor yang sama.';
		} finally {
			saving = false;
		}
	}

	async function call(id: string) {
		if (callingId) return;
		callingId = id;
		message = ''; serviceMessage = '';
		try {
			// Numbers are called in order; calling another one is a deliberate choice the CS confirms.
			const ticket = tickets.find((entry) => entry.id === id);
			const next = ticket && tickets.find((entry) => entry.lane === ticket.lane && entry.is_next);
			if (ticket && !ticket.is_next && !(await confirmAction(`${number(ticket)} bukan nomor berikutnya${next ? ` (berikutnya ${number(next)})` : ''}. Tetap panggil di luar urutan?`))) return;
			// Without a desk the TV calls the customer to no desk: ask first, so the CS can choose one on the dashboard.
			const mine = await graphql('{ myDesk { desk { id } desks { id } } }').then((data) => data.myDesk).catch(() => null);
			if (mine && !mine.desk && mine.desks.length && !isCs && !(await confirmAction('Anda belum memilih meja, sehingga panggilan di TV tidak menyebut meja. Tetap panggil? Pilih Batal untuk memilih meja di dashboard terlebih dahulu.'))) {
				serviceMessage = 'Nomor belum dipanggil. Pilih meja Anda di dashboard, lalu panggil lagi.';
				return;
			}
			const result = await graphql('mutation($id: ID!) { callTicket(id: $id) { id lane number status desk_label } }', { id });
			const desk: string | null = result.callTicket.desk_label;
			// Same notice as the dashboard: where the TV sends the customer, and a reminder when no desk is selected.
			let notice = `${number(result.callTicket)} dipanggil ke ${desk ?? 'petugas'} dan tampil di TV. Mulai sesi saat pelanggan tiba di meja.`;
			if (!desk) {
				const desks = await graphql('{ myDesk { desks { id } } }').then((data) => data.myDesk.desks.length).catch(() => 0);
				if (desks) notice += ' Pilih meja Anda di dashboard agar panggilan di TV menyebut meja.';
			}
			serviceMessage = notice;
			await refresh();
		} catch (error) {
			await refresh();
			const refusal = callRefusalText[error instanceof Error ? error.message : ''];
			const ticket = tickets.find((entry) => entry.id === id);
			const next = ticket && tickets.find((entry) => entry.lane === ticket.lane && entry.is_next);
			// The answer may have been lost after the call went through: the refreshed list shows it as this CS's call.
			if (!refusal && ticket?.status === 'called' && ticket.can_start_service) { serviceMessage = `${number(ticket)} dipanggil dan tampil di TV. Mulai sesi saat pelanggan tiba di meja.`; return; }
			message = refusal ?? (ticket && ticket.status !== 'waiting'
				? `${number(ticket)} sudah dipanggil CS lain. Daftar diperbarui${next ? `; nomor berikutnya ${number(next)}` : ''}.`
				: 'Pemanggilan belum dapat dipastikan. Periksa koneksi dan daftar, lalu coba lagi jika nomor masih menunggu.');
		} finally {
			callingId = null;
		}
	}

	async function recall(ticketId: string) {
		if (callingId || (pendingRecall && pendingRecall.ticketId !== ticketId)) return;
		message = ''; serviceMessage = '';
		try {
			if (!pendingRecall) {
				const next = { ticketId, requestId: crypto.randomUUID() };
				sessionStorage.setItem(recallStorageKey, JSON.stringify(next));
				pendingRecall = next;
			}
		} catch { message = 'Penyimpanan browser tidak tersedia. Panggilan ulang belum dikirim.'; return; }
		callingId = ticketId;
		try {
			const result = await graphql('mutation($ticketId: ID!, $requestId: ID!) { recallTicket(ticketId: $ticketId, requestId: $requestId) { lane number } }', pendingRecall);
			sessionStorage.removeItem(recallStorageKey); pendingRecall = null;
			serviceMessage = `${number(result.recallTicket)} berhasil dipanggil ulang dan dibacakan lagi di TV.`;
			await refresh();
		} catch { message = 'Panggilan ulang belum dapat dipastikan. Gunakan Coba lagi untuk permintaan yang sama.'; }
		finally { callingId = null; }
	}

	async function discardRecall() {
		if (!(await confirmAction('Hasil panggilan mungkin sudah tercatat. Hapus permintaan tertunda dari tab ini?'))) return;
		try { sessionStorage.removeItem(recallStorageKey); pendingRecall = null; message = ''; }
		catch { message = 'Permintaan tertunda tidak dapat dihapus. Periksa penyimpanan browser.'; }
	}

	// The number a confirmation is about, so the CS sees which one before agreeing.
	const ticketName = (id: string) => { const ticket = tickets.find((entry) => entry.id === id); return ticket ? number(ticket) : 'ini'; };
	async function changeAbsence(ticketId: string, action: 'absent' | 'restore') {
		if (callingId || (pendingAbsence && (pendingAbsence.ticketId !== ticketId || pendingAbsence.action !== action))) return;
		if (!pendingAbsence && !(await confirmAction(action === 'absent' ? `Tandai pelanggan ${ticketName(ticketId)} tidak hadir? Tindakan ini hanya berlaku sebelum sesi dimulai.` : `Kembalikan nomor ${ticketName(ticketId)} ke status dipanggil?`))) return;
		message = ''; serviceMessage = '';
		try {
			if (!pendingAbsence) {
				const next = { ticketId, requestId: crypto.randomUUID(), action };
				sessionStorage.setItem(absenceStorageKey, JSON.stringify(next)); pendingAbsence = next;
			}
		} catch { message = 'Penyimpanan browser tidak tersedia. Perubahan belum dikirim.'; return; }
		callingId = ticketId;
		try {
			const result = await graphql('mutation($ticketId: ID!, $requestId: ID!, $action: AbsenceAction!) { setAbsence(ticketId: $ticketId, requestId: $requestId, action: $action) { lane number status } }', pendingAbsence);
			sessionStorage.removeItem(absenceStorageKey); pendingAbsence = null;
			serviceMessage = `Status ${number(result.setAbsence)}: ${result.setAbsence.status === 'absent' ? 'tidak hadir' : 'dipanggil'}.`;
			await refresh();
		} catch { message = 'Perubahan belum dapat dipastikan atau sesi sudah dimulai. Coba lagi atau periksa status antrean.'; }
		finally { callingId = null; }
	}

	async function discardAbsence() {
		if (!(await confirmAction('Perubahan mungkin sudah tercatat. Hapus permintaan tertunda dari tab ini?'))) return;
		try { sessionStorage.removeItem(absenceStorageKey); pendingAbsence = null; message = ''; void refresh(); }
		catch { message = 'Permintaan tertunda tidak dapat dihapus. Periksa penyimpanan browser.'; }
	}

	async function changeCancellation(ticketId: string, action: 'cancel' | 'restore') {
		if (callingId || (pendingCancellation && (pendingCancellation.ticketId !== ticketId || pendingCancellation.action !== action))) return;
		if (!pendingCancellation && !(await confirmAction(action === 'cancel' ? `Batalkan nomor ${ticketName(ticketId)} yang masih menunggu?` : `Kembalikan nomor ${ticketName(ticketId)} ke daftar menunggu?`))) return;
		message = ''; serviceMessage = '';
		try {
			if (!pendingCancellation) {
				const next = { ticketId, requestId: crypto.randomUUID(), action };
				sessionStorage.setItem(cancellationStorageKey, JSON.stringify(next)); pendingCancellation = next;
			}
		} catch { message = 'Penyimpanan browser tidak tersedia. Perubahan belum dikirim.'; return; }
		callingId = ticketId;
		try {
			const result = await graphql('mutation($ticketId: ID!, $requestId: ID!, $action: CancellationAction!) { setCancellation(ticketId: $ticketId, requestId: $requestId, action: $action) { lane number status } }', pendingCancellation);
			sessionStorage.removeItem(cancellationStorageKey); pendingCancellation = null;
			serviceMessage = `Status ${number(result.setCancellation)}: ${result.setCancellation.status === 'cancelled' ? 'dibatalkan' : result.setCancellation.status === 'waiting' ? 'menunggu' : 'berubah'}.`;
			await refresh();
		} catch { message = 'Perubahan belum dapat dipastikan atau nomor sudah dipanggil. Coba lagi atau periksa status antrean.'; }
		finally { callingId = null; }
	}

	async function discardCancellation() {
		if (!(await confirmAction('Perubahan mungkin sudah tercatat. Hapus permintaan tertunda dari tab ini?'))) return;
		try { sessionStorage.removeItem(cancellationStorageKey); pendingCancellation = null; message = ''; void refresh(); }
		catch { message = 'Permintaan tertunda tidak dapat dihapus. Periksa penyimpanan browser.'; }
	}

	async function openSession(ticket: Ticket) {
		if (callingId) return;
		callingId = ticket.id;
		message = '';
		serviceMessage = '';
		try {
			const opened = await graphql('mutation($ticketId: ID!) { openServiceSession(ticketId: $ticketId) { ticket_id started_at unplaced_desk } }', { ticketId: ticket.id });
			const unplaced: string | null = opened.openServiceSession.unplaced_desk;
			tickets = tickets.map((entry) => entry.id === ticket.id ? { ...entry, can_change_absence: false } : entry);
			void loadSessions([null]);
			callingId = null;
			await selectSession(ticket.id);
			if (selected?.ticket_id !== ticket.id) serviceMessage = `Sesi ${number(ticket)} tersimpan dan menjadi tanggung jawab Anda. Buka dari daftar Sesi saya.`;
			else if (unplaced) serviceMessage = `Sesi ${number(ticket)} sudah dibuka, tetapi belum tampil di tablet ${unplaced}. Tekan "Tampilkan di ${unplaced}" pada sesi ini.`;
		} catch {
			message = 'Sesi belum dapat dibuka. Periksa koneksi dan pastikan Anda CS yang memanggil nomor ini, lalu coba lagi.';
		} finally {
			callingId = null;
		}
	}

	onMount(() => {
		try {
			const savedCancellation = sessionStorage.getItem(cancellationStorageKey);
			if (savedCancellation) {
				const value = JSON.parse(savedCancellation);
				const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
				if (typeof value.requestId !== 'string' || typeof value.ticketId !== 'string' || !uuid.test(value.requestId) || !uuid.test(value.ticketId) || !['cancel', 'restore'].includes(value.action)) throw new Error('Invalid pending cancellation');
				pendingCancellation = value;
			}
			const savedAbsence = sessionStorage.getItem(absenceStorageKey);
			if (savedAbsence) {
				const value = JSON.parse(savedAbsence);
				const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
				if (typeof value.requestId !== 'string' || typeof value.ticketId !== 'string' || !uuid.test(value.requestId) || !uuid.test(value.ticketId) || !['absent', 'restore'].includes(value.action)) throw new Error('Invalid pending absence');
				pendingAbsence = value;
			}
			const savedRecall = sessionStorage.getItem(recallStorageKey);
			if (savedRecall) {
				const value = JSON.parse(savedRecall);
				const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
				if (typeof value.requestId !== 'string' || typeof value.ticketId !== 'string' || !uuid.test(value.requestId) || !uuid.test(value.ticketId)) throw new Error('Invalid pending recall');
				pendingRecall = value;
			}
			const saved = sessionStorage.getItem(storageKey);
			if (saved) {
				const value = JSON.parse(saved);
				if (typeof value.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(value.id) || !['lm', 'perhiasan'].includes(value.lane)) throw new Error('Invalid pending ticket');
				pending = value;
			}
		} catch {
			storageError = true;
			message = 'Data permintaan tersimpan tidak dapat dibaca. Hubungi administrator sebelum membuat nomor baru.';
		}
		void refresh();
		void loadSessions([null]);
		void loadPendingInspections([null]);
		// Deep link from the CS dashboard; the server still enforces session ownership.
		const linked = new URL(location.href).searchParams.get('sesi');
		if (linked && uuidPattern.test(linked)) void selectSession(linked, new URL(location.href).searchParams.get('tab') === 'draft' ? 'draft' : 'customer').then(async () => { await tick(); if (!selected) document.getElementById('sesi-saya')?.scrollIntoView(); });
		window.addEventListener('popstate', onHistory);
		return () => window.removeEventListener('popstate', onHistory);
	});

	const dateFormat = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
	// An open session from an earlier service day: its desk placement lapsed at the day change (desk-day.ts).
	const earlierDay = (serviceDate: string) => serviceDate < new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
	function longDate(value: string) { const date = new Date(`${value}T00:00:00Z`); return Number.isNaN(date.getTime()) ? value : dateFormat.format(date); }
	function label(lane: Lane) { return lane === 'lm' ? 'Logam mulia' : 'Perhiasan'; }
	const shortFormat = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
	// Lists say "hari ini" or "kemarin" for recent service days and a short Indonesian date otherwise.
	function shortDay(value: string) {
		const now = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date()), yesterday = new Date(`${now}T00:00:00Z`); yesterday.setUTCDate(yesterday.getUTCDate() - 1);
		const date = new Date(`${value}T00:00:00Z`);
		return value === now ? 'hari ini' : value === yesterday.toISOString().slice(0, 10) ? 'kemarin' : Number.isNaN(date.getTime()) ? value : shortFormat.format(date);
	}
	// Status filter for "Nomor hari ini": it narrows only the page already loaded.
	type StatusFilter = 'all' | 'waiting' | 'called' | 'serving' | 'absent' | 'cancelled' | 'completed';
	const statusFilters: [StatusFilter, string][] = [['all', 'Semua'], ['waiting', 'Menunggu'], ['called', 'Dipanggil'], ['serving', 'Sedang dilayani'], ['absent', 'Tidak hadir'], ['cancelled', 'Dibatalkan'], ['completed', 'Selesai']];
	// "Dipanggil" is a number whose customer has not reached the desk yet; once the session starts it is "Sedang dilayani".
	const serving = (ticket: Ticket) => ticket.status === 'called' && Boolean(ticket.session_started) && !ended(ticket);
	const filterOf = (ticket: Ticket): StatusFilter => ticket.status === 'waiting' ? 'waiting' : ticket.status === 'absent' ? 'absent' : ticket.status === 'cancelled' || ticket.service_cancelled ? 'cancelled' : ticket.service_completed ? 'completed' : serving(ticket) ? 'serving' : 'called';
	let statusFilter = $state<StatusFilter>('all');
	type LaneFilter = 'all' | Lane;
	let laneFilter = $state<LaneFilter>('all');
	const laneFilters: [LaneFilter, string][] = [['all', 'Semua jalur'], ['lm', 'Logam mulia'], ['perhiasan', 'Perhiasan']];
	const inLane = (ticket: Ticket) => laneFilter === 'all' || ticket.lane === laneFilter;
	// A called number of this CS not yet started: how often and how long ago it was called, amber after two minutes.
	let ticketsLoadedAt = $state(Date.now()), ticketClock = $state(Date.now());
	$effect(() => { const timer = setInterval(() => { ticketClock = Date.now(); }, 15000); return () => clearInterval(timer); });
	const awaiting = (ticket: Ticket) => ticket.status === 'called' && !ticket.session_started && !ended(ticket);
	const ticketWait = (ticket: Ticket) => waitedSeconds(ticket.called_seconds_ago, ticketsLoadedAt, ticketClock);
	const ticketLate = (ticket: Ticket) => awaiting(ticket) && ticket.can_start_service && (ticketWait(ticket) ?? 0) >= REMIND_SECONDS;
	const clockText = (value: string | null | undefined) => (value ?? '').replace(':', '.');
	const shownTickets = $derived(tickets.filter((ticket) => inLane(ticket) && (statusFilter === 'all' || filterOf(ticket) === statusFilter)));
	const filterCount = (value: StatusFilter) => tickets.filter((ticket) => inLane(ticket) && (value === 'all' || filterOf(ticket) === value)).length;
	function number(ticket: { lane: Lane; number: number }) { return `${ticket.lane === 'lm' ? 'LM' : 'P'}-${String(ticket.number).padStart(3, '0')}`; }
</script>

<svelte:head><title>Nomor antrean — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main data-unsaved={customerDirty}>

	<section class="admin-workspace" class:in-session={Boolean(selected)}>
		{#if !selected}<h1>Nomor antrean</h1>
		<p class="intro">Buat nomor dan catat pemanggilan pelanggan. Nomor yang dipanggil ditampilkan di TV.</p>
		<div class="actions" aria-label="Buat nomor antrean">
			<button class="lane-button lane-lm" disabled={saving || storageError || (pending !== null && pending.lane !== 'lm')} onclick={() => issue('lm')}>
				{saving && pending?.lane === 'lm' ? 'Memproses…' : pending?.lane === 'lm' ? 'Coba lagi: Logam mulia' : 'Buat nomor Logam mulia'}
			</button>
			<button class="lane-button lane-perhiasan" disabled={saving || storageError || (pending !== null && pending.lane !== 'perhiasan')} onclick={() => issue('perhiasan')}>
				{saving && pending?.lane === 'perhiasan' ? 'Memproses…' : pending?.lane === 'perhiasan' ? 'Coba lagi: Perhiasan' : 'Buat nomor Perhiasan'}
			</button>
		</div>{/if}
		{#if message}<p class="message" role="alert">{message}</p>{/if}
		{#if pendingRecall}<div class="message"><p>Hasil panggilan ulang sebelumnya belum dapat dipastikan.</p><button class="secondary" disabled={callingId !== null} onclick={() => recall(pendingRecall!.ticketId)}>Coba lagi panggilan</button><button class="secondary" disabled={callingId !== null} onclick={discardRecall}>Hapus permintaan tertunda</button></div>{/if}
		{#if pendingAbsence}<div class="message"><p>Hasil perubahan status sebelumnya belum dapat dipastikan.</p><button class="secondary" disabled={callingId !== null} onclick={() => changeAbsence(pendingAbsence!.ticketId, pendingAbsence!.action)}>Coba lagi perubahan status</button><button class="secondary" disabled={callingId !== null} onclick={discardAbsence}>Hapus permintaan tertunda</button></div>{/if}
		{#if pendingCancellation}<div class="message"><p>Hasil pembatalan atau pemulihan belum dapat dipastikan.</p><button class="secondary" disabled={callingId !== null} onclick={() => changeCancellation(pendingCancellation!.ticketId, pendingCancellation!.action)}>Coba lagi pembatalan</button><button class="secondary" disabled={callingId !== null} onclick={discardCancellation}>Hapus permintaan tertunda</button></div>{/if}
		{#if serviceMessage}<p role="status">{serviceMessage}</p>{/if}
		{#if issued && !selected}<div class="issued issued-{issued.lane}" role="status"><span>Nomor berhasil dibuat</span><strong>{number(issued)}</strong><span>{label(issued.lane)}, {shortDay(issued.service_date)}</span>{#if issued.status === "waiting" || issued.status === "called"}<a href={`/admin/antrean/tiket/${issued.id}`}>Buka tiket untuk dicetak</a>{/if}</div>{/if}
<!-- Today's numbers lead the list view: they are the desk's daily work; the CS's own lists follow. -->
		<div class="queue-lists">
		<div class="queue-today" id="nomor-hari-ini"><div class="panel-heading"><div><h2>Nomor hari ini</h2><p>Urut dari nomor terbaru, hingga 100 nomor per halaman.</p></div><button class="secondary" disabled={loading} onclick={refresh}>Muat ulang</button></div>
		{#if !loading && tickets.length > 0}<div class="filters lane-filters" role="group" aria-label="Saring jalur">{#each laneFilters as [value, name] (value)}<button type="button" class="secondary filter" aria-pressed={laneFilter === value} onclick={() => laneFilter = value}>{name}</button>{/each}</div><div class="filters" role="group" aria-label="Saring status nomor">{#each statusFilters as [value, name] (value)}<button type="button" class="secondary filter" aria-pressed={statusFilter === value} onclick={() => statusFilter = value}>{name} <span>{filterCount(value)}</span></button>{/each}</div>{/if}
		{#if loading}<p>Memuat antrean…</p>
		{:else if tickets.length === 0}<p class="empty">{cursors.length === 1 ? 'Belum ada nomor yang diterbitkan hari ini.' : 'Tidak ada nomor pada halaman ini. Kembali ke halaman sebelumnya atau muat ulang halaman pertama.'}</p>
		{:else if shownTickets.length === 0}<p class="empty">Tidak ada nomor dengan status ini di halaman ini.</p>
		{:else}<div class="table-wrap"><table class="today-table"><thead><tr><th>Nomor</th><th>Layanan</th><th>Diterbitkan</th><th>Status</th><th class="actions-head">Tindakan</th></tr></thead><tbody>{#each shownTickets as ticket (ticket.id)}{@const tone = ticket.status === 'called' && ticket.service_cancelled ? 'cancelled' : ticket.status === 'called' && ticket.service_completed ? 'completed' : serving(ticket) ? 'serving' : ticket.status}{@const late = ticketLate(ticket)}<tr class:late><td><strong>{number(ticket)}</strong>{#if ticket.is_next}<span class="next-tag">Berikutnya</span>{/if}{#if ticket.call_name}<span class="call-name"><span class="visually-hidden">Nama panggilan:{' '}</span>{ticket.call_name}</span>{/if}</td><td>{label(ticket.lane)}</td><td>{clockText(ticket.issued_time)}</td><td><span class="status status-{tone}">{ticket.status === 'waiting' ? 'Menunggu' : ticket.status === 'absent' ? 'Tidak hadir' : ticket.status === 'cancelled' ? 'Dibatalkan' : ticket.service_cancelled ? 'Pelayanan dibatalkan' : ticket.service_completed ? 'Selesai' : serving(ticket) ? 'Sedang dilayani' : 'Dipanggil'}</span>{#if awaiting(ticket) && ticket.can_start_service && ticket.called_seconds_ago != null}<span class="call-line">{callSummary(ticket.recall_count, ticketWait(ticket))}{#if late}. Belum datang? Panggil ulang.{/if}</span>{/if}</td><td><div class="row-actions">
			{#if ticket.status === 'waiting'}<button class="secondary row-primary" disabled={callingId !== null} onclick={() => call(ticket.id)} aria-label={`Panggil ${number(ticket)}`}>{callingId === ticket.id ? 'Memproses…' : 'Panggil'}</button>
			{:else if ticket.status === 'cancelled'}<button class="secondary row-primary" disabled={callingId !== null || pendingCancellation !== null || storageError} onclick={() => changeCancellation(ticket.id, 'restore')} aria-label={`Pulihkan ${number(ticket)} ke antrean`}>Pulihkan antrean</button>
			{:else if ticket.status === 'called' && ticket.can_start_service}
				<!-- The CS's own number not yet started: recall it in view, beside starting the session. -->
				{#if awaiting(ticket) && ticket.can_open_service}<button class="secondary recall-button" class:urgent={late} disabled={callingId !== null || (pendingRecall !== null && pendingRecall.ticketId !== ticket.id) || storageError} onclick={() => recall(ticket.id)} aria-label={`Panggil ulang ${number(ticket)}`}>{callingId === ticket.id ? 'Memanggil…' : 'Panggil ulang'}</button>{/if}
				{@const action = ended(ticket) ? 'Lihat sesi' : ticket.session_started ? 'Lanjutkan sesi' : 'Mulai sesi'}<button class="secondary row-primary" disabled={callingId !== null} onclick={() => openSession(ticket)} aria-label={`${action} ${number(ticket)}`}>{action}</button>
			{:else if ticket.status === 'absent' && ticket.can_change_absence}<button class="secondary row-primary" disabled={callingId !== null || pendingAbsence !== null || storageError} onclick={() => changeAbsence(ticket.id, 'restore')} aria-label={`Pulihkan ${number(ticket)}`}>Pulihkan status</button>
			{:else if ticket.status === 'called' && !ended(ticket)}<span class="handled">Ditangani CS lain</span>{/if}
			<button class="secondary more-button" aria-haspopup="menu" aria-expanded={moreFor?.id === ticket.id} aria-label={`Tindakan lain ${number(ticket)}`} onclick={(event) => toggleMore(ticket, event)}>Lainnya<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m3 4.5 3 3 3-3" /></svg></button>
		</div></td></tr>{/each}</tbody></table></div>{/if}
		{#if moreFor}{@const ticket = moreFor}{@const busy = callingId !== null || storageError}<div class="more-menu" role="menu" tabindex="-1" aria-label={`Tindakan lain ${number(ticket)}`} bind:this={moreMenu} style:top={morePosition.top} style:bottom={morePosition.bottom} style:right={morePosition.right} onkeydown={menuKeys}>
			{#if ticket.status === 'called' && ticket.can_open_service && ticket.session_started && !ended(ticket)}<button role="menuitem" disabled={busy || pendingRecall !== null} onclick={() => { const id = ticket.id; closeMore(); void recall(id); }}>Panggil ulang</button>{/if}
			{#if ticket.status === 'called' && ticket.can_open_service && !ended(ticket) && ticket.can_change_absence}<button role="menuitem" disabled={busy || pendingAbsence !== null} onclick={() => { const id = ticket.id; closeMore(); void changeAbsence(id, 'absent'); }}>Tandai tidak hadir</button>{/if}
			{#if (ticket.status === 'waiting' || ticket.status === 'called') && !ended(ticket)}<a role="menuitem" href={`/admin/antrean/tiket/${ticket.id}`}>Cetak tiket</a>{/if}
			<button role="menuitem" onclick={() => showHistory(ticket)}>Riwayat</button>
			{#if ticket.status === 'waiting'}<button role="menuitem" class="danger-item" disabled={busy || pendingCancellation !== null} onclick={() => { const id = ticket.id; closeMore(); void changeCancellation(id, 'cancel'); }}>Batalkan nomor</button>{/if}
		</div>{/if}
		<dialog class="history-sheet" bind:this={historyDialog} aria-labelledby="queue-history-title" onclose={() => historyTicket = null}>
			<button class="secondary sheet-close" onclick={() => historyDialog.close()}>Tutup</button>
			{#if historyTicket}{#key historyTicket.id}<QueueHistory ticketId={historyTicket.id} ticketNumber={number(historyTicket)} {graphql} />{/key}{/if}
		</dialog>
		{#if cursors.length > 1 || nextCursor}<nav class="pagination" aria-label="Halaman antrean">
			<button class="secondary" disabled={loading || saving || callingId !== null || cursors.length === 1} onclick={() => loadPage(cursors.slice(0, -1))}>Halaman sebelumnya</button>
			<span>Halaman {cursors.length}</span>
			<button class="secondary" disabled={loading || saving || callingId !== null || !nextCursor} onclick={() => nextCursor && loadPage([...cursors, nextCursor])}>Halaman berikutnya</button>
		</nav>{/if}
		</div>
		</div>
		<div class="queue-lists">
		<div class="page-grid queue-grid"><div class="page-panel"><div class="panel-heading" id="pemeriksaan-tertunda"><div><h2>Pemeriksaan tertunda saya</h2><p>Catatan terakhir yang berstatus tertunda, termasuk sesi dari hari sebelumnya. Langkah yang belum dicatat tidak ditampilkan.</p></div><button class="secondary" disabled={inspectionsLoading} onclick={() => loadPendingInspections([null])}>Muat ulang pemeriksaan tertunda</button></div>
		{#if inspectionsError}<p class="message" role="alert">{inspectionsError}</p>{:else if inspectionsLoading}<p>Memuat pemeriksaan tertunda…</p>{:else if inspections.length === 0}<p class="empty">Tidak ada catatan pemeriksaan tertunda.</p>{:else}<div class="table-wrap"><table><thead><tr><th>Nomor</th><th>Tanggal antrean</th><th>Barang</th><th>Tahap dan pemeriksaan</th><th>Tindakan</th></tr></thead><tbody>{#each inspections as inspection (inspection.id)}<tr><td>{number(inspection)}</td><td class="nowrap">{shortDay(inspection.service_date)}</td><td>{inspection.description}</td><td>{inspectionKinds[inspection.kind]}, {inspection.phase === 'initial' ? 'pemeriksaan awal' : 'validasi emas'}</td><td><button class="secondary nowrap" disabled={intakeBusy} onclick={() => selectSession(inspection.ticket_id, inspection.phase === 'validation' ? 'validation' : 'items')} aria-label={`Buka sesi ${number(inspection)} tanggal ${inspection.service_date}`}>Buka sesi</button></td></tr>{/each}</tbody></table></div>{/if}
		{#if inspectionCursors.length > 1 || nextInspectionCursor}<nav class="pagination" aria-label="Halaman pemeriksaan tertunda"><button class="secondary" disabled={inspectionsLoading || inspectionCursors.length === 1} onclick={() => loadPendingInspections(inspectionCursors.slice(0, -1))}>Sebelumnya</button><span>Halaman {inspectionCursors.length}</span><button class="secondary" disabled={inspectionsLoading || !nextInspectionCursor} onclick={() => nextInspectionCursor && loadPendingInspections([...inspectionCursors, nextInspectionCursor])}>Berikutnya</button></nav>{/if}
		</div><div class="page-panel"><div class="panel-heading" id="sesi-saya"><div><h2>Sesi saya</h2><p>Daftar sesi yang Anda mulai, termasuk dari hari sebelumnya.</p></div><button class="secondary" disabled={sessionsLoading} onclick={() => loadSessions(sessionCursors)}>Muat ulang sesi</button></div>
		<!-- Both searches fold away so the session list follows the heading. -->
		<details class="find-session"><summary>Cari sesi</summary>
		{#if data.user.role === 'cs'}<CustomerSessionSearch open={selectSession} disabled={intakeBusy} />{/if}
		<form class="session-search" onsubmit={(event) => { event.preventDefault(); void searchSession(); }}>
			<label>Tanggal antrean<input type="date" required bind:value={searchDate} disabled={searchBusy} oninput={clearSearchResult} /></label>
			<label>Jalur<select bind:value={searchLane} disabled={searchBusy} onchange={clearSearchResult}><option value="lm">Logam mulia</option><option value="perhiasan">Perhiasan</option></select></label>
			<label>Nomor tiket<input type="number" min="1" max="2147483647" step="1" required bind:value={searchNumber} disabled={searchBusy} oninput={clearSearchResult} /></label>
			<button disabled={searchBusy}>{searchBusy ? 'Mencari…' : 'Cari sesi saya'}</button>
		</form>
		{#if searchError}<p class="message" role="alert">{searchError}</p>{:else if searchDone && !searchResult}<p role="status">Sesi tidak ditemukan di daftar sesi Anda. Periksa tanggal, jalur, dan nomor tiket.</p>{:else if searchDone && searchResult}<p role="status">Sesi ditemukan: {number(searchResult)}, {shortDay(searchResult.service_date)}. <button class="secondary" disabled={intakeBusy} onclick={() => searchResult && selectSession(searchResult.ticket_id)}>Buka sesi hasil pencarian</button></p>{/if}
		</details>
		{#if sessionsError}<p class="message" role="alert">{sessionsError}</p>
		{:else if sessionsLoading}<p>Memuat sesi…</p>
		{:else if sessions.length === 0}<p class="empty">Belum ada sesi yang Anda mulai.</p>
		{:else}<ul class="session-list">{#each showAllSessions ? sessions : sessions.slice(0, 5) as session (session.ticket_id)}<li><span class="session-number"><strong>{number(session)}</strong>{#if session.cancelled} <span class="cancelled-tag">Dibatalkan</span>{:else if session.completed} <span class="cancelled-tag done-tag">Selesai</span>{/if}</span><span class="session-meta">{label(session.lane)}, {shortDay(session.service_date)}</span><button class="secondary nowrap" disabled={intakeBusy} onclick={() => selectSession(session.ticket_id)} aria-label={`Buka sesi ${number(session)} tanggal ${session.service_date}`}>Buka sesi</button></li>{/each}</ul>
		{#if sessions.length > 5 || sessionCursors.length > 1}<button type="button" class="secondary show-all" aria-expanded={showAllSessions} onclick={() => showAllSessions = !showAllSessions}>{showAllSessions ? 'Tampilkan 5 terbaru' : `Tampilkan semua (${sessions.length}${nextSessionCursor ? '+' : ''})`}</button>{/if}{/if}
		{#if showAllSessions && (sessionCursors.length > 1 || nextSessionCursor)}<nav class="pagination" aria-label="Halaman sesi">
			<button class="secondary" disabled={sessionsLoading || sessionCursors.length === 1} onclick={() => loadSessions(sessionCursors.slice(0, -1))}>Sesi sebelumnya</button>
			<span>Halaman {sessionCursors.length}</span>
			<button class="secondary" disabled={sessionsLoading || !nextSessionCursor} onclick={() => nextSessionCursor && loadSessions([...sessionCursors, nextSessionCursor])}>Sesi berikutnya</button>
		</nav>{/if}
		</div></div>
		</div>
		{#if intakeError}<p class="message" role="alert">{intakeError}</p>{/if}
		{#if selected}
			<div id="pelayanan-aktif" class="session" style:--bar-h="{barHeight}px">
			<header class="session-head">
				<div class="session-bar" bind:offsetHeight={barHeight}>
					<button type="button" class="secondary back" disabled={intakeBusy} onclick={closeSession}><span aria-hidden="true">←</span>Daftar antrean</button>
					<div class="session-title"><h1>{number(selected)}</h1><p>{#if selected.call_name}<span class="call-greet">Sapa: <strong>{selected.call_name}</strong>,</span>{/if}{#if customerName}<span><button type="button" class="customer-open" title="Lihat detail pelanggan" onclick={() => customerSheet?.show(selected!.ticket_id)}><strong class="customer">{customerName}</strong><span class="visually-hidden">, lihat detail pelanggan</span></button>,</span>{/if}<span class="lane-dot lane-dot-{selected.lane}" aria-hidden="true"></span>{label(selected.lane)}, {longDate(selected.service_date)}{#if selected.cancelled_at} <span class="cancelled-tag">Dibatalkan</span>{:else if selected.completed_at} <span class="cancelled-tag done-tag">Selesai</span>{/if}</p></div>
					{#if !selected.cancelled_at && !selected.completed_at}<button type="button" class="link" disabled={intakeBusy} onclick={() => openCancel(null)}>Batalkan pelayanan ini</button>{/if}
				</div>
				{#key selected.ticket_id}<div class="strips"><DeskAssignment ticketId={selected.ticket_id} onPlaced={() => stageRevision++} /><ServiceStage ticketId={selected.ticket_id} {graphql} revision={stageRevision} onStage={(value) => stageNow = value} /></div>{/key}
				<div class="tabs" role="tablist" aria-label="Langkah pelayanan">
					{#each sessionTabs as item (item.id)}<button type="button" class="secondary tab" role="tab" id="tab-{item.id}" aria-selected={tab === item.id} aria-controls="panel-{item.id === 'validation' ? 'items' : item.id}" tabindex={tab === item.id ? 0 : -1} onclick={() => openTab(item.id)} onkeydown={tabKey}>{item.label}{#if item.id === 'customer' && customerDirty}<span class="unsaved" title="Ada perubahan belum disimpan"><span class="visually-hidden">, ada perubahan belum disimpan</span></span>{/if}</button>{/each}
				</div>
			</header>
			{#if selected.cancelled_at}<div class="cancelled-banner" role="status"><strong>Pelayanan dibatalkan</strong>, {cancelledAt(selected.cancelled_at)}<br />Alasan: {selected.cancel_reason}. Data sesi tetap dapat dilihat, tetapi tidak dapat diubah.</div>{/if}
			{#if selected.completed_at}<div class="cancelled-banner done-banner" role="status"><strong>Pelayanan selesai</strong>, {cancelledAt(selected.completed_at)}<br />Pembayaran sudah dikonfirmasi Finance. Data sesi tetap dapat dilihat, tetapi tidak dapat diubah.</div>{/if}
			{#if !selected.cancelled_at && !selected.completed_at && earlierDay(selected.service_date)}<div class="cancelled-banner stale-banner" role="status"><strong>Sesi dari {longDate(selected.service_date)} yang belum diselesaikan</strong><br />Penempatan meja hanya berlaku pada hari layanan, jadi tablet pelanggan tidak lagi menampilkan sesi ini. Bila pelanggan masih dilayani, tampilkan lagi di meja Anda. Bila tidak, batalkan pelayanan ini.</div>{/if}
			{#if !selected.cancelled_at && cancelOpen}<dialog class="cancel-session" aria-labelledby="cancel-title" use:modal oncancel={(event) => { event.preventDefault(); closeCancel(); }}><form class="cancel-panel" onsubmit={(event) => { event.preventDefault(); void cancelSession(); }}>
				<h2 id="cancel-title">Batalkan pelayanan {number(selected)}</h2>
				<p>Gunakan bila pelanggan tidak melanjutkan pelayanan. Meja dilepas, tablet pelanggan terputus, dan data sesi menjadi hanya-baca. Pembatalan tidak dapat diurungkan.</p>
				<fieldset class="cancel-reasons" disabled={intakeBusy}><legend>Alasan pembatalan</legend>
					{#each cancelReasons.filter((reason) => selected?.lane !== 'lm' ? reason !== pmvMismatchReason : (reason !== 'Tidak berkenan perhiasan dipotong' && reason !== 'Kadar di bawah K6')) as reason (reason)}<label><input type="radio" name="cancel-reason" value={reason} bind:group={cancelChoice} />{reason}</label>{/each}
					<label><input type="radio" name="cancel-reason" value={other} bind:group={cancelChoice} />Lainnya</label>
				</fieldset>
				{#if cancelChoice === other}<label>Alasan lainnya<input bind:value={cancelDetail} maxlength={maxDetailLength} required placeholder="Contoh: pelanggan tidak jadi menjual" disabled={intakeBusy} /></label>{/if}
				{#if cancelError}<p class="message" role="alert">{cancelError}</p>{/if}
				<div class="actions"><button class="danger" disabled={intakeBusy}>Batalkan pelayanan</button><button type="button" class="secondary" disabled={intakeBusy} onclick={closeCancel}>Kembali</button></div>
			</form></dialog>{/if}
			<div class="session-layout">
			<div class="session-main">
			<div class="tab-panel" class:active={tab === 'customer'} role="tabpanel" id="panel-customer" aria-labelledby="tab-customer">
			<!-- The tab follows the desk's service order (specs/modul-cs-pelanggan.md, bagian 2): the purpose first, then identity,
			     the intake questions, the payout account, and the tablet confirmation last. The rest of the session follows the purpose. -->
			<form class="intake purpose" aria-labelledby="purpose-heading" onsubmit={(event) => event.preventDefault()}>
				<StepHeading step={1} title="Jenis transaksi" id="purpose-heading" status={intentStatus} />
				<p>{selected.lane === 'perhiasan' ? 'Pada jalur perhiasan, pelanggan menjual kepada Safar; keperluan ini terisi otomatis.' : 'Tentukan lebih dulu: langkah berikutnya mengikuti keperluan ini.'}</p>
				<label>Keperluan pelanggan<select bind:value={intent} disabled={intakeBusy || Boolean(selected.cancelled_at || selected.completed_at)}><option value="">Belum ditentukan</option>{#if selected.lane !== 'perhiasan' || intent === 'customer_buys'}<option value="customer_buys">Pelanggan membeli</option>{/if}<option value="customer_sells">Pelanggan menjual</option></select></label>
				{#if intentError}<p class="message" role="alert">{intentError}</p>{/if}
			</form>
			{#snippet middleSteps(session: Intake)}
			<form class="intake" aria-labelledby="intake-heading" onsubmit={(event) => event.preventDefault()}>
				<StepHeading step={isCs ? 3 : 2} title="Pertanyaan awal" id="intake-heading" status={intakeStatus} />
				<p>{intent === 'customer_buys' ? 'Tanyakan kepada pelanggan; jawabannya tampil di tablet. Saat pelanggan membeli, barang dipilih dari stok di tab Barang. Isian ini boleh dikosongkan.' : 'Tanyakan kepada pelanggan; jawabannya tampil di tablet. Semua isian boleh dikosongkan jika belum diketahui.'}</p>
				<fieldset disabled={intakeBusy}>
					<fieldset disabled={Boolean(session.cancelled_at || session.completed_at)}>
					<label>Sumber mengenal Safar<select bind:value={sourceChoice}><option value="">Belum diketahui</option>{#each discoverySources as option (option)}<option value={option}>{option}</option>{/each}{#if legacySource}<option value={legacySource}>{legacySource} (daftar lama)</option>{/if}<option value={other}>Lainnya</option></select></label>
					{#if sourceChoice === other}<label>Sumber lainnya<input maxlength={maxDetailLength} bind:value={sourceDetail} placeholder="Contoh: pameran, brosur" /></label>{/if}
					{#if intent !== 'customer_buys'}<label>Kepemilikan emas<select bind:value={ownershipChoice}><option value="">Belum diketahui</option>{#each goldOwnerships as option (option)}<option value={option}>{option}</option>{/each}<option value={other}>Lainnya</option></select></label>
					{#if ownershipChoice === other}<label>Kepemilikan lainnya<input maxlength={maxDetailLength} bind:value={ownershipDetail} /></label>{/if}
					<label>Asal usul perolehan<select bind:value={originChoice}><option value="">Belum diketahui</option>{#each goldOrigins as option (option)}<option value={option}>{option}</option>{/each}<option value={other}>Lainnya</option></select></label>
					{#if originChoice === other}<label>Asal usul lainnya<input maxlength={maxDetailLength} bind:value={originDetail} placeholder="Contoh: hadiah pernikahan" /></label>{/if}
					{#if originChoice === 'Beli'}<label>Tempat pembelian<input maxlength="100" bind:value={purchasePlace} placeholder="Contoh: toko emas di Kotagede" /></label>
					<label>Tahun pembelian<input type="number" min="1900" max={new Date().getFullYear()} step="1" bind:value={purchaseYear} /></label>{/if}
					<label>Jumlah barang yang dibawa<input type="number" min="0" max="10000" step="1" bind:value={itemCount} /></label>{/if}
					</fieldset>
				</fieldset>
				{#if intakeSaveError}<p class="message" role="alert">{intakeSaveError}</p>{/if}
			</form>
			{#if isCs}<CustomerPayout bind:this={payoutPanel} ticketId={session.ticket_id} sells={intent === 'customer_sells'} onDirtyChange={(dirty) => payoutDirty = dirty} step={4} onShownChange={(shown) => payoutShown = shown} />{/if}
			{/snippet}
			{#if isCs}{#key selected.ticket_id}<CustomerIdentity bind:this={identityPanel} ticketId={selected.ticket_id} onDirtyChange={(dirty) => identityDirty = dirty} onNameChange={(name) => customerName = name} open={selectSession} onConfirmationRequested={() => stageRevision++} onConfirmationChanged={() => { itemRevision++; stageRevision++; }} step={2} confirmStep={payoutShown ? 5 : 4} onStatusChange={(status) => { identityComplete = status.identity; customerConfirmed = status.confirmed; }}>{@render middleSteps(selected)}</CustomerIdentity>{/key}{:else}{@render middleSteps(selected)}{/if}
			<div class="save-bar" class:dirty={customerDirty}>
				<p role="status" class:failed={saveFailed}>{saveSummary || (selected.cancelled_at || selected.completed_at ? 'Sesi ini hanya dapat dilihat.' : customerDirty ? 'Ada perubahan yang belum disimpan.' : `Semua isian di tab ini sudah tersimpan.${isCs ? ` ${requiredDone} dari 3 langkah wajib lengkap.` : ''}`)}</p>
				<div class="save-actions">
					<!-- One next step at a time: save the changes, then move on. Discarding reloads the saved data after a confirmation. -->
					{#if customerDirty && !(selected.cancelled_at || selected.completed_at)}
						<button type="button" class="secondary" disabled={intakeBusy} onclick={reloadCustomerTab}>Buang perubahan</button>
						<button type="button" disabled={intakeBusy} onclick={() => saveCustomerTab(false)}>{intakeBusy ? 'Menyimpan…' : 'Simpan perubahan'}</button>
					{:else}
						<button type="button" disabled={intakeBusy} onclick={() => { saveSummary = ''; saveFailed = false; openTab('items'); }}>Lanjut ke {itemsLabel} <span aria-hidden="true">→</span></button>
					{/if}
				</div>
			</div>
			</div>
			{#key selected.ticket_id}<div class="tab-panel" class:active={tab === 'items' || tab === 'validation'} role="tabpanel" id="panel-items" aria-labelledby={tab === 'validation' ? 'tab-validation' : 'tab-items'}><ServiceItems onCloseSession={openCancel} stage={tab === 'validation' ? 'validation' : 'initial'} ticketId={selected.ticket_id} lane={selected.lane} intent={selected.transaction_intent as 'customer_buys' | 'customer_sells' | null} {graphql} onItemsChanged={() => { itemRevision++; stageRevision++; }} onInspectionChanged={() => { itemRevision++; stageRevision++; void loadPendingInspections([null]); }} onProgress={(value) => itemsProgress = value} />
				<div class="step-bar" class:warn={itemsBar.warn}>
					<p role="status">{itemsBar.text}</p>
					<div class="save-actions"><button type="button" onclick={() => openTab(itemsNext)}>Lanjut ke {sessionTabs.find((item) => item.id === itemsNext)?.label} <span aria-hidden="true">→</span></button></div>
				</div></div>
			<div class="tab-panel" class:active={tab === 'draft'} role="tabpanel" id="panel-draft" aria-labelledby="tab-draft"><OrderDraft ticketId={selected.ticket_id} lane={selected.lane} intent={selected.transaction_intent} revision={itemRevision} active={tab === 'draft'} {graphql} onState={(value) => transactionState = value} />
				<div class="step-bar"><p role="status">{draftBar}</p></div></div>{/key}
			</div>
			<aside class="session-side" aria-label="Ringkasan pelayanan">
				<dl class="summary"><div><dt>Keperluan</dt><dd>{selected.transaction_intent === 'customer_buys' ? 'Pelanggan membeli' : selected.transaction_intent === 'customer_sells' ? 'Pelanggan menjual' : 'Belum ditentukan'}</dd></div>{#if selected.transaction_intent !== 'customer_buys'}<div><dt>Barang dibawa</dt><dd>{selected.item_count ?? 'Belum dicatat'}</dd></div>{/if}</dl>
				<ReferencePrices lane={selected.lane} intent={selected.transaction_intent} />
			</aside>
			</div>
			</div>
		{/if}
		{#if data.user.role === 'cs'}<CustomerDetailSheet bind:this={customerSheet} open={(ticketId) => selectSession(ticketId)} />{/if}
	</section>
</main>

<style>
	:global(body) { margin: 0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	:global(*) { box-sizing: border-box; }
	section { max-width: 1050px; margin: auto; padding: 36px clamp(20px, 4vw, 48px); }
	h1, h2 { font-family: 'Safar Playfair', Georgia, serif; }
	h1 { font-size: 2rem; margin: 0; }
	h2 { font-size: 1.25rem; margin: 0; }
	p { color: #606060; line-height: 1.5; }
	.intro { margin: 10px 0 26px; }
	.actions { display: flex; flex-wrap: wrap; gap: 12px; } .admin-workspace > .actions { margin-top: 24px; }
	/* Issue buttons carry the lane colours used on the kiosk and TV: gold for logam mulia, sapphire for perhiasan. */
	.admin-workspace .lane-button { min-height: 56px; padding-inline: 22px; font-weight: 700; }
	.admin-workspace.admin-workspace .lane-perhiasan { border-color: #2f4f8f; background: #2f4f8f; color: #fffcf5; }
	.admin-workspace.admin-workspace .lane-perhiasan:hover:not(:disabled) { border-color: #3d63ad; background: #3d63ad; }
	button { min-height: 48px; padding: 10px 18px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-weight: 650; cursor: pointer; }
	button:hover:not(:disabled) { background: #d9a42e; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	button:focus-visible, a:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.secondary { background: #fff; border: 1px solid #c9c5bb; }
	.message { padding: 12px; border: 1px solid #dca8a8; border-radius: 8px; color: #8e1e1e; background: #fff7f7; }
	.issued { display: flex; align-items: baseline; flex-wrap: wrap; gap: 12px; margin-top: 22px; padding: 18px 22px; border: 1px solid #d3c49b; border-radius: 12px; background: #fffcf6; color: #182332; }
	.issued-lm { border-color: #e2c873; background: #f6e7b4; } .issued-perhiasan { border-color: #b4c4e4; background: #dbe4f5; }
	.issued span { color: #3f4b5a; } .issued a { color: #182332; font-weight: 700; text-underline-offset: 4px; }
	.issued strong { font-size: 1.6rem; font-variant-numeric: tabular-nums; }
	.table-wrap { overflow-x: auto; border: 1px solid #e8e4d8; border-radius: 12px; background: #fff; }
	.pagination { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-top: 16px; }
	.intake { margin-top: 24px; padding: 26px; border: 1px solid #e9e1d2; border-radius: 16px; background: #fffcf6; }
	.session-search { display: flex; flex-wrap: wrap; align-items: end; gap: 12px; margin-bottom: 20px; }
	fieldset { display: grid; gap: 16px; padding: 0; border: 0; }
	label { display: grid; gap: 6px; font-weight: 600; }
	input, select { width: 100%; min-height: 48px; padding: 10px 12px; border: 1px solid #c9c5bb; border-radius: 8px; font: inherit; }
	input:focus-visible, select:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	table { width: 100%; border-collapse: collapse; text-align: left; font-variant-numeric: tabular-nums; }
	th, td { padding: 14px 16px; border-bottom: 1px solid #eeeae2; }
	th { color: #606060; font-size: .8rem; }
	tr:last-child td { border-bottom: 0; }
	@media (max-width: 600px) { .actions { flex-direction: column; } .actions button { width: 100%; } }


	.queue-today { margin-top: 24px; padding: 26px; border: 1px solid #e9e1d2; border-radius: 16px; background: #fffcf6; }
	@media (max-width: 600px) { .queue-today, .intake { padding: 18px; } }

	.cancelled-banner { margin-top: 24px; padding: 14px 18px; border: 1px solid #dca8a8; border-radius: 12px; background: #fff7f7; color: #6e1a1a; line-height: 1.5; }
	.cancelled-tag { display: inline-block; margin-left: 6px; padding: 2px 8px; border-radius: 99px; background: #f6dede; color: #6e1a1a; font-size: .75rem; font-weight: 700; }
	.cancelled-tag.done-tag { background: #dcefe2; color: #1d5233; }
	.cancelled-banner.done-banner { border-color: #a9d3b6; background: #f3faf5; color: #1d5233; }
	.cancelled-banner.stale-banner { border-color: #e2c873; background: #fbf3dd; color: #5c3a04; }
	.cancel-session { width: min(560px, calc(100vw - 32px)); max-width: none; max-height: calc(100dvh - 48px); margin: auto; padding: 0; border: 0; border-radius: 16px; background: none; box-shadow: 0 24px 64px rgb(15 23 35 / .28); }
	.cancel-session::backdrop { background: rgb(15 23 35 / .5); }
	.admin-workspace .session-bar button.link, .admin-workspace .session-bar button.link:hover:not(:disabled) { min-height: 44px; padding: 6px 4px; border: 0; background: none; color: #8e1e1e; font-weight: 650; text-decoration: underline; text-underline-offset: 4px; }
	.cancel-panel { display: grid; gap: 12px; padding: 22px; border: 1px solid #dca8a8; border-radius: 16px; background: #fff7f7; }
	.cancel-panel p { margin: 0; }
	.cancel-reasons { display: grid; gap: 6px; margin: 0; padding: 0; border: 0; } .cancel-reasons legend { margin-bottom: 6px; font-weight: 700; }
	.cancel-reasons label { display: flex; align-items: center; gap: 10px; min-height: 40px; } .cancel-reasons input { width: 20px; height: 20px; margin: 0; }
	.admin-workspace .cancel-panel button.danger { border-color: #a32020; background: #a32020; color: #fff; } .admin-workspace .cancel-panel button.danger:hover:not(:disabled) { border-color: #8a1a1a; background: #8a1a1a; }
	#nomor-hari-ini { scroll-margin-top: 100px; }
	/* Nomor hari ini: one contextual action per row, the rest behind "Lainnya". */
	.today-table td { padding-block: 10px; vertical-align: middle; }
	.today-table .actions-head { text-align: right; }
	.row-actions { display: flex; justify-content: flex-end; align-items: center; gap: 8px; white-space: nowrap; }
	.admin-workspace .row-actions button.secondary { min-height: 40px; padding: 8px 14px; font-size: .875rem; }
	.admin-workspace .row-actions button.secondary.row-primary { border-color: #8f856f; color: #1a1a1a; font-weight: 700; }
	.admin-workspace .row-actions button.secondary.more-button { display: inline-flex; align-items: center; gap: 6px; border-color: transparent; background: transparent; color: #3f4b5a; font-weight: 600; }
	.admin-workspace .row-actions button.secondary.more-button:hover, .admin-workspace .row-actions button.secondary.more-button[aria-expanded="true"] { border-color: #e2dccd; background: #f6f2e8; }
	.more-button svg { width: 12px; height: 12px; }
	.status { display: inline-block; padding: 3px 10px; border-radius: 99px; font-size: .8rem; font-weight: 700; white-space: nowrap; }
	.status-waiting { background: #f6ecd0; color: #6b4e0c; }
	.status-called { background: #dfe7f4; color: #24406f; }
	.status-absent { background: #ece9e2; color: #4c4a45; }
	.status-cancelled { background: #f6dede; color: #6e1a1a; }
	.status-completed { background: #dcefe2; color: #1d5233; }
	.more-menu { position: fixed; z-index: 40; min-width: 200px; padding: 6px; border: 1px solid #e9e1d2; border-radius: 10px; background: #fffcf5; box-shadow: 0 12px 28px #18233226; }
	.admin-workspace .more-menu [role="menuitem"] { display: flex; align-items: center; width: 100%; min-height: 44px; padding: 10px 12px; border: 0; border-radius: 7px; background: transparent; color: #202b3a; text-align: left; text-decoration: none; font: inherit; font-size: .875rem; font-weight: 600; }
	.admin-workspace .more-menu [role="menuitem"]:hover:not(:disabled) { background: #f3eee3; }
	.admin-workspace .more-menu .danger-item { margin-top: 4px; border-top: 1px solid #eee7d8; border-radius: 0 0 7px 7px; color: #8e1e1e; }
	.history-sheet { position: fixed; inset: 0 0 0 auto; width: min(440px, 100vw); max-width: 100vw; height: 100dvh; max-height: 100dvh; margin: 0; padding: 28px 24px; border: 0; border-left: 1px solid #e9e1d2; background: #fffcf6; box-shadow: -16px 0 40px #18233226; overflow-y: auto; }
	.history-sheet::backdrop { background: #1823324d; }
	.admin-workspace .history-sheet button.secondary.sheet-close { position: absolute; top: 20px; right: 20px; min-height: 40px; padding: 8px 14px; font-size: .875rem; }
	.today-table td:nth-child(-n+3) { white-space: nowrap; }
	.status-serving { background: #dcebee; color: #1f4b5c; }
	/* The lowest waiting number per lane: the one "Panggil berikutnya" calls. */
	.next-tag { margin-left: 8px; padding: 2px 8px; border: 1px solid #c89116; border-radius: 99px; background: #fff8e6; color: #6b4e0c; font-size: .72rem; font-weight: 700; vertical-align: 1px; }
	.call-line { display: block; margin-top: 4px; color: #526070; font-size: .78rem; font-weight: 600; white-space: normal; }
	.today-table tr.late, .today-table tr.late td { background: #fdf3e1; } .today-table tr.late .call-line { color: #7a4b06; font-weight: 700; }
	.admin-workspace .row-actions button.secondary.recall-button { min-height: 40px; padding: 8px 14px; font-size: .875rem; font-weight: 700; }
	.admin-workspace .row-actions button.secondary.recall-button.urgent { border-color: #b7791f; background: #f8e2c2; color: #5c3a05; }
	.handled { color: #526070; font-size: .85rem; font-weight: 600; }
	.lane-filters { margin-bottom: 8px; }
	/* Sesi saya: one compact row per session (number, lane and date, open), five at first. */
	.session-list { display: grid; margin: 0; padding: 0; list-style: none; border-top: 1px solid #eee7d9; }
	.session-list li { display: grid; grid-template-columns: minmax(0, auto) minmax(0, 1fr) auto; align-items: center; gap: 8px 14px; padding: 10px 0; border-bottom: 1px solid #eee7d9; }
	.session-number { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; } .session-number .cancelled-tag { margin-left: 0; }
	.session-meta { color: #526070; font-size: .875rem; }
	.admin-workspace .session-list button.secondary { min-height: 40px; padding: 8px 14px; font-size: .875rem; }
	.admin-workspace button.secondary.show-all { margin-top: 12px; }
	@container admin-content (max-width: 520px) { .session-list li { grid-template-columns: 1fr auto; } .session-meta { grid-column: 1; grid-row: 2; } .session-list li button { grid-row: 1 / span 2; grid-column: 2; } }
	/* On a laptop (1280px with the menu open) the five columns fit only with tighter sides. */
	@container admin-content (max-width: 1040px) {
		.admin-workspace.admin-workspace .today-table th, .admin-workspace.admin-workspace .today-table td { padding-inline: 10px; }
		.admin-workspace .row-actions button.secondary, .admin-workspace .row-actions button.secondary.recall-button { padding-inline: 10px; }
	}
	/* Cards once the content is narrower than the table needs (portrait tablets included), so no row scrolls sideways. */
	@container admin-content (max-width: 900px) {
		.today-table thead { display: none; }
		.today-table tr { display: grid; grid-template-columns: 1fr auto; gap: 6px 12px; padding: 14px 16px; border-bottom: 1px solid #eeeae2; }
		.today-table tr:last-child { border-bottom: 0; }
		.today-table td { padding: 0; border: 0; }
		.today-table td:nth-child(2), .today-table td:nth-child(3) { grid-row: 2; color: #606060; font-size: .875rem; }
		.today-table td:nth-child(3) { justify-self: end; }
		.today-table td:nth-child(4) { grid-row: 1; grid-column: 2; justify-self: end; }
		.today-table td:last-child { grid-column: 1 / -1; padding-top: 6px; }
		.row-actions { flex-wrap: wrap; justify-content: flex-start; }
		.admin-workspace .row-actions button.secondary.more-button { margin-left: auto; }
		.today-table td:nth-child(4) { text-align: right; } .today-table .call-line { max-width: 22rem; margin-left: auto; }
	}
	.in-session .queue-lists { display: none; }
	.nowrap { white-space: nowrap; }
	.find-session { margin: 4px 0 18px; border: 1px solid #e9e1d2; border-radius: 12px; background: #fffdf6; }
	.find-session > summary { min-height: 44px; padding: 11px 16px; color: #182332; font-weight: 700; cursor: pointer; }
	.find-session > summary:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.find-session[open] > summary { border-bottom: 1px solid #eee7d9; }
	.find-session > :not(summary) { margin-inline: 16px; } .find-session > .session-search { margin-top: 14px; }
	.filters { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 16px; }
	.admin-workspace.admin-workspace .filters button.filter { display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 8px 14px; border-color: #ded6c4; border-radius: 99px; font-size: .875rem; font-weight: 650; }
	.admin-workspace.admin-workspace .filters button.filter[aria-pressed='true'] { border-color: #182332; background: #182332; color: #fffcf5; }
	.filters span { font-variant-numeric: tabular-nums; opacity: .75; }
	/* Session workspace: one header card of three rows. The title bar and the tab row stay in view below the admin
	   top bar; the desk and stage row between them scrolls away, so the panel keeps most of the screen. The header
	   box itself is dissolved so each row sticks within the whole session, not within the header. */
	.session { --head-top: 92px; }
	.session-head { display: contents; }
	.session-bar, .strips, .tabs { padding-inline: 18px; border: 1px solid #e9e1d2; border-block-width: 0; background: #fffcf5; }
	.session-bar { position: sticky; top: var(--head-top); z-index: 6; display: flex; flex-wrap: wrap; align-items: center; gap: 12px 18px; padding-block: 8px; border-top-width: 1px; border-radius: 16px 16px 0 0; }
	.admin-workspace .session-bar .back { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 8px 14px; }
	.session-title { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 14px; flex: 1 1 220px; min-width: 0; }
	.admin-workspace.admin-workspace .session-title h1 { flex: none; font-size: 1.6rem; line-height: 1.1; font-variant-numeric: lining-nums tabular-nums; }
	/* The name the customer gave at the kiosk, for greeting them; staff only. */
	.call-name { display: block; margin-top: 2px; color: #526070; font-size: .82rem; font-weight: 600; overflow-wrap: anywhere; }
	.call-greet strong { color: #182332; }
	.session-title p { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 0; color: #526070; font-size: .92rem; }
	.session-title .customer { color: #182332; }
	.admin-workspace.admin-workspace .session-title button.customer-open { min-height: 32px; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-decoration: underline; text-decoration-color: #c89116; text-decoration-thickness: 2px; text-underline-offset: 4px; cursor: pointer; }
	.admin-workspace.admin-workspace .session-title button.customer-open:hover { text-decoration-color: #182332; }
	.lane-dot { width: 10px; height: 10px; border-radius: 50%; } .lane-dot-lm { background: #c89116; } .lane-dot-perhiasan { background: #2f4f8f; }
	.tabs { position: sticky; top: calc(var(--head-top) + var(--bar-h, 0px) - 1px); z-index: 5; display: flex; gap: 4px; margin: 0 0 16px; padding-top: 4px; overflow-x: auto; border-bottom-width: 1px; border-radius: 0 0 16px 16px; box-shadow: 0 6px 18px -14px rgba(24, 35, 50, .45); }
	.admin-workspace .tabs button.tab { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 6px 16px; border: 0; border-bottom: 3px solid transparent; border-radius: 0; background: none; color: #526070; white-space: nowrap; }
	.admin-workspace .tabs button.tab:hover:not(:disabled) { background: #f5efe2; color: #182332; }
	.admin-workspace .tabs button.tab[aria-selected='true'] { border-bottom-color: #c89116; color: #182332; }
	.unsaved { width: 8px; height: 8px; border-radius: 50%; background: #c26a12; }
	.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
	.session-layout { display: grid; gap: 24px; align-items: start; }
	.session-main, .session-side { min-width: 0; }
	.tab-panel { display: none; } .tab-panel.active { display: block; }
	.tab-panel > :global(:first-child), .session-side > :global(:first-child) { margin-top: 0; }
	/* One save for the Pelanggan tab, kept in view at the bottom while the CS fills the sections. */
	.save-bar, .step-bar { position: sticky; bottom: 0; z-index: 2; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 20px; margin-top: 24px; padding: 14px 18px; border: 1px solid #e9e1d2; border-radius: 14px; background: #fffcf6; box-shadow: 0 -6px 18px rgb(32 43 58 / .08); }
	.save-bar.dirty, .step-bar.warn { border-color: #c7a65d; }
	.save-bar p, .step-bar p { flex: 1 1 16rem; margin: 0; color: #526070; }
	.save-bar.dirty p, .step-bar.warn p { color: #5c3a04; font-weight: 600; }
	.save-bar p.failed { color: #8e1e1e; font-weight: 600; }
	.save-actions { display: flex; flex-wrap: wrap; gap: 10px; }
	@media (max-width: 600px) { .save-bar, .step-bar { gap: 8px; padding: 10px 12px; } .save-bar p, .step-bar p { font-size: .9rem; } .save-actions { width: 100%; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; } .save-actions button { width: 100%; min-height: 44px; padding: 8px 12px; } .save-actions button:only-child { grid-column: 1 / -1; } }
	.summary { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin: 0; padding: 18px 20px; border: 1px solid #e9e1d2; border-radius: 16px; background: #fffcf6; }
	.summary dt { color: #526070; font-size: .8rem; } .summary dd { margin: 2px 0 0; color: #182332; font-weight: 700; }
	.cancelled-banner { margin-top: 0; margin-bottom: 16px; }
	@container admin-content (min-width: 1080px) {
		.session-layout { grid-template-columns: minmax(0, 1fr) 360px; }
		/* The summary and reference prices stay in view beside long tabs, below the sticky title bar and tabs. */
		.session-side { position: sticky; top: calc(var(--head-top) + var(--bar-h, 0px) + 84px); }
	}
	/* Covers the few pixels between the sticky top bar and the sticky session header. */
	.session-bar::before { content: ''; position: absolute; top: -9px; left: -1px; right: -1px; height: 8px; background: #efe8da; pointer-events: none; }
	@media (max-width: 900px) { .session { --head-top: 88px; } }
	@media (max-width: 600px) { .session-bar, .tabs { position: static; } .session-bar, .strips, .tabs { padding-inline: 12px; } .session-bar { padding-top: 12px; } .admin-workspace.admin-workspace .session-title h1 { font-size: 1.6rem; } }
	/* Desk and stage share one row on wide screens; each keeps its own controls. */
	.strips { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 28px; padding-block: 8px 4px; box-shadow: inset 0 1px #ece4d3; }
	.strips > :global(.desk), .strips > :global(.stage) { flex: 1 1 auto; margin-top: 0; padding-top: 0; border-top: 0; }
	.strips > :global(.stage) { flex-grow: 0; }
</style>
