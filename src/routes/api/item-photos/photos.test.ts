import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from '../../../lib/server/auth';
import { issueTicket, callTicket } from '../../../lib/server/queue';
import { openServiceSession } from '../../../lib/server/service-session';
import { addServiceItem } from '../../../lib/server/service-items';
import { addInspectionNote } from '../../../lib/server/inspection';
import { connectTablet, customerView, tabletToken } from '../../../lib/server/customer-pairing';
import { GET, POST } from './+server';
import { GET as tabletGet } from '../../pelanggan/foto/[id]/+server';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');

async function signIn(role: 'admin' | 'cs' | 'finance' | 'kiosk' | 'customer_tablet') {
	const email = `${randomUUID()}@example.test`;
	const password = `${randomUUID()}-${randomUUID()}`;
	await auth.api.createUser({ body: { email, password, name: 'Photo Test', role } });
	const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
	return response.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
}

describe.skipIf(!local)('private item photos', () => {
	afterAll(async () => { await authPool.end(); });
	it('limits photos to the session owner and safely retries the same content', async () => {
		const owner = await signIn('cs');
		const other = await signIn('cs');
		const finance = await signIn('finance');
		const admin = await signIn('admin');
		const kiosk = await signIn('kiosk');
		const session = await auth.api.getSession({ headers: new Headers({ cookie: owner }) });
		const ticketId = randomUUID(), itemId = randomUUID(), id = randomUUID();
		await issueTicket(authPool, ticketId, 'perhiasan');
		await callTicket(authPool, ticketId, session!.user.id);
		await openServiceSession(authPool, ticketId, session!.user.id);
		await addServiceItem(authPool, ticketId, session!.user.id, itemId, 'Barang uji foto');
		const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);
		const base = `http://localhost:5173/api/item-photos?ticketId=${ticketId}`;
		const get = (cookie: string, photoId = '') => { const url = new URL(`${base}${photoId ? `&id=${photoId}` : ''}`); return GET({ request: new Request(url, { headers: { cookie } }), url } as Parameters<typeof GET>[0]); };
		const post = (cookie: string, data = bytes, origin = 'http://localhost:5173', photoId = id) => { const url = new URL(`${base}&itemId=${itemId}&id=${photoId}`); return POST({ request: new Request(url, { method: 'POST', headers: { cookie, origin, 'content-type': 'image/png' }, body: data }), url } as Parameters<typeof POST>[0]); };
		const resolve = (cookie: string, photoId: string = id) => { const url = new URL(`${base}&itemId=${itemId}&id=${photoId}&resolve=1`); return POST({ request: new Request(url, { method: 'POST', headers: { cookie, origin: 'http://localhost:5173' } }), url } as Parameters<typeof POST>[0]); };
		for (const cookie of ['', finance]) await expect(post(cookie)).rejects.toMatchObject({ status: cookie ? 403 : 401 });
		await expect(post(owner, bytes, 'https://other.example')).rejects.toMatchObject({ status: 403 });
		await expect(post(other)).rejects.toMatchObject({ status: 400 });
		await expect(post(owner, new Uint8Array([1, 2]), 'http://localhost:5173', randomUUID())).rejects.toMatchObject({ status: 400 });
		await expect(post(owner, new Uint8Array(1048577), 'http://localhost:5173', randomUUID())).rejects.toMatchObject({ status: 413 });
		expect(await (await post(owner)).json()).toEqual({ id });
		expect(await (await post(owner)).json()).toEqual({ id });
		expect(await (await resolve(owner)).json()).toEqual({ status: 'saved' });
		await expect(resolve(other)).rejects.toMatchObject({ status: 400 });
		await expect(resolve(finance)).rejects.toMatchObject({ status: 403 });
		const cancelledId = randomUUID();
		expect(await (await resolve(owner, cancelledId)).json()).toEqual({ status: 'cancelled' });
		expect(await (await resolve(owner, cancelledId)).json()).toEqual({ status: 'cancelled' });
		await expect(post(owner, bytes, 'http://localhost:5173', cancelledId)).rejects.toMatchObject({ status: 400 });
		const racingId = randomUUID();
		const race = await Promise.allSettled([post(owner, bytes, 'http://localhost:5173', racingId), resolve(owner, racingId.toUpperCase())]);
		const resolution = race[1];
		expect(resolution.status).toBe('fulfilled');
		if (resolution.status !== 'fulfilled') throw resolution.reason;
		const status = (await resolution.value.json()).status;
		expect(status).toBe(race[0].status === 'fulfilled' ? 'saved' : 'cancelled');
		if (status === 'cancelled') await expect(post(owner, bytes, 'http://localhost:5173', racingId)).rejects.toMatchObject({ status: 400 });
		await expect(post(owner, new Uint8Array([...bytes, 2]))).rejects.toMatchObject({ status: 400 });
		const list = await get(owner);
		expect(list.headers.get('cache-control')).toBe('private, no-store');
		expect(await list.json()).toEqual(expect.arrayContaining([expect.objectContaining({ id, item_id: itemId })]));
		expect(await (await get(other)).json()).toEqual([]);
		await expect(get(other, id)).rejects.toMatchObject({ status: 404 });
		await expect(get(admin, id)).rejects.toMatchObject({ status: 404 });
		await expect(get('', id)).rejects.toMatchObject({ status: 401 });
		await expect(get(kiosk, id)).rejects.toMatchObject({ status: 403 });
		await expect(get(finance, id)).rejects.toMatchObject({ status: 403 });
		const photo = await get(owner, id);
		expect(photo.headers.get('content-type')).toBe('image/png');
		expect(photo.headers.get('cache-control')).toBe('private, no-store');
		expect(photo.headers.get('x-content-type-options')).toBe('nosniff');
		expect(new Uint8Array(await photo.arrayBuffer())).toEqual(bytes);
	}, 30000);

	it('links evidence photos to recorded checks and shows the photos of a session only on the tablet at its desk', async () => {
		const owner = await signIn('cs'), tablet = await signIn('customer_tablet'), otherTablet = await signIn('customer_tablet');
		const ownerId = (await auth.api.getSession({ headers: new Headers({ cookie: owner }) }))!.user.id;
		const tabletId = (await auth.api.getSession({ headers: new Headers({ cookie: tablet }) }))!.user.id;
		const ticketId = randomUUID(), itemId = randomUUID(), otherItem = randomUUID(), deskId = randomUUID();
		await issueTicket(authPool, ticketId, 'perhiasan');
		await callTicket(authPool, ticketId, ownerId);
		await openServiceSession(authPool, ticketId, ownerId);
		await addServiceItem(authPool, ticketId, ownerId, itemId, 'Cincin bukti');
		await addServiceItem(authPool, ticketId, ownerId, otherItem, 'Gelang bukti');
		const weight = randomUUID(), pendingXrf = randomUUID(), magnet = randomUUID();
		await addInspectionNote(authPool, ticketId, ownerId, { id: weight, itemId, phase: 'initial', kind: 'weight', status: 'recorded', note: 'Dicatat', weight_grams: '1.32' });
		await addInspectionNote(authPool, ticketId, ownerId, { id: pendingXrf, itemId, phase: 'initial', kind: 'xrf', status: 'pending', note: '' });
		await addInspectionNote(authPool, ticketId, ownerId, { id: magnet, itemId, phase: 'initial', kind: 'magnet', status: 'recorded', note: 'Tidak menempel' });
		const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 7]), png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 3]);
		const base = `http://localhost:5173/api/item-photos?ticketId=${ticketId}`;
		const post = (photoId: string, item: string, noteId: string | null, data: Uint8Array<ArrayBuffer>, type: string) => {
			const url = new URL(`${base}&itemId=${item}&id=${photoId}${noteId ? `&noteId=${noteId}` : ''}`);
			return POST({ request: new Request(url, { method: 'POST', headers: { cookie: owner, origin: 'http://localhost:5173', 'content-type': type }, body: data }), url } as Parameters<typeof POST>[0]);
		};
		const itemPhoto = randomUUID(), evidence = randomUUID();
		expect(await (await post(itemPhoto, itemId, null, png, 'image/png')).json()).toEqual({ id: itemPhoto });
		expect(await (await post(evidence, itemId, weight, jpeg, 'image/jpeg')).json()).toEqual({ id: evidence });
		expect(await (await post(evidence, itemId, weight, jpeg, 'image/jpeg')).json()).toEqual({ id: evidence });
		// Evidence only for a recorded weight, water-scale or XRF note of the same item.
		for (const [noteId, item] of [[pendingXrf, itemId], [magnet, itemId], [weight, otherItem], [randomUUID(), itemId]]) await expect(post(randomUUID(), item, noteId, jpeg, 'image/jpeg')).rejects.toMatchObject({ status: 400 });
		await expect(post(evidence, itemId, null, jpeg, 'image/jpeg')).rejects.toMatchObject({ status: 400 });
		const listUrl = new URL(base);
		const list = await (await GET({ request: new Request(listUrl, { headers: { cookie: owner } }), url: listUrl } as Parameters<typeof GET>[0])).json();
		expect(list).toEqual(expect.arrayContaining([expect.objectContaining({ id: itemPhoto, note_id: null, source: 'upload' }), expect.objectContaining({ id: evidence, note_id: weight, source: 'upload' })]));

		// The tablet sees the photos only while the session is placed at its desk.
		const token = tabletToken(tabletId);
		const open = (cookie: string, photoId: string) => tabletGet({ request: new Request(`http://localhost:5173/pelanggan/foto/${photoId}`, { headers: { cookie } }), params: { id: photoId } } as unknown as Parameters<typeof tabletGet>[0]);
		await expect(open(tablet, itemPhoto)).rejects.toMatchObject({ status: 404 });
		await authPool.query('INSERT INTO service_desk_assignments (id, ticket_id, desk_label, assigned_by) VALUES ($1, $2, $3, $4)', [deskId, ticketId, `Uji ${deskId}`, ownerId]);
		await connectTablet(authPool, deskId, token, ownerId);
		const view = await customerView(authPool, token);
		const ring = view.items.find((item: { description: string }) => item.description === 'Cincin bukti');
		expect(ring.photos).toEqual([itemPhoto]);
		expect(ring.inspections.find((entry: { kind: string }) => entry.kind === 'weight').photo_id).toBe(evidence);
		expect(ring.inspections.find((entry: { kind: string }) => entry.kind === 'magnet').photo_id).toBeNull();
		const shown = await open(tablet, evidence);
		expect(shown.headers.get('content-type')).toBe('image/jpeg');
		expect(shown.headers.get('cache-control')).toBe('private, no-store');
		expect(new Uint8Array(await shown.arrayBuffer())).toEqual(jpeg);
		await expect(open(otherTablet, evidence)).rejects.toMatchObject({ status: 404 });
		await expect(open(owner, evidence)).rejects.toMatchObject({ status: 403 });
		await expect(open('', evidence)).rejects.toMatchObject({ status: 401 });
		await expect(open(tablet, 'bukan-id')).rejects.toMatchObject({ status: 404 });
		await authPool.query('UPDATE service_desk_assignments SET released_at = now() WHERE id = $1', [deskId]);
		await expect(open(tablet, itemPhoto)).rejects.toMatchObject({ status: 404 });
	}, 30000);
});
