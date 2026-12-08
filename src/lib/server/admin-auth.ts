import { error, redirect } from '@sveltejs/kit';

/** Admin-only form pages: redirect without a session, refuse other roles. */
export async function requireAdmin(request: Request) {
	const { auth } = await import('./auth');
	const session = await auth.api.getSession({ headers: request.headers });
	if (!session) redirect(303, '/login');
	if (session.user.role !== 'admin') error(403, 'Akses tidak tersedia.');
	return { auth, session };
}
