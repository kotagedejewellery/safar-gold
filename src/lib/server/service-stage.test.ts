import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { addServiceItem } from './service-items';
import { addInspectionNote } from './inspection';
import { saveServiceIntake } from './service-session';
import { saveItemPurity } from './item-pricing';
import { advanceStageNow, getServiceStage, saveServiceStage } from './service-stage';
import { validateItem } from './validated-item.fixture';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');

describe.skipIf(!local)('automatic service stage', () => {
	afterAll(async () => { await authPool.end(); });
	it('follows the CS activity through Tinjau informasi, steps back only from an automatic review, and keeps manual choices', async () => {
		const accounts: string[] = [];
		const tickets = [randomUUID(), randomUUID()], items = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
		try {
			for (let i = 0; i < 2; i++) {
				const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
				accounts.push((await auth.api.createUser({ body: { email, password, name: 'Stage Test', role: 'cs' } })).user.id);
			}
			const [owner, other] = accounts;
			const number = Math.floor(Math.random() * 1000000000) + 1;
			for (let i = 0; i < 2; i++) await authPool.query("INSERT INTO queue_tickets (id,service_date,lane,number) VALUES ($1,'1900-01-01','perhiasan',$2)", [tickets[i], number + i]);
			await authPool.query('INSERT INTO service_sessions (ticket_id,owner_id,item_count) VALUES ($1,$2,2)', [tickets[0], owner]);
			await authPool.query("INSERT INTO service_sessions (ticket_id,owner_id,cancelled_at,cancel_reason,cancelled_by) VALUES ($1,$2,now(),'Uji tahap',$2)", [tickets[1], owner]);
			const state = () => getServiceStage(authPool, tickets[0], owner);
			const note = (itemId: string, phase: 'initial' | 'validation', kind: 'magnet' | 'weight' | 'water' | 'xrf', status: 'pending' | 'recorded' = 'recorded') =>
				addInspectionNote(authPool, tickets[0], owner, { id: randomUUID(), itemId, phase, kind, status, note: status === 'recorded' ? 'Dicatat' : '', weight_grams: kind === 'weight' && status === 'recorded' ? '1.10' : null });
			const intake = async (count: number) => {
				const version = (await authPool.query('SELECT intake_version FROM service_sessions WHERE ticket_id = $1', [tickets[0]])).rows[0].intake_version;
				await saveServiceIntake(authPool, tickets[0], owner, { discovery_source: null, gold_ownership: null, item_count: count, intake_version: version });
			};

			// Only the owner's activity moves the stage.
			await advanceStageNow(authPool, tickets[0], other, 'welcome');
			expect(await state()).toMatchObject({ stage: null, version: 0, auto: false });
			await advanceStageNow(authPool, tickets[0], owner, 'welcome');
			expect(await state()).toMatchObject({ stage: 'welcome', version: 1, auto: true });

			// Item and checks move it on; a CS tap on an old version is reported as a conflict.
			await addServiceItem(authPool, tickets[0], owner, items[0], 'Cincin uji');
			expect(await state()).toMatchObject({ stage: 'inspection', version: 2 });
			await note(items[0], 'initial', 'magnet', 'pending');
			await note(items[0], 'validation', 'weight');
			expect(await state()).toMatchObject({ stage: 'validation', version: 3 });
			expect((await saveServiceStage(authPool, tickets[0], owner, randomUUID(), 'review', 2, 'Koreksi uji')).status).toBe('conflict');

			// One of the two declared items is still missing: no review yet, even with every result recorded.
			await note(items[0], 'initial', 'magnet');
			expect(await state()).toMatchObject({ stage: 'validation', version: 3 });
			await addServiceItem(authPool, tickets[0], owner, items[1], 'Gelang uji');
			expect(await state()).toMatchObject({ stage: 'validation', version: 3 });

			// One check is not a validation (UAT 2026-12-25, T1): every check and the Kadar final of every item are needed.
			await note(items[1], 'validation', 'magnet');
			expect(await state()).toMatchObject({ stage: 'validation', version: 3, review_ready: false });
			await validateItem(tickets[0], owner, items[0]);
			for (const kind of ['weight', 'xrf', 'water'] as const) await note(items[1], 'validation', kind);
			expect(await state()).toMatchObject({ stage: 'validation', version: 3, review_ready: false });
			expect((await saveServiceStage(authPool, tickets[0], owner, randomUUID(), 'review', 3, 'Koreksi uji')).status).toBe('not_allowed');

			// The last Kadar final completes it: Tinjau informasi by itself.
			await saveItemPurity(authPool, tickets[0], owner, { id: randomUUID(), itemId: items[1], phase: 'validation', karat: 'K18' });
			expect(await state()).toMatchObject({ stage: 'review', version: 4, auto: true });

			// New item work steps an automatic review back to the step it belongs to, and on again once done.
			await addServiceItem(authPool, tickets[0], owner, items[2], 'Liontin uji');
			expect(await state()).toMatchObject({ stage: 'inspection', version: 5, auto: true });
			await note(items[2], 'validation', 'weight');
			expect(await state()).toMatchObject({ stage: 'validation', version: 6 });
			await validateItem(tickets[0], owner, items[2]);
			expect(await state()).toMatchObject({ stage: 'review', version: 7 });
			await note(items[2], 'validation', 'xrf', 'pending');
			expect(await state()).toMatchObject({ stage: 'validation', version: 8 });
			await note(items[2], 'validation', 'xrf');
			expect(await state()).toMatchObject({ stage: 'review', version: 9 });

			// A higher declared count waits for the missing item; correcting it brings the review back.
			await intake(4);
			expect(await state()).toMatchObject({ stage: 'validation', version: 10 });
			await intake(3);
			expect(await state()).toMatchObject({ stage: 'review', version: 11 });
			// A refused intake save (stale version) moves neither the count nor the stage.
			await expect(saveServiceIntake(authPool, tickets[0], owner, { discovery_source: null, gold_ownership: null, item_count: 9, intake_version: 1 })).rejects.toThrow('Session unavailable or changed');
			expect(await state()).toMatchObject({ stage: 'review', version: 11 });
			expect((await authPool.query('SELECT item_count FROM service_sessions WHERE ticket_id = $1', [tickets[0]])).rows[0].item_count).toBe(3);

			// A review the CS chose stays when new work arrives; a replayed request is not new work.
			expect((await saveServiceStage(authPool, tickets[0], owner, randomUUID(), 'review', 11, 'Koreksi uji')).status).toBe('saved');
			await addServiceItem(authPool, tickets[0], owner, items[3], 'Bros uji');
			await addServiceItem(authPool, tickets[0], owner, items[3], 'Bros uji');
			expect(await state()).toMatchObject({ stage: 'review', version: 12, auto: false });

			// An earlier step the CS chose moves forward again with the next activity.
			expect((await saveServiceStage(authPool, tickets[0], owner, randomUUID(), 'welcome', 12, 'Koreksi uji')).status).toBe('saved');
			await note(items[3], 'initial', 'weight');
			expect(await state()).toMatchObject({ stage: 'inspection', version: 14, auto: true });
			expect((await authPool.query('SELECT source FROM service_stage_events WHERE ticket_id = $1 ORDER BY result_version', [tickets[0]])).rows.map((row) => row.source))
				.toEqual(['auto', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto', 'manual', 'manual', 'auto']);

			// A cancelled session keeps its stage.
			await advanceStageNow(authPool, tickets[1], owner, 'validation');
			expect(await getServiceStage(authPool, tickets[1], owner)).toMatchObject({ stage: null, version: 0 });
		} finally {
			await authPool.query('DELETE FROM item_purity_assessments WHERE item_id = ANY($1::uuid[])', [items]);
			await authPool.query('DELETE FROM inspection_notes WHERE item_id = ANY($1::uuid[])', [items]);
			await authPool.query('DELETE FROM service_items WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM service_stage_events WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM service_sessions WHERE ticket_id = ANY($1::uuid[])', [tickets]);
			await authPool.query('DELETE FROM queue_tickets WHERE id = ANY($1::uuid[])', [tickets]);
			for (const account of accounts) await authPool.query('DELETE FROM "user" WHERE id = $1', [account]);
		}
	});
});
