import { authPool } from '../lib/server/auth';
import { publicMarketPrices } from '../lib/server/market-prices';
import { currentPriceDisplay } from '../lib/server/price-display';
import { publicReferencePrices } from '../lib/server/reference-prices';
import { shownMarket, type MarketChoice } from '../lib/price-display';
import type { PageServerLoad } from './$types';

const allMarket: MarketChoice = { gold: true, antamBuy: true, antamBuyback: true };

export const load: PageServerLoad = async ({ setHeaders }) => {
	setHeaders({ 'cache-control': 'no-store' });
	// Each part may fail on its own; the landing page must still render when the database is unreachable. The website's
	// choice in "Tampilan harga" picks the reference prices and the market rows shown.
	const display = await currentPriceDisplay(authPool).then((value) => value.settings, () => null);
	const [prices, market] = await Promise.all([
		publicReferencePrices(authPool, display ?? undefined).then((value) => ({ value, ok: true }), () => ({ value: null, ok: false })),
		publicMarketPrices(authPool).catch(() => ({ gold: null, antam: null }))
	]);
	return {
		prices: prices.value,
		pricesAvailable: prices.ok,
		market: shownMarket(market, display?.website.market ?? allMarket)
	};
};
