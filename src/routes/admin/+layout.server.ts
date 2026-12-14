import { error, redirect } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ request }) => {
	const { auth } = await import('../../lib/server/auth');
	const session = await auth.api.getSession({ headers: request.headers });
	if (!session) redirect(303, '/login');
	const role = session.user.role;
	if (role !== 'admin' && role !== 'cs' && role !== 'finance') error(403, 'Akses tidak tersedia.');
	// The signed-in user's own email: shown on Akun saya and given to password managers there.
	return { user: { name: session.user.name, email: session.user.email, role } };
};
