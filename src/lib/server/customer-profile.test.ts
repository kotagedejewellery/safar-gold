import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { POST as customers } from '../../routes/api/customer-identity/customers/+server';
import { GET as visits } from '../../routes/api/customer-identity/visits/+server';
import { GET as getIdentity, POST as saveIdentity } from '../../routes/api/customer-identity/+server';
import { POST as eraseIdentity } from '../../routes/api/customer-identity/erase/+server';
import { GET as detailRoute } from '../../routes/api/customer-identity/customers/detail/+server';
import { customerDetail, groupVisits, listCustomers, phoneKey, previousVisits, validSearch, type Visit } from './customer-profile';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');

describe('customer phone key and grouping', () => {
	it('treats local, +62 and 62 forms of the same number as one key', () => {
		for (const raw of ['0812-3456-7890', '+62 812 3456 7890', '6281234567890', '81234567890', '(0812) 34567890']) expect(phoneKey(raw)).toBe('6281234567890');
		expect(phoneKey('')).toBeNull();
		expect(phoneKey('  -  ')).toBeNull();
		expect(phoneKey(null)).toBeNull();
	});
	it('validates searches', () => {
		expect(validSearch(null)).toBeNull();
		expect(validSearch({})).toBeNull();
		expect(validSearch({ kind: 'phone', value: ' 0812 3456 ' })).toEqual({ kind: 'phone', value: '0812 3456' });
		expect(validSearch({ kind: 'phone', value: '12' })).toBeUndefined();
		expect(validSearch({ kind: 'nik', value: '123' })).toBeUndefined();
		expect(validSearch({ kind: 'name', value: 'ab' })).toBeUndefined();
		expect(validSearch({ kind: 'email', value: 'x@y.z' })).toBeUndefined();
	});
	it('joins visits that share a NIK or phone, transitively, and keeps the latest values', () => {
		const visit = (id: string, values: Partial<Visit>): Visit => ({ ticket_id: id, lane: 'lm', number: 1, service_date: '2026-12-07', name: null, phone: null, nik: null, transaction_intent: null, ...values });
		const customers = groupVisits([
			visit('a', { name: 'Siti Baru', phone: '+62 812 1111 2222' }),
			visit('b', { name: 'Siti', phone: '081211112222', nik: '3201000000000001' }),
			visit('c', { nik: '3201000000000001' }),
			visit('d', { name: 'Budi', phone: '0813 0000 0000' }),
			visit('e', { name: 'Tanpa kontak' })
		]);
		expect(customers.map((customer) => customer.visits.map((entry) => entry.ticket_id))).toEqual([['a', 'b', 'c'], ['d'], ['e']]);
		expect(customers[0]).toMatchObject({ name: 'Siti Baru', phone: '+62 812 1111 2222', nik: '3201000000000001' });
		const family = groupVisits([
			visit('husband', { phone: '0812 9999 0000', nik: '3201000000000011' }),
			visit('unknown', { phone: '+62 812 9999 0000' }),
			visit('wife', { phone: '081299990000', nik: '3201000000000022' }),
			visit('wife-again', { nik: '3201000000000022' })
		]);
		expect(family.map((customer) => customer.visits.map((entry) => entry.ticket_id))).toEqual([['husband', 'unknown'], ['wife', 'wife-again']]);
		expect(family.every((customer) => new Set(customer.visits.map((entry) => entry.nik).filter(Boolean)).size <= 1)).toBe(true);
	});
});

describe.skipIf(!local)('customer profile queries', () => {
	afterAll(async () => { await authPool.end(); });
	it('lists and matches customers only from the owner\'s sessions', async () => {
		const client = await authPool.connect();
		try {
			await client.query('BEGIN');
			await client.query('CREATE TEMP TABLE queue_tickets (id uuid, lane text, number int, service_date date) ON COMMIT DROP');
			await client.query('CREATE TEMP TABLE service_sessions (ticket_id uuid, owner_id text, started_at timestamptz, customer_name text, customer_phone text, customer_nik text, transaction_intent text, whatsapp_consent boolean, whatsapp_consent_at timestamptz, cancelled_at timestamptz) ON COMMIT DROP');
			const pool = client as unknown as Pool;
			const t = Array.from({ length: 5 }, () => randomUUID());
			await client.query('INSERT INTO queue_tickets SELECT id, \'lm\', n, current_date FROM unnest($1::uuid[]) WITH ORDINALITY AS x(id, n)', [t]);
			await client.query(`INSERT INTO service_sessions VALUES
				($1, 'cs-a', now() - interval '3 day', 'Siti', '0812-1111-2222', NULL, 'customer_sells', true, now() - interval '3 day'),
				($2, 'cs-a', now() - interval '1 day', 'Siti A.', '+62 812 1111 2222', '3201000000000001', NULL, NULL, NULL),
				($3, 'cs-a', now(), NULL, NULL, NULL, NULL, NULL, NULL),
				($4, 'cs-b', now(), 'Siti', '081211112222', '3201000000000001', 'customer_buys', false, now()),
				($5, 'cs-a', now() - interval '2 day', 'Budi', '0813 0000 0000', NULL, NULL, NULL, NULL)`, t);

			const all = await listCustomers(pool, 'cs-a', null);
			expect(all.truncated).toBe(false);
			expect(all.customers.map((customer) => customer.visits.map((visit) => visit.ticket_id))).toEqual([[t[1], t[0]], [t[4]]]);
			expect(all.customers[0]).toMatchObject({ name: 'Siti A.', nik_masked: '3201 •••• •••• 0001', nik_ticket_id: t[1], whatsapp_consent: true });
			expect(all.customers[1].whatsapp_consent).toBeNull();
			expect(JSON.stringify(all)).not.toContain('3201000000000001');

			const byPhone = await listCustomers(pool, 'cs-a', { kind: 'phone', value: '6281211112222' });
			expect(byPhone.customers).toHaveLength(1);
			expect(byPhone.customers[0].visits.map((visit) => visit.ticket_id)).toEqual([t[1], t[0]]);
			// Searching by name still brings in the customer's other visits with a different spelling.
			const byName = await listCustomers(pool, 'cs-a', { kind: 'name', value: 'siti a' });
			expect(byName.customers[0].visits.map((visit) => visit.ticket_id)).toEqual([t[1], t[0]]);
			expect((await listCustomers(pool, 'cs-b', { kind: 'nik', value: '3201000000000001' })).customers[0].visits.map((visit) => visit.ticket_id)).toEqual([t[3]]);

			const previous = await previousVisits(pool, 'cs-a', t[1]);
			expect(previous.visits).toEqual([{ ticket_id: t[0], lane: 'lm', number: 1, service_date: expect.any(String), transaction_intent: 'customer_sells', cancelled: false }]);
			expect(previous.previous_whatsapp).toMatchObject({ consent: true, recorded_at: expect.stringMatching(/Z$/) });
			expect((await previousVisits(pool, 'cs-a', t[0])).previous_whatsapp).toBeNull();

			// A family sharing one number: different NIKs stay separate people everywhere.
			const f = Array.from({ length: 3 }, () => randomUUID());
			await client.query("INSERT INTO queue_tickets SELECT id, 'perhiasan', n, current_date FROM unnest($1::uuid[]) WITH ORDINALITY AS x(id, n)", [f]);
			await client.query(`INSERT INTO service_sessions VALUES
				($1, 'cs-a', now() - interval '6 day', 'Andi', '0857 1234 5678', '3301000000000001', NULL, true, now() - interval '6 day'),
				($2, 'cs-a', now() - interval '5 day', 'Rina', '+62 857 1234 5678', '3301000000000002', NULL, NULL, NULL),
				($3, 'cs-a', now() - interval '4 day', 'Rina', '0857-1234-5678', '3301000000000002', NULL, NULL, NULL)`, f);
			const family = await listCustomers(pool, 'cs-a', { kind: 'phone', value: '085712345678' });
			expect(family.customers.map((customer) => customer.visits.map((visit) => visit.ticket_id))).toEqual([[f[2], f[1]], [f[0]]]);
			const rina = await listCustomers(pool, 'cs-a', { kind: 'nik', value: '3301000000000002' });
			expect(rina.customers.map((customer) => customer.name)).toEqual(['Rina']);
			const rinaPrevious = await previousVisits(pool, 'cs-a', f[2]);
			expect(rinaPrevious.visits.map((visit) => visit.ticket_id)).toEqual([f[1]]);
			expect(rinaPrevious.previous_whatsapp).toBeNull();
			expect((await previousVisits(pool, 'cs-a', t[2])).visits).toEqual([]);
			expect((await previousVisits(pool, 'cs-b', t[1])).visits).toEqual([]);
			expect((await previousVisits(pool, 'cs-b', t[3])).visits).toEqual([]);
			// A cancelled visit stays in the history, marked as such.
			await client.query('UPDATE service_sessions SET cancelled_at = now() WHERE ticket_id = $1', [t[0]]);
			const marked = (await listCustomers(pool, 'cs-a', { kind: 'phone', value: '6281211112222' })).customers[0].visits;
			expect(marked.map((visit) => [visit.ticket_id, visit.cancelled])).toEqual([[t[1], false], [t[0], true]]);
			expect((await previousVisits(pool, 'cs-a', t[1])).visits.map((visit) => visit.cancelled)).toEqual([true]);
		} finally { await client.query('ROLLBACK'); client.release(); }
	}, 30000);
	it('details one customer of the owner: outcomes per visit, paid totals only, masked NIK and account', async () => {
		const client = await authPool.connect();
		try {
			await client.query('BEGIN');
			await client.query('CREATE TEMP TABLE queue_tickets (id uuid, lane text, number int, service_date date) ON COMMIT DROP');
			await client.query(`CREATE TEMP TABLE service_sessions (ticket_id uuid, owner_id text, started_at timestamptz, customer_name text, customer_phone text, customer_nik text,
				transaction_intent text, whatsapp_consent bool, whatsapp_consent_at timestamptz, cancelled_at timestamptz, completed_at timestamptz, discovery_source text, gold_ownership text,
				payout_bank text, payout_account_number text, payout_account_name text, completed_by text, cancel_reason text) ON COMMIT DROP`);
			await client.query('CREATE TEMP TABLE service_items (id uuid, ticket_id uuid, description text, created_at timestamptz, removed_at timestamptz) ON COMMIT DROP');
			await client.query('CREATE TEMP TABLE transaction_versions (ticket_id uuid, version int, total_rupiah bigint) ON COMMIT DROP');
			await client.query('CREATE TEMP TABLE payment_requests (id uuid, ticket_id uuid, invoice_number text, direction text, total_rupiah bigint, submitted_at timestamptz) ON COMMIT DROP');
			await client.query('CREATE TEMP TABLE payment_events (request_id uuid, sequence int, action text) ON COMMIT DROP');
			await client.query('CREATE TEMP TABLE whatsapp_consent_events (id serial, ticket_id uuid, consent bool, recorded_at timestamptz, recorded_by text, wording_version text, request_id uuid) ON COMMIT DROP');
			await client.query('CREATE TEMP TABLE "user" (id text, name text) ON COMMIT DROP');
			await client.query(`INSERT INTO "user" VALUES ('cs-a', 'CS A')`);
			const pool = client as unknown as Pool;
			const t = Array.from({ length: 5 }, () => randomUUID());
			await client.query("INSERT INTO queue_tickets SELECT id, 'lm', n, current_date - (5 - n)::int FROM unnest($1::uuid[]) WITH ORDINALITY AS x(id, n)", [t]);
			// t0 sold and paid, t1 bought and paid then unconfirmed, t2 bought and paid, t3 cancelled, t4 another CS.
			await client.query(`INSERT INTO service_sessions VALUES
				($1, 'cs-a', now() - interval '4 day', 'Wati', '0812 5555 0000', '3401000000000001', 'customer_sells', true, now() - interval '4 day', NULL, now(), 'Instagram', 'Warisan', 'BCA', '1234567890', 'Wati'),
				($2, 'cs-a', now() - interval '3 day', 'Wati', '+62 812 5555 0000', NULL, 'customer_buys', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
				($3, 'cs-a', now() - interval '2 day', 'Wati S.', '081255550000', NULL, 'customer_buys', false, now(), NULL, now(), NULL, 'Milik pribadi', NULL, NULL, NULL),
				($4, 'cs-a', now() - interval '1 day', 'Wati S.', '081255550000', NULL, NULL, NULL, NULL, now(), NULL, NULL, NULL, NULL, NULL, NULL),
				($5, 'cs-b', now(), 'Wati', '081255550000', '3401000000000001', 'customer_buys', true, now(), NULL, NULL, NULL, NULL, 'BRI', '999988887777', 'Wati')`, t);
			await client.query("UPDATE service_sessions SET completed_by = 'cs-a' WHERE completed_at IS NOT NULL");
			await client.query("UPDATE service_sessions SET cancel_reason = 'Pelanggan batal datang' WHERE ticket_id = $1", [t[3]]);
			await client.query("INSERT INTO service_items SELECT gen_random_uuid(), $1, 'Cincin ' || n, now() + n * interval '1 second' FROM generate_series(1, 2) AS n", [t[0]]);
			await client.query('INSERT INTO transaction_versions VALUES ($1, 1, 900000), ($1, 2, 1000000), ($2, 1, 500000), ($3, 1, 700000), ($4, 1, 99)', [t[0], t[1], t[2], t[4]]);
			const r = Array.from({ length: 4 }, () => randomUUID());
			await client.query(`INSERT INTO payment_requests VALUES ($1, $5, 'BB-20261210-001', 'pay', 1000000, now()), ($2, $6, 'J-20261211-001', 'receive', 500000, now()),
				($3, $7, 'J-20261212-001', 'receive', 700000, now()), ($4, $8, 'J-20261213-001', 'receive', 99, now())`, [...r, t[0], t[1], t[2], t[4]]);
			await client.query(`INSERT INTO payment_events VALUES ($1, 1, 'confirmed'), ($2, 1, 'confirmed'), ($2, 2, 'cancelled'), ($3, 1, 'confirmed'), ($4, 1, 'confirmed')`, r);
			await client.query(`INSERT INTO whatsapp_consent_events (ticket_id, consent, recorded_at, recorded_by, wording_version) VALUES ($1, true, now() - interval '4 day', 'cs-a', '2026-12-v1'), ($2, false, now(), 'cs-a', '2026-12-v1')`, [t[0], t[2]]);

			const detail = (await customerDetail(pool, 'cs-a', t[1]))!;
			expect(detail.visits.map((visit) => visit.ticket_id)).toEqual([t[3], t[2], t[1], t[0]]);
			expect(detail).toMatchObject({ name: 'Wati S.', nik_masked: '3401 •••• •••• 0001', whatsapp_consent: false,
				intake: { discovery_source: 'Instagram', gold_ownership: 'Warisan' }, payout: { bank: 'BCA', account_name: 'Wati', account_masked: '•••• 7890' } });
			// Only confirmed payments count: t1's confirmation was cancelled, t4 belongs to another CS.
			expect(detail.summary).toMatchObject({ visits: 4, completed: 2, cancelled: 1, paid_buys_rupiah: '700000', paid_sells_rupiah: '1000000' });
			expect(detail.visits.map((visit) => [visit.status, visit.item_count, visit.total_rupiah, visit.payment?.paid ?? null])).toEqual([
				['cancelled', 0, null, null], ['completed', 0, '700000', true], ['open', 0, '500000', false], ['completed', 2, '1000000', true]]);
			// t2's ownership answer belongs to a buying visit, where the question is not asked, so t0's selling answer is shown.
			// Finished visits carry what the CS reads in place: items, who completed it or why it stopped, documents when paid.
			expect(detail.visits[3]).toMatchObject({ items: ['Cincin 1', 'Cincin 2'], completed_by: 'CS A', cancel_reason: null, documents: { payment_id: r[0], agreement_id: null } });
			expect(detail.visits[3].completed_at).toBeTruthy();
			expect(detail.visits[0]).toMatchObject({ items: [], completed_at: null, cancel_reason: 'Pelanggan batal datang', documents: { payment_id: null } });
			expect(detail.visits[0].cancelled_at).toBeTruthy();
			expect(detail.visits[2].documents.payment_id).toBeNull();
			expect(detail.whatsapp_history.map((entry) => [entry.consent, entry.recorded_by, entry.ticket?.number])).toEqual([[false, 'CS A', 3], [true, 'CS A', 1]]);
			const text = JSON.stringify(detail);
			for (const secret of ['3401000000000001', '1234567890', '999988887777', 'BRI']) expect(text).not.toContain(secret);
			expect(await customerDetail(pool, 'cs-b', t[1])).toBeNull();
			expect((await customerDetail(pool, 'cs-b', t[4]))!.visits.map((visit) => visit.ticket_id)).toEqual([t[4]]);
		} finally { await client.query('ROLLBACK'); client.release(); }
	}, 30000);
	it('serves the customer list and visits to CS only, without full NIKs', async () => {
		const accounts: string[] = [], tickets: string[] = [];
		const signIn = async (role: 'admin' | 'cs') => {
			const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
			const created = await auth.api.createUser({ body: { email, password, name: 'Profil Uji', role } });
			accounts.push(created.user.id);
			const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
			return { id: created.user.id, cookie: response.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ') };
		};
		const listUrl = new URL('http://localhost:5173/api/customer-identity/customers');
		const list = (cookie: string, body: unknown, origin = listUrl.origin) => customers({ request: new Request(listUrl, { method: 'POST', headers: { cookie, origin, 'content-type': 'application/json' }, body: JSON.stringify(body) }), url: listUrl } as Parameters<typeof customers>[0]);
		const visitUrl = (ticketId: string) => new URL(`http://localhost:5173/api/customer-identity/visits?ticketId=${ticketId}`);
		const history = (cookie: string, ticketId: string) => visits({ request: new Request(visitUrl(ticketId), { headers: { cookie } }), url: visitUrl(ticketId) } as Parameters<typeof visits>[0]);
		try {
			const cs = await signIn('cs'), other = await signIn('cs'), admin = await signIn('admin');
			for (const [index, owner] of [cs.id, cs.id, other.id].entries()) {
				const id = randomUUID(); tickets.push(id);
				await authPool.query("INSERT INTO queue_tickets (id, service_date, lane, number) VALUES ($1, '1901-01-02', 'perhiasan', $2)", [id, 2000000000 + index]);
				await authPool.query("INSERT INTO service_sessions (ticket_id, owner_id, customer_name, customer_phone, customer_nik) VALUES ($1, $2, 'Profil Uji', $3, '9876543210123456')", [id, owner, index ? '+62 811 0000 9999' : '0811-0000-9999']);
			}
			await expect(list('', {})).rejects.toMatchObject({ status: 401 });
			await expect(list(admin.cookie, {})).rejects.toMatchObject({ status: 403 });
			await expect(list(cs.cookie, {}, 'https://other.example')).rejects.toMatchObject({ status: 403 });
			await expect(list(cs.cookie, { kind: 'nik', value: '1' })).rejects.toMatchObject({ status: 400 });
			const response = await list(cs.cookie, { kind: 'phone', value: '62 811 0000 9999' });
			expect(response.headers.get('cache-control')).toBe('private, no-store');
			const body = await response.json();
			expect(body.customers).toHaveLength(1);
			expect(body.customers[0].visits.map((visit: { ticket_id: string }) => visit.ticket_id).sort()).toEqual([tickets[0], tickets[1]].sort());
			expect(body.customers[0].nik_masked).toBe('9876 •••• •••• 3456');
			expect(JSON.stringify(body)).not.toContain('9876543210123456');
			expect((await (await list(other.cookie, { kind: 'nik', value: '9876543210123456' })).json()).customers[0].visits).toHaveLength(1);
			// The detail sheet: CS owner only, no store, no full NIK; another CS's session is not found.
			const detailUrl = (ticketId: string) => new URL(`http://localhost:5173/api/customer-identity/customers/detail?ticketId=${ticketId}`);
			const detail = (cookie: string, ticketId: string) => detailRoute({ request: new Request(detailUrl(ticketId), { headers: { cookie } }), url: detailUrl(ticketId) } as Parameters<typeof detailRoute>[0]);
			await expect(detail('', tickets[0])).rejects.toMatchObject({ status: 401 });
			await expect(detail(admin.cookie, tickets[0])).rejects.toMatchObject({ status: 403 });
			await expect(detail(cs.cookie, 'bukan-uuid')).rejects.toMatchObject({ status: 400 });
			await expect(detail(other.cookie, tickets[0])).rejects.toMatchObject({ status: 404 });
			const detailResponse = await detail(cs.cookie, tickets[0]);
			expect(detailResponse.headers.get('cache-control')).toBe('private, no-store');
			const detailBody = await detailResponse.json();
			expect(detailBody.visits.map((visit: { ticket_id: string }) => visit.ticket_id).sort()).toEqual([tickets[0], tickets[1]].sort());
			expect(detailBody).toMatchObject({ nik_masked: '9876 •••• •••• 3456', confirmation: null, payout: null, summary: { visits: 2, paid_buys_rupiah: '0', paid_sells_rupiah: '0' } });
			expect(JSON.stringify(detailBody)).not.toContain('9876543210123456');
			// Name and phone are mandatory; WhatsApp consent keeps who/when until the answer changes.
			const identityUrl = new URL(`http://localhost:5173/api/customer-identity?ticketId=${tickets[0]}`);
			const save = (body: Record<string, unknown>) => saveIdentity({ request: new Request(identityUrl, { method: 'POST', headers: { cookie: cs.cookie, origin: identityUrl.origin, 'content-type': 'application/json' }, body: JSON.stringify(body) }), url: identityUrl } as Parameters<typeof saveIdentity>[0]);
			const read = async () => (await getIdentity({ request: new Request(identityUrl, { headers: { cookie: cs.cookie } }), url: identityUrl } as Parameters<typeof getIdentity>[0])).json();
			const base = { name: 'Profil Uji', phone: '0811-0000-9999', nik: '9876543210123456' };
			let version = (await read()).version;
			await expect(save({ ...base, name: '  ', version })).rejects.toMatchObject({ status: 400 });
			await expect(save({ ...base, phone: '', version })).rejects.toMatchObject({ status: 400 });
			await expect(save({ ...base, phone: '12-34', version })).rejects.toMatchObject({ status: 400 });
			await expect(save({ ...base, whatsapp_consent: 'ya', version })).rejects.toMatchObject({ status: 400 });
			version = (await (await save({ ...base, whatsapp_consent: true, version })).json()).version;
			const agreed = await read();
			expect(agreed).toMatchObject({ whatsapp_consent: true });
			expect(agreed.whatsapp_consent_at).toBeTruthy();
			expect((await authPool.query('SELECT whatsapp_consent_by FROM service_sessions WHERE ticket_id = $1', [tickets[0]])).rows[0].whatsapp_consent_by).toBe(cs.id);
			version = (await (await save({ ...base, version })).json()).version;
			expect(await read()).toMatchObject({ whatsapp_consent: true, whatsapp_consent_at: agreed.whatsapp_consent_at });
			version = (await (await save({ ...base, whatsapp_consent: true, version })).json()).version;
			expect((await read()).whatsapp_consent_at).toBe(agreed.whatsapp_consent_at);
			version = (await (await save({ ...base, whatsapp_consent: false, version })).json()).version;
			expect(await read()).toMatchObject({ whatsapp_consent: false });
			expect((await (await list(cs.cookie, {})).json()).customers.find((customer: { nik_ticket_id: string }) => customer.nik_ticket_id).whatsapp_consent).toBe(false);
			version = (await (await save({ ...base, whatsapp_consent: null, version })).json()).version;
			expect(await read()).toMatchObject({ whatsapp_consent: null, whatsapp_consent_at: null, address: null });
			// The address (for the invoice) is optional; a save changing only the address keeps the identity version.
			await expect(save({ ...base, address: 'x'.repeat(301), version })).rejects.toMatchObject({ status: 400 });
			expect((await (await save({ ...base, address: '  Jl. Uji No. 1, Bantul  ', version })).json()).version).toBe(version);
			expect(await read()).toMatchObject({ address: 'Jl. Uji No. 1, Bantul', version });
			version = (await (await save({ ...base, name: 'Profil Uji 2', version })).json()).version;
			expect(await read()).toMatchObject({ address: 'Jl. Uji No. 1, Bantul' });
			version = (await (await save({ ...base, version })).json()).version;
			// History: true, false, then reset; unchanged answers and identity-only saves add nothing.
			const consentEvents = await authPool.query('SELECT consent, recorded_by, wording_version FROM whatsapp_consent_events WHERE ticket_id = $1 ORDER BY id', [tickets[0]]);
			expect(consentEvents.rows).toEqual([{ consent: true, recorded_by: cs.id, wording_version: '2026-12-v1' }, { consent: false, recorded_by: cs.id, wording_version: '2026-12-v1' }, { consent: null, recorded_by: cs.id, wording_version: null }]);
			// The owner reads the same history newest first, with the recorder's name and no tablet answers here.
			const shown = (await read()).whatsapp_history;
			expect(shown.map((entry: { consent: boolean | null; wording_version: string | null; on_tablet: boolean }) => [entry.consent, entry.wording_version, entry.on_tablet])).toEqual([[null, null, false], [false, '2026-12-v1', false], [true, '2026-12-v1', false]]);
			expect(shown.every((entry: { recorded_by: string; recorded_at: string }) => entry.recorded_by && entry.recorded_at)).toBe(true);
			await expect(history(admin.cookie, tickets[0])).rejects.toMatchObject({ status: 403 });
			expect((await (await history(cs.cookie, tickets[0])).json()).visits.map((visit: { ticket_id: string }) => visit.ticket_id)).toEqual([tickets[1]]);
			expect((await (await history(other.cookie, tickets[0])).json()).visits).toEqual([]);
			// Erasure on request: only the owner's sessions of that customer, audited, consent withdrawn.
			const eraseUrl = new URL('http://localhost:5173/api/customer-identity/erase');
			const erase = (cookie: string, ticketId: string, reason: string) => eraseIdentity({ request: new Request(eraseUrl, { method: 'POST', headers: { cookie, origin: eraseUrl.origin, 'content-type': 'application/json' }, body: JSON.stringify({ ticketId, reason }) }), url: eraseUrl } as Parameters<typeof eraseIdentity>[0]);
			await authPool.query("UPDATE service_sessions SET whatsapp_consent = true, whatsapp_consent_at = now(), whatsapp_consent_by = $2 WHERE ticket_id = $1", [tickets[1], cs.id]);
			await authPool.query("UPDATE queue_tickets SET call_name = 'Bu Profil' WHERE id = ANY($1::uuid[])", [tickets]);
			await expect(erase(admin.cookie, tickets[0], 'Permintaan pelanggan')).rejects.toMatchObject({ status: 403 });
			await expect(erase(cs.cookie, tickets[0], 'ab')).rejects.toMatchObject({ status: 400 });
			await expect(erase(cs.cookie, tickets[2], 'Permintaan pelanggan')).rejects.toMatchObject({ status: 404 });
			// A running session still needs the identity for its agreement and payment: nothing is erased or logged.
			await expect(erase(cs.cookie, tickets[0], 'Permintaan pelanggan')).rejects.toMatchObject({ status: 409 });
			expect((await authPool.query('SELECT count(*)::int AS n FROM service_sessions WHERE ticket_id = ANY($1::uuid[]) AND customer_nik IS NOT NULL', [tickets])).rows[0].n).toBe(3);
			expect((await authPool.query('SELECT count(*)::int AS n FROM identity_erasure_events WHERE erased_by = $1', [cs.id])).rows[0].n).toBe(0);
			await authPool.query('UPDATE service_sessions SET completed_at = now(), completed_by = $2 WHERE ticket_id = $1', [tickets[0], cs.id]);
			await expect(erase(cs.cookie, tickets[0], 'Permintaan pelanggan')).rejects.toMatchObject({ status: 409 });
			await authPool.query("UPDATE service_sessions SET cancelled_at = now(), cancelled_by = $2, cancel_reason = 'Uji' WHERE ticket_id = $1", [tickets[1], cs.id]);
			expect(await (await erase(cs.cookie, tickets[0], 'Permintaan pelanggan')).json()).toEqual({ erased: 2 });
			const after = await authPool.query('SELECT ticket_id, customer_name, customer_phone, customer_nik, customer_address, whatsapp_consent FROM service_sessions WHERE ticket_id = ANY($1::uuid[]) ORDER BY ticket_id', [tickets]);
			for (const row of after.rows) {
				if (row.ticket_id === tickets[2]) expect(row).toMatchObject({ customer_name: 'Profil Uji', customer_nik: '9876543210123456' });
				else expect(row).toMatchObject({ customer_name: null, customer_phone: null, customer_nik: null, customer_address: null, whatsapp_consent: null });
			}
			// The kiosk call name goes with the identity; the other customer's ticket keeps its own.
			expect((await authPool.query('SELECT id, call_name FROM queue_tickets WHERE id = ANY($1::uuid[])', [tickets])).rows.map((row) => [row.id, row.call_name]).sort()).toEqual(tickets.map((id) => [id, id === tickets[2] ? 'Bu Profil' : null]).sort());
			const audit = await authPool.query('SELECT ticket_ids, reason FROM identity_erasure_events WHERE erased_by = $1', [cs.id]);
			expect(audit.rows).toHaveLength(1);
			expect([...audit.rows[0].ticket_ids].sort()).toEqual([tickets[0], tickets[1]].sort());
			expect(audit.rows[0].reason).toBe('Permintaan pelanggan');
			expect((await authPool.query('SELECT consent FROM whatsapp_consent_events WHERE ticket_id = $1 ORDER BY id DESC LIMIT 1', [tickets[1]])).rows).toEqual([{ consent: null }]);
			expect((await (await list(cs.cookie, {})).json()).customers).toEqual([]);
		} finally {
			for (const id of tickets) { await authPool.query('DELETE FROM whatsapp_consent_events WHERE ticket_id = $1', [id]); await authPool.query('DELETE FROM service_sessions WHERE ticket_id = $1', [id]); await authPool.query('DELETE FROM queue_tickets WHERE id = $1', [id]); }
			for (const id of accounts) { await authPool.query('DELETE FROM identity_erasure_events WHERE erased_by = $1', [id]); await authPool.query('DELETE FROM "user" WHERE id = $1', [id]); }
		}
	}, 30000);
});
