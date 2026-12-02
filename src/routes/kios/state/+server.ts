import { json } from '@sveltejs/kit';
import { auth } from '../../../lib/server/auth';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ request }) => {
	const session = await auth.api.getSession({ headers: request.headers, query: { disableCookieCache: true } });
	return json({ active: session?.user.role === 'kiosk' }, { headers: { 'cache-control': 'private, no-store' } });
};
