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
	return { users: result.users.map(({ id, name, email, role, banned }) => ({ id, name, email, role, banned: banned === true })), page, hasNext: page * limit < result.total };
};

export const actions: Actions = {
	default: async ({ request }) => {
		const auth = await adminAuth(request);
		const form = await request.formData();
		const operation = String(form.get('operation') ?? 'create');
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
				if (user.role !== 'kiosk') return fail(400, { kioskError: 'Tindakan ini hanya untuk akun kios.' });
				if (operation === 'disable-kiosk') await auth.api.banUser({ headers: request.headers, body: { userId, banReason: 'Akses kios dinonaktifkan administrator' } });
				else await auth.api.unbanUser({ headers: request.headers, body: { userId } });
				return { kioskMessage: operation === 'disable-kiosk' ? 'Akun kios dinonaktifkan dan sesi dicabut.' : 'Akun kios diaktifkan. Kios perlu masuk kembali.' };
			} catch { return fail(400, { kioskError: 'Status kios belum dapat dipastikan. Muat ulang daftar dan periksa kembali.' }); }
		}
		if (operation !== 'create') return fail(400, { kioskError: 'Tindakan tidak tersedia.' });
		const name = String(form.get('name') ?? '').trim();
		const email = String(form.get('email') ?? '').trim();
		const password = String(form.get('password') ?? '');
		const role = String(form.get('role') ?? '');
		if (!name || name.length > 200 || !email || email.length > 254 || password.length < 12 || password.length > 128 || (role !== 'cs' && role !== 'finance' && role !== 'kiosk')) {
			return fail(400, { message: 'Periksa nama, email, peran, dan kata sandi 12–128 karakter.', name, email, role });
		}
		try {
			await auth.api.createUser({ headers: request.headers, body: { name, email, password, role } });
		} catch {
			return fail(400, { message: 'Akun tidak dapat dibuat. Periksa email dan kata sandi; email mungkin sudah terdaftar.', name, email, role });
		}
		return { success: true };
	}
};
