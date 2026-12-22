import { randomUUID } from 'node:crypto';
import { fail } from '@sveltejs/kit';
import { requireAdmin } from '../../../lib/server/admin-auth';
import { placedToday } from '../../../lib/server/desk-day';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ request }) => {
	await requireAdmin(request);
	const { authPool } = await import('../../../lib/server/auth');
	// Each desk with its tablet, the CS who selected it, and whether it holds a service placed today (which also
	// blocks renaming it, as renameDesk checks).
	const desks = await authPool.query(
		`SELECT k.id, k.label, u.name AS tablet, u.banned IS TRUE AS tablet_disabled, h.name AS holder,
		   EXISTS (SELECT 1 FROM service_desk_assignments d WHERE lower(btrim(d.desk_label)) = lower(btrim(k.label)) AND ${placedToday('d')}) AS serving
		 FROM service_desks k LEFT JOIN customer_tablets t ON t.desk_id = k.id LEFT JOIN "user" u ON u.id = t.user_id
		 LEFT JOIN cs_desk_selections c ON c.desk_id = k.id LEFT JOIN "user" h ON h.id = c.user_id
		 ORDER BY lower(btrim(k.label)), k.id`
	);
	// Tablet accounts without a desk, e.g. after a tablet was taken off its desk.
	const spareTablets = await authPool.query(`SELECT u.id, u.name FROM "user" u WHERE u.role = 'customer_tablet' AND NOT EXISTS (SELECT 1 FROM customer_tablets t WHERE t.user_id = u.id) ORDER BY lower(u.name), u.id`);
	// Shared inspection devices behind the desks, with their camera (if any).
	const devices = await authPool.query(`SELECT id, label, kind, camera_url, camera_stream, array_to_string(screen_area, ', ') AS screen_area, active FROM inspection_devices ORDER BY active DESC, CASE kind WHEN 'weight' THEN 1 WHEN 'water' THEN 2 ELSE 3 END, lower(label), id`);
	return { devices: devices.rows as { id: string; label: string; kind: 'weight' | 'water' | 'xrf'; camera_url: string | null; camera_stream: string | null; screen_area: string | null; active: boolean }[], spareTablets: spareTablets.rows as { id: string; name: string }[], desks: desks.rows as { id: string; label: string; tablet: string | null; tablet_disabled: boolean; holder: string | null; serving: boolean }[] };
};

export const actions: Actions = {
	default: async ({ request }) => {
		const { session } = await requireAdmin(request);
		const form = await request.formData();
		const operation = String(form.get('operation') ?? '');
		const { authPool } = await import('../../../lib/server/auth');
		if (operation === 'save-device') {
			const editing = String(form.get('deviceId') ?? '');
			const values = { label: String(form.get('label') ?? ''), kind: String(form.get('kind') ?? ''), cameraUrl: String(form.get('cameraUrl') ?? ''), cameraStream: String(form.get('cameraStream') ?? ''), screenArea: String(form.get('screenArea') ?? '') };
			const { saveInspectionDevice } = await import('../../../lib/server/inspection-devices');
			try {
				await saveInspectionDevice(authPool, session.user.id, { id: editing || randomUUID(), ...values, active: editing ? form.get('active') === 'on' : true });
			} catch (cause) {
				const reason = cause instanceof Error ? cause.message : '';
				return fail(400, { deviceError: reason === 'Device label taken' ? 'Nama alat sudah terdaftar.' : reason === 'Retired kind' ? 'Timbangan digital tidak dipakai lagi karena berat diambil dari timbangan air. Alat yang sudah ada hanya dapat disimpan dalam keadaan nonaktif.' : reason === 'Invalid area' ? 'Area layar diisi empat angka persen: x, y, lebar, tinggi (contoh 30, 40, 35, 20), lebar dan tinggi minimal 5, tidak melewati 100, dan hanya untuk alat berkamera.' : reason === 'Invalid camera' ? 'Alamat server kamera harus diawali https:// (http://localhost hanya untuk uji di komputer pengembang) dan nama kamera hanya huruf, angka, - atau _. Isi keduanya, atau kosongkan keduanya untuk alat tanpa kamera.' : 'Isi nama alat (maksimal 60 karakter) dan pilih jenisnya.', deviceId: editing, ...values });
			}
			return { deviceMessage: editing ? `${values.label.trim()} diperbarui.` : `${values.label.trim()} ditambahkan.` };
		}
		if (operation === 'create-desk') {
			const label = String(form.get('label') ?? '').trim();
			if (!label || label.length > 40) return fail(400, { deskError: 'Isi nama meja, maksimal 40 karakter.', label });
			try { await authPool.query('INSERT INTO service_desks (id, label, created_by) VALUES ($1, $2, $3)', [randomUUID(), label, session.user.id]); }
			catch (cause) {
				if (typeof cause === 'object' && cause !== null && 'code' in cause && cause.code === '23505') return fail(400, { deskError: 'Nama meja sudah terdaftar.', label });
				return fail(400, { deskError: 'Meja belum dapat dibuat. Coba lagi.', label });
			}
			return { deskMessage: `${label} ditambahkan.` };
		}
		if (operation !== 'rename-desk' && operation !== 'unbind-tablet' && operation !== 'bind-tablet') return fail(400, { deskError: 'Tindakan tidak tersedia.', label: '' });
		const deskId = String(form.get('deskId') ?? '');
		const { renameDesk, setDeskTablet } = await import('../../../lib/server/service-desks');
		try {
			// Names for the result message, read before the change: the desk, its current tablet, the chosen tablet.
			const userId = operation === 'bind-tablet' ? String(form.get('userId') ?? '') : '';
			const names = /^[0-9a-f-]{36}$/i.test(deskId) ? (await authPool.query(
				`SELECT k.label, u.name AS tablet, (SELECT name FROM "user" WHERE id = $2) AS chosen
				 FROM service_desks k LEFT JOIN customer_tablets t ON t.desk_id = k.id LEFT JOIN "user" u ON u.id = t.user_id WHERE k.id = $1`, [deskId, userId])).rows[0] : undefined;
			if (operation === 'rename-desk') {
				const label = String(form.get('label') ?? '').trim();
				if (!label || label.length > 40) return fail(400, { deskError: 'Isi nama meja, maksimal 40 karakter.', label: '' });
				await renameDesk(authPool, deskId, label);
				return { deskMessage: names ? `Nama ${names.label} diubah menjadi ${label}.` : `Nama meja diubah menjadi ${label}.` };
			}
			await setDeskTablet(authPool, deskId, operation === 'bind-tablet' ? userId : null);
			if (operation === 'bind-tablet') return { deskMessage: `${names?.chosen ?? 'Tablet'} dipasang di ${names?.label ?? 'meja'}. Tablet menampilkan pelayanan berikutnya di meja ini.` };
			return { deskMessage: `${names?.tablet ?? 'Tablet'} dilepas dari ${names?.label ?? 'meja'}; akunnya tetap ada dan dapat dipasang di meja lain.` };
		} catch (cause) {
			if (typeof cause === 'object' && cause !== null && 'code' in cause && cause.code === '23505') return fail(400, { deskError: 'Nama meja sudah terdaftar.', label: '' });
			const reason = cause instanceof Error ? cause.message : '';
			return fail(400, { deskError: reason === 'Desk in use' ? 'Meja sedang menampilkan pelayanan hari ini. Selesaikan pelayanan di meja itu dulu, lalu ubah namanya.' : reason === 'Tablet unavailable' ? 'Akun tablet tersebut sudah terpasang di meja lain atau tidak tersedia.' : 'Perubahan meja belum dapat disimpan. Muat ulang halaman dan coba lagi.', label: '' });
		}
	}
};
