import { json } from '@sveltejs/kit';
import { authPool } from '../../../lib/server/auth';
import { publicMarketPrices } from '../../../lib/server/market-prices';
import { currentPriceDisplay } from '../../../lib/server/price-display';
import { publicReferencePrices } from '../../../lib/server/reference-prices';
import { marketRows } from '../../../lib/price-display';
import type { RequestHandler } from './$types';

// The live list for the landing page and the TV. `tv_market` holds the market rows the TV shows ("Tampilan harga"; none
// by default) and `tv_timing` how long the TV shows its queue slide and each price slide; the market data is read only
// when the TV shows some of it.
export const GET: RequestHandler = async () => {
	const display = (await currentPriceDisplay(authPool)).settings;
	const prices = await publicReferencePrices(authPool, display);
	const wanted = Object.values(display.tv.market).some(Boolean);
	const market = wanted ? await publicMarketPrices(authPool).catch(() => ({ gold: null, antam: null })) : { gold: null, antam: null };
	const tv_timing = { queueSeconds: display.tv.queueSeconds, priceSeconds: display.tv.priceSeconds };
	return json(prices && { ...prices, tv_market: marketRows(market, display.tv.market), tv_timing }, { headers: { 'cache-control': 'no-store' } });
};
