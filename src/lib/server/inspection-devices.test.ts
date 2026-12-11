import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { callTicket, issueTicket } from './queue';
import { cancelServiceSession, openServiceSession } from './service-session';
import { addServiceItem } from './service-items';
import { addInspectionNote } from './inspection';
import { connectTablet, customerView, tabletToken } from './customer-pairing';
import { adminReleaseInspectionDevice, cameraAllowed, cameraToken, listInspectionDevices, releaseInspectionDevice, reserveInspectionDevice, saveInspectionDevice, setInspectionDeviceCamera, touchInspectionDevice } from './inspection-devices';
import { GET as cameraAuth } from '../../routes/api/camera-auth/+server';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');

async function user(role: 'admin' | 'cs' | 'customer_tablet') {
	const created = await auth.api.createUser({ body: { email: `${randomUUID()}@example.test`, password: `${randomUUID()}-${randomUUID()}`, name: `Uji alat ${role}`, role } });
	return created.user.id;
}
async function session(cs: string, items = 1) {
	const ticketId = randomUUID();
	await issueTicket(authPool, ticketId, 'perhiasan');
	await callTicket(authPool, ticketId, cs);
	await openServiceSession(authPool, ticketId, cs);
	const itemIds = [];
	for (let index = 0; index < items; index++) { const id = randomUUID(); await addServiceItem(authPool, ticketId, cs, id, `Barang alat ${index + 1}`); itemIds.push(id); }
	return { ticketId, itemIds };
}
async function device(admin: string, kind: 'weight' | 'water' | 'xrf', camera = true) {
	const id = randomUUID();
	await saveInspectionDevice(authPool, admin, { id, label: `Alat ${id.slice(0, 8)}`, kind, cameraUrl: camera ? 'https://kamera.example.test' : null, cameraStream: camera ? `cam${id.slice(0, 6)}` : null, active: true });
	return { id, stream: camera ? `cam${id.slice(0, 6)}` : null };
}
const reserve = (cs: string, deviceId: string, ticketId: string, itemId: string, phase = 'initial', id = randomUUID()) => reserveInspectionDevice(authPool, cs, { id, deviceId, ticketId, itemId, phase });
const state = async (actor: string, deviceId: string) => (await listInspectionDevices(authPool, actor)).find((entry) => entry.id === deviceId)!;
const ask = (uri: string) => cameraAuth({ request: new Request('http://localhost:5173/api/camera-auth', { headers: { 'x-forwarded-uri': uri } }) } as Parameters<typeof cameraAuth>[0]);

describe.skipIf(!local)('shared inspection devices', () => {
	afterAll(async () => { await authPool.end(); });

	it('lets one CS hold a device at a time, shows the holder to others and gives the camera token only to the holder', async () => {
		const admin = await user('admin'), ani = await user('cs'), budi = await user('cs');
		const scale = await device(admin, 'weight'), xrf = await device(admin, 'xrf', false);
		const a = await session(ani), b = await session(budi);
		await authPool.query('INSERT INTO service_desk_assignments (id, ticket_id, desk_label, assigned_by) VALUES ($1, $2, $3, $4)', [randomUUID(), a.ticketId, 'Meja alat A', ani]);

		const id = randomUUID();
		const claimed = await reserve(ani, scale.id, a.ticketId, a.itemIds[0], 'initial', id);
		expect(claimed.status).toBe('reserved');
		expect(claimed.reservation).toMatchObject({ id, mine: true, camera: 'checking', desk_label: 'Meja alat A', token: cameraToken(id) });
		expect((await reserve(ani, scale.id, a.ticketId, a.itemIds[0], 'initial', id)).reservation?.id).toBe(id);
		await expect(reserve(ani, scale.id, a.ticketId, a.itemIds[0], 'validation', id)).rejects.toThrow('Reservation unavailable');

		// Others see who holds it, without the camera address or token.
		const seen = await state(budi, scale.id);
		expect(seen).toMatchObject({ camera: true, camera_url: null, camera_stream: null, reservation: { mine: false, token: null, desk_label: 'Meja alat A', cs_name: 'Uji alat cs' } });
		expect(await reserve(budi, scale.id, b.ticketId, b.itemIds[0])).toEqual({ status: 'busy', holder: { desk_label: 'Meja alat A', cs_name: 'Uji alat cs' }, reservation: null });
		// One device per CS.
		expect((await reserve(ani, xrf.id, a.ticketId, a.itemIds[0])).status).toBe('holding');
		// A CS cannot reserve for a session that is not theirs.
		await expect(reserve(budi, xrf.id, a.ticketId, a.itemIds[0])).rejects.toThrow('Item unavailable');
		// A device without a camera needs no camera check and gives no token.
		const free = await reserve(budi, xrf.id, b.ticketId, b.itemIds[0]);
		expect(free.reservation).toMatchObject({ camera: 'off', token: null });
		await releaseInspectionDevice(authPool, budi, free.reservation!.id);
		await releaseInspectionDevice(authPool, ani, id);
		expect((await state(budi, scale.id)).reservation).toBeNull();
	}, 30000);

	it('lets only one of two CS win a race for the same device', async () => {
		const admin = await user('admin'), ani = await user('cs'), budi = await user('cs');
		const scale = await device(admin, 'water');
		const a = await session(ani), b = await session(budi);
		const results = await Promise.all([reserve(ani, scale.id, a.ticketId, a.itemIds[0]), reserve(budi, scale.id, b.ticketId, b.itemIds[0])]);
		expect(results.map((result) => result.status).sort()).toEqual(['busy', 'reserved']);
		const { rows } = await authPool.query('SELECT count(*)::int AS open FROM device_reservations WHERE device_id = $1 AND released_at IS NULL', [scale.id]);
		expect(rows[0].open).toBe(1);
	}, 30000);

	it('frees a device when its holder goes quiet, records the result, ends the session or an administrator releases it', async () => {
		const admin = await user('admin'), ani = await user('cs'), budi = await user('cs');
		const scale = await device(admin, 'weight');
		const a = await session(ani, 2), b = await session(budi);

		// Quiet for more than two minutes: free for others, closed as expired, and the old holder's sign of life fails.
		const quiet = (await reserve(ani, scale.id, a.ticketId, a.itemIds[0])).reservation!.id;
		expect(await touchInspectionDevice(authPool, ani, quiet)).toBe(true);
		await authPool.query("UPDATE device_reservations SET heartbeat_at = now() - interval '3 minutes' WHERE id = $1", [quiet]);
		expect((await state(budi, scale.id)).reservation).toBeNull();
		expect(await touchInspectionDevice(authPool, ani, quiet)).toBe(false);
		const taken = (await reserve(budi, scale.id, b.ticketId, b.itemIds[0])).reservation!.id;
		expect((await authPool.query('SELECT release_reason FROM device_reservations WHERE id = $1', [quiet])).rows[0].release_reason).toBe('expired');

		// An administrator frees it, with a reason.
		await expect(adminReleaseInspectionDevice(authPool, admin, taken, ' ')).rejects.toThrow('Invalid release');
		expect(await adminReleaseInspectionDevice(authPool, admin, taken, 'CS lupa melepas')).toBe(true);
		expect((await authPool.query('SELECT release_reason, released_by, release_note FROM device_reservations WHERE id = $1', [taken])).rows[0]).toEqual({ release_reason: 'admin', released_by: admin, release_note: 'CS lupa melepas' });

		// A pending note keeps the device; a recorded result for the same item, phase and kind releases it.
		const weighing = (await reserve(ani, scale.id, a.ticketId, a.itemIds[0], 'validation')).reservation!.id;
		await addInspectionNote(authPool, a.ticketId, ani, { id: randomUUID(), itemId: a.itemIds[0], phase: 'validation', kind: 'weight', status: 'pending', note: '' });
		await addInspectionNote(authPool, a.ticketId, ani, { id: randomUUID(), itemId: a.itemIds[1], phase: 'validation', kind: 'weight', status: 'recorded', note: 'Barang lain' });
		await addInspectionNote(authPool, a.ticketId, ani, { id: randomUUID(), itemId: a.itemIds[0], phase: 'validation', kind: 'xrf', status: 'recorded', note: 'Jenis lain' });
		expect((await state(ani, scale.id)).reservation?.id).toBe(weighing);
		await addInspectionNote(authPool, a.ticketId, ani, { id: randomUUID(), itemId: a.itemIds[0], phase: 'validation', kind: 'weight', status: 'recorded', note: 'Ditimbang', weight_grams: '2.5' });
		expect((await authPool.query('SELECT release_reason FROM device_reservations WHERE id = $1', [weighing])).rows[0].release_reason).toBe('recorded');

		// A cancelled session no longer holds the device.
		const cancelled = (await reserve(budi, scale.id, b.ticketId, b.itemIds[0])).reservation!.id;
		await cancelServiceSession(authPool, b.ticketId, budi, 'Pelanggan batal');
		expect((await state(ani, scale.id)).reservation).toBeNull();
		await reserve(ani, scale.id, a.ticketId, a.itemIds[0]);
		expect((await authPool.query('SELECT release_reason FROM device_reservations WHERE id = $1', [cancelled])).rows[0].release_reason).toBe('session_ended');
	}, 30000);

	it('opens the camera only for a reservation in force whose camera is checked or ready, and shows it on the tablet at that desk', async () => {
		const admin = await user('admin'), ani = await user('cs'), tablet = await user('customer_tablet');
		const scale = await device(admin, 'weight');
		const a = await session(ani, 2);
		const deskId = randomUUID();
		await authPool.query('INSERT INTO service_desk_assignments (id, ticket_id, desk_label, assigned_by) VALUES ($1, $2, $3, $4)', [deskId, a.ticketId, `Meja ${deskId.slice(0, 6)}`, ani]);
		const token = tabletToken(tablet);
		await connectTablet(authPool, deskId, token, ani);
		expect((await customerView(authPool, token)).device).toBeNull();

		const id = (await reserve(ani, scale.id, a.ticketId, a.itemIds[1])).reservation!.id;
		const camera = cameraToken(id);
		const uri = (path: string, stream = scale.stream!, t = camera) => `${path}?src=${stream}&t=${encodeURIComponent(t)}`;
		expect(await cameraAllowed(authPool, camera, scale.stream!)).toBe(true);
		expect((await ask(uri('/api/webrtc'))).status).toBe(204);
		expect((await ask(uri('/api/frame.jpeg'))).status).toBe(204);
		expect((await ask(uri('/api/streams'))).status).toBe(403);
		expect((await ask(uri('/api/webrtc', 'lain'))).status).toBe(403);
		expect((await ask(uri('/api/webrtc', scale.stream!, `${camera.slice(0, -1)}A`))).status).toBe(403);
		expect((await ask(uri('/api/webrtc', scale.stream!, cameraToken(randomUUID())))).status).toBe(403);
		expect((await ask('')).status).toBe(403);
		expect((await ask(uri('/api/webrtc'))).headers.get('cache-control')).toBe('no-store');

		// While the camera is being checked the tablet shows the device and item, without the stream.
		expect((await customerView(authPool, token)).device).toEqual({ item_index: 1, phase: 'initial', kind: 'weight', label: expect.any(String), camera: 'checking', stream: null });
		expect(await setInspectionDeviceCamera(authPool, ani, id, true, null, null)).toBe(true);
		expect((await customerView(authPool, token)).device).toMatchObject({ camera: 'ready', stream: { url: 'https://kamera.example.test', name: scale.stream, token: camera } });
		// Without a camera a reason is required; the camera then refuses the token.
		await expect(setInspectionDeviceCamera(authPool, ani, id, false, null, null)).rejects.toThrow('Invalid camera state');
		expect(await setInspectionDeviceCamera(authPool, ani, id, false, 'network', 'Wi-Fi putus')).toBe(true);
		expect((await customerView(authPool, token)).device).toMatchObject({ camera: 'none', stream: null });
		expect((await ask(uri('/api/webrtc'))).status).toBe(403);
		expect(await setInspectionDeviceCamera(authPool, ani, id, true, null, null)).toBe(true);
		await releaseInspectionDevice(authPool, ani, id);
		expect((await ask(uri('/api/webrtc'))).status).toBe(403);
		expect((await customerView(authPool, token)).device).toBeNull();
	}, 30000);

	it('accepts only HTTPS camera servers (HTTP on localhost for development) and unique device names', async () => {
		const admin = await user('admin');
		const save = (cameraUrl: string | null, cameraStream: string | null, label = `Alat ${randomUUID().slice(0, 8)}`) => saveInspectionDevice(authPool, admin, { id: randomUUID(), label, kind: 'xrf', cameraUrl, cameraStream, active: true });
		await expect(save('http://192.168.1.50', 'xrf')).rejects.toThrow('Invalid camera');
		await expect(save('https://kamera.example.test', null)).rejects.toThrow('Invalid camera');
		await expect(save('https://kamera.example.test', 'xrf alat')).rejects.toThrow('Invalid camera');
		await expect(save('http://localhost:8080', 'xrf')).resolves.toBeUndefined();
		const label = `Alat ${randomUUID().slice(0, 8)}`;
		await save(null, null, label);
		await expect(save(null, null, ` ${label.toUpperCase()} `)).rejects.toThrow('Device label taken');
	}, 30000);
});
