import { json } from '@sveltejs/kit';
import { authPool } from '../../../lib/server/auth';
import { currentReferencePrices } from '../../../lib/server/reference-prices';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async () => {
	const prices = await currentReferencePrices(authPool);
	return json(prices ? { published_at: prices.published_at, entries: prices.entries } : null, { headers: { 'cache-control': 'no-store' } });
};
