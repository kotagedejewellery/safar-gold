import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { yoga } from './graphql';
import { GET as publicPrices } from '../../routes/api/reference-prices/+server';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55440/safar_system_local', 'postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');
async function signIn(role: 'admin' | 'cs' | 'finance') {
	const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
	await auth.api.createUser({ body: { email, password, name: 'Reference Price Test', role } });
	const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
	return response.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
}
async function graphql(query: string, variables: Record<string, unknown>, cookie: string) {
	const response = await yoga.fetch('http://localhost:5173/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ query, variables }) });
	return response.json();
}
describe.skipIf(!local)('reference prices', () => {
	afterAll(async () => { await authPool.end(); });
	it('publishes reviewed price lists only for administrators with safe retries and concurrent updates', async () => {
		const admin = await signIn('admin'), cs = await signIn('cs'), finance = await signIn('finance');
		const actor = await auth.api.getSession({ headers: new Headers({ cookie: admin }) });
		const query = 'query { adminReferencePrices { id published_at entries { name unit amount } } }';
		const mutation = 'mutation($id: ID!, $expectedId: ID, $entries: [ReferencePriceInput!]!) { publishReferencePrices(id: $id, expectedId: $expectedId, entries: $entries) { status publication { id entries { name unit amount } } } }';
		const ids = [randomUUID(), randomUUID(), randomUUID()];
		const expectedId = (await graphql(query, {}, admin)).data.adminReferencePrices?.id ?? null;
		const entries = [{ name: 'Harga contoh uji', unit: 'gram', amount: '123456789012345678,901' }];
		const vars = { id: ids[0], expectedId, entries };
		try {
			for (const cookie of ['', cs, finance]) {
				expect((await graphql(query, {}, cookie)).errors).toBeDefined();
				expect((await graphql(mutation, vars, cookie)).errors).toBeDefined();
			}
			for (const amount of ['0', '-1', 'NaN', '1e3', '1.2.3']) expect((await graphql(mutation, { ...vars, entries: [{ ...entries[0], amount }] }, admin)).errors).toBeDefined();
			expect((await graphql(mutation, { ...vars, entries: [{ ...entries[0], name: ' ' }] }, admin)).errors).toBeDefined();
			const first = (await graphql(mutation, vars, admin)).data.publishReferencePrices;
			expect(first).toEqual({ status: 'published', publication: { id: ids[0], entries: [{ name: 'Harga contoh uji', unit: 'gram', amount: '123456789012345678.901' }] } });
			expect((await graphql(mutation, vars, admin)).data.publishReferencePrices).toEqual(first);
			const race = await Promise.all(ids.slice(1).map((id) => graphql(mutation, { ...vars, id, expectedId: ids[0] }, admin)));
			expect(race.map((entry) => entry.data.publishReferencePrices.status).sort()).toEqual(['conflict', 'published']);
			const publicResult = await publicPrices({} as Parameters<typeof publicPrices>[0]);
			expect(publicResult.headers.get('cache-control')).toBe('no-store');
			const payload = await publicResult.json();
			expect(Object.keys(payload).sort()).toEqual(['entries', 'published_at']);
			expect(payload.entries).toEqual(first.publication.entries);
			expect((await graphql(mutation, vars, admin)).data.publishReferencePrices).toEqual(first);
		} finally {
			for (const id of ids) await authPool.query('DELETE FROM reference_price_publications WHERE id = $1 AND published_by = $2', [id, actor!.user.id]);
		}
	}, 30000);
	it('limits publication history to administrators and paginates equal timestamps without skipping entries', async () => {
		const admin = await signIn('admin'), cs = await signIn('cs'), finance = await signIn('finance');
		const actor = (await auth.api.getSession({ headers: new Headers({ cookie: admin }) }))!.user.id;
		const anchor = 'ffffffff-ffff-4fff-bfff-ffffffffffff';
		const ids = Array.from({ length: 21 }, () => randomUUID()).sort().reverse();
		const query = 'query($after: ID) { adminReferencePriceHistory(after: $after) { publications { id published_at publisher_name entries { name unit amount } } nextCursor } }';
		try {
			for (const id of [anchor, ...ids]) await authPool.query('INSERT INTO reference_price_publications (id, published_by, published_at, entries) VALUES ($1, $2, $3, $4::jsonb)', [id, actor, '2000-01-01T00:00:00Z', JSON.stringify([{ name: 'Uji riwayat', unit: 'gram', amount: '123.450' }])]);
			for (const cookie of ['', cs, finance]) expect((await graphql(query, { after: anchor }, cookie)).errors).toBeDefined();
			expect((await graphql(query, { after: 'invalid' }, admin)).errors).toBeDefined();
			const first = (await graphql(query, { after: anchor }, admin)).data.adminReferencePriceHistory;
			expect(first.publications.map((item: { id: string }) => item.id)).toEqual(ids.slice(0, 20));
			expect(first.publications[0]).toMatchObject({ publisher_name: 'Reference Price Test', entries: [{ name: 'Uji riwayat', unit: 'gram', amount: '123.450' }] });
			expect(first.nextCursor).toBe(ids[19]);
			const second = (await graphql(query, { after: first.nextCursor }, admin)).data.adminReferencePriceHistory;
			expect(second.publications[0].id).toBe(ids[20]);
		} finally {
			for (const id of [anchor, ...ids]) await authPool.query('DELETE FROM reference_price_publications WHERE id = $1 AND published_by = $2', [id, actor]);
		}
	}, 30000);
});
