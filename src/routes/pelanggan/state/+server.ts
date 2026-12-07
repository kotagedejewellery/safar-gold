import { json } from '@sveltejs/kit';
import { tabletState } from '../../../lib/server/customer-tablet';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ request }) => {
	const state = await tabletState(request.headers);
	if (state.status !== 'ready') return json(null, { status: 401, headers: { 'cache-control': 'private, no-store' } });
	return json(state.view, { headers: { 'cache-control': 'private, no-store' } });
};
