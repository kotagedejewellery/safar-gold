import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { yoga } from './graphql';
import { GET as publicPrices } from '../../routes/api/reference-prices/+server';
import { defaultInputs, defaultParameters } from '../reference-price-formula';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');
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
			expect(Object.keys(payload).sort()).toEqual(['entries', 'groups', 'published_at', 'tv_groups']);
			expect(payload.entries).toEqual(first.publication.entries);
			expect(payload.groups).toBeNull();
			expect(payload.tv_groups).toBeNull();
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
	it('keeps the formula for administrators and publishes prices computed on the server from the daily inputs', async () => {
		const admin = await signIn('admin'), cs = await signIn('cs'), finance = await signIn('finance');
		const actor = (await auth.api.getSession({ headers: new Headers({ cookie: admin }) }))!.user.id;
		const formulaQuery = 'query { adminReferenceFormula { id parameters { jewelryPercent public weights buybackRows { id label } } } }';
		const save = 'mutation($id: ID!, $expectedId: ID, $parameters: ReferenceFormulaInput!) { saveReferenceFormula(id: $id, expectedId: $expectedId, parameters: $parameters) { status formula { id parameters { jewelryPercent } } } }';
		const publish = 'mutation($id: ID!, $expectedId: ID, $formulaId: ID, $inputs: ReferencePriceInputsInput!) { publishFormulaPrices(id: $id, expectedId: $expectedId, formulaId: $formulaId, inputs: $inputs) { status publication { id entries { name unit amount } inputs { sellPerGram buybackPerGram } } } }';
		const staff = 'query { staffReferencePrices { id inputs { jewelryBuyback } price_table { jewelry { label amount } sell { weight perGram amount } buyback { id label perGram } } } }';
		const inputs = defaultInputs;
		const formulaIds = [randomUUID(), randomUUID(), randomUUID()], publicationIds = [randomUUID(), randomUUID()];
		const { version: _version, ...sheet } = defaultParameters;
		try {
			const before = (await graphql(formulaQuery, {}, admin)).data.adminReferenceFormula;
			expect(before.parameters.weights).toHaveLength(9);
			expect(before.parameters.buybackRows).toHaveLength(7);
			for (const cookie of ['', cs, finance]) {
				expect((await graphql(formulaQuery, {}, cookie)).errors).toBeDefined();
				expect((await graphql(save, { id: formulaIds[0], expectedId: before.id, parameters: sheet }, cookie)).errors).toBeDefined();
				expect((await graphql(publish, { id: publicationIds[0], expectedId: null, formulaId: before.id, inputs }, cookie)).errors).toBeDefined();
			}
			for (const cookie of ['', finance]) expect((await graphql(staff, {}, cookie)).errors).toBeDefined();
			expect((await graphql(save, { id: formulaIds[0], expectedId: before.id, parameters: { ...sheet, public: [] } }, admin)).errors).toBeDefined();
			expect((await graphql(save, { id: formulaIds[0], expectedId: before.id, parameters: { ...sheet, tv: [] } }, admin)).errors).toBeDefined();
			const parameters = { ...sheet, jewelryPercent: '75' };
			const saved = (await graphql(save, { id: formulaIds[0], expectedId: before.id, parameters }, admin)).data.saveReferenceFormula;
			expect(saved).toEqual({ status: 'saved', formula: { id: formulaIds[0], parameters: { jewelryPercent: '75' } } });
			expect((await graphql(save, { id: formulaIds[0], expectedId: before.id, parameters }, admin)).data.saveReferenceFormula.status).toBe('saved');
			expect((await graphql(save, { id: formulaIds[1], expectedId: before.id, parameters }, admin)).data.saveReferenceFormula.status).toBe('conflict');
			const latest = (await graphql('query { adminReferencePrices { id } }', {}, admin)).data.adminReferencePrices?.id ?? null;
			for (const bad of ['0', '2.100.000', '-5']) expect((await graphql(publish, { id: publicationIds[0], expectedId: latest, formulaId: formulaIds[0], inputs: { ...inputs, sellPerGram: [bad, ...inputs.sellPerGram.slice(1)] } }, admin)).errors).toBeDefined();
			expect((await graphql(publish, { id: publicationIds[0], expectedId: latest, formulaId: before.id, inputs }, admin)).data.publishFormulaPrices).toEqual({ status: 'formula_changed', publication: null });
			expect((await graphql(publish, { id: publicationIds[0], expectedId: latest, formulaId: formulaIds[0], inputs: { ...inputs, buybackPerGram: inputs.buybackPerGram.slice(1) } }, admin)).errors).toBeDefined();
			const published = (await graphql(publish, { id: publicationIds[0], expectedId: latest, formulaId: formulaIds[0], inputs }, admin)).data.publishFormulaPrices;
			expect(published.status).toBe('published');
			expect(published.publication.inputs).toEqual({ sellPerGram: inputs.sellPerGram, buybackPerGram: inputs.buybackPerGram });
			expect(published.publication.entries).toHaveLength(20);
			// 18/24 × 2.100.000 × 75% = 1.181.250, rounded up to 1.182.000.
			expect(published.publication.entries).toContainEqual({ name: 'Buyback perhiasan K18', unit: 'gram', amount: '1182000' });
			expect(published.publication.entries[0]).toEqual({ name: 'Jual LM 0,5 gr', unit: 'keping', amount: '1362500' });
			expect((await graphql(publish, { id: publicationIds[0], expectedId: latest, formulaId: formulaIds[0], inputs }, admin)).data.publishFormulaPrices).toEqual(published);
			expect((await graphql(publish, { id: publicationIds[1], expectedId: latest, formulaId: formulaIds[0], inputs }, admin)).data.publishFormulaPrices.status).toBe('conflict');
			const table = (await graphql(staff, {}, cs)).data.staffReferencePrices;
			expect(table.id).toBe(publicationIds[0]);
			expect(table.inputs).toEqual({ jewelryBuyback: '2100000' });
			expect(table.price_table.sell[4]).toEqual({ weight: '5', perGram: '2460000', amount: '12300000' });
			expect(table.price_table.buyback[6]).toEqual({ id: 'lainnya', label: 'Lainnya', perGram: '1900000' });
			const payload = await (await publicPrices({} as Parameters<typeof publicPrices>[0])).json();
			expect(Object.keys(payload).sort()).toEqual(['entries', 'groups', 'published_at', 'tv_groups']);
			expect(payload.entries).toEqual(published.publication.entries);
			expect(payload.groups.sell[1]).toEqual({ label: '1 gr', amount: '2550000' });
			expect(payload.groups.buyback[0]).toEqual({ label: 'RM 1-2 gr', amount: '2200000' });
			expect(payload.groups.jewelry).toContainEqual({ label: 'K18', amount: '1182000' });
			expect([payload.groups.sell.length, payload.groups.buyback.length, payload.groups.jewelry.length]).toEqual([6, 7, 7]);
			// The TV has its own choice: every weight and buyback row by default, the website's karats.
			expect([payload.tv_groups.sell.length, payload.tv_groups.buyback.length, payload.tv_groups.jewelry.length]).toEqual([9, 7, 7]);
			// "Atur tampilan": a saved choice applies to the live publication at once, without publishing again.
			const display = { ...parameters, public: parameters.public.filter((key) => key !== 'sell:0.5'), tv: ['sell:100', 'buyback:retro'] };
			expect((await graphql(save, { id: formulaIds[2], expectedId: formulaIds[0], parameters: display }, admin)).data.saveReferenceFormula.status).toBe('saved');
			const shown = await (await publicPrices({} as Parameters<typeof publicPrices>[0])).json();
			expect(shown.published_at).toBe(payload.published_at);
			expect(shown.entries).toEqual(published.publication.entries.slice(1));
			expect(shown.groups.sell[0]).toEqual({ label: '1 gr', amount: '2550000' });
			expect(shown.tv_groups).toEqual({ sell: [{ label: '100 gr', amount: '241000000' }], buyback: [{ label: 'Retro', amount: '1950000' }], jewelry: [] });
			// The publication itself still records the list it was published with.
			expect((await graphql('query { adminReferencePrices { entries { name } } }', {}, admin)).data.adminReferencePrices.entries).toHaveLength(20);
		} finally {
			for (const id of publicationIds) await authPool.query('DELETE FROM reference_price_publications WHERE id = $1 AND published_by = $2', [id, actor]);
			for (const id of formulaIds) await authPool.query('DELETE FROM reference_price_formulas WHERE id = $1 AND saved_by = $2', [id, actor]);
		}
	}, 30000);
});
