import { authPool } from '../lib/server/auth';
import { publicMarketPrices } from '../lib/server/market-prices';
import { publicReferencePrices } from '../lib/server/reference-prices';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ setHeaders }) => {
	setHeaders({ 'cache-control': 'no-store' });
	// Each part may fail on its own; the landing page must still render when the database is unreachable.
	const [prices, market] = await Promise.all([
		publicReferencePrices(authPool).then((value) => ({ value, ok: true }), () => ({ value: null, ok: false })),
		publicMarketPrices(authPool).catch(() => ({ gold: null, antam: null }))
	]);
	return {
		prices: prices.value,
		pricesAvailable: prices.ok,
		market
	};
};
