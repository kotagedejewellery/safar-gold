import { fail } from '@sveltejs/kit';
import { requireAdmin } from '../../../lib/server/admin-auth';
import type { Actions, PageServerLoad } from './$types';

const roles = ['admin', 'cs', 'finance', 'kiosk', 'customer_tablet'];

async function adminAuth(request: Request) { return (await requireAdmin(request)).auth; }

export const load: PageServerLoad = async ({ request, url }) => {
	await adminAuth(request);
	const pageValue = url.searchParams.get('page') ?? '1';
	const page = /^\d{1,6}$/.test(pageValue) ? Math.max(1, Number(pageValue)) : 1;
	const limit = 50;
	// Search matches name or email; the role filter narrows the list and the counts follow the search.
	const q = (url.searchParams.get('q') ?? '').trim().slice(0, 100);
	const roleValue = url.searchParams.get('peran') ?? '';
	const role = roles.includes(roleValue) ? roleValue : '';
	const pattern = `%${q.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
	const { authPool } = await import('../../../lib/server/auth');
	// A customer tablet account shows the desk it belongs to.
	const users = await authPool.query(
		`SELECT u.id, u.name, u.email, u.role, u.banned IS TRUE AS banned, k.label AS desk FROM "user" u
		 LEFT JOIN customer_tablets t ON t.user_id = u.id LEFT JOIN service_desks k ON k.id = t.desk_id
		 WHERE ($1 = '' OR u.name ILIKE $2 OR u.email ILIKE $2) AND ($3 = '' OR u.role = $3)
		 ORDER BY u."createdAt" DESC, u.id DESC LIMIT $4 OFFSET $5`, [q, pattern, role, limit + 1, (page - 1) * limit]
	);
	const counts = await authPool.query(`SELECT role, count(*)::int AS total FROM "user" WHERE ($1 = '' OR name ILIKE $2 OR email ILIKE $2) GROUP BY role`, [q, pattern]);
	// Tablet accounts are created for a desk that has no tablet yet; desks are managed on /admin/meja.
	const freeDesks = await authPool.query(`SELECT k.id, k.label FROM service_desks k WHERE NOT EXISTS (SELECT 1 FROM customer_tablets t WHERE t.desk_id = k.id) ORDER BY lower(btrim(k.label)), k.id`);
	return {
		users: (users.rows as { id: string; name: string; email: string; role: string | null; banned: boolean; desk: string | null }[]).slice(0, limit),
		page, hasNext: users.rows.length > limit, q, role,
		counts: Object.fromEntries((counts.rows as { role: string | null; total: number }[]).map((row) => [row.role ?? '', row.total])) as Record<string, number>,
		freeDesks: freeDesks.rows as { id: string; label: string }[]
	};
};

export const actions: Actions = {
	default: async ({ request }) => {
		const auth = await adminAuth(request);
		const form = await request.formData();
		const operation = String(form.get('operation') ?? 'create');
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
				// Messages name the account; changedId lets the page mark its row.
				const label = `Akun ${user.role === 'cs' ? 'CS' : 'Finance'} ${user.name}`;
				return { staffMessage: operation === 'disable-staff' ? `${label} dinonaktifkan dan sesi masuknya dicabut.` : `${label} diaktifkan. Petugas perlu masuk kembali.`, changedId: userId };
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
				const label = `Akun ${user.role === 'customer_tablet' ? 'tablet pelanggan' : 'kios'} ${user.name}`;
				const device = user.role === 'customer_tablet' ? 'Tablet' : 'Kios';
				return { kioskMessage: operation === 'disable-kiosk' ? `${label} dinonaktifkan dan sesinya dicabut.` : `${label} diaktifkan. ${device} perlu masuk kembali.`, changedId: userId };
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
		return { success: true, createdName: name, createdEmail: email, createdRole: role, changedId: userId };
	}
};
