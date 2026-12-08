import { randomUUID } from 'node:crypto';
import { fail } from '@sveltejs/kit';
import { requireAdmin } from '../../../lib/server/admin-auth';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ request }) => {
	await requireAdmin(request);
	const { authPool } = await import('../../../lib/server/auth');
	const desks = await authPool.query(
		`SELECT k.id, k.label, u.name AS tablet, u.banned IS TRUE AS tablet_disabled
		 FROM service_desks k LEFT JOIN customer_tablets t ON t.desk_id = k.id LEFT JOIN "user" u ON u.id = t.user_id
		 ORDER BY lower(btrim(k.label)), k.id`
	);
	// Tablet accounts without a desk, e.g. after a tablet was taken off its desk.
	const spareTablets = await authPool.query(`SELECT u.id, u.name FROM "user" u WHERE u.role = 'customer_tablet' AND NOT EXISTS (SELECT 1 FROM customer_tablets t WHERE t.user_id = u.id) ORDER BY lower(u.name), u.id`);
	return { spareTablets: spareTablets.rows as { id: string; name: string }[], desks: desks.rows as { id: string; label: string; tablet: string | null; tablet_disabled: boolean }[] };
};

export const actions: Actions = {
	default: async ({ request }) => {
		const { session } = await requireAdmin(request);
		const form = await request.formData();
		const operation = String(form.get('operation') ?? '');
		const { authPool } = await import('../../../lib/server/auth');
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
			if (operation === 'rename-desk') {
				const label = String(form.get('label') ?? '').trim();
				if (!label || label.length > 40) return fail(400, { deskError: 'Isi nama meja, maksimal 40 karakter.', label: '' });
				await renameDesk(authPool, deskId, label);
				return { deskMessage: `Nama meja diubah menjadi ${label}.` };
			}
			await setDeskTablet(authPool, deskId, operation === 'bind-tablet' ? String(form.get('userId') ?? '') : null);
			return { deskMessage: operation === 'bind-tablet' ? 'Tablet dipasang di meja. Tablet menampilkan pelayanan berikutnya di meja ini.' : 'Tablet dilepas dari meja; akunnya tetap ada dan dapat dipasang di meja lain.' };
		} catch (cause) {
			if (typeof cause === 'object' && cause !== null && 'code' in cause && cause.code === '23505') return fail(400, { deskError: 'Nama meja sudah terdaftar.', label: '' });
			const reason = cause instanceof Error ? cause.message : '';
			return fail(400, { deskError: reason === 'Desk in use' ? 'Meja sedang menampilkan pelayanan hari ini. Selesaikan pelayanan di meja itu dulu, lalu ubah namanya.' : reason === 'Tablet unavailable' ? 'Akun tablet tersebut sudah terpasang di meja lain atau tidak tersedia.' : 'Perubahan meja belum dapat disimpan. Muat ulang halaman dan coba lagi.', label: '' });
		}
	}
};
