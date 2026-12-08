import { authPool } from '../lib/server/auth';
import { currentReferencePrices } from '../lib/server/reference-prices';
import type { PageServerLoad } from './$types';

type Prices = { published_at: string; entries: { name: string; unit: string; amount: string }[] };

export const load: PageServerLoad = async ({ setHeaders }) => {
	setHeaders({ 'cache-control': 'no-store' });
	try {
		const prices = await currentReferencePrices(authPool);
		return { prices: prices ? ({ published_at: prices.published_at, entries: prices.entries } as Prices) : null, pricesAvailable: true };
	} catch {
		// The landing page must still render when the database is unreachable.
		return { prices: null, pricesAvailable: false };
	}
};
