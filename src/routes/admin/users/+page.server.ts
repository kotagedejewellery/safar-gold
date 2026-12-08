import { randomUUID } from 'node:crypto';
import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

async function adminAuth(request: Request) {
	const { auth } = await import('../../../lib/server/auth');
	const session = await auth.api.getSession({ headers: request.headers });
	if (!session) redirect(303, '/login');
	if (session.user.role !== 'admin') error(403, 'Akses tidak tersedia.');
	return auth;
}

export const load: PageServerLoad = async ({ request, url }) => {
	const auth = await adminAuth(request);
	const pageValue = url.searchParams.get('page') ?? '1';
	const page = /^\d{1,6}$/.test(pageValue) ? Math.max(1, Number(pageValue)) : 1;
	const limit = 50;
	const result = await auth.api.listUsers({ headers: request.headers, query: { limit, offset: (page - 1) * limit, sortBy: 'createdAt', sortDirection: 'desc' } });
	const { authPool } = await import('../../../lib/server/auth');
	const desks = await authPool.query(
		`SELECT k.id, k.label, u.name AS tablet, u.banned IS TRUE AS tablet_disabled
		 FROM service_desks k LEFT JOIN customer_tablets t ON t.desk_id = k.id LEFT JOIN "user" u ON u.id = t.user_id
		 ORDER BY lower(btrim(k.label)), k.id`
	);
	// Tablet accounts without a desk, e.g. after a tablet was taken off its desk.
	const spareTablets = await authPool.query(`SELECT u.id, u.name FROM "user" u WHERE u.role = 'customer_tablet' AND NOT EXISTS (SELECT 1 FROM customer_tablets t WHERE t.user_id = u.id) ORDER BY lower(u.name), u.id`);
	return { users: result.users.map(({ id, name, email, role, banned }) => ({ id, name, email, role, banned: banned === true })), page, hasNext: page * limit < result.total, spareTablets: spareTablets.rows as { id: string; name: string }[], desks: desks.rows as { id: string; label: string; tablet: string | null; tablet_disabled: boolean }[] };
};

export const actions: Actions = {
	default: async ({ request }) => {
		const auth = await adminAuth(request);
		const form = await request.formData();
		const operation = String(form.get('operation') ?? 'create');
		if (operation === 'create-desk') {
			const label = String(form.get('label') ?? '').trim();
			if (!label || label.length > 40) return fail(400, { deskError: 'Isi nama meja, maksimal 40 karakter.', label });
			const { authPool } = await import('../../../lib/server/auth');
			const session = await auth.api.getSession({ headers: request.headers });
			try { await authPool.query('INSERT INTO service_desks (id, label, created_by) VALUES ($1, $2, $3)', [randomUUID(), label, session!.user.id]); }
			catch (cause) {
				if (typeof cause === 'object' && cause !== null && 'code' in cause && cause.code === '23505') return fail(400, { deskError: 'Nama meja sudah terdaftar.', label });
				return fail(400, { deskError: 'Meja belum dapat dibuat. Coba lagi.', label });
			}
			return { deskMessage: `${label} ditambahkan.` };
		}
		if (operation === 'rename-desk' || operation === 'unbind-tablet' || operation === 'bind-tablet') {
			const deskId = String(form.get('deskId') ?? '');
			const { authPool } = await import('../../../lib/server/auth');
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
		// Accounts created on this page can be edited; roles stay fixed and other administrators are not editable here.
		if (operation === 'update-account' || operation === 'reset-password') {
			const editUserId = String(form.get('userId') ?? '');
			if (!editUserId || editUserId.length > 128) return fail(400, { editError: 'Akun tidak tersedia.', editUserId: '' });
			let user: { role?: string | null; name: string };
			try { user = await auth.api.getUser({ headers: request.headers, query: { id: editUserId } }); }
			catch { return fail(400, { editError: 'Akun tidak tersedia. Muat ulang daftar dan coba lagi.', editUserId }); }
			if (!['cs', 'finance', 'kiosk', 'customer_tablet'].includes(user.role ?? '')) return fail(400, { editError: 'Akun ini tidak dapat diubah dari halaman ini.', editUserId });
			if (operation === 'update-account') {
				const editName = String(form.get('name') ?? '').trim();
				const editEmail = String(form.get('email') ?? '').trim().toLowerCase();
				if (!editName || editName.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editEmail) || editEmail.length > 254) return fail(400, { editError: 'Isi nama dan email yang valid.', editUserId, editName, editEmail });
				const { authPool } = await import('../../../lib/server/auth');
				if ((await authPool.query('SELECT 1 FROM "user" WHERE lower(email) = $1 AND id <> $2', [editEmail, editUserId])).rowCount) return fail(400, { editError: 'Email sudah dipakai akun lain.', editUserId, editName, editEmail });
				try { await auth.api.adminUpdateUser({ headers: request.headers, body: { userId: editUserId, data: { name: editName, email: editEmail } } }); }
				catch { return fail(400, { editError: 'Data akun belum dapat disimpan. Muat ulang daftar dan periksa kembali.', editUserId, editName, editEmail }); }
				return { editMessage: `Data akun ${editName} disimpan.`, editUserId };
			}
			const password = String(form.get('password') ?? '');
			if (password.length < 12 || password.length > 128) return fail(400, { editError: 'Kata sandi baru harus 12–128 karakter.', editUserId });
			if (password !== String(form.get('confirm') ?? '')) return fail(400, { editError: 'Konfirmasi kata sandi baru tidak cocok.', editUserId });
			try { await auth.api.setUserPassword({ headers: request.headers, body: { userId: editUserId, newPassword: password } }); }
			catch { return fail(400, { editError: 'Kata sandi belum dapat diubah. Coba lagi.', editUserId }); }
			try { await auth.api.revokeUserSessions({ headers: request.headers, body: { userId: editUserId } }); }
			catch { return fail(400, { editError: 'Kata sandi diubah, tetapi sesi masuk lama belum dapat dipastikan tercabut. Nonaktifkan lalu aktifkan akun ini untuk mencabutnya.', editUserId }); }
			return { editMessage: `Kata sandi ${user.name} diatur ulang dan semua sesi masuknya dicabut. ${user.role === 'customer_tablet' || user.role === 'kiosk' ? 'Perangkat' : 'Petugas'} perlu masuk kembali dengan kata sandi baru.`, editUserId };
		}
		if (operation === 'disable-staff' || operation === 'enable-staff') {
			const userId = String(form.get('userId') ?? '');
			if (!userId || userId.length > 128) return fail(400, { staffError: 'Akun petugas tidak tersedia.' });
			try {
				const user = await auth.api.getUser({ headers: request.headers, query: { id: userId } });
				if (user.role !== 'cs' && user.role !== 'finance') return fail(400, { staffError: 'Tindakan ini hanya untuk akun CS dan Finance.' });
				if (operation === 'disable-staff') await auth.api.banUser({ headers: request.headers, body: { userId, banReason: 'Akses petugas dinonaktifkan administrator' } });
				else await auth.api.unbanUser({ headers: request.headers, body: { userId } });
				return { staffMessage: operation === 'disable-staff' ? 'Akun petugas dinonaktifkan dan sesi masuk dicabut.' : 'Akun petugas diaktifkan. Petugas perlu masuk kembali.' };
			} catch { return fail(400, { staffError: 'Status petugas belum dapat dipastikan. Muat ulang daftar dan periksa kembali.' }); }
		}
		if (operation === 'disable-kiosk' || operation === 'enable-kiosk') {
			const userId = String(form.get('userId') ?? '');
			if (!userId || userId.length > 128) return fail(400, { kioskError: 'Akun kios tidak tersedia.' });
			try {
				const user = await auth.api.getUser({ headers: request.headers, query: { id: userId } });
				if (user.role !== 'kiosk' && user.role !== 'customer_tablet') return fail(400, { kioskError: 'Tindakan ini hanya untuk akun kios dan tablet pelanggan.' });
				if (operation === 'disable-kiosk') await auth.api.banUser({ headers: request.headers, body: { userId, banReason: 'Akses kios dinonaktifkan administrator' } });
				else await auth.api.unbanUser({ headers: request.headers, body: { userId } });
				if (user.role === 'customer_tablet') return { kioskMessage: operation === 'disable-kiosk' ? 'Akun tablet pelanggan dinonaktifkan dan sesi dicabut.' : 'Akun tablet pelanggan diaktifkan. Tablet perlu masuk kembali.' };
				return { kioskMessage: operation === 'disable-kiosk' ? 'Akun kios dinonaktifkan dan sesi dicabut.' : 'Akun kios diaktifkan. Kios perlu masuk kembali.' };
			} catch { return fail(400, { kioskError: 'Status kios belum dapat dipastikan. Muat ulang daftar dan periksa kembali.' }); }
		}
		if (operation !== 'create') return fail(400, { kioskError: 'Tindakan tidak tersedia.' });
		const name = String(form.get('name') ?? '').trim();
		const email = String(form.get('email') ?? '').trim();
		const password = String(form.get('password') ?? '');
		const role = String(form.get('role') ?? '');
		const deskId = String(form.get('deskId') ?? '');
		if (!name || name.length > 200 || !email || email.length > 254 || password.length < 12 || password.length > 128 || !['cs', 'finance', 'kiosk', 'customer_tablet'].includes(role)) {
			return fail(400, { message: 'Periksa nama, email, peran, dan kata sandi 12–128 karakter.', name, email, role });
		}
		// A customer tablet belongs to exactly one desk that has no tablet yet.
		const { authPool } = await import('../../../lib/server/auth');
		if (role === 'customer_tablet') {
			const free = /^[0-9a-f-]{36}$/i.test(deskId) ? await authPool.query('SELECT 1 FROM service_desks k WHERE k.id = $1 AND NOT EXISTS (SELECT 1 FROM customer_tablets t WHERE t.desk_id = k.id)', [deskId]) : null;
			if (!free?.rowCount) return fail(400, { message: 'Pilih meja yang belum memiliki tablet pelanggan.', name, email, role });
		}
		let userId: string;
		try {
			userId = (await auth.api.createUser({ headers: request.headers, body: { name, email, password, role: role as 'cs' } })).user.id;
		} catch {
			return fail(400, { message: 'Akun tidak dapat dibuat. Periksa email dan kata sandi; email mungkin sudah terdaftar.', name, email, role });
		}
		if (role === 'customer_tablet') {
			try { await authPool.query('INSERT INTO customer_tablets (user_id, desk_id) VALUES ($1, $2)', [userId, deskId]); }
			catch { return fail(400, { message: 'Akun dibuat, tetapi meja tersebut baru saja mendapat tablet lain. Nonaktifkan akun ini dan buat ulang dengan meja lain.', name, email, role }); }
		}
		return { success: true };
	}
};
