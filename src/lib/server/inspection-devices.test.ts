import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { callTicket, issueTicket } from './queue';
import { cancelServiceSession, openServiceSession } from './service-session';
import { addServiceItem } from './service-items';
import { addInspectionNote } from './inspection';
import { connectTablet, customerView, tabletToken } from './customer-pairing';
import { adminReleaseInspectionDevice, cameraAllowed, inspectionDeviceRelease, cameraToken, listInspectionDevices, releaseInspectionDevice, reserveInspectionDevice, saveInspectionDevice, screenAreaOf, setInspectionDeviceCamera, touchInspectionDevice } from './inspection-devices';
import { claimDeviceOffer, deviceQueueState, leaveDeviceQueue, requestInspectionDevice, settleDeviceQueues, tabletQueue, touchDeviceQueue } from './device-queue';
import { saveItemPhoto } from './item-photos';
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
		const scale = await device(admin, 'water'), xrf = await device(admin, 'xrf', false);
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
		const scale = await device(admin, 'water');
		const a = await session(ani, 2), b = await session(budi);

		// Quiet for more than two minutes: free for others, closed as expired, and the old holder's sign of life fails.
		const quiet = (await reserve(ani, scale.id, a.ticketId, a.itemIds[0])).reservation!.id;
		expect(await touchInspectionDevice(authPool, ani, quiet)).toBe(true);
		await authPool.query("UPDATE device_reservations SET heartbeat_at = now() - interval '3 minutes' WHERE id = $1", [quiet]);
		expect((await state(budi, scale.id)).reservation).toBeNull();
		expect(await touchInspectionDevice(authPool, ani, quiet)).toBe(false);
		const taken = (await reserve(budi, scale.id, b.ticketId, b.itemIds[0])).reservation!.id;
		expect((await authPool.query('SELECT release_reason FROM device_reservations WHERE id = $1', [quiet])).rows[0].release_reason).toBe('expired');
		// The old holder's screen learns why it ended; nothing while a reservation is in force or for another CS's.
		expect(await inspectionDeviceRelease(authPool, ani, quiet)).toEqual({ reason: 'expired', note: null });
		expect(await inspectionDeviceRelease(authPool, budi, taken)).toBeNull();
		expect(await inspectionDeviceRelease(authPool, ani, taken)).toBeNull();

		// An administrator frees it, with a reason.
		await expect(adminReleaseInspectionDevice(authPool, admin, taken, ' ')).rejects.toThrow('Invalid release');
		expect(await adminReleaseInspectionDevice(authPool, admin, taken, 'CS lupa melepas')).toBe(true);
		expect((await authPool.query('SELECT release_reason, released_by, release_note FROM device_reservations WHERE id = $1', [taken])).rows[0]).toEqual({ release_reason: 'admin', released_by: admin, release_note: 'CS lupa melepas' });
		expect(await inspectionDeviceRelease(authPool, budi, taken)).toEqual({ reason: 'admin', note: 'CS lupa melepas' });
		expect(await inspectionDeviceRelease(authPool, ani, taken)).toBeNull();

		// A pending note keeps the device; a recorded result for the same item, phase and kind releases it.
		const weighing = (await reserve(ani, scale.id, a.ticketId, a.itemIds[0], 'validation')).reservation!.id;
		await addInspectionNote(authPool, a.ticketId, ani, { id: randomUUID(), itemId: a.itemIds[0], phase: 'validation', kind: 'water', status: 'pending', note: '' });
		await addInspectionNote(authPool, a.ticketId, ani, { id: randomUUID(), itemId: a.itemIds[1], phase: 'validation', kind: 'water', status: 'recorded', note: 'Barang lain' });
		await addInspectionNote(authPool, a.ticketId, ani, { id: randomUUID(), itemId: a.itemIds[0], phase: 'validation', kind: 'xrf', status: 'recorded', note: 'Jenis lain' });
		expect((await state(ani, scale.id)).reservation?.id).toBe(weighing);
		await addInspectionNote(authPool, a.ticketId, ani, { id: randomUUID(), itemId: a.itemIds[0], phase: 'validation', kind: 'water', status: 'recorded', note: 'Ditimbang', weight_grams: '2.50' });
		expect((await authPool.query('SELECT release_reason FROM device_reservations WHERE id = $1', [weighing])).rows[0].release_reason).toBe('recorded');
		// The weight is read from the water scale (owner, 2026-12-24): recording the weight releases the scale too.
		const dry = (await reserve(ani, scale.id, a.ticketId, a.itemIds[0], 'validation')).reservation!.id;
		await addInspectionNote(authPool, a.ticketId, ani, { id: randomUUID(), itemId: a.itemIds[0], phase: 'validation', kind: 'weight', status: 'recorded', note: '', weight_grams: '2,50' });
		expect((await authPool.query('SELECT release_reason FROM device_reservations WHERE id = $1', [dry])).rows[0].release_reason).toBe('recorded');

		// A cancelled session no longer holds the device.
		const cancelled = (await reserve(budi, scale.id, b.ticketId, b.itemIds[0])).reservation!.id;
		await cancelServiceSession(authPool, b.ticketId, budi, 'Pelanggan batal');
		expect((await state(ani, scale.id)).reservation).toBeNull();
		await reserve(ani, scale.id, a.ticketId, a.itemIds[0]);
		expect((await authPool.query('SELECT release_reason FROM device_reservations WHERE id = $1', [cancelled])).rows[0].release_reason).toBe('session_ended');
		expect(await inspectionDeviceRelease(authPool, budi, cancelled)).toEqual({ reason: 'session_ended', note: null });
		await expect(inspectionDeviceRelease(authPool, budi, 'bukan-id')).rejects.toThrow('Invalid reservation');
	}, 30000);

	it('opens the camera only for a reservation in force whose camera is checked or ready, and shows it on the tablet at that desk', async () => {
		const admin = await user('admin'), ani = await user('cs'), tablet = await user('customer_tablet');
		const scale = await device(admin, 'water');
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
		expect((await ask(uri('/api/webrtc', scale.stream!, `${camera.slice(0, -1)}${camera.endsWith('A') ? 'E' : 'A'}`))).status).toBe(403);
		expect((await ask(uri('/api/webrtc', scale.stream!, cameraToken(randomUUID())))).status).toBe(403);
		expect((await ask('')).status).toBe(403);
		expect((await ask(uri('/api/webrtc'))).headers.get('cache-control')).toBe('no-store');

		// While the camera is being checked the tablet shows the device and item, without the stream.
		expect((await customerView(authPool, token)).device).toEqual({ item_index: 1, phase: 'initial', kind: 'water', label: expect.any(String), camera: 'checking', stream: null });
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

	it('hands out a unit with a camera before one without, whatever their names', async () => {
		await authPool.query("UPDATE inspection_devices SET active = false WHERE kind = 'xrf'");
		const admin = await user('admin'), ani = await user('cs'), budi = await user('cs');
		const plain = randomUUID(), filmed = randomUUID();
		await saveInspectionDevice(authPool, admin, { id: plain, label: `A ${plain.slice(0, 8)}`, kind: 'xrf', cameraUrl: null, cameraStream: null, active: true });
		await saveInspectionDevice(authPool, admin, { id: filmed, label: `B ${filmed.slice(0, 8)}`, kind: 'xrf', cameraUrl: 'https://kamera.example.test', cameraStream: `cam${filmed.slice(0, 6)}`, active: true });
		const a = await session(ani), b = await session(budi);
		const ask = (cs: string, s: { ticketId: string; itemIds: string[] }) => requestInspectionDevice(authPool, cs, { id: randomUUID(), kind: 'xrf', ticketId: s.ticketId, itemId: s.itemIds[0], phase: 'initial' });
		expect(await ask(ani, a)).toMatchObject({ status: 'reserved', reservation: { device_id: filmed, camera: 'checking' } });
		// With the filmed unit taken, the other one still serves (its photo is then taken by hand).
		expect(await ask(budi, b)).toMatchObject({ status: 'reserved', reservation: { device_id: plain, camera: 'off' } });
	}, 30000);

	it('queues CS per kind when every unit is busy, offers a freed unit to the first in line and passes a missed offer on', async () => {
		// Only this file makes devices; the units left by earlier tests are set aside so this kind has exactly one.
		await authPool.query("UPDATE inspection_devices SET active = false WHERE kind = 'xrf'");
		const admin = await user('admin'), ani = await user('cs'), budi = await user('cs'), citra = await user('cs');
		const xrf = await device(admin, 'xrf');
		const a = await session(ani), b = await session(budi), c = await session(citra);
		await authPool.query('INSERT INTO service_desk_assignments (id, ticket_id, desk_label, assigned_by) VALUES ($1, $2, $3, $4)', [randomUUID(), b.ticketId, 'Meja antre B', budi]);
		const ask = (cs: string, s: { ticketId: string; itemIds: string[] }, id = randomUUID()) => requestInspectionDevice(authPool, cs, { id, kind: 'xrf', ticketId: s.ticketId, itemId: s.itemIds[0], phase: 'initial' });

		const held = await ask(ani, a);
		expect(held).toMatchObject({ status: 'reserved', reservation: { device_id: xrf.id, mine: true } });
		const budiId = randomUUID();
		expect(await ask(budi, b, budiId)).toMatchObject({ status: 'queued', queue: { id: budiId, position: 1, offered_device_id: null } });
		expect((await ask(budi, b, budiId)).status).toBe('queued');
		const citraId = randomUUID();
		expect(await ask(citra, c, citraId)).toMatchObject({ status: 'queued', queue: { position: 2 } });
		expect((await deviceQueueState(authPool, ani)).kinds.find((k) => k.kind === 'xrf')).toMatchObject({ waiting: 2, units: 1 });
		expect(await tabletQueue(authPool, b.ticketId)).toEqual({ kind: 'xrf', offered: false, position: 1, item_index: 0 });
		// Holding a unit, a CS cannot also queue.
		expect((await ask(ani, a)).status).toBe('holding');

		// The freed unit goes to Budi (first in line); Citra cannot take it directly in the meantime.
		await releaseInspectionDevice(authPool, ani, held.reservation!.id);
		expect((await deviceQueueState(authPool, budi)).mine?.offered_device_id).toBeNull();
		await listInspectionDevices(authPool, citra);
		expect((await deviceQueueState(authPool, budi)).mine).toMatchObject({ offered_device_id: xrf.id, offered_label: expect.any(String), offer_seconds: expect.any(Number) });
		expect((await reserve(citra, xrf.id, c.ticketId, c.itemIds[0])).status).toBe('busy');
		const taken = randomUUID();
		const claim = await claimDeviceOffer(authPool, budi, budiId, taken);
		expect(claim).toMatchObject({ status: 'reserved', reservation: { id: taken, device_id: xrf.id, desk_label: 'Meja antre B' } });
		expect((await claimDeviceOffer(authPool, budi, budiId, taken)).status).toBe('reserved');
		expect((await deviceQueueState(authPool, citra)).mine).toMatchObject({ id: citraId, position: 1, offered_device_id: null });

		// An offer not taken in time is missed and the place is gone.
		await releaseInspectionDevice(authPool, budi, taken);
		await listInspectionDevices(authPool, citra);
		expect((await deviceQueueState(authPool, citra)).mine?.offered_device_id).toBe(xrf.id);
		await authPool.query("UPDATE device_queue_entries SET offered_at = now() - interval '61 seconds' WHERE id = $1", [citraId]);
		expect((await claimDeviceOffer(authPool, citra, citraId, randomUUID())).status).toBe('missed');
		expect((await authPool.query('SELECT end_reason FROM device_queue_entries WHERE id = $1', [citraId])).rows[0].end_reason).toBe('missed');
		expect(await touchDeviceQueue(authPool, citra, citraId)).toBe(false);

		// With nobody waiting, a request takes the free unit at once.
		const again = await ask(citra, c);
		expect(again.status).toBe('reserved');

		// A quiet place in line lapses; leaving ends it too.
		const quietId = randomUUID();
		expect((await ask(budi, b, quietId)).status).toBe('queued');
		expect(await touchDeviceQueue(authPool, budi, quietId)).toBe(true);
		await authPool.query("UPDATE device_queue_entries SET heartbeat_at = now() - interval '3 minutes' WHERE id = $1", [quietId]);
		await listInspectionDevices(authPool, budi);
		expect((await authPool.query('SELECT end_reason FROM device_queue_entries WHERE id = $1', [quietId])).rows[0].end_reason).toBe('expired');
		const leaveId = randomUUID();
		expect((await ask(budi, b, leaveId)).status).toBe('queued');
		await leaveDeviceQueue(authPool, budi, leaveId);
		expect((await deviceQueueState(authPool, budi)).mine).toBeNull();
		expect((await ask(budi, b, leaveId)).status).toBe('ended');
		await releaseInspectionDevice(authPool, citra, again.reservation!.id);
	}, 30000);

	it('gives the last free unit to only one of two CS asking at once; the other waits in line', async () => {
		await authPool.query("UPDATE inspection_devices SET active = false WHERE kind = 'xrf'");
		await authPool.query("UPDATE device_queue_entries SET ended_at = now(), end_reason = 'left' WHERE kind = 'xrf' AND ended_at IS NULL");
		const admin = await user('admin'), ani = await user('cs'), budi = await user('cs');
		const xrf = await device(admin, 'xrf', false);
		const a = await session(ani), b = await session(budi);
		const results = await Promise.all([ani, budi].map((cs, index) => {
			const s = index ? b : a;
			return requestInspectionDevice(authPool, cs, { id: randomUUID(), kind: 'xrf', ticketId: s.ticketId, itemId: s.itemIds[0], phase: 'initial' });
		}));
		expect(results.map((result) => result.status).sort()).toEqual(['queued', 'reserved']);
		const { rows } = await authPool.query('SELECT count(*)::int AS open FROM device_reservations WHERE device_id = $1 AND released_at IS NULL', [xrf.id]);
		expect(rows[0].open).toBe(1);
	}, 30000);

	it('keeps the display area of a device camera for the tablet, only for a camera and within the picture', async () => {
		expect(screenAreaOf('')).toBeNull();
		expect(screenAreaOf(' 30, 40,35 ,20 ')).toEqual([30, 40, 35, 20]);
		for (const wrong of ['30, 40, 35', '70, 0, 40, 20', '0, 0, 4, 20', 'a, b, c, d']) expect(() => screenAreaOf(wrong)).toThrow('Invalid area');
		const admin = await user('admin');
		const id = randomUUID();
		const save = (cameraStream: string | null, screenArea: string) => saveInspectionDevice(authPool, admin, { id, label: `Alat ${id.slice(0, 8)}`, kind: 'water', cameraUrl: cameraStream ? 'https://kamera.example.test' : null, cameraStream, screenArea, active: true });
		await expect(save(null, '10, 10, 50, 50')).rejects.toThrow('Invalid area');
		await save('layar', '10, 20, 50, 40');
		expect((await authPool.query('SELECT screen_area FROM inspection_devices WHERE id = $1', [id])).rows[0].screen_area).toEqual([10, 20, 50, 40]);
		await save('layar', '');
		expect((await authPool.query('SELECT screen_area FROM inspection_devices WHERE id = $1', [id])).rows[0].screen_area).toBeNull();
	}, 30000);

	it('keeps the display area of the device on its camera evidence photo, unchanged when the device area changes later', async () => {
		const admin = await user('admin'), ani = await user('cs'), tablet = await user('customer_tablet');
		const scaleId = randomUUID(), label = `Alat ${scaleId.slice(0, 8)}`;
		const saveScale = (screenArea: string) => saveInspectionDevice(authPool, admin, { id: scaleId, label, kind: 'water', cameraUrl: 'https://kamera.example.test', cameraStream: `cam${scaleId.slice(0, 6)}`, screenArea, active: true });
		await saveScale('10, 20, 50, 40');
		const a = await session(ani);
		const deskId = randomUUID();
		await authPool.query('INSERT INTO service_desk_assignments (id, ticket_id, desk_label, assigned_by) VALUES ($1, $2, $3, $4)', [deskId, a.ticketId, `Meja ${deskId.slice(0, 6)}`, ani]);
		const token = tabletToken(tablet);
		await connectTablet(authPool, deskId, token, ani);
		const reservation = (await reserve(ani, scaleId, a.ticketId, a.itemIds[0])).reservation!.id;
		expect(await setInspectionDeviceCamera(authPool, ani, reservation, true, null, null)).toBe(true);
		expect((await customerView(authPool, token)).device?.stream?.area).toEqual([10, 20, 50, 40]);
		const noteId = randomUUID();
		await addInspectionNote(authPool, a.ticketId, ani, { id: noteId, itemId: a.itemIds[0], phase: 'initial', kind: 'water', status: 'recorded', note: '', weight_grams: '3.55' });
		const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 7]);
		const camera = randomUUID(), upload = randomUUID();
		await saveItemPhoto(authPool, a.ticketId, ani, a.itemIds[0], camera, 'image/jpeg', jpeg, noteId, 'camera');
		await saveScale('0, 0, 100, 100');
		const areaOf = async (id: string) => (await authPool.query('SELECT screen_area FROM item_photos WHERE id = $1', [id])).rows[0].screen_area;
		expect(await areaOf(camera)).toEqual([10, 20, 50, 40]);
		const shown = (await customerView(authPool, token)).items[0].inspections.find((entry: { kind: string }) => entry.kind === 'water');
		expect(shown).toMatchObject({ photo_id: camera, photo_source: 'camera', photo_area: [10, 20, 50, 40] });
		// A photo uploaded by the CS has no display area.
		await saveItemPhoto(authPool, a.ticketId, ani, a.itemIds[0], upload, 'image/jpeg', jpeg, noteId, 'upload');
		expect(await areaOf(upload)).toBeNull();
	}, 30000);

	it('takes the weight from the water scale: no digital scale is added or reserved, and the weight is kept as the weight check (P13)', async () => {
		const admin = await user('admin'), ani = await user('cs');
		await expect(saveInspectionDevice(authPool, admin, { id: randomUUID(), label: `Timbangan ${randomUUID().slice(0, 8)}`, kind: 'weight', active: true })).rejects.toThrow('Retired kind');
		// A digital scale already registered stays as history: it is hidden from CS, cannot be reserved and is only kept turned off.
		const old = randomUUID(), label = `Timbangan lama ${old.slice(0, 8)}`;
		await authPool.query("INSERT INTO inspection_devices (id, label, kind, active, created_by) VALUES ($1, $2, 'weight', true, $3)", [old, label, admin]);
		const a = await session(ani);
		expect((await listInspectionDevices(authPool, ani)).some((entry) => entry.id === old)).toBe(false);
		expect((await listInspectionDevices(authPool, admin, true)).some((entry) => entry.id === old)).toBe(true);
		await expect(reserve(ani, old, a.ticketId, a.itemIds[0])).rejects.toThrow('Device unavailable');
		await expect(requestInspectionDevice(authPool, ani, { id: randomUUID(), kind: 'weight', ticketId: a.ticketId, itemId: a.itemIds[0], phase: 'initial' })).rejects.toThrow();
		await expect(saveInspectionDevice(authPool, admin, { id: old, label, kind: 'weight', active: true })).rejects.toThrow('Retired kind');
		await saveInspectionDevice(authPool, admin, { id: old, label, kind: 'weight', active: false });
		expect((await authPool.query('SELECT active FROM inspection_devices WHERE id = $1', [old])).rows[0]).toEqual({ active: false });

		// One water-scale result carries the weight: it is saved as the item's weight check, once even when replayed.
		const scale = await device(admin, 'water');
		const held = (await reserve(ani, scale.id, a.ticketId, a.itemIds[0])).reservation!.id;
		const water = { id: randomUUID(), itemId: a.itemIds[0], phase: 'initial', kind: 'water', status: 'recorded', note: '', weight_grams: '3,55' };
		await addInspectionNote(authPool, a.ticketId, ani, water);
		await addInspectionNote(authPool, a.ticketId, ani, water);
		const notes = (await authPool.query("SELECT kind, weight_grams::text AS grams FROM inspection_notes WHERE item_id = $1 ORDER BY kind", [a.itemIds[0]])).rows;
		expect(notes).toEqual([{ kind: 'water', grams: null }, { kind: 'weight', grams: '3.55' }]);
		expect((await authPool.query('SELECT release_reason FROM device_reservations WHERE id = $1', [held])).rows[0].release_reason).toBe('recorded');
		await expect(addInspectionNote(authPool, a.ticketId, ani, { ...water, weight_grams: '4,00' })).rejects.toThrow('Inspection unavailable');
		await expect(addInspectionNote(authPool, a.ticketId, ani, { id: randomUUID(), itemId: a.itemIds[0], phase: 'initial', kind: 'xrf', status: 'recorded', note: '', weight_grams: '3,55' })).rejects.toThrow('Invalid weight');
	}, 30000);

	it('serves 4 desks sharing 2 XRF units, all asking at once and again after each use, without a unit ever held twice (Tahap C rehearsal)', async () => {
		await authPool.query("UPDATE inspection_devices SET active = false WHERE kind = 'xrf'");
		await authPool.query("UPDATE device_queue_entries SET ended_at = now(), end_reason = 'left' WHERE kind = 'xrf' AND ended_at IS NULL");
		const admin = await user('admin');
		const units = [await device(admin, 'xrf', false), await device(admin, 'xrf', false)].map((unit) => unit.id);
		const desks = await Promise.all([0, 1, 2, 3].map(async () => { const cs = await user('cs'); return { cs, ...(await session(cs)) }; }));
		const rounds = 3, sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
		// Each desk asks for an XRF, waits in line when both are in use (polling as its screen does), takes the offer,
		// keeps the unit briefly and releases it, three times.
		const work = async (desk: (typeof desks)[number]) => {
			for (let round = 0; round < rounds; round++) {
				const asked = await requestInspectionDevice(authPool, desk.cs, { id: randomUUID(), kind: 'xrf', ticketId: desk.ticketId, itemId: desk.itemIds[0], phase: 'initial' });
				let reservation = asked.reservation?.id ?? null;
				for (let wait = 0; !reservation && wait < 400; wait++) {
					await sleep(15);
					await settleDeviceQueues(authPool);
					const mine = (await deviceQueueState(authPool, desk.cs)).mine;
					if (mine?.offered_device_id) {
						const claimed = await claimDeviceOffer(authPool, desk.cs, mine.id, randomUUID());
						if (claimed.status === 'reserved') reservation = claimed.reservation!.id;
					}
				}
				expect(reservation, 'a desk waited too long for an XRF').toBeTruthy();
				await sleep(20);
				await releaseInspectionDevice(authPool, desk.cs, reservation!);
			}
		};
		await Promise.all(desks.map(work));
		const held = await authPool.query('SELECT cs_id FROM device_reservations WHERE device_id = ANY($1::uuid[])', [units]);
		expect(held.rowCount).toBe(desks.length * rounds);
		for (const desk of desks) expect(held.rows.filter((row) => row.cs_id === desk.cs)).toHaveLength(rounds);
		const overlapping = await authPool.query(`SELECT count(*)::int AS n FROM device_reservations a JOIN device_reservations b ON a.device_id = b.device_id AND a.id < b.id
			AND tstzrange(a.started_at, COALESCE(a.released_at, 'infinity')) && tstzrange(b.started_at, COALESCE(b.released_at, 'infinity')) WHERE a.device_id = ANY($1::uuid[])`, [units]);
		expect(overlapping.rows[0].n).toBe(0);
		expect((await authPool.query("SELECT count(*)::int AS n FROM device_queue_entries WHERE kind = 'xrf' AND ended_at IS NULL")).rows[0].n).toBe(0);
		expect((await authPool.query("SELECT count(*)::int AS n FROM device_queue_entries WHERE cs_id = ANY($1::text[]) AND end_reason <> 'served'", [desks.map((desk) => desk.cs)])).rows[0].n).toBe(0);
	}, 60000);
});
