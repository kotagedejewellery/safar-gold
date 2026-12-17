import { describe, expect, it } from 'vitest';
import { cleanDisplay, displayFromFormula, displayProblem, marketRows, readDisplay, shownMarket, type PriceDisplay } from './price-display';
import { defaultParameters } from './reference-price-formula';

const off = { gold: false, antamBuy: false, antamBuyback: false };
const choice = (website: string[], tv: string[]): PriceDisplay => ({ website: { prices: website, market: { gold: true, antamBuy: true, antamBuyback: true } }, tv: { prices: tv, market: off } });
const market = {
	gold: { fetched_at: '2026-12-17T02:00:00.000Z', idr_per_gram: '2300000', change_idr_per_gram: '1000' },
	antam: { fetched_at: '2026-12-17T02:00:00.000Z', idr_per_gram: '2500000', buyback_idr_per_gram: '2350000', change_idr_per_gram: null, buyback_change_idr_per_gram: null }
};

describe('price display', () => {
	it('starts from the formula\'s lists, with market data on the website and off on the TV', () => {
		expect(displayFromFormula(defaultParameters)).toEqual(choice(defaultParameters.public, defaultParameters.tv));
		expect(displayProblem(displayFromFormula(defaultParameters), defaultParameters)).toBeNull();
	});
	it('takes 1 to 20 known prices for the website and at least 1 for the TV', () => {
		expect(displayProblem(choice([], ['sell:1']), defaultParameters)).toBe('Pilih 1 sampai 20 harga acuan untuk website.');
		expect(displayProblem(choice(defaultParameters.tv.slice(0, 21), ['sell:1']), defaultParameters)).toBe('Pilih 1 sampai 20 harga acuan untuk website.');
		expect(displayProblem(choice(['sell:1'], []), defaultParameters)).toBe('Pilih paling sedikit 1 harga acuan untuk TV.');
		expect(displayProblem(choice(['sell:7'], ['sell:1']), defaultParameters)).toMatch(/website memuat harga yang sudah tidak ada/);
		expect(displayProblem(choice(['sell:1'], ['sell:1', 'sell:1']), defaultParameters)).toMatch(/TV memuat harga/);
		expect(displayProblem({ ...choice(['sell:1'], ['sell:1']), tv: { prices: ['sell:1'], market: { gold: 'ya' } } } as unknown as PriceDisplay, defaultParameters)).toMatch(/data pasar di TV/);
	});
	it('stores only known fields, keys in the sheet\'s order', () => {
		const messy = { website: { prices: ['jewelry:K18', 'sell:1'], market: { gold: true, antamBuy: false, antamBuyback: true, extra: 1 } }, tv: { prices: ['buyback:retro', 'sell:100'], market: off }, extra: true } as unknown as PriceDisplay;
		expect(cleanDisplay(messy, defaultParameters)).toEqual({ website: { prices: ['sell:1', 'jewelry:K18'], market: { gold: true, antamBuy: false, antamBuyback: true } }, tv: { prices: ['sell:100', 'buyback:retro'], market: off } });
	});
	it('reads an unreadable stored part as the formula\'s choice', () => {
		expect(readDisplay({ website: { prices: 'x' }, tv: { prices: ['sell:1'], market: off } }, defaultParameters)).toEqual({ website: displayFromFormula(defaultParameters).website, tv: { prices: ['sell:1'], market: off } });
		expect(readDisplay(null, defaultParameters)).toEqual(displayFromFormula(defaultParameters));
	});
	it('shows only the market prices switched on', () => {
		expect(shownMarket(market, { gold: true, antamBuy: true, antamBuyback: true })).toEqual(market);
		expect(shownMarket(market, off)).toEqual({ gold: null, antam: null });
		expect(shownMarket(market, { gold: false, antamBuy: false, antamBuyback: true })).toEqual({ gold: null, antam: { ...market.antam, idr_per_gram: null } });
		expect(shownMarket({ ...market, antam: { ...market.antam, buyback_idr_per_gram: null } }, { gold: false, antamBuy: false, antamBuyback: true })).toEqual({ gold: null, antam: null });
		expect(marketRows(market, { gold: true, antamBuy: false, antamBuyback: true })).toEqual([{ label: 'Emas dunia', amount: '2300000' }, { label: 'Buyback Antam', amount: '2350000' }]);
		expect(marketRows({ gold: null, antam: null }, { gold: true, antamBuy: true, antamBuyback: true })).toEqual([]);
	});
});
