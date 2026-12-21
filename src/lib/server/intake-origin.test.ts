import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { cancelServiceSession, saveServiceIntake } from './service-session';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');

describe.skipIf(!local)('intake choices', () => {
	afterAll(async () => { await authPool.end(); });
	it('takes the new discovery list, keeps an earlier value, records the gold origin and a chosen cancel reason', async () => {
		const owner = (await auth.api.createUser({ body: { email: `${randomUUID()}@example.test`, password: `${randomUUID()}-${randomUUID()}`, name: 'Pilihan Test', role: 'cs' } })).user.id;
		const ticket = randomUUID();
		await authPool.query("INSERT INTO queue_tickets (id,service_date,lane,number) VALUES ($1,'1900-01-01','perhiasan',$2)", [ticket, Math.floor(Math.random() * 1000000000) + 1]);
		await authPool.query('INSERT INTO service_sessions (ticket_id,owner_id) VALUES ($1,$2)', [ticket, owner]);
		const base = { discovery_source: 'Organik KOL', gold_ownership: 'Warisan', item_count: 1 };
		let version = 0;
		const save = async (extra: Record<string, unknown>) => { const saved = await saveServiceIntake(authPool, ticket, owner, { ...base, intake_version: version, ...extra } as never); version = saved.intake_version; return saved; };
		expect(await save({ gold_origin: 'Beli', purchase_place: '  Toko emas Kotagede ', purchase_year: 2019 })).toMatchObject({ discovery_source: 'Organik KOL', gold_origin: 'Beli', purchase_place: 'Toko emas Kotagede', purchase_year: 2019 });
		// An earlier list's value (P8) can still be saved unchanged; free text cannot.
		expect(await save({ discovery_source: 'Instagram', gold_origin: 'Lainnya: Hadiah pernikahan' })).toMatchObject({ discovery_source: 'Instagram', gold_origin: 'Lainnya: Hadiah pernikahan', purchase_place: null, purchase_year: null });
		for (const extra of [{ discovery_source: 'Pameran' }, { gold_origin: 'Dicuri' }, { purchase_year: 1800 }, { purchase_year: new Date().getFullYear() + 1 }, { purchase_place: 'x'.repeat(101) }])
			await expect(save(extra)).rejects.toThrow('Invalid intake');
		const cancelled = await cancelServiceSession(authPool, ticket, owner, 'Tidak berkenan perhiasan dipotong');
		expect(cancelled).toMatchObject({ cancel_reason: 'Tidak berkenan perhiasan dipotong' });
	});
});
