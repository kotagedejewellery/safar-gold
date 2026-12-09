import { authPool } from '../lib/server/auth';
import { publicMarketPrices } from '../lib/server/market-prices';
import { currentReferencePrices } from '../lib/server/reference-prices';
import type { PageServerLoad } from './$types';

type Prices = { published_at: string; entries: { name: string; unit: string; amount: string }[] };

export const load: PageServerLoad = async ({ setHeaders }) => {
	setHeaders({ 'cache-control': 'no-store' });
	// Each part may fail on its own; the landing page must still render when the database is unreachable.
	const [prices, market] = await Promise.all([
		currentReferencePrices(authPool).then((value) => ({ value, ok: true }), () => ({ value: null, ok: false })),
		publicMarketPrices(authPool).catch(() => ({ gold: null, antam: null }))
	]);
	return {
		prices: prices.value ? ({ published_at: prices.value.published_at, entries: prices.value.entries } as Prices) : null,
		pricesAvailable: prices.ok,
		market
	};
};
