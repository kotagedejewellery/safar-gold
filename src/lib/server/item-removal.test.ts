import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { yoga } from './graphql';
import { addServiceItem, listServiceItems } from './service-items';
import { openDraftOrder } from './order-drafts';
import { saveTransactionIntent } from './service-session';
import { listTransactionVersions, saveTransactionVersion } from './transaction-versions';
import { purchaseOptions } from './purchase';
import { addInspectionNote, listPendingInspections } from './inspection';
import { listRemovedItems, removeServiceItem } from './item-removal';
import { getServiceStage, reviewReadySql } from './service-stage';
import { validateItem } from './validated-item.fixture';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');
// A size no real price list has, so stock and prices of other tests do not meet it.
const size = '666.5';

async function account(accounts: string[]) {
	const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
	const user = (await auth.api.createUser({ body: { email, password, name: 'Hapus barang', role: 'cs' } })).user;
	accounts.push(user.id);
	const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
	return { id: user.id, cookie: response.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ') };
}

describe.skipIf(!local)('removing an item before the customer agrees', () => {
	afterAll(async () => { await authPool.end(); });
	it('takes the item out of the session, keeps its records and stops once the customer agrees', async () => {
		const accounts: string[] = [];
		const tickets = [randomUUID(), randomUUID()], publication = randomUUID(), stock = randomUUID(), akadDraft = randomUUID(), akadPublication = randomUUID();
		try {
			const owner = await account(accounts), other = await account(accounts);
			await authPool.query("INSERT INTO reference_price_publications (id, published_by, published_at, entries, inputs, parameters, price_table) VALUES ($1, $2, '1900-01-01', $3, '{}', '{}', $4)",
				[publication, owner.id, JSON.stringify([{ name: 'Jual LM uji', unit: 'keping', amount: '1333000000' }]), JSON.stringify({ jewelry: [], buyback: [], other: [], sell: [{ weight: size, perGram: '2000000', amount: '1333000000' }] })]);
			await authPool.query(`INSERT INTO stock_items (id, name, unit, balance, created_by, catalog_key) VALUES ($1, 'Logam mulia 666,5 gram', 'keping', 2, $2, $3)`, [stock, owner.id, `lm:${size}`]);
			const number = Math.floor(Math.random() * 1000000000) + 1;
			await authPool.query("INSERT INTO queue_tickets (id,service_date,lane,number) VALUES ($1,'1900-01-01','lm',$2), ($3,'1900-01-01','perhiasan',$2)", [tickets[0], number, tickets[1]]);
			await authPool.query('INSERT INTO service_sessions (ticket_id,owner_id,price_publication_id) VALUES ($1,$2,$3), ($4,$2,NULL)', [tickets[0], owner.id, publication, tickets[1]]);
			const [buys, sells] = tickets;
			await saveTransactionIntent(authPool, buys, owner.id, 'customer_buys', 0);
			await saveTransactionIntent(authPool, sells, owner.id, 'customer_sells', 0);

			// Customer buying: two keping chosen, one taken out again; the stock and the saved version follow.
			const [first, second] = [randomUUID(), randomUUID()];
			await addServiceItem(authPool, buys, owner.id, first, '', { itemId: stock, quantity: '1' });
			await addServiceItem(authPool, buys, owner.id, second, '', { itemId: stock, quantity: '1' });
			expect((await purchaseOptions(authPool, buys)).options[0]).toMatchObject({ available: 0 });
			await openDraftOrder(authPool, buys, owner.id);
			expect(await saveTransactionVersion(authPool, buys, owner.id, randomUUID(), 0, [{ itemId: first, amount: '1333000000' }, { itemId: second, amount: '1333000000' }])).toEqual({ status: 'saved', version: 1 });
			await expect(removeServiceItem(authPool, buys, other.id, second)).rejects.toThrow('Item unavailable');
			await expect(removeServiceItem(authPool, buys, owner.id, randomUUID())).rejects.toThrow('Item unavailable');
			const graphql = async (query: string, variables: Record<string, unknown>) => (await (await yoga.fetch('http://localhost:5173/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json', cookie: owner.cookie }, body: JSON.stringify({ query, variables }) })).json());
			expect((await graphql('mutation($t: ID!, $i: ID!) { removeServiceItem(ticketId: $t, itemId: $i) { status } }', { t: buys, i: second })).data.removeServiceItem).toEqual({ status: 'removed' });
			expect(await removeServiceItem(authPool, buys, owner.id, second)).toEqual({ status: 'removed' });
			expect((await listServiceItems(authPool, buys, owner.id)).map((item) => item.id)).toEqual([first]);
			expect((await purchaseOptions(authPool, buys)).options[0]).toMatchObject({ available: 1 });
			// The row stays, marked with who removed it; replaying its addition does not bring it back.
			expect((await authPool.query('SELECT removed_by, removal_reason FROM service_items WHERE id = $1', [second])).rows[0]).toEqual({ removed_by: owner.id, removal_reason: null });
			await expect(addServiceItem(authPool, buys, owner.id, second, '', { itemId: stock, quantity: '1' })).rejects.toThrow('Item unavailable');
			// Version 1 still holds the removed item, so it is no longer current; version 2 holds only the first.
			expect((await listTransactionVersions(authPool, buys, owner.id))!.versions[0]).toMatchObject({ version: 1, status: 'stale' });
			expect(await saveTransactionVersion(authPool, buys, owner.id, randomUUID(), 1, [{ itemId: first, amount: '1333000000' }])).toEqual({ status: 'saved', version: 2 });
			const current = (await listTransactionVersions(authPool, buys, owner.id))!.versions[0];
			expect(current).toMatchObject({ version: 2, status: 'current', total_rupiah: '1333000000' });

			// Once the customer agreed to the current version, nothing is removed.
			await authPool.query("INSERT INTO inspection_consent_drafts (id,body,created_by,kind) VALUES ($1,'Akad uji',$2,'akad_buy')", [akadDraft, owner.id]);
			await authPool.query("INSERT INTO inspection_consent_publications (id,draft_id,body,published_by,kind) VALUES ($1,$2,'Akad uji',$3,'akad_buy')", [akadPublication, akadDraft, owner.id]);
			const assignment = randomUUID(), request = randomUUID();
			await authPool.query("INSERT INTO service_desk_assignments (id,ticket_id,desk_label,assigned_by,released_at) VALUES ($1,$2,'Uji hapus',$3,now())", [assignment, buys, owner.id]);
			await authPool.query("INSERT INTO sale_agreement_requests (id,ticket_id,version_id,akad_publication_id,assignment_id,device_hash,created_by) VALUES ($1,$2,$3,$4,$5,'uji',$6)", [request, buys, current.id, akadPublication, assignment, owner.id]);
			await authPool.query(`INSERT INTO sale_agreement_decisions (request_id,decision,signature) VALUES ($1,'agree','[[[0,0],[500,0]]]')`, [request]);
			expect(await removeServiceItem(authPool, buys, owner.id, first)).toEqual({ status: 'agreed' });
			expect((await listServiceItems(authPool, buys, owner.id)).map((item) => item.id)).toEqual([first]);

			// Customer selling: an item waiting for a device cannot be removed; once free, its checks stay as history but
			// leave the pending list, no new check is recorded for it and the stage stays where the CS was working.
			const ring = randomUUID(), note = randomUUID(), entry = randomUUID();
			await addServiceItem(authPool, sells, owner.id, ring, 'Cincin uji');
			await addInspectionNote(authPool, sells, owner.id, { id: note, itemId: ring, phase: 'initial', kind: 'xrf', status: 'pending', note: 'Menunggu alat' });
			expect((await listPendingInspections(authPool, owner.id, null)).inspections.map((row: { id: string }) => row.id)).toContain(note);
			await authPool.query("INSERT INTO device_queue_entries (id,kind,ticket_id,item_id,phase,cs_id) VALUES ($1,'xrf',$2,$3,'initial',$4)", [entry, sells, ring, owner.id]);
			expect(await removeServiceItem(authPool, sells, owner.id, ring, 'Bukan emas')).toEqual({ status: 'busy' });
			await authPool.query("UPDATE device_queue_entries SET ended_at = now(), end_reason = 'left' WHERE id = $1", [entry]);
			// When the customer sells, the CS names why: one of the reasons or "Lainnya: …".
			expect(await removeServiceItem(authPool, sells, owner.id, ring)).toEqual({ status: 'reason_required' });
			for (const reason of ['Alasan bebas', 'Lainnya', 'Lainnya:  ']) await expect(removeServiceItem(authPool, sells, owner.id, ring, reason)).rejects.toThrow('Invalid item');
			expect(await removeServiceItem(authPool, sells, owner.id, ring, 'Bukan emas')).toEqual({ status: 'removed' });
			expect(await listRemovedItems(authPool, sells, owner.id)).toEqual([{ id: ring, description: 'Cincin uji', removal_reason: 'Bukan emas', removed_at: expect.stringMatching(/Z$/), removed_by_name: 'Hapus barang' }]);
			expect(await listRemovedItems(authPool, sells, other.id)).toEqual([]);
			expect(await listServiceItems(authPool, sells, owner.id)).toEqual([]);
			expect((await authPool.query('SELECT 1 FROM inspection_notes WHERE id = $1', [note])).rowCount).toBe(1);
			expect((await listPendingInspections(authPool, owner.id, null)).inspections.map((row: { id: string }) => row.id)).not.toContain(note);
			await expect(addInspectionNote(authPool, sells, owner.id, { id: randomUUID(), itemId: ring, phase: 'initial', kind: 'magnet', status: 'pending', note: '' })).rejects.toThrow();
			expect(await getServiceStage(authPool, sells, owner.id)).toMatchObject({ stage: 'inspection' });

			// An item taken out (Bukan emas, …) was still brought, so it counts toward "Barang dibawa"; a wrong entry does not.
			const bracelet = randomUUID(), typo = randomUUID();
			await addServiceItem(authPool, sells, owner.id, bracelet, 'Gelang uji');
			await addServiceItem(authPool, sells, owner.id, typo, 'Salah ketik');
			expect(await removeServiceItem(authPool, sells, owner.id, typo, 'Salah catat')).toEqual({ status: 'removed' });
			await validateItem(sells, owner.id, bracelet);
			const ready = async (count: number) => { await authPool.query('UPDATE service_sessions SET item_count = $2 WHERE ticket_id = $1', [sells, count]);
				return (await authPool.query(`SELECT ${reviewReadySql('s')} AS ready FROM service_sessions s WHERE s.ticket_id = $1`, [sells])).rows[0].ready; };
			expect(await ready(2)).toBe(true);
			expect(await ready(3)).toBe(false);
		} finally {
			await authPool.query('DELETE FROM sale_agreement_decisions WHERE request_id IN (SELECT id FROM sale_agreement_requests WHERE ticket_id = ANY($1::uuid[]))', [tickets]);
			await authPool.query('DELETE FROM sale_agreement_requests WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM service_desk_assignments WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM inspection_consent_publications WHERE id = $1', [akadPublication]);
			await authPool.query('DELETE FROM inspection_consent_drafts WHERE id = $1', [akadDraft]);
			await authPool.query('DELETE FROM transaction_version_items WHERE version_id IN (SELECT id FROM transaction_versions WHERE ticket_id = ANY($1::uuid[]))', [tickets]);
			await authPool.query('DELETE FROM transaction_versions WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM order_drafts WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM device_queue_entries WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM item_purity_assessments WHERE item_id IN (SELECT id FROM service_items WHERE ticket_id = ANY($1::uuid[]))', [tickets]);
			await authPool.query('DELETE FROM inspection_notes WHERE item_id IN (SELECT id FROM service_items WHERE ticket_id = ANY($1::uuid[]))', [tickets]);
			await authPool.query('DELETE FROM service_items WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM service_stage_events WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM service_sessions WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM queue_tickets WHERE id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM stock_items WHERE id = $1', [stock]);
			await authPool.query('DELETE FROM reference_price_publications WHERE id = $1', [publication]);
			for (const id of accounts) { await authPool.query('DELETE FROM session WHERE "userId" = $1', [id]); await authPool.query('DELETE FROM account WHERE "userId" = $1', [id]); await authPool.query('DELETE FROM "user" WHERE id = $1', [id]); }
		}
	}, 90000);
});
