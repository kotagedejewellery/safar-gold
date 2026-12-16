import { json } from '@sveltejs/kit';
import { authPool } from '../../../lib/server/auth';
import { publicReferencePrices } from '../../../lib/server/reference-prices';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async () => {
	return json(await publicReferencePrices(authPool), { headers: { 'cache-control': 'no-store' } });
};
