import { randomUUID } from 'node:crypto';
import { auth, authPool } from './auth';

// Test fixtures shared by the database tests of the daily summary and Finance's reports.
type Item = { amount: number; initial?: string; validation?: string; stock?: { id: string; quantity: string } };
type Event = { action: 'confirmed' | 'cancelled'; method?: 'cash' | 'transfer'; at: string };

// A paid (or once paid) transaction recorded directly: the session, its one version with items and inspection
// weights, the request to Finance and Finance's events at the given times (WIB).
export async function transaction(created: { tickets: string[] }, day: string, ownerId: string, financeId: string, intent: 'customer_buys' | 'customer_sells', items: Item[], events: Event[]) {
	const ticket = randomUUID(), draft = randomUUID(), version = randomUUID(), request = randomUUID();
	created.tickets.push(ticket);
	await authPool.query("INSERT INTO queue_tickets (id, service_date, lane, number) VALUES ($1, $2, 'lm', $3)", [ticket, day, Math.floor(Math.random() * 1000000000) + 1]);
	await authPool.query('INSERT INTO service_sessions (ticket_id, owner_id, transaction_intent) VALUES ($1, $2, $3)', [ticket, ownerId, intent]);
	await authPool.query('INSERT INTO order_drafts (id, ticket_id, created_by) VALUES ($1, $2, $3)', [draft, ticket, ownerId]);
	const total = items.reduce((sum, item) => sum + item.amount, 0);
	await authPool.query("INSERT INTO transaction_versions (id, ticket_id, draft_id, version, intent, amount_source, total_rupiah, basis, created_by) VALUES ($1, $2, $3, 1, $4, 'manual', $5, md5('uji'), $6)",
		[version, ticket, draft, intent, total, ownerId]);
	for (const [index, item] of items.entries()) {
		const itemId = randomUUID();
		await authPool.query("INSERT INTO service_items (id, ticket_id, description, stock_item_id, quantity) VALUES ($1, $2, 'Barang uji', $3, $4)", [itemId, ticket, item.stock?.id ?? null, item.stock?.quantity ?? null]);
		const inspections = [
			...(item.initial ? [{ phase: 'initial', kind: 'weight', status: 'recorded', weight_grams: item.initial, purity_percent: null, customer_result: null }] : []),
			...(item.validation ? [{ phase: 'validation', kind: 'weight', status: 'recorded', weight_grams: item.validation, purity_percent: null, customer_result: null }] : [])
		];
		await authPool.query("INSERT INTO transaction_version_items (version_id, position, item_id, description, inspections, amount_rupiah) VALUES ($1, $2, $3, 'Barang uji', $4::jsonb, $5)",
			[version, index + 1, itemId, JSON.stringify(inspections), item.amount]);
	}
	const prefix = intent === 'customer_buys' ? 'J' : 'BB';
	await authPool.query(`INSERT INTO payment_requests (id, ticket_id, version_id, invoice_number, direction, total_rupiah, submitted_by, submitted_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::date + time '09:00' AT TIME ZONE 'Asia/Jakarta')`,
		[request, ticket, version, `${prefix}-${day.replaceAll('-', '')}-${Math.floor(Math.random() * 900000000) + 100000}`, intent === 'customer_buys' ? 'receive' : 'pay', total, ownerId, day]);
	for (const [index, event] of events.entries()) {
		await authPool.query(`INSERT INTO payment_events (id, request_id, sequence, action, method, reference, reason, actor_id, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::timestamp AT TIME ZONE 'Asia/Jakarta')`,
			[randomUUID(), request, index + 1, event.action, event.action === 'confirmed' ? event.method : null, event.method === 'transfer' ? 'TRF-UJI' : null,
				event.action === 'cancelled' ? 'Salah konfirmasi' : null, financeId, event.at]);
	}
	return ticket;
}

export async function cleanUp(created: { tickets: string[]; accounts: string[] }, days: string[]) {
	for (const ticket of created.tickets) {
		await authPool.query('DELETE FROM payment_gp_entries WHERE request_id IN (SELECT id FROM payment_requests WHERE ticket_id = $1)', [ticket]);
		await authPool.query('DELETE FROM payment_events WHERE request_id IN (SELECT id FROM payment_requests WHERE ticket_id = $1)', [ticket]);
		await authPool.query('DELETE FROM payment_requests WHERE ticket_id = $1', [ticket]);
		await authPool.query('DELETE FROM transaction_version_items WHERE version_id IN (SELECT id FROM transaction_versions WHERE ticket_id = $1)', [ticket]);
		await authPool.query('DELETE FROM transaction_versions WHERE ticket_id = $1', [ticket]);
		await authPool.query('DELETE FROM service_items WHERE ticket_id = $1', [ticket]);
		await authPool.query('DELETE FROM order_drafts WHERE ticket_id = $1', [ticket]);
		await authPool.query('DELETE FROM service_sessions WHERE ticket_id = $1', [ticket]);
		await authPool.query('DELETE FROM queue_tickets WHERE id = $1', [ticket]);
	}
	await authPool.query('DELETE FROM cash_closings WHERE closing_date = ANY($1::date[]) AND closed_by = ANY($2::text[])', [days, created.accounts]);
}

export async function account(created: { accounts: string[] }, role: 'admin' | 'cs' | 'finance', name: string) {
	const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
	const user = (await auth.api.createUser({ body: { email, password, name, role } })).user;
	created.accounts.push(user.id);
	const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
	return { id: user.id, cookie: response.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ') };
}

export const requestOf = async (ticket: string) => (await authPool.query('SELECT id FROM payment_requests WHERE ticket_id = $1', [ticket])).rows[0].id as string;

// A past day nobody else uses, so other tests' payments do not count in it.
export const pastDay = () => `19${String(10 + Math.floor(Math.random() * 80))}-0${1 + Math.floor(Math.random() * 9)}-1${1 + Math.floor(Math.random() * 8)}`;
export const dayBefore = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);
