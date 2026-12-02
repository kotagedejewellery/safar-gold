import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { yoga } from './graphql';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55440/safar_system_local', 'postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');
async function graphql(query: string, variables: Record<string, unknown>, cookie = '') {
	const response = await yoga.fetch('http://localhost:5173/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ query, variables }) });
	return response.json();
}
describe.skipIf(!local)('inspection consent drafts', () => {
	afterAll(async () => { await authPool.end(); });
	it('restricts drafts to admin, preserves the exact text, and safely retries', async () => {
		const accounts: string[] = [], cookies: Record<string, string> = {}, id = randomUUID();
		const query = '{ adminInspectionConsentDrafts { id body author } }';
		const mutation = 'mutation($id: ID!, $body: String!) { saveInspectionConsentDraft(id: $id, body: $body) { id body } }';
		const body = 'Naskah uji\nBaris kedua.';
		try {
			for (const role of ['admin', 'cs', 'finance', 'kiosk'] as const) {
				const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
				const user = await auth.api.createUser({ body: { email, password, name: 'Draft Test', role } }); accounts.push(user.user.id);
				const signed = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
				cookies[role] = signed.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
			}
			for (const cookie of ['', cookies.cs, cookies.finance, cookies.kiosk]) {
				expect((await graphql(query, {}, cookie)).errors).toBeDefined();
				expect((await graphql(mutation, { id, body }, cookie)).errors).toBeDefined();
				expect((await graphql('{ adminInspectionConsentPublication { id } }', {}, cookie)).errors).toBeDefined();
				expect((await graphql('mutation($id: ID!, $draftId: ID!) { publishInspectionConsentDraft(id: $id, draftId: $draftId) }', { id: randomUUID(), draftId: id }, cookie)).errors).toBeDefined();
			}
			for (const bad of ['', '   ', 'a'.repeat(6001)]) expect((await graphql(mutation, { id: randomUUID(), body: bad }, cookies.admin)).errors).toBeDefined();
			const first = await graphql(mutation, { id, body }, cookies.admin);
			expect(first.data.saveInspectionConsentDraft).toEqual({ id, body });
			expect((await graphql(mutation, { id, body }, cookies.admin)).data.saveInspectionConsentDraft).toEqual({ id, body });
			expect((await graphql(mutation, { id, body: 'Changed' }, cookies.admin)).errors).toBeDefined();
			const listed = await graphql(query, {}, cookies.admin);
			expect(listed.data.adminInspectionConsentDrafts).toEqual(expect.arrayContaining([{ id, body, author: 'Draft Test' }]));
		} finally {
			await authPool.query('DELETE FROM inspection_consent_drafts WHERE id = $1', [id]);
			for (const account of accounts) await authPool.query('DELETE FROM "user" WHERE id = $1', [account]);
		}
	}, 30000);
	it('snapshots reviewed text and prevents concurrent overwrite with safe retries', async ({ skip }) => {
		const accounts: string[] = [], drafts = [randomUUID(), randomUUID()], publications = [randomUUID(), randomUUID(), randomUUID()];
		const list = '{ adminInspectionConsentPublication { id body publisher } }';
		const save = 'mutation($id: ID!, $body: String!) { saveInspectionConsentDraft(id: $id, body: $body) { id } }';
		const publish = 'mutation($id: ID!, $draftId: ID!, $expectedId: ID) { publishInspectionConsentDraft(id: $id, draftId: $draftId, expectedId: $expectedId) }';
		try {
			const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
			const user = await auth.api.createUser({ body: { email, password, name: 'Publication Test', role: 'admin' } }); accounts.push(user.user.id);
			const signed = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
			const cookie = signed.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
			if ((await graphql(list, {}, cookie)).data.adminInspectionConsentPublication) skip();
			for (const [index, id] of drafts.entries()) expect((await graphql(save, { id, body: `Contoh ${index}` }, cookie)).data).toBeDefined();
			const args = { id: publications[0], draftId: drafts[0], expectedId: null };
			expect((await graphql(publish, args, cookie)).data.publishInspectionConsentDraft).toBe('published');
			expect((await graphql(publish, args, cookie)).data.publishInspectionConsentDraft).toBe('published');
			expect((await graphql(list, {}, cookie)).data.adminInspectionConsentPublication).toMatchObject({ id: publications[0], body: 'Contoh 0', publisher: 'Publication Test' });
			expect((await graphql(publish, { ...args, draftId: drafts[1] }, cookie)).errors).toBeDefined();
			const race = await Promise.all(publications.slice(1).map((id) => graphql(publish, { id, draftId: drafts[1], expectedId: publications[0] }, cookie)));
			expect(race.map((result) => result.data.publishInspectionConsentDraft).sort()).toEqual(['conflict', 'published']);
			expect((await graphql(list, {}, cookie)).data.adminInspectionConsentPublication.body).toBe('Contoh 1');
			expect((await graphql(publish, args, cookie)).data.publishInspectionConsentDraft).toBe('published');
		} finally {
			for (const id of publications.slice(1)) await authPool.query('DELETE FROM inspection_consent_publications WHERE id = $1 AND published_by = $2', [id, accounts[0] ?? '']);
			await authPool.query('DELETE FROM inspection_consent_publications WHERE id = $1 AND published_by = $2', [publications[0], accounts[0] ?? '']);
			for (const id of drafts) await authPool.query('DELETE FROM inspection_consent_drafts WHERE id = $1 AND created_by = $2', [id, accounts[0] ?? '']);
			for (const account of accounts) await authPool.query('DELETE FROM "user" WHERE id = $1', [account]);
		}
	}, 30000);
});
