import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { addServiceItem } from './service-items';
import { addInspectionNote } from './inspection';
import { advanceStage, getServiceStage, saveServiceStage } from './service-stage';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55440/safar_system_local', 'postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');

describe.skipIf(!local)('automatic service stage', () => {
	afterAll(async () => { await authPool.end(); });
	it('moves forward with the CS activity, never back, never past a later manual choice, never on a cancelled session', async () => {
		const accounts: string[] = [];
		const tickets = [randomUUID(), randomUUID()], items = [randomUUID(), randomUUID(), randomUUID()];
		try {
			for (let i = 0; i < 2; i++) {
				const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
				accounts.push((await auth.api.createUser({ body: { email, password, name: 'Stage Test', role: 'cs' } })).user.id);
			}
			const [owner, other] = accounts;
			const number = Math.floor(Math.random() * 1000000000) + 1;
			for (let i = 0; i < 2; i++) await authPool.query("INSERT INTO queue_tickets (id,service_date,lane,number) VALUES ($1,'1900-01-01','lm',$2)", [tickets[i], number + i]);
			await authPool.query('INSERT INTO service_sessions (ticket_id,owner_id) VALUES ($1,$2)', [tickets[0], owner]);
			await authPool.query("INSERT INTO service_sessions (ticket_id,owner_id,cancelled_at,cancel_reason,cancelled_by) VALUES ($1,$2,now(),'Uji tahap',$2)", [tickets[1], owner]);
			const state = () => getServiceStage(authPool, tickets[0], owner);
			const sources = async () => (await authPool.query('SELECT stage, source FROM service_stage_events WHERE ticket_id = $1 ORDER BY result_version', [tickets[0]])).rows;

			// Only the owner's activity moves the stage.
			await advanceStage(authPool, tickets[0], other, 'welcome');
			expect(await state()).toMatchObject({ stage: null, version: 0, auto: false, review_ready: false });
			await advanceStage(authPool, tickets[0], owner, 'welcome');
			expect(await state()).toMatchObject({ stage: 'welcome', version: 1, auto: true });

			// The first item moves to inspection; a pending check does not make the review ready.
			// Two items recorded at once both commit, and the stage moves once.
			await Promise.all([addServiceItem(authPool, tickets[0], owner, items[0], 'Cincin uji'), addServiceItem(authPool, tickets[0], owner, items[2], 'Liontin uji')]);
			expect(await state()).toMatchObject({ stage: 'inspection', version: 2, auto: true, review_ready: false });
			await addInspectionNote(authPool, tickets[0], owner, { id: randomUUID(), itemId: items[0], phase: 'initial', kind: 'magnet', status: 'pending', note: '' });
			expect(await state()).toMatchObject({ stage: 'inspection', version: 2, review_ready: false });

			// A CS tap on the old version loses to the automatic advance and is reported as a conflict.
			const validationNote = { id: randomUUID(), itemId: items[0], phase: 'validation' as const, kind: 'weight' as const, status: 'recorded' as const, note: 'Ditimbang ulang', weight_grams: '5,10' };
			await addInspectionNote(authPool, tickets[0], owner, validationNote);
			expect(await state()).toMatchObject({ stage: 'validation', version: 3 });
			expect((await saveServiceStage(authPool, tickets[0], owner, randomUUID(), 'review', 2)).status).toBe('conflict');

			// The item has a validation result and none of its latest results is pending: the review is suggested, not chosen.
			await addInspectionNote(authPool, tickets[0], owner, { id: randomUUID(), itemId: items[0], phase: 'initial', kind: 'magnet', status: 'recorded', note: 'Tidak tertarik magnet' });
			expect(await state()).toMatchObject({ stage: 'validation', review_ready: false });
			await addInspectionNote(authPool, tickets[0], owner, { id: randomUUID(), itemId: items[2], phase: 'validation', kind: 'magnet', status: 'recorded', note: 'Tidak tertarik magnet' });
			expect(await state()).toMatchObject({ stage: 'validation', review_ready: true });

			// A later manual choice stays; an earlier step is never forced back, and a replayed note changes nothing.
			expect((await saveServiceStage(authPool, tickets[0], owner, randomUUID(), 'review', 3)).status).toBe('saved');
			await addInspectionNote(authPool, tickets[0], owner, validationNote);
			await addInspectionNote(authPool, tickets[0], owner, { id: randomUUID(), itemId: items[0], phase: 'initial', kind: 'water', status: 'recorded', note: 'Dicatat' });
			expect(await state()).toMatchObject({ stage: 'review', version: 4, auto: false });

			// After the CS steps back to welcome, the next activity moves forward again.
			expect((await saveServiceStage(authPool, tickets[0], owner, randomUUID(), 'welcome', 4)).status).toBe('saved');
			await addServiceItem(authPool, tickets[0], owner, items[1], 'Gelang uji');
			expect(await state()).toMatchObject({ stage: 'inspection', version: 6, auto: true, review_ready: false });

			// A replayed request (same id) is not new activity: after the CS steps back, it leaves the stage alone.
			expect((await saveServiceStage(authPool, tickets[0], owner, randomUUID(), 'welcome', 6)).status).toBe('saved');
			await addServiceItem(authPool, tickets[0], owner, items[1], 'Gelang uji');
			await addInspectionNote(authPool, tickets[0], owner, validationNote);
			expect(await state()).toMatchObject({ stage: 'welcome', version: 7, auto: false });

			// Tinjau informasi is suggested only once every item has a validation result.
			await addInspectionNote(authPool, tickets[0], owner, { id: randomUUID(), itemId: items[1], phase: 'initial', kind: 'magnet', status: 'recorded', note: 'Tidak tertarik magnet' });
			expect(await state()).toMatchObject({ stage: 'inspection', version: 8, review_ready: false });
			await addInspectionNote(authPool, tickets[0], owner, { id: randomUUID(), itemId: items[1], phase: 'validation', kind: 'magnet', status: 'recorded', note: 'Tetap tidak tertarik' });
			expect(await state()).toMatchObject({ stage: 'validation', version: 9, auto: true, review_ready: true });
			expect(await sources()).toEqual([
				{ stage: 'welcome', source: 'auto' }, { stage: 'inspection', source: 'auto' }, { stage: 'validation', source: 'auto' },
				{ stage: 'review', source: 'manual' }, { stage: 'welcome', source: 'manual' }, { stage: 'inspection', source: 'auto' },
				{ stage: 'welcome', source: 'manual' }, { stage: 'inspection', source: 'auto' }, { stage: 'validation', source: 'auto' }
			]);

			// A cancelled session keeps its stage.
			await advanceStage(authPool, tickets[1], owner, 'validation');
			expect(await getServiceStage(authPool, tickets[1], owner)).toMatchObject({ stage: null, version: 0 });
		} finally {
			await authPool.query('DELETE FROM inspection_notes WHERE item_id = ANY($1::uuid[])', [items]);
			await authPool.query('DELETE FROM service_items WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM service_stage_events WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM service_sessions WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM queue_tickets WHERE id = ANY($1::uuid[])', [tickets]);
			for (const account of accounts) await authPool.query('DELETE FROM "user" WHERE id = $1', [account]);
		}
	});
});
