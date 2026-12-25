import { createSchema, createYoga } from 'graphql-yoga';
import { GraphQLError } from 'graphql';
import { deskStatuses, myAvailability, seenAtDashboard, setAvailability } from './queue-availability';
import { adminActiveServices, assignWaitingNumbers, callTicket, issueTicket, myQueueDesk, listTodayTickets, listTodayTicketPage, queueHistory, recallTicket, setAbsence, setCancellation, todayQueueSummary, type QueueLane } from './queue';
import { cancelServiceSession, completeServiceSession, findServiceSession, getServiceIntake, listServiceSessions, openServiceSession, saveServiceIntake, saveTransactionIntent } from './service-session';
import { addServiceItem, listServiceItems, saleStockItems } from './service-items';
import { addInspectionNote, listInspectionNotes, listPendingInspections, pendingInspectionSummary, type InspectionInput } from './inspection';
import { randomUUID } from 'node:crypto';
import { activeDesk, myDesk, placeSessionAtMyDesk, releaseDesk, selectMyDesk } from './service-desks';
import { getDraftOrder, listDraftItems, openDraftOrder, reviewDraftOrder } from './order-drafts';
import { currentPriceDisplay, savePriceDisplay } from './price-display';
import { currentSafarAccount, saveSafarAccount } from './safar-account';
import type { PriceDisplay } from '../price-display';
import { currentReferenceFormula, currentReferencePrices, publishFormulaPrices, publishReferencePrices, referencePriceHistory, saveReferenceFormula } from './reference-prices';
import type { FormulaInputs, FormulaParameters } from '../reference-price-formula';
import { marketPrices, refreshMarketSource } from './market-prices';
import { getServiceStage, saveServiceStage } from './service-stage';
import { listTransactionVersions, saveTransactionVersion, type TransactionAmount, type TransactionDiscount } from './transaction-versions';
import { applyPurchasePick, purchasePricing, sessionPurchasePick } from './purchase';
import { listRemovedItems, removeServiceItem } from './item-removal';
import { saveItemPurity, sessionPricing, useLatestPrices, type PurityInput } from './item-pricing';
import { createDocumentLink, documentSharing } from './document-links';
import { createSaleAgreementRequest, saleAgreementState, type SaleAgreementInput } from './sale-agreements';
import { cancelPaymentConfirmation, cashDay, closeCashDay, confirmPayment, financeDashboard, getPayment, listCashClosings, listPayments, paidUnfinished, paymentSummary, sessionPayment, submitPayment, type PaymentFilter } from './payments';
import { inspectionConsentContext, inspectionConsentHistory, createInspectionConsentRequest, resolveInspectionConsentRequest } from './inspection-consent-requests';
import { findTransferSession, findTransferRecipient, listTransferRecipients, transferHistory, transferSession, resolveTransfer } from './session-transfer';
import { currentInspectionConsentPublication, listInspectionConsentDrafts, publishInspectionConsentDraft, saveInspectionConsentDraft } from './inspection-consent-drafts';
import { claimDeviceOffer, deviceQueueState, leaveDeviceQueue, requestInspectionDevice, settleDeviceQueues, touchDeviceQueue, type DeviceRequest } from './device-queue';
import { adminReleaseInspectionDevice, inspectionDeviceRelease, listInspectionDevices, releaseInspectionDevice, reserveInspectionDevice, setInspectionDeviceCamera, touchInspectionDevice } from './inspection-devices';
import { cancelProcessingHandover, createProcessingHandover, fixStockIntake, getProcessingHandover, listProcessingHandovers, recordProcessingResult, resultStockItems, stockIntake, stockTabCounts, type HandoverInput, type ResultInput } from './processing-handovers';
import { buybackCategories, recentStockBatches, saveStockBatch, stockCatalog, type BatchInput } from './stock-catalog';
import { createStockItem, listStockItems, getStockItem, adjustStock, resolveStockMovement, previewStockAdjustment, previewStockCorrection, correctStockMovement, resolveStockCorrection, stockHistory } from './manual-stock';
import { paymentHistory, serviceHistory, stockMovementHistory, transferHistoryLog, type PaymentHistoryFilter, type ServiceHistoryFilter, type StockHistoryFilter } from './history';

async function queueAccess(request: Request) {
	const { auth, authPool } = await import('./auth');
	const session = await auth.api.getSession({ headers: request.headers });
	if (!session) throw new GraphQLError('Silakan masuk.', { extensions: { code: 'UNAUTHENTICATED' } });
	if (session.user.role !== 'admin' && session.user.role !== 'cs') {
		throw new GraphQLError('Akses tidak tersedia.', { extensions: { code: 'FORBIDDEN' } });
	}
	return { pool: authPool, actorId: session.user.id, role: session.user.role };
}

async function kioskAccess(request: Request) {
	const { auth, authPool } = await import('./auth');
	const session = await auth.api.getSession({ headers: request.headers });
	if (!session) throw new GraphQLError('Silakan masuk.', { extensions: { code: 'UNAUTHENTICATED' } });
	if (session.user.role !== 'kiosk') throw new GraphQLError('Akses tidak tersedia.', { extensions: { code: 'FORBIDDEN' } });
	return { pool: authPool, userId: session.user.id, sessionId: session.session.id };
}

// Finance confirms payments; admins may read the payment list without customer names or bank accounts.
// Changes that would alter what Finance confirmed are refused while the session is paid.
const paidError = (error: unknown) => error instanceof Error && error.message === 'Payment confirmed'
	? new GraphQLError('Pembayaran sudah dikonfirmasi Finance.', { extensions: { code: 'PAYMENT_CONFIRMED' } }) : error;
// Refusals the CS can act on when the customer buys from stock, as codes the session page explains.
const buyingCodes: Record<string, string> = { 'Items recorded': 'ITEMS_RECORDED', 'Stock insufficient': 'STOCK_INSUFFICIENT', 'Stock item required': 'STOCK_REQUIRED', 'Buyback category required': 'CATEGORY_REQUIRED' };
const sessionError = (error: unknown) => error instanceof Error && buyingCodes[error.message]
	? new GraphQLError(error.message, { extensions: { code: buyingCodes[error.message] } }) : paidError(error);

// A CS calls one customer at a time; the queue pages explain these codes.
const callRefusals: Record<string, { code: string; message: string }> = {
	'Caller awaiting customer': { code: 'CALLER_AWAITING_CUSTOMER', message: 'Nomor yang Anda panggil sebelumnya belum dimulai.' },
	'Caller without desk': { code: 'CALLER_WITHOUT_DESK', message: 'Pilih meja Anda terlebih dahulu.' },
	'Caller serving at desk': { code: 'CALLER_SERVING', message: 'Anda masih melayani pelanggan di meja.' }
};

// Refusals an admin can act on in Barang masuk and Serah terima, as codes the pages explain.
const processingCodes: Record<string, string> = { 'Items unavailable': 'ITEMS_UNAVAILABLE', 'Items incomplete': 'ITEMS_INCOMPLETE', 'Item unavailable': 'ITEM_UNAVAILABLE', 'Result recorded': 'RESULT_RECORDED', 'Handover cancelled': 'HANDOVER_CANCELLED', 'Invalid finish date': 'INVALID_FINISH_DATE', 'Stock unavailable': 'STOCK_UNAVAILABLE', 'Stock changed': 'STOCK_CHANGED', 'Batch unavailable': 'BATCH_UNAVAILABLE', 'Stock insufficient': 'STOCK_INSUFFICIENT', 'Item name exists': 'ITEM_NAME_EXISTS' };
const processing = async <T>(work: () => Promise<T>) => {
	try { return await work(); }
	catch (error) { throw error instanceof Error && processingCodes[error.message] ? new GraphQLError(error.message, { extensions: { code: processingCodes[error.message] } }) : error; }
};

async function financeAccess(request: Request, write = false) {
	const { auth, authPool } = await import('./auth');
	const session = await auth.api.getSession({ headers: request.headers, query: { disableCookieCache: true } });
	if (!session) throw new GraphQLError('Silakan masuk.', { extensions: { code: 'UNAUTHENTICATED' } });
	const role = session.user.role;
	if (role !== 'finance' && (write || role !== 'admin')) throw new GraphQLError('Akses tidak tersedia.', { extensions: { code: 'FORBIDDEN' } });
	return { pool: authPool, actorId: session.user.id, viewer: role === 'finance' ? 'finance' as const : 'admin' as const };
}

async function adminAccess(request: Request) {
	const { auth, authPool } = await import('./auth');
	const session = await auth.api.getSession({ headers: request.headers, query: { disableCookieCache: true } });
	if (!session) throw new GraphQLError('Silakan masuk.', { extensions: { code: 'UNAUTHENTICATED' } });
	if (session.user.role !== 'admin') throw new GraphQLError('Akses tidak tersedia.', { extensions: { code: 'FORBIDDEN' } });
	return { pool: authPool, actorId: session.user.id };
}

// The Riwayat pelayanan page: admins see every queue number, a CS only the sessions they hold.
async function historyAccess(request: Request) {
	const { auth, authPool } = await import('./auth');
	const session = await auth.api.getSession({ headers: request.headers, query: { disableCookieCache: true } });
	if (!session) throw new GraphQLError('Silakan masuk.', { extensions: { code: 'UNAUTHENTICATED' } });
	const role = session.user.role;
	if (role !== 'admin' && role !== 'cs') throw new GraphQLError('Akses tidak tersedia.', { extensions: { code: 'FORBIDDEN' } });
	return { pool: authPool, viewer: { id: session.user.id, role: role as 'admin' | 'cs' } };
}

export const yoga = createYoga({
	graphqlEndpoint: '/api/graphql',
	graphiql: false,
	context: ({ request }) => ({ request }),
	schema: createSchema({
		typeDefs: `
			enum QueueLane { lm perhiasan }
			enum QueueStatus { waiting called absent cancelled }
			enum AbsenceAction { absent restore }
			enum CancellationAction { cancel restore }
			type QueueTicket { id: ID!, lane: QueueLane!, number: Int!, call_name: String, desk_label: String, service_date: String!, status: QueueStatus!, issued_time: String, service_cancelled: Boolean, service_completed: Boolean, can_open_service: Boolean, can_start_service: Boolean, can_change_absence: Boolean, session_started: Boolean, recall_count: Int, called_seconds_ago: Int, is_next: Boolean }
			type ServiceSession { ticket_id: ID!, started_at: String!, unplaced_desk: String }
			type ServiceSessionEntry { ticket_id: ID!, started_at: String!, lane: QueueLane!, number: Int!, service_date: String!, cancelled: Boolean!, completed: Boolean! }
			type CancelledSession { cancelled_at: String!, cancel_reason: String! }
			type DeviceHolder { desk_label: String, cs_name: String }
			type DeviceReservation { id: ID!, device_id: ID!, ticket_id: ID!, item_id: ID!, phase: String!, desk_label: String, camera: String!, no_camera_reason: String, started_at: String!, cs_name: String, ticket_label: String!, mine: Boolean!, token: String }
			type InspectionDevice { id: ID!, label: String!, kind: String!, camera: Boolean!, camera_url: String, camera_stream: String, active: Boolean!, reservation: DeviceReservation }
			type DeviceReserveResult { status: String!, holder: DeviceHolder, reservation: DeviceReservation }
			type DeviceRelease { reason: String!, note: String }
			extend type Query { inspectionDevices: [InspectionDevice!]!, inspectionDeviceRelease(id: ID!): DeviceRelease }
			type DeviceQueueKind { kind: String!, waiting: Int!, units: Int!, held_by: [String!]! }
			type DeviceQueueEntry { id: ID!, kind: String!, ticket_id: ID!, item_id: ID!, phase: String!, offered_device_id: ID, offered_label: String, offer_seconds: Int, position: Int! }
			type DeviceQueueState { kinds: [DeviceQueueKind!]!, mine: DeviceQueueEntry }
			type DeviceRequestResult { status: String!, reservation: DeviceReservation, queue: DeviceQueueEntry }
			extend type Query { inspectionDeviceQueue: DeviceQueueState! }
			extend type Mutation { requestInspectionDevice(id: ID!, kind: String!, ticketId: ID!, itemId: ID!, phase: String!): DeviceRequestResult!, claimDeviceOffer(entryId: ID!, reservationId: ID!): DeviceRequestResult!, touchDeviceQueue(id: ID!): Boolean!, leaveDeviceQueue(id: ID!): Boolean! }
			type PriceView { ok: Boolean!, key: String, label: String, karat: Int, per_gram: String, amount: String, problem: String }
			type ItemPhasePrice { weight: String, purity: String, karat: String, checklist_complete: Boolean, price: PriceView! }
			type ItemPricing { item_id: ID!, description: String!, buyback_key: String, rejected: Boolean!, initial: ItemPhasePrice!, validation: ItemPhasePrice!, basis: ItemPhasePrice! }
			type PricePublicationRef { id: ID!, published_at: String! }
			type SessionPricing { publication: PricePublicationRef, fixed: Boolean!, newer: Boolean!, items: [ItemPricing!]! }
			input ItemPurityInput { id: ID!, itemId: ID!, phase: InspectionPhase!, purity: String, karat: String }
			type ItemPurityResult { status: String!, id: ID!, item_id: ID!, phase: InspectionPhase!, purity_percent: String, karat: String, created_at: String }
			extend type Query { sessionPricing(ticketId: ID!): SessionPricing }
			type LmPrice { key: String!, label: String!, per_unit: String!, per_gram: String! }
			type PurchaseLine { item_id: ID!, locked: Boolean!, quantity: String, price: LmPrice, amount: String, lm_weight: String }
			type PurchasePricing { publication: PricePublicationRef, items: [PurchaseLine!]! }
			type PurchasePickLine { key: String!, label: String!, quantity: Int!, per_unit: String, amount: String }
			type PurchasePick { id: ID!, created_at: String!, applied: Boolean!, lines: [PurchasePickLine!]!, total: String! }
			type PurchasePickResult { status: String! }
			extend type Query { purchasePricing(ticketId: ID!): PurchasePricing, purchasePick(ticketId: ID!): PurchasePick }
			type SafarAccount { id: ID!, bank: String!, account_number: String!, account_name: String!, saved_at: String!, saved_by_name: String! }
			type SaveSafarAccountResult { status: String!, account: SafarAccount }
			extend type Query { safarAccount: SafarAccount }
			extend type Mutation { saveSafarAccount(id: ID!, expectedId: ID, bank: String!, accountNumber: String!, accountName: String!): SaveSafarAccountResult! }
			extend type Mutation { applyPurchasePick(ticketId: ID!, pickId: ID!): PurchasePickResult! }
			type RemoveServiceItemResult { status: String! }
			extend type Mutation { removeServiceItem(ticketId: ID!, itemId: ID!, reason: String): RemoveServiceItemResult! }
			type RemovedServiceItem { id: ID!, description: String!, removal_reason: String, removed_at: String!, removed_by_name: String! }
			extend type Query { removedServiceItems(ticketId: ID!): [RemovedServiceItem!]! }
			extend type Mutation { saveItemPurity(ticketId: ID!, input: ItemPurityInput!): ItemPurityResult!, useLatestPrices(ticketId: ID!): Boolean! }
			extend type Mutation { reserveInspectionDevice(id: ID!, deviceId: ID!, ticketId: ID!, itemId: ID!, phase: String!): DeviceReserveResult!, touchInspectionDevice(id: ID!): Boolean!, setInspectionDeviceCamera(id: ID!, ready: Boolean!, reason: String, note: String): Boolean!, releaseInspectionDevice(id: ID!): Boolean!, adminReleaseInspectionDevice(id: ID!, note: String!): Boolean! }
			type ServiceSessionPage { sessions: [ServiceSessionEntry!]!, nextCursor: ID }
			enum ServiceStage { welcome inspection validation review }
			type QueueDeskLane { lane: QueueLane!, waiting: Int!, next_id: ID, next_number: Int }
			type QueueDeskService { ticket_id: ID!, lane: QueueLane!, number: Int!, service_date: String!, call_name: String, session_started: Boolean!, desk_label: String, called_desk: String, tablet_connected: Boolean!, service_stage: ServiceStage, agreed: Boolean!, transaction_intent: TransactionIntent, identity_complete: Boolean!, recall_count: Int, called_seconds_ago: Int }
			type QueueDeskAbsent { ticket_id: ID!, lane: QueueLane!, number: Int! }
			type QueueDesk { lanes: [QueueDeskLane!]!, active: [QueueDeskService!]!, absent: [QueueDeskAbsent!]!, availability: QueueAvailability! }
			enum QueueState { no_desk paused soon ready awaiting serving empty }
			type QueueAvailability { state: QueueState!, accepting: Boolean!, ready_in: Int }
			type DeskStatus { id: ID!, label: String!, has_tablet: Boolean!, cs_name: String, state: QueueState!, lane: QueueLane, number: Int }
			type ServiceStageState { stage: ServiceStage, version: Int!, auto: Boolean!, agreed: Boolean!, completed: Boolean!, intent: TransactionIntent, lane: QueueLane!, has_item: Boolean!, review_ready: Boolean! }
			type ServiceStageResult { status: String!, stage: ServiceStage, version: Int! }
			type DeskAssignment { id: ID!, desk_label: String!, assigned_at: String!, released_at: String, tablet_connected: Boolean }
			type ServiceDesk { id: ID!, label: String!, has_tablet: Boolean!, held_by: String, showing: String }
			type MyDesk { desk: ServiceDesk, desks: [ServiceDesk!]! }
			type DraftOrder { id: ID!, ticket_id: ID!, created_at: String! }
			type DraftOrderReviewInspection { phase: InspectionPhase!, kind: InspectionKind!, status: InspectionStatus!, weight_grams: String, purity_percent: String, customer_result: String }
			type DraftOrderReviewItem { id: ID!, description: String!, inspections: [DraftOrderReviewInspection!]! }
			type DraftOrderReview { id: ID!, intent: TransactionIntent, items: [DraftOrderReviewItem!]! }
			type TransactionVersionItem { item_id: ID!, description: String!, inspections: [DraftOrderReviewInspection!]!, amount_rupiah: String!, weight_grams: String, purity_percent: String, karat: String, price_label: String, per_gram_rupiah: String, formula_rupiah: String, price_note: String }
			type TransactionVersion { id: ID!, version: Int!, intent: TransactionIntent!, amount_source: String!, price_published_at: String, total_rupiah: String!, discount_rupiah: String!, discount_reason: String, created_at: String!, author: String!, status: String!, items: [TransactionVersionItem!]! }
			type AgreementText { id: ID!, body: String! }
			type SaleAgreementRequest { id: ID!, version_id: ID!, version: Int!, created_at: String!, with_declaration: Boolean!, decision: String, declared: Boolean, decided_at: String, signature: String, connected: Boolean!, payout_bank: String, payout_account_number: String, payout_account_name: String, payout_current: Boolean!, payment_method: String, salutation: String, safar_bank: String, safar_account_number: String, safar_account_name: String, akad_name: String, akad_text: String, akad_parts: [[AkadPart!]!] }
			type AkadPart { text: String!, value: Boolean }
			type SaleAgreementState { akad: AgreementText, declaration: AgreementText, identity_confirmed: Boolean!, has_payout_account: Boolean!, payout_bank: String, payout_account_name: String, customer_name: String, request: SaleAgreementRequest }
			type SaleAgreementResult { status: String! }
			type DocumentShareLink { id: ID!, kind: String!, document_id: ID!, created_at: String!, expires_at: String!, expired: Boolean!, access_count: Int!, last_accessed_at: String, created_by_name: String! }
			type DocumentSharing { whatsapp_ready: Boolean!, links: [DocumentShareLink!]! }
			type DocumentLinkResult { status: String!, whatsapp_url: String, expires_at: String }
			type TransactionDetail { ready: Boolean!, latest_version: Int!, versions: [TransactionVersion!]!, payment: PaymentRequest, agreement: SaleAgreementState, sharing: DocumentSharing }
			type PaymentEvent { id: ID, action: String!, method: String, reference: String, note: String, reason: String, actor_name: String!, created_at: String! }
			type PaymentSafarAccount { bank: String!, account_number: String!, account_name: String! }
			type PaymentRequest { id: ID!, ticket_id: ID!, invoice_number: String!, direction: String!, total_rupiah: String!, discount_rupiah: String!, discount_reason: String, submitted_at: String!, lane: QueueLane!, number: Int!, service_date: String!, version: Int!, submitter_name: String!, owner_name: String!, status: String!, completed_at: String, cancel_reason: String, agreed_method: String, customer_name: String, payout_bank: String, payout_account_number: String, payout_account_name: String, payout_version: Int, safar_account: PaymentSafarAccount, last_event: PaymentEvent, earlier: Boolean, waiting_minutes: Int, items: [TransactionVersionItem!], events: [PaymentEvent!] }
			type PaymentPage { requests: [PaymentRequest!]!, nextCursor: ID }
			type PaymentSummary { date: String!, pending: Int!, paid: Int!, receive_cash: String!, receive_transfer: String!, pay_cash: String!, pay_transfer: String! }
			type PaymentSubmitResult { status: String!, request_id: ID, invoice_number: String }
			type PaymentActionResult { status: String! }
			type CashClosingLine { invoice_number: String!, direction: String!, method: String!, total_rupiah: String!, lane: QueueLane!, number: Int!, reference: String, note: String, actor_name: String!, confirmed_at: String! }
			type CashDay { id: ID, date: String!, closed: Boolean!, closable: Boolean!, receive_count: Int!, pay_count: Int!, receive_cash: String!, receive_transfer: String!, pay_cash: String!, pay_transfer: String!, pending_count: Int!, lines: [CashClosingLine!], note: String, closed_at: String, closed_by_name: String }
			type FinanceActivity { id: ID!, action: String!, method: String, created_at: String!, actor_name: String!, invoice_number: String!, direction: String!, total_rupiah: String! }
			type FinanceDashboard { waiting: [PaymentRequest!]!, unclosed_days: [String!]!, activity: [FinanceActivity!]!, today: CashDay! }
			type CashClosingResult { status: String!, date: String! }
			type ServiceCompletionResult { status: String!, completed_at: String, short_items: [String!] }
			type ServiceHistoryEntry { ticket_id: ID!, service_date: String!, lane: QueueLane!, number: Int!, status: String!, started_at: String, completed_at: String, cancelled_at: String, cancel_reason: String, intent: TransactionIntent, owner_name: String, call_name: String, payment_id: ID, invoice_number: String, total_rupiah: String, direction: String, paid: Boolean! }
			type ServiceHistorySummary { total: Int!, completed: Int!, cancelled: Int!, open: Int!, not_served: Int! }
			type HistoryOwner { id: ID!, name: String! }
			type ServiceHistoryPage { entries: [ServiceHistoryEntry!]!, nextCursor: ID, summary: ServiceHistorySummary!, owners: [HistoryOwner!]!, from: String!, to: String! }
			type PaymentHistorySummary { count: Int!, paid: Int!, receive_rupiah: String!, pay_rupiah: String! }
			type PaymentHistoryPage { requests: [PaymentRequest!]!, nextCursor: ID, summary: PaymentHistorySummary!, from: String!, to: String! }
			type StockMovementEntry { id: ID!, created_at: String!, kind: String!, direction: String!, quantity: String!, balance: String!, reason: String!, item_id: ID!, item_name: String!, unit: String!, actor_name: String!, lane: QueueLane, number: Int, service_date: String }
			type StockMovementHistoryPage { movements: [StockMovementEntry!]!, nextCursor: ID, from: String!, to: String! }
			type TransferHistoryEntry { id: ID!, created_at: String!, actor_name: String!, previous_owner_name: String!, new_owner_name: String!, service_date: String!, lane: QueueLane!, number: Int! }
			type TransferHistoryPage { events: [TransferHistoryEntry!]!, nextCursor: ID, from: String!, to: String! }
			extend type Query { serviceHistory(from: String, to: String, status: String, lane: String, owner: ID, after: ID): ServiceHistoryPage!, paymentHistory(from: String, to: String, status: String, direction: String, method: String, after: ID): PaymentHistoryPage!, stockMovementHistory(from: String, to: String, kind: String, q: String, after: ID): StockMovementHistoryPage!, transferHistoryLog(from: String, to: String, after: ID): TransferHistoryPage! }
			extend type Query { financePayments(status: String, date: String, after: ID, q: String): PaymentPage!, financePayment(id: ID!): PaymentRequest, financeSummary(date: String): PaymentSummary!, financeCashDay(date: String): CashDay!, financeCashClosings: [CashDay!]!, financeDashboard: FinanceDashboard!, paidUnfinishedServices: [PaymentRequest!]! }
			extend type Mutation { createDocumentLink(ticketId: ID!, kind: String!, documentId: ID!): DocumentLinkResult!, createSaleAgreementRequest(id: ID!, ticketId: ID!, versionId: ID!, akadPublicationId: ID!, declarationPublicationId: ID, paymentMethod: String!, salutation: String): SaleAgreementResult!, submitPayment(ticketId: ID!, id: ID!, versionId: ID!): PaymentSubmitResult!, confirmPayment(requestId: ID!, id: ID!, method: String!, reference: String, note: String, expectedPayoutVersion: Int): PaymentActionResult!, cancelPaymentConfirmation(requestId: ID!, id: ID!, reason: String!): PaymentActionResult!, closeCashDay(id: ID!, date: String!, note: String): CashClosingResult!, completeServiceSession(ticketId: ID!): ServiceCompletionResult! }
			input TransactionAmountInput { itemId: ID!, amount: String!, note: String }
			input TransactionDiscountInput { amount: String!, reason: String }
			type TransactionVersionResult { status: String!, version: Int! }
			type ReferencePriceEntry { name: String!, unit: String!, amount: String! }
			input ReferencePriceInput { name: String!, unit: String!, amount: String! }
			type ReferencePriceInputs { jewelryBuyback: String!, jewelryPure: String!, sellPerGram: [String!], buybackPerGram: [String!], otherPrices: [String!], lmBuyback: String, lmSell: String }
			input ReferencePriceInputsInput { jewelryBuyback: String!, jewelryPure: String!, sellPerGram: [String!]!, buybackPerGram: [String!]!, otherPrices: [String!] }
			type ReferenceJewelryPrice { key: String!, label: String!, purity: String!, percent: String, amount: String! }
			type ReferenceSellPrice { weight: String!, perGram: String!, amount: String! }
			type ReferenceBuybackPrice { id: String!, label: String!, perGram: String! }
			type ReferenceOtherPrice { id: String!, label: String!, unit: String!, amount: String! }
			type ReferencePriceTable { jewelry: [ReferenceJewelryPrice!]!, sell: [ReferenceSellPrice!], buyback: [ReferenceBuybackPrice!], other: [ReferenceOtherPrice!] }
			type ReferenceBuybackRow { id: String!, label: String! }
			input ReferenceBuybackRowInput { id: String!, label: String! }
			type ReferenceOtherRow { id: String!, label: String!, unit: String! }
			input ReferenceOtherRowInput { id: String!, label: String!, unit: String! }
			type ReferenceFormulaParameters { jewelryPercent: String!, jewelryRoundTo: String!, pureLabel: String!, weights: [String!]!, buybackRows: [ReferenceBuybackRow!]!, otherRows: [ReferenceOtherRow!]!, public: [String!]!, tv: [String!]! }
			input ReferenceFormulaInput { jewelryPercent: String!, jewelryRoundTo: String!, pureLabel: String!, weights: [String!]!, buybackRows: [ReferenceBuybackRowInput!]!, otherRows: [ReferenceOtherRowInput!]!, public: [String!]!, tv: [String!]! }
			type ReferenceFormula { id: ID, saved_at: String, saved_by_name: String, parameters: ReferenceFormulaParameters! }
			type SaveReferenceFormulaResult { status: String!, formula: ReferenceFormula! }
			type PriceDisplayMarket { gold: Boolean!, antamBuy: Boolean!, antamBuyback: Boolean! }
			type PriceDisplayChannel { prices: [String!]!, market: PriceDisplayMarket! }
			type PriceDisplayTv { prices: [String!]!, market: PriceDisplayMarket!, queueSeconds: Int!, priceSeconds: Int! }
			type PriceDisplaySettings { website: PriceDisplayChannel!, tv: PriceDisplayTv! }
			type PriceDisplay { id: ID, saved_at: String, saved_by_name: String, settings: PriceDisplaySettings! }
			type SavePriceDisplayResult { status: String!, display: PriceDisplay! }
			input PriceDisplayMarketInput { gold: Boolean!, antamBuy: Boolean!, antamBuyback: Boolean! }
			input PriceDisplayChannelInput { prices: [String!]!, market: PriceDisplayMarketInput! }
			input PriceDisplayTvInput { prices: [String!]!, market: PriceDisplayMarketInput!, queueSeconds: Int!, priceSeconds: Int! }
			input PriceDisplayInput { website: PriceDisplayChannelInput!, tv: PriceDisplayTvInput! }
			type ReferencePrices { id: ID!, published_at: String!, entries: [ReferencePriceEntry!]!, inputs: ReferencePriceInputs, price_table: ReferencePriceTable }
			type ReferencePricePublication { id: ID!, published_at: String!, publisher_name: String!, entries: [ReferencePriceEntry!]!, previous_entries: [ReferencePriceEntry!], inputs: ReferencePriceInputs }
			type ReferencePriceHistoryPage { publications: [ReferencePricePublication!]!, nextCursor: ID }
			type PublishReferencePricesResult { status: String!, publication: ReferencePrices }
			enum MarketSource { metalpriceapi antam }
			type MarketGold { fetched_at: String!, xau_usd_oz: String!, xag_usd_oz: String, xpd_usd_oz: String, usd_idr: String!, usd_idr_source: String!, idr_per_gram: String!, previous_idr_per_gram: String }
			type MarketAntam { fetched_at: String!, idr_per_gram: String!, previous_idr_per_gram: String, buyback_idr_per_gram: String, previous_buyback_idr_per_gram: String, source_updated_at: String, previous_source_updated_at: String, change_idr_per_gram: String, buyback_change_idr_per_gram: String }
			type MarketSourceStatus { configured: Boolean!, last_attempt_at: String, last_status: String, last_error: String, last_error_http_status: Int, last_error_code: String, next_run_at: String, behind: Boolean! }
			type MarketPrices { gold: MarketGold, antam: MarketAntam, goldStatus: MarketSourceStatus!, antamStatus: MarketSourceStatus! }
			type MarketRefreshResult { status: String!, error_type: String, prices: MarketPrices! }
			enum TransactionIntent { customer_buys customer_sells }
			type ServiceIntake { ticket_id: ID!, lane: QueueLane!, number: Int!, service_date: String!, call_name: String, discovery_source: String, gold_ownership: String, gold_origin: String, purchase_place: String, purchase_year: Int, item_count: Int, intake_version: Int!, transaction_intent: TransactionIntent, cancelled_at: String, cancel_reason: String, completed_at: String }
			type SavedTransactionIntent { transaction_intent: TransactionIntent, intake_version: Int! }
			type SavedIntake { ticket_id: ID!, discovery_source: String, gold_ownership: String, gold_origin: String, purchase_place: String, purchase_year: Int, item_count: Int, intake_version: Int! }
			type ServiceItem { id: ID!, description: String!, stock_item_id: ID, quantity: String, unit: String, buyback_key: String, buyback_label: String, lm_weight: String }
			type SaleStockItem { id: ID!, name: String!, unit: String!, balance: String!, catalog_key: String, price: String }
			enum InspectionPhase { initial validation }
			enum InspectionKind { magnet weight water xrf pmv }
			enum InspectionStatus { pending recorded }
			type InspectionNote { id: ID!, item_id: ID!, phase: InspectionPhase!, kind: InspectionKind!, status: InspectionStatus!, note: String!, weight_grams: String, customer_result: String, purity_percent: String, created_at: String!, item_description: String }
			type PendingInspection { id: ID!, ticket_id: ID!, lane: QueueLane!, number: Int!, service_date: String!, description: String!, phase: InspectionPhase!, kind: InspectionKind!, created_at: String! }
			type PendingInspectionPage { inspections: [PendingInspection!]!, nextCursor: ID }
			input InspectionInput { id: ID!, itemId: ID!, phase: InspectionPhase!, kind: InspectionKind!, status: InspectionStatus!, note: String!, weight_grams: String, customer_result: String, purity_percent: String }
			input ServiceIntakeInput { discovery_source: String, gold_ownership: String, gold_origin: String, purchase_place: String, purchase_year: Int, item_count: Int, intake_version: Int! }
			type QueueTicketPage { tickets: [QueueTicket!]!, nextCursor: ID }
			type QueueLaneSummary { lane: QueueLane!, total: Int!, waiting: Int!, called: Int!, absent: Int!, cancelled: Int!, sessions_opened: Int!, sessions_cancelled: Int! }
			type QueueSummary { service_date: String!, captured_at: String!, lanes: [QueueLaneSummary!]! }
			type QueueHistoryEvent { event_id: ID!, action: String!, actor_name: String!, occurred_at: String! }
			type QueueHistoryPage { events: [QueueHistoryEvent!]!, nextCursor: ID }
			type TransferSession { ticket_id: ID!, owner_id: ID!, intake_version: Int!, cancelled_at: String, cancel_reason: String, completed_at: String, owner_name: String!, service_date: String!, lane: QueueLane!, number: Int! }
			type TransferRecipient { id: ID!, name: String!, email: String! }
			type TransferEvent { id: ID!, actor_name: String!, previous_owner_name: String!, new_owner_name: String!, created_at: String! }
			type TransferResult { id: ID!, ticket_id: ID!, previous_owner_id: ID!, new_owner_id: ID!, actor_id: ID!, created_at: String! }
			type PendingInspectionLaneSummary { lane: QueueLane!, pending_notes: Int!, affected_sessions: Int! }
			type PendingInspectionSummary { captured_at: String!, lanes: [PendingInspectionLaneSummary!]! }
			type InspectionConsentDraft { id: ID!, body: String!, created_at: String!, author: String }
			type InspectionConsentPublication { id: ID!, draft_id: ID!, body: String!, published_at: String!, publisher: String! }
			type InspectionConsentRequest { id: ID!, item_description: String!, action_description: String!, created_at: String!, connected: Boolean, decision: String, decided_at: String, signature: String }
			type InspectionConsentText { id: ID!, body: String! }
			type InspectionConsentItem { item_id: ID!, status: String! }
			type InspectionConsentContext { lane: QueueLane!, publication: InspectionConsentText, request: InspectionConsentRequest, items: [InspectionConsentItem!]! }
			type InspectionConsentRequestCreated { id: ID! }
			type InspectionConsentHistoryEntry { id: ID!, item_description: String!, action_description: String!, created_at: String!, body: String!, actor_name: String!, decision: String, decided_at: String, signature: String }
			type InspectionConsentHistoryPage { entries: [InspectionConsentHistoryEntry!]!, nextCursor: ID }
			type StockItem { id: ID!, name: String!, unit: String!, balance: String!, catalog_key: String, price: String }
			type StockCatalogRow { key: String!, kind: String!, weight: String, name: String!, unit: String!, item_id: ID, balance: String!, version: String!, price: String, in_price_list: Boolean! }
			type StockCatalog { rows: [StockCatalogRow!]!, published_at: String, pure_price: String }
			type StockBatchSummary { id: ID!, mode: String!, reason: String!, created_at: String!, actor_name: String!, line_count: Int!, changed: Int!, pure_only: Boolean! }
			type StockTabCounts { intake: Int!, processing: Int! }
			type BuybackCategory { key: String!, label: String!, per_gram: String }
			input StockBatchLineInput { key: String!, quantity: String!, expectedVersion: String! }
			input StockBatchInput { id: ID!, mode: String!, reason: String!, lines: [StockBatchLineInput!]! }
			type StockBatchSaved { id: ID!, changed: Int! }
			extend type Query { adminStockCatalog: StockCatalog!, adminStockBatches: [StockBatchSummary!]!, adminStockTabCounts: StockTabCounts!, buybackCategories: [BuybackCategory!]! }
			extend type Mutation { saveStockBatch(input: StockBatchInput!): StockBatchSaved! }
			type StockItemPage { items: [StockItem!]!, nextCursor: ID }
			type StockMovement { id: ID!, direction: String!, quantity: String!, reason: String!, balance: String!, created_at: String!, actor_name: String!, kind: String!, corrected: Boolean!, correction_original_id: ID }
			type StockMovementPage { movements: [StockMovement!]!, nextCursor: ID }
			type StockAdjustment { id: ID!, balance: String! }
			input StockCorrectionInput { id: ID!, itemId: ID!, originalId: ID!, reversalId: ID!, replacementId: ID!, quantity: String!, reason: String!, expectedVersion: String! }
			type StockCorrection { id: ID! }
			type StockCorrectionPreview { current_balance: String!, resulting_balance: String!, original_quantity: String!, direction: String!, version: String!, allowed: Boolean! }
			type StockAdjustmentPreview { current_balance: String!, resulting_balance: String!, version: String!, allowed: Boolean! }
			extend type Query { draftOrderReview(ticketId: ID!): DraftOrderReview, transactionDetail(ticketId: ID!): TransactionDetail, adminStockItems(after: ID): StockItemPage!, adminStockItem(id: ID!): StockItem, adminStockHistory(itemId: ID!, after: ID, kind: String): StockMovementPage!, adminStockCorrectionPreview(itemId: ID!, originalId: ID!, quantity: String!): StockCorrectionPreview, adminStockAdjustmentPreview(itemId: ID!, direction: String!, quantity: String!): StockAdjustmentPreview }
			extend type Mutation { saveTransactionVersion(ticketId: ID!, id: ID!, expectedVersion: Int!, amounts: [TransactionAmountInput!]!, discount: TransactionDiscountInput): TransactionVersionResult!, createStockItem(id: ID!, name: String!, unit: String!): StockItem!, adjustStock(id: ID!, itemId: ID!, direction: String!, quantity: String!, reason: String!, expectedVersion: String): StockAdjustment!, resolveStockMovement(id: ID!, itemId: ID!): String!, correctStockMovement(input: StockCorrectionInput!): StockCorrection!, resolveStockCorrection(id: ID!, itemId: ID!): String! }
			type IntakeFix { reason: String!, actor_name: String!, created_at: String! }
			type IntakeItem { item_id: ID!, source_label: String!, lane: QueueLane!, ticket_id: ID!, completed_at: String!, cs_name: String!, description: String!, amount_rupiah: String!, weight_grams: String, purity_percent: String, estimate_grams: String, recorded_weight: String, recorded_purity: String, fix: IntakeFix, buyback_key: String, buyback_label: String }
			type StockIntake { items: [IntakeItem!]!, truncated: Boolean! }
			input IntakeFixInput { id: ID!, itemId: ID!, weight: String!, purity: String!, reason: String!, buybackKey: String }
			input ProcessingHandoverInput { id: ID!, purpose: String!, giverName: String!, receiverName: String!, sealNumber: String, packageCount: Int, note: String, itemIds: [ID!]! }
			type ProcessingHandoverCreated { id: ID!, number: String! }
			type ProcessingHandoverItem { position: Int!, item_id: ID!, source_label: String!, description: String!, weight_grams: String!, purity_percent: String!, amount_rupiah: String!, estimate_grams: String! }
			type ProcessingHandover { id: ID!, number: String!, purpose: String!, giver_name: String!, receiver_name: String!, seal_number: String, package_count: Int, note: String, created_at: String!, created_by_name: String!, item_count: Int!, total_weight: String!, total_estimate: String!, total_amount: String!, status: String!, finished_on: String, fine_weight: String, result_note: String, result_at: String, result_by_name: String, result_stock_name: String, result_stock_unit: String, cancel_reason: String, cancelled_at: String, cancelled_by_name: String, items: [ProcessingHandoverItem!] }
			type ProcessingHandoverPage { handovers: [ProcessingHandover!]!, nextCursor: ID }
			input ProcessingResultInput { handoverId: ID!, finishedOn: String!, fineWeight: String!, note: String, stockItemId: ID, stockKey: String, movementId: ID }
			extend type Query { adminStockIntake: StockIntake!, adminProcessingHandovers(after: ID): ProcessingHandoverPage!, adminProcessingHandover(id: ID!): ProcessingHandover, adminResultStockItems: [StockItem!]! }
			extend type Mutation { fixStockIntake(input: IntakeFixInput!): IntakeItem, createProcessingHandover(input: ProcessingHandoverInput!): ProcessingHandoverCreated!, recordProcessingResult(input: ProcessingResultInput!): ProcessingHandover, cancelProcessingHandover(id: ID!, reason: String!): ProcessingHandover }
			type AdminActiveService { ticket_id: ID!, lane: QueueLane!, number: Int!, service_date: String!, cs_name: String, session_started: Boolean!, desk_label: String, tablet_connected: Boolean!, service_stage: ServiceStage, agreed: Boolean!, transaction_intent: TransactionIntent, since: String }
			type AdminActiveServicePage { services: [AdminActiveService!]!, truncated: Boolean! }
			type Query { myDesk: MyDesk!, adminDeskStatuses: [DeskStatus!]!, adminActiveServices: AdminActiveServicePage!, inspectionConsentHistory(ticketId: ID!, after: ID): InspectionConsentHistoryPage!, inspectionConsentContext(ticketId: ID!): InspectionConsentContext, adminInspectionConsentPublication(kind: String): InspectionConsentPublication, adminInspectionConsentDrafts(kind: String): [InspectionConsentDraft!]!, adminPendingInspectionSummary: PendingInspectionSummary!, adminTransferSession(date: String!, lane: QueueLane!, number: Int!): TransferSession, adminTransferRecipient(email: String!): TransferRecipient, adminTransferRecipients: [TransferRecipient!]!, adminTransferHistory(ticketId: ID!): [TransferEvent!]!, service: String!, todayTickets: [QueueTicket!]!, todayTicketPage(after: ID): QueueTicketPage!, queueHistory(ticketId: ID!, after: ID): QueueHistoryPage!, myServiceSessions(after: ID): ServiceSessionPage!, myServiceSessionByTicket(date: String!, lane: QueueLane!, number: Int!): ServiceSessionEntry, myPendingInspections(after: ID): PendingInspectionPage!, myQueueDesk: QueueDesk!, serviceIntake(ticketId: ID!): ServiceIntake, serviceStage(ticketId: ID!): ServiceStageState, serviceItems(ticketId: ID!): [ServiceItem!]!, saleStockItems(ticketId: ID): [SaleStockItem!]!, inspectionNotes(ticketId: ID!): [InspectionNote!]!, activeDesk(ticketId: ID!): DeskAssignment, draftOrder(ticketId: ID!): DraftOrder, draftOrderItems(ticketId: ID!): [ServiceItem!]!, adminReferencePrices: ReferencePrices, adminReferenceFormula: ReferenceFormula!, adminPriceDisplay: PriceDisplay!, staffReferencePrices: ReferencePrices, adminMarketPrices: MarketPrices!, adminReferencePriceHistory(after: ID): ReferencePriceHistoryPage!, adminTodayQueueSummary: QueueSummary!, adminQueueSummary(serviceDate: String!): QueueSummary! }
			type Mutation { setQueueAvailability(accepting: Boolean!): QueueAvailability!, resolveInspectionConsentRequest(id: ID!, ticketId: ID!): String!, createInspectionConsentRequest(id: ID!, ticketId: ID!, itemId: ID!, publicationId: ID!, action: String!): InspectionConsentRequestCreated!, publishInspectionConsentDraft(id: ID!, draftId: ID!, expectedId: ID, kind: String): String!, saveInspectionConsentDraft(id: ID!, body: String!, kind: String): InspectionConsentDraft!, resolveSessionTransfer(id: ID!, ticketId: ID!, previousOwnerId: ID!, newOwnerId: ID!, expectedVersion: Int!): String!, transferServiceSession(id: ID!, ticketId: ID!, previousOwnerId: ID!, newOwnerId: ID!, expectedVersion: Int!): TransferResult!, issueTicket(id: ID!, lane: QueueLane!): QueueTicket!, issueKioskTicket(id: ID!, lane: QueueLane!, callName: String): QueueTicket!, callTicket(id: ID!): QueueTicket!, recallTicket(ticketId: ID!, requestId: ID!): QueueTicket!, setAbsence(ticketId: ID!, requestId: ID!, action: AbsenceAction!): QueueTicket!, setCancellation(ticketId: ID!, requestId: ID!, action: CancellationAction!): QueueTicket!, openServiceSession(ticketId: ID!): ServiceSession!, cancelServiceSession(ticketId: ID!, reason: String!): CancelledSession!, saveServiceIntake(ticketId: ID!, input: ServiceIntakeInput!): SavedIntake!, saveTransactionIntent(ticketId: ID!, intent: TransactionIntent, version: Int!): SavedTransactionIntent!, saveServiceStage(ticketId: ID!, id: ID!, stage: ServiceStage!, version: Int!, reason: String!): ServiceStageResult!, openDraftOrder(ticketId: ID!): DraftOrder!, addServiceItem(ticketId: ID!, id: ID!, description: String!, stockItemId: ID, quantity: String, buybackKey: String): ServiceItem!, addInspectionNote(ticketId: ID!, input: InspectionInput!): InspectionNote!, releaseDesk(ticketId: ID!, id: ID!): DeskAssignment!, selectMyDesk(deskId: ID): MyDesk!, placeSessionAtMyDesk(ticketId: ID!, id: ID!): DeskAssignment, publishReferencePrices(id: ID!, expectedId: ID, entries: [ReferencePriceInput!]!): PublishReferencePricesResult!, saveReferenceFormula(id: ID!, expectedId: ID, parameters: ReferenceFormulaInput!): SaveReferenceFormulaResult!, savePriceDisplay(id: ID!, expectedId: ID, settings: PriceDisplayInput!): SavePriceDisplayResult!, publishFormulaPrices(id: ID!, expectedId: ID, formulaId: ID, inputs: ReferencePriceInputsInput!): PublishReferencePricesResult!, refreshMarketPrices(source: MarketSource!): MarketRefreshResult! }
		`,
		resolvers: {
			Query: {
				inspectionDevices: async (_: unknown, _args: unknown, { request }: { request: Request }) => { const { pool, actorId } = await queueAccess(request); return listInspectionDevices(pool, actorId); },
				inspectionDeviceRelease: async (_: unknown, args: { id: string }, { request }: { request: Request }) => { const { pool, actorId } = await queueAccess(request); return inspectionDeviceRelease(pool, actorId, args.id); },
				inspectionDeviceQueue: async (_: unknown, _args: unknown, { request }: { request: Request }) => { const { pool, actorId } = await queueAccess(request); await settleDeviceQueues(pool).catch(() => undefined); return deviceQueueState(pool, actorId); },
				sessionPricing: async (_: unknown, args: { ticketId: string }, { request }: { request: Request }) => { const { pool, actorId } = await queueAccess(request); return sessionPricing(pool, args.ticketId, actorId); },
				safarAccount: async (_: unknown, _args: unknown, { request }: { request: Request }) => currentSafarAccount((await queueAccess(request)).pool),
				purchasePricing: async (_: unknown, args: { ticketId: string }, { request }: { request: Request }) => { const { pool, actorId } = await queueAccess(request); return purchasePricing(pool, args.ticketId, actorId); },
				removedServiceItems: async (_: unknown, args: { ticketId: string }, { request }: { request: Request }) => { const { pool, actorId } = await queueAccess(request); return listRemovedItems(pool, args.ticketId, actorId); },
				purchasePick: async (_: unknown, args: { ticketId: string }, { request }: { request: Request }) => { const { pool, actorId } = await queueAccess(request); return sessionPurchasePick(pool, args.ticketId, actorId); },
				draftOrderReview: async (_: unknown, args: { ticketId: string }, { request }: { request: Request }) => { const { pool, actorId } = await queueAccess(request); return reviewDraftOrder(pool, args.ticketId, actorId); },
				transactionDetail: async (_: unknown, args: { ticketId: string }, { request }: { request: Request }) => {
					const { pool, actorId } = await queueAccess(request);
					const detail = await listTransactionVersions(pool, args.ticketId, actorId);
					return detail && { ...detail, payment: await sessionPayment(pool, args.ticketId), agreement: await saleAgreementState(pool, args.ticketId, actorId), sharing: await documentSharing(pool, args.ticketId, actorId) };
				},
				serviceHistory: async (_: unknown, args: ServiceHistoryFilter, { request }: { request: Request }) => { const { pool, viewer } = await historyAccess(request); return serviceHistory(pool, viewer, args); },
				paymentHistory: async (_: unknown, args: PaymentHistoryFilter, { request }: { request: Request }) => { const { pool, viewer } = await financeAccess(request); return paymentHistory(pool, viewer, args); },
				stockMovementHistory: async (_: unknown, args: StockHistoryFilter, { request }: { request: Request }) => stockMovementHistory((await adminAccess(request)).pool, args),
				transferHistoryLog: async (_: unknown, args: { from?: string | null; to?: string | null; after?: string | null }, { request }: { request: Request }) => transferHistoryLog((await adminAccess(request)).pool, args),
				financePayments: async (_: unknown, args: PaymentFilter, { request }: { request: Request }) => { const { pool, viewer } = await financeAccess(request); return listPayments(pool, args, viewer); },
				financePayment: async (_: unknown, args: { id: string }, { request }: { request: Request }) => { const { pool, viewer } = await financeAccess(request); return getPayment(pool, args.id, viewer); },
				financeSummary: async (_: unknown, args: { date?: string | null }, { request }: { request: Request }) => paymentSummary((await financeAccess(request)).pool, args.date),
				financeCashDay: async (_: unknown, args: { date?: string | null }, { request }: { request: Request }) => cashDay((await financeAccess(request)).pool, args.date),
				financeDashboard: async (_: unknown, _args: unknown, { request }: { request: Request }) => { const { pool, viewer } = await financeAccess(request); return financeDashboard(pool, viewer); },
				financeCashClosings: async (_: unknown, _args: unknown, { request }: { request: Request }) => listCashClosings((await financeAccess(request)).pool),
				paidUnfinishedServices: async (_: unknown, _args: unknown, { request }: { request: Request }) => { const { pool, viewer } = await financeAccess(request); return paidUnfinished(pool, viewer); },
				adminStockIntake: async (_: unknown, _args: unknown, { request }: { request: Request }) => stockIntake((await adminAccess(request)).pool),
				adminProcessingHandovers: async (_: unknown, args: { after?: string | null }, { request }: { request: Request }) => listProcessingHandovers((await adminAccess(request)).pool, args.after ?? null),
				adminProcessingHandover: async (_: unknown, args: { id: string }, { request }: { request: Request }) => getProcessingHandover((await adminAccess(request)).pool, args.id),
				adminStockCatalog: async (_: unknown, _args: unknown, { request }: { request: Request }) => stockCatalog((await adminAccess(request)).pool),
				adminResultStockItems: async (_: unknown, _args: unknown, { request }: { request: Request }) => resultStockItems((await adminAccess(request)).pool),
				adminStockItems: async (_: unknown, args: { after?: string | null }, { request }: { request: Request }) => listStockItems((await adminAccess(request)).pool, args.after ?? null),
				adminStockItem: async (_: unknown, args: { id: string }, { request }: { request: Request }) => getStockItem((await adminAccess(request)).pool, args.id),
				adminStockHistory: async (_: unknown, args: { itemId: string; after?: string | null; kind?: string | null }, { request }: { request: Request }) => stockHistory((await adminAccess(request)).pool, args.itemId, args.after ?? null, args.kind ?? null),
				adminStockBatches: async (_: unknown, _args: unknown, { request }: { request: Request }) => recentStockBatches((await adminAccess(request)).pool),
				adminStockTabCounts: async (_: unknown, _args: unknown, { request }: { request: Request }) => stockTabCounts((await adminAccess(request)).pool),
				buybackCategories: async (_: unknown, _args: unknown, { request }: { request: Request }) => buybackCategories((await queueAccess(request)).pool),
				adminStockCorrectionPreview: async (_: unknown, args: { itemId: string; originalId: string; quantity: string }, { request }: { request: Request }) => previewStockCorrection((await adminAccess(request)).pool, args.itemId, args.originalId, args.quantity),
				adminStockAdjustmentPreview: async (_: unknown, args: { itemId: string; direction: string; quantity: string }, { request }: { request: Request }) => previewStockAdjustment((await adminAccess(request)).pool, args.itemId, args.direction, args.quantity),
				inspectionConsentContext: async (_: unknown, args: { ticketId: string }, { request }: { request: Request }) => { const { pool, actorId } = await queueAccess(request); return inspectionConsentContext(pool, args.ticketId, actorId); },
				inspectionConsentHistory: async (_: unknown, args: { ticketId: string; after?: string | null }, { request }: { request: Request }) => { const { pool, actorId } = await queueAccess(request); return inspectionConsentHistory(pool, args.ticketId, actorId, args.after ?? null); },
				adminInspectionConsentPublication: async (_: unknown, args: { kind?: string | null }, { request }: { request: Request }) => currentInspectionConsentPublication((await adminAccess(request)).pool, args.kind),
				adminInspectionConsentDrafts: async (_: unknown, args: { kind?: string | null }, { request }: { request: Request }) => listInspectionConsentDrafts((await adminAccess(request)).pool, args.kind),
				adminPendingInspectionSummary: async (_: unknown, _args: unknown, { request }: { request: Request }) => pendingInspectionSummary((await adminAccess(request)).pool),
				adminDeskStatuses: async (_: unknown, _args: unknown, { request }: { request: Request }) => deskStatuses((await adminAccess(request)).pool),
				adminActiveServices: async (_: unknown, _args: unknown, { request }: { request: Request }) => adminActiveServices((await adminAccess(request)).pool),
				adminTransferSession: async (_: unknown, args: { date: string; lane: string; number: number }, { request }: { request: Request }) => findTransferSession((await adminAccess(request)).pool, args.date, args.lane, args.number),
				adminTransferRecipient: async (_: unknown, args: { email: string }, { request }: { request: Request }) => findTransferRecipient((await adminAccess(request)).pool, args.email),
				adminTransferRecipients: async (_: unknown, __: unknown, { request }: { request: Request }) => listTransferRecipients((await adminAccess(request)).pool),
				adminTransferHistory: async (_: unknown, args: { ticketId: string }, { request }: { request: Request }) => transferHistory((await adminAccess(request)).pool, args.ticketId),
				serviceStage: async (_parent: unknown, { ticketId }: { ticketId: string }, { request }: { request: Request }) => { const { pool, actorId } = await queueAccess(request); return getServiceStage(pool, ticketId, actorId); },
				myServiceSessionByTicket: async (_parent: unknown, { date, lane, number }: { date: string; lane: QueueLane; number: number }, { request }: { request: Request }) => { const { pool, actorId } = await queueAccess(request); return findServiceSession(pool, actorId, date, lane, number); },
				myQueueDesk: async (_parent: unknown, _args: unknown, { request }: { request: Request }) => {
					const { pool, actorId, role } = await queueAccess(request);
					// An open CS dashboard keeps its CS available and hands waiting numbers to the CS who are ready.
					if (role === 'cs') await seenAtDashboard(pool, actorId).then(() => assignWaitingNumbers(pool)).catch((error) => console.error('Queue assignment failed', error instanceof Error ? error.message : error));
					return myQueueDesk(pool, actorId);
				},
				myPendingInspections: async (_parent: unknown, { after }: { after?: string | null }, { request }: { request: Request }) => { const { pool, actorId } = await queueAccess(request); return listPendingInspections(pool, actorId, after ?? null); },
				adminTodayQueueSummary: async (_parent: unknown, _args: unknown, { request }: { request: Request }) => todayQueueSummary((await adminAccess(request)).pool),
				adminQueueSummary: async (_parent: unknown, { serviceDate }: { serviceDate: string }, { request }: { request: Request }) => todayQueueSummary((await adminAccess(request)).pool, serviceDate),
				adminReferencePrices: async (_parent: unknown, _args: unknown, { request }: { request: Request }) => currentReferencePrices((await adminAccess(request)).pool),
				adminReferenceFormula: async (_parent: unknown, _args: unknown, { request }: { request: Request }) => currentReferenceFormula((await adminAccess(request)).pool),
				adminPriceDisplay: async (_parent: unknown, _args: unknown, { request }: { request: Request }) => currentPriceDisplay((await adminAccess(request)).pool),
				// The full price table for the CS beside a session (admin too); the public API keeps only the chosen entries.
				staffReferencePrices: async (_parent: unknown, _args: unknown, { request }: { request: Request }) => currentReferencePrices((await queueAccess(request)).pool),
				adminMarketPrices: async (_parent: unknown, _args: unknown, { request }: { request: Request }) => marketPrices((await adminAccess(request)).pool),
				adminReferencePriceHistory: async (_parent: unknown, { after }: { after?: string | null }, { request }: { request: Request }) => referencePriceHistory((await adminAccess(request)).pool, after ?? null),
				draftOrderItems: async (_parent: unknown, { ticketId }: { ticketId: string }, { request }: { request: Request }) => {
					const { pool, actorId } = await queueAccess(request);
					return listDraftItems(pool, ticketId, actorId);
				},
				draftOrder: async (_parent: unknown, { ticketId }: { ticketId: string }, { request }: { request: Request }) => {
					const { pool, actorId } = await queueAccess(request);
					return getDraftOrder(pool, ticketId, actorId);
				},
				service: () => 'Safar Gold',
				todayTickets: async (_parent: unknown, _args: unknown, { request }: { request: Request }) =>
					listTodayTickets((await queueAccess(request)).pool),
				todayTicketPage: async (_parent: unknown, { after }: { after?: string }, { request }: { request: Request }) => {
					const { pool, actorId } = await queueAccess(request);
					return listTodayTicketPage(pool, after ?? null, actorId);
				},
				queueHistory: async (_parent: unknown, { ticketId, after }: { ticketId: string; after?: string }, { request }: { request: Request }) =>
					queueHistory((await queueAccess(request)).pool, ticketId, after ?? null),
				myServiceSessions: async (_parent: unknown, { after }: { after?: string }, { request }: { request: Request }) => {
					const { pool, actorId } = await queueAccess(request);
					return listServiceSessions(pool, actorId, after ?? null);
				},
				serviceIntake: async (_parent: unknown, { ticketId }: { ticketId: string }, { request }: { request: Request }) => {
					const { pool, actorId } = await queueAccess(request);
					return getServiceIntake(pool, ticketId, actorId);
				},
				serviceItems: async (_parent: unknown, { ticketId }: { ticketId: string }, { request }: { request: Request }) => {
					const { pool, actorId } = await queueAccess(request);
					return listServiceItems(pool, ticketId, actorId);
				},
				saleStockItems: async (_parent: unknown, args: { ticketId?: string | null }, { request }: { request: Request }) => {
					const { pool } = await queueAccess(request);
					return saleStockItems(pool, args.ticketId ?? null);
				},
				inspectionNotes: async (_parent: unknown, { ticketId }: { ticketId: string }, { request }: { request: Request }) => {
					const { pool, actorId } = await queueAccess(request);
					return listInspectionNotes(pool, ticketId, actorId);
				},
				myDesk: async (_parent: unknown, _args: unknown, { request }: { request: Request }) => {
					const { pool, actorId } = await queueAccess(request);
					return myDesk(pool, actorId);
				},
				activeDesk: async (_parent: unknown, { ticketId }: { ticketId: string }, { request }: { request: Request }) => {
					const { pool, actorId } = await queueAccess(request);
					return activeDesk(pool, ticketId, actorId);
				}
			},
			Mutation: {
				reserveInspectionDevice: async (_: unknown, args: { id: string; deviceId: string; ticketId: string; itemId: string; phase: string }, { request }: { request: Request }) => { const { pool, actorId } = await queueAccess(request); return reserveInspectionDevice(pool, actorId, args); },
				requestInspectionDevice: async (_: unknown, args: DeviceRequest, { request }: { request: Request }) => { const { pool, actorId } = await queueAccess(request); return requestInspectionDevice(pool, actorId, args); },
				claimDeviceOffer: async (_: unknown, args: { entryId: string; reservationId: string }, { request }: { request: Request }) => { const { pool, actorId } = await queueAccess(request); return claimDeviceOffer(pool, actorId, args.entryId, args.reservationId); },
				touchDeviceQueue: async (_: unknown, args: { id: string }, { request }: { request: Request }) => { const { pool, actorId } = await queueAccess(request); return touchDeviceQueue(pool, actorId, args.id); },
				leaveDeviceQueue: async (_: unknown, args: { id: string }, { request }: { request: Request }) => { const { pool, actorId } = await queueAccess(request); return leaveDeviceQueue(pool, actorId, args.id); },
				touchInspectionDevice: async (_: unknown, args: { id: string }, { request }: { request: Request }) => { const { pool, actorId } = await queueAccess(request); return touchInspectionDevice(pool, actorId, args.id); },
				setInspectionDeviceCamera: async (_: unknown, args: { id: string; ready: boolean; reason?: string | null; note?: string | null }, { request }: { request: Request }) => { const { pool, actorId } = await queueAccess(request); return setInspectionDeviceCamera(pool, actorId, args.id, args.ready, args.reason ?? null, args.note ?? null); },
				releaseInspectionDevice: async (_: unknown, args: { id: string }, { request }: { request: Request }) => { const { pool, actorId } = await queueAccess(request); return releaseInspectionDevice(pool, actorId, args.id); },
				adminReleaseInspectionDevice: async (_: unknown, args: { id: string; note: string }, { request }: { request: Request }) => { const { pool, actorId } = await adminAccess(request); return adminReleaseInspectionDevice(pool, actorId, args.id, args.note); },
				createStockItem: async (_: unknown, args: { id: string; name: string; unit: string }, { request }: { request: Request }) => { const { pool, actorId } = await adminAccess(request); return processing(() => createStockItem(pool, actorId, args.id, args.name, args.unit)); },
				fixStockIntake: async (_: unknown, args: { input: { id: string; itemId: string; weight: string; purity: string; reason: string } }, { request }: { request: Request }) => { const { pool, actorId } = await adminAccess(request); return processing(() => fixStockIntake(pool, actorId, args.input)); },
				createProcessingHandover: async (_: unknown, args: { input: HandoverInput }, { request }: { request: Request }) => { const { pool, actorId } = await adminAccess(request); return processing(() => createProcessingHandover(pool, actorId, args.input)); },
				saveStockBatch: async (_: unknown, args: { input: BatchInput }, { request }: { request: Request }) => { const { pool, actorId } = await adminAccess(request); return processing(() => saveStockBatch(pool, actorId, args.input)); },
				recordProcessingResult: async (_: unknown, args: { input: ResultInput }, { request }: { request: Request }) => { const { pool, actorId } = await adminAccess(request); return processing(() => recordProcessingResult(pool, actorId, args.input)); },
				cancelProcessingHandover: async (_: unknown, args: { id: string; reason: string }, { request }: { request: Request }) => { const { pool, actorId } = await adminAccess(request); return processing(() => cancelProcessingHandover(pool, actorId, args.id, args.reason)); },
				adjustStock: async (_: unknown, args: { id: string; itemId: string; direction: string; quantity: string; reason: string; expectedVersion?: string | null }, { request }: { request: Request }) => { const { pool, actorId } = await adminAccess(request); return adjustStock(pool, actorId, args.id, args.itemId, args.direction, args.quantity, args.reason, args.expectedVersion ?? null); },
				resolveStockMovement: async (_: unknown, args: { id: string; itemId: string }, { request }: { request: Request }) => { const { pool, actorId } = await adminAccess(request); return resolveStockMovement(pool, actorId, args.id, args.itemId); },
				correctStockMovement: async (_: unknown, args: { input: { id: string; itemId: string; originalId: string; reversalId: string; replacementId: string; quantity: string; reason: string; expectedVersion: string } }, { request }: { request: Request }) => { const { pool, actorId } = await adminAccess(request); return correctStockMovement(pool, actorId, args.input); },
				resolveStockCorrection: async (_: unknown, args: { id: string; itemId: string }, { request }: { request: Request }) => { const { pool, actorId } = await adminAccess(request); return resolveStockCorrection(pool, actorId, args.id, args.itemId); },
				resolveInspectionConsentRequest: async (_: unknown, args: { id: string; ticketId: string }, { request }: { request: Request }) => { const { pool, actorId } = await queueAccess(request); return resolveInspectionConsentRequest(pool, actorId, args.id, args.ticketId); },
				createDocumentLink: async (_: unknown, args: { ticketId: string; kind: string; documentId: string }, { request }: { request: Request }) => { const { pool, actorId } = await queueAccess(request); return createDocumentLink(pool, actorId, args.ticketId, args.kind, args.documentId, new URL(request.url).origin); },
				createSaleAgreementRequest: async (_: unknown, args: SaleAgreementInput, { request }: { request: Request }) => { const { pool, actorId } = await queueAccess(request); return createSaleAgreementRequest(pool, actorId, args); },
				createInspectionConsentRequest: async (_: unknown, args: { id: string; ticketId: string; itemId: string; publicationId: string; action: string }, { request }: { request: Request }) => { const { pool, actorId } = await queueAccess(request); return createInspectionConsentRequest(pool, actorId, args); },
				publishInspectionConsentDraft: async (_: unknown, args: { id: string; draftId: string; expectedId?: string | null; kind?: string | null }, { request }: { request: Request }) => { const { pool, actorId } = await adminAccess(request); return publishInspectionConsentDraft(pool, actorId, args.id, args.draftId, args.expectedId ?? null, args.kind); },
				saveInspectionConsentDraft: async (_: unknown, args: { id: string; body: string; kind?: string | null }, { request }: { request: Request }) => { const { pool, actorId } = await adminAccess(request); return saveInspectionConsentDraft(pool, actorId, args.id, args.body, args.kind); },
				resolveSessionTransfer: async (_: unknown, args: { id: string; ticketId: string; previousOwnerId: string; newOwnerId: string; expectedVersion: number }, { request }: { request: Request }) => { const { pool, actorId } = await adminAccess(request); return resolveTransfer(pool, actorId, args.id, args.ticketId, args.previousOwnerId, args.newOwnerId, args.expectedVersion); },
				transferServiceSession: async (_: unknown, args: { id: string; ticketId: string; previousOwnerId: string; newOwnerId: string; expectedVersion: number }, { request }: { request: Request }) => { const { pool, actorId } = await adminAccess(request); return transferSession(pool, actorId, args.id, args.ticketId, args.previousOwnerId, args.newOwnerId, args.expectedVersion); },
				saveTransactionVersion: async (_parent: unknown, { ticketId, id, expectedVersion, amounts, discount }: { ticketId: string; id: string; expectedVersion: number; amounts: TransactionAmount[]; discount?: TransactionDiscount | null }, { request }: { request: Request }) => { const { pool, actorId } = await queueAccess(request); return saveTransactionVersion(pool, ticketId, actorId, id, expectedVersion, amounts, discount); },
				saveServiceStage: async (_parent: unknown, { ticketId, id, stage, version, reason }: { ticketId: string; id: string; stage: string; version: number; reason: string }, { request }: { request: Request }) => { const { pool, actorId } = await queueAccess(request); return saveServiceStage(pool, ticketId, actorId, id, stage, version, reason); },
				publishReferencePrices: async (_parent: unknown, { id, expectedId, entries }: { id: string; expectedId?: string | null; entries: { name: string; unit: string; amount: string }[] }, { request }: { request: Request }) => {
					const { pool, actorId } = await adminAccess(request);
					return publishReferencePrices(pool, actorId, id, expectedId ?? null, entries);
				},
				saveReferenceFormula: async (_parent: unknown, { id, expectedId, parameters }: { id: string; expectedId?: string | null; parameters: FormulaParameters }, { request }: { request: Request }) => {
					const { pool, actorId } = await adminAccess(request);
					return saveReferenceFormula(pool, actorId, id, expectedId ?? null, parameters);
				},
				savePriceDisplay: async (_parent: unknown, { id, expectedId, settings }: { id: string; expectedId?: string | null; settings: PriceDisplay }, { request }: { request: Request }) => {
					const { pool, actorId } = await adminAccess(request);
					return savePriceDisplay(pool, actorId, id, expectedId ?? null, settings);
				},
				publishFormulaPrices: async (_parent: unknown, { id, expectedId, formulaId, inputs }: { id: string; expectedId?: string | null; formulaId?: string | null; inputs: FormulaInputs }, { request }: { request: Request }) => {
					const { pool, actorId } = await adminAccess(request);
					return publishFormulaPrices(pool, actorId, id, expectedId ?? null, formulaId ?? null, inputs);
				},
				refreshMarketPrices: async (_parent: unknown, { source }: { source: 'metalpriceapi' | 'antam' }, { request }: { request: Request }) => {
					const { pool, actorId } = await adminAccess(request);
					const result = await refreshMarketSource(pool, source, { trigger: 'manual', actorId });
					return { ...result, prices: await marketPrices(pool) };
				},
				openDraftOrder: async (_parent: unknown, { ticketId }: { ticketId: string }, { request }: { request: Request }) => {
					const { pool, actorId } = await queueAccess(request);
					return openDraftOrder(pool, ticketId, actorId);
				},
				cancelServiceSession: async (_parent: unknown, { ticketId, reason }: { ticketId: string; reason: string }, { request }: { request: Request }) => {
					const { pool, actorId } = await queueAccess(request);
					try { return await cancelServiceSession(pool, ticketId, actorId, reason); }
					catch (error) {
						if (error instanceof Error && error.message === 'Service completed') throw new GraphQLError('Pelayanan sudah diselesaikan.', { extensions: { code: 'SERVICE_COMPLETED' } });
						throw paidError(error);
					}
				},
				submitPayment: async (_parent: unknown, args: { ticketId: string; id: string; versionId: string }, { request }: { request: Request }) => { const { pool, actorId } = await queueAccess(request); return submitPayment(pool, args.ticketId, actorId, args.id, args.versionId); },
				confirmPayment: async (_parent: unknown, args: { requestId: string; id: string; method: string; reference?: string | null; note?: string | null; expectedPayoutVersion?: number | null }, { request }: { request: Request }) => {
					const { pool, actorId } = await financeAccess(request, true);
					return confirmPayment(pool, args.requestId, actorId, args.id, { method: args.method, reference: args.reference, note: args.note, expectedPayoutVersion: args.expectedPayoutVersion });
				},
				cancelPaymentConfirmation: async (_parent: unknown, args: { requestId: string; id: string; reason: string }, { request }: { request: Request }) => { const { pool, actorId } = await financeAccess(request, true); return cancelPaymentConfirmation(pool, args.requestId, actorId, args.id, args.reason); },
				closeCashDay: async (_parent: unknown, args: { id: string; date: string; note?: string | null }, { request }: { request: Request }) => { const { pool, actorId } = await financeAccess(request, true); return closeCashDay(pool, actorId, args.id, args.date, args.note); },
				completeServiceSession: async (_parent: unknown, { ticketId }: { ticketId: string }, { request }: { request: Request }) => { const { pool, actorId } = await queueAccess(request); return completeServiceSession(pool, ticketId, actorId); },
				saveTransactionIntent: async (_parent: unknown, { ticketId, intent, version }: { ticketId: string; intent?: string | null; version: number }, { request }: { request: Request }) => {
					const { pool, actorId } = await queueAccess(request);
					return saveTransactionIntent(pool, ticketId, actorId, intent ?? null, version).catch((error) => { throw sessionError(error); });
				},
				issueTicket: async (_parent: unknown, { id, lane }: { id: string; lane: QueueLane }, { request }: { request: Request }) =>
					issueTicket((await queueAccess(request)).pool, id, lane),
				issueKioskTicket: async (_parent: unknown, { id, lane, callName }: { id: string; lane: QueueLane; callName?: string | null }, { request }: { request: Request }) => {
					const { pool, ...kiosk } = await kioskAccess(request);
					const ticket = await issueTicket(pool, id, lane, kiosk, callName ?? null);
					const current = await pool.query("SELECT service_date = (now() AT TIME ZONE 'Asia/Jakarta')::date AS today FROM queue_tickets WHERE id = $1", [id]);
					if (!current.rows[0]?.today) throw new Error('Ticket belongs to a previous day');
					return ticket;
				},
				setQueueAvailability: async (_parent: unknown, { accepting }: { accepting: boolean }, { request }: { request: Request }) => {
					const { pool, actorId, role } = await queueAccess(request);
					if (role !== 'cs') throw new GraphQLError('Akses tidak tersedia.', { extensions: { code: 'FORBIDDEN' } });
					await setAvailability(pool, actorId, accepting).catch((error) => { throw error instanceof Error && error.message === 'No desk selected' ? new GraphQLError('Pilih meja Anda terlebih dahulu.', { extensions: { code: 'CALLER_WITHOUT_DESK' } }) : error; });
					return myAvailability(pool, actorId);
				},
				callTicket: async (_parent: unknown, { id }: { id: string }, { request }: { request: Request }) => {
					const { pool, actorId, role } = await queueAccess(request);
					// The TV sends the customer to the CS's desk, so a CS chooses one first (when the shop has desks).
					const desk = role === 'cs' && (await pool.query('SELECT EXISTS (SELECT 1 FROM service_desks) AND NOT EXISTS (SELECT 1 FROM cs_desk_selections WHERE user_id = $1) AS missing', [actorId])).rows[0].missing;
					return (desk ? Promise.reject(new Error('Caller without desk')) : callTicket(pool, id, actorId)).catch((error) => {
						const refusal = error instanceof Error ? callRefusals[error.message] : undefined;
						throw refusal ? new GraphQLError(refusal.message, { extensions: { code: refusal.code } }) : error;
					});
				},
				recallTicket: async (_parent: unknown, { ticketId, requestId }: { ticketId: string; requestId: string }, { request }: { request: Request }) => {
					const { pool, actorId } = await queueAccess(request);
					return recallTicket(pool, ticketId, requestId, actorId);
				},
				setAbsence: async (_parent: unknown, { ticketId, requestId, action }: { ticketId: string; requestId: string; action: 'absent' | 'restore' }, { request }: { request: Request }) => {
					const { pool, actorId } = await queueAccess(request);
					return setAbsence(pool, ticketId, requestId, action, actorId);
				},
				setCancellation: async (_parent: unknown, { ticketId, requestId, action }: { ticketId: string; requestId: string; action: 'cancel' | 'restore' }, { request }: { request: Request }) => {
					const { pool, actorId } = await queueAccess(request);
					return setCancellation(pool, ticketId, requestId, action, actorId);
				},
				openServiceSession: async (_parent: unknown, { ticketId }: { ticketId: string }, { request }: { request: Request }) => {
					const { pool, actorId } = await queueAccess(request);
					const existing = await pool.query('SELECT 1 FROM service_sessions WHERE ticket_id = $1', [ticketId]).catch(() => null);
					const session = await openServiceSession(pool, ticketId, actorId);
					// A newly started service goes to the CS's desk, so its tablet shows it at once. Reopening an
					// older session never moves the desk; the CS can place it from the session. When a desk is
					// selected but the placement fails, unplaced_desk names it so the CS is told.
					if (existing && !existing.rowCount && !(await placeSessionAtMyDesk(pool, ticketId, actorId, randomUUID()).catch(() => null))) {
						const desk = await pool.query('SELECT k.label FROM cs_desk_selections c JOIN service_desks k ON k.id = c.desk_id WHERE c.user_id = $1', [actorId]).catch(() => null);
						return { ...session, unplaced_desk: desk?.rows[0]?.label ?? null };
					}
					return session;
				},
				saveServiceIntake: async (_parent: unknown, { ticketId, input }: { ticketId: string; input: { discovery_source?: string | null; gold_ownership?: string | null; gold_origin?: string | null; purchase_place?: string | null; purchase_year?: number | null; item_count?: number | null; intake_version: number } }, { request }: { request: Request }) => {
					const { pool, actorId } = await queueAccess(request);
					return saveServiceIntake(pool, ticketId, actorId, { discovery_source: input.discovery_source ?? null, gold_ownership: input.gold_ownership ?? null, gold_origin: input.gold_origin ?? null, purchase_place: input.purchase_place ?? null, purchase_year: input.purchase_year ?? null, item_count: input.item_count ?? null, intake_version: input.intake_version });
				},
				saveSafarAccount: async (_parent: unknown, args: { id: string; expectedId?: string | null; bank: string; accountNumber: string; accountName: string }, { request }: { request: Request }) => {
					const { pool, actorId } = await adminAccess(request);
					return saveSafarAccount(pool, actorId, { id: args.id, expectedId: args.expectedId ?? null, bank: args.bank, accountNumber: args.accountNumber, accountName: args.accountName });
				},
				applyPurchasePick: async (_parent: unknown, { ticketId, pickId }: { ticketId: string; pickId: string }, { request }: { request: Request }) => { const { pool, actorId } = await queueAccess(request); return applyPurchasePick(pool, ticketId, actorId, pickId); },
				removeServiceItem: async (_parent: unknown, { ticketId, itemId, reason }: { ticketId: string; itemId: string; reason?: string | null }, { request }: { request: Request }) => { const { pool, actorId } = await queueAccess(request); return removeServiceItem(pool, ticketId, actorId, itemId, reason ?? null).catch((error) => { throw sessionError(error); }); },
				addServiceItem: async (_parent: unknown, { ticketId, id, description, stockItemId, quantity, buybackKey }: { ticketId: string; id: string; description: string; stockItemId?: string | null; quantity?: string | null; buybackKey?: string | null }, { request }: { request: Request }) => {
					const { pool, actorId } = await queueAccess(request);
					const stock = stockItemId || quantity ? { itemId: stockItemId ?? '', quantity: quantity ?? '' } : null;
					return addServiceItem(pool, ticketId, actorId, id, description, stock, buybackKey ?? null).catch((error) => { throw sessionError(error); });
				},
				saveItemPurity: async (_parent: unknown, { ticketId, input }: { ticketId: string; input: PurityInput }, { request }: { request: Request }) => {
					const { pool, actorId } = await queueAccess(request);
					return saveItemPurity(pool, ticketId, actorId, input).catch((error) => { throw paidError(error); });
				},
				useLatestPrices: async (_parent: unknown, { ticketId }: { ticketId: string }, { request }: { request: Request }) => {
					const { pool, actorId } = await queueAccess(request);
					return useLatestPrices(pool, ticketId, actorId).catch((error) => { throw paidError(error); });
				},
				addInspectionNote: async (_parent: unknown, { ticketId, input }: { ticketId: string; input: InspectionInput }, { request }: { request: Request }) => {
					const { pool, actorId } = await queueAccess(request);
					return addInspectionNote(pool, ticketId, actorId, input).catch((error) => { throw paidError(error); });
				},
				releaseDesk: async (_parent: unknown, { ticketId, id }: { ticketId: string; id: string }, { request }: { request: Request }) => {
					const { pool, actorId } = await queueAccess(request);
					return releaseDesk(pool, ticketId, actorId, id);
				},
				selectMyDesk: async (_parent: unknown, { deskId }: { deskId?: string | null }, { request }: { request: Request }) => {
					const { pool, actorId } = await queueAccess(request);
					return selectMyDesk(pool, actorId, deskId ?? null).catch((error) => {
						throw error instanceof Error && error.message === 'Desk awaiting customer'
							? new GraphQLError('Meja ini masih menunggu pelanggan yang dipanggil CS lain.', { extensions: { code: 'DESK_AWAITING_CUSTOMER' } }) : error;
					});
				},
				placeSessionAtMyDesk: async (_parent: unknown, { ticketId, id }: { ticketId: string; id: string }, { request }: { request: Request }) => {
					const { pool, actorId } = await queueAccess(request);
					return placeSessionAtMyDesk(pool, ticketId, actorId, id);
				}
			}
		}
	})
});
