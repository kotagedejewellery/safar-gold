import { describe, expect, it } from 'vitest';
import { cleanDisplay, displayChanges, displayFromFormula, displayProblem, marketRows, readDisplay, shownMarket, type PriceDisplay } from './price-display';
import { allKeys, defaultParameters } from './reference-price-formula';

const off = { gold: false, antamBuy: false, antamBuyback: false };
const choice = (website: string[], tv: string[]): PriceDisplay => ({ website: { prices: website, market: { gold: true, antamBuy: true, antamBuyback: true } }, tv: { prices: tv, market: off, queueSeconds: 15, priceSeconds: 10 } });
const market = {
	gold: { fetched_at: '2026-12-17T02:00:00.000Z', idr_per_gram: '2300000', change_idr_per_gram: '1000' },
	antam: { fetched_at: '2026-12-17T02:00:00.000Z', idr_per_gram: '2500000', buyback_idr_per_gram: '2350000', change_idr_per_gram: null, buyback_change_idr_per_gram: null }
};

describe('price display', () => {
	it('lists what a draft changes against the choice in force, per channel and in the sheet\'s order', () => {
		const before = displayFromFormula(defaultParameters);
		const after: PriceDisplay = structuredClone(before);
		after.website.prices = [...after.website.prices.filter((key) => key !== before.website.prices[0]), 'other:xrf', 'sell:100', 'sell:gone'];
		after.tv.market.antamBuy = true;
		after.website.market.gold = false;
		after.tv.priceSeconds = 12;
		const changes = displayChanges(before, after, defaultParameters);
		const order = allKeys(defaultParameters);
		expect(changes.website.added).toEqual(['sell:100', 'other:xrf'].filter((key) => !before.website.prices.includes(key)).sort((a, b) => order.indexOf(a) - order.indexOf(b)));
		expect(changes.website.removed).toEqual([before.website.prices[0]]);
		expect([changes.website.marketOn, changes.website.marketOff, changes.website.timing]).toEqual([[], ['gold'], []]);
		expect(changes.tv).toEqual({ added: [], removed: [], marketOn: ['antamBuy'], marketOff: [], timing: [{ field: 'priceSeconds', from: 10, to: 12 }] });
		expect(displayChanges(before, structuredClone(before), defaultParameters)).toEqual({ website: { added: [], removed: [], marketOn: [], marketOff: [], timing: [] }, tv: { added: [], removed: [], marketOn: [], marketOff: [], timing: [] } });
	});
	it('starts from the formula\'s lists, with market data on the website and off on the TV', () => {
		expect(displayFromFormula(defaultParameters)).toEqual(choice(defaultParameters.public, defaultParameters.tv));
		expect(displayProblem(displayFromFormula(defaultParameters), defaultParameters)).toBeNull();
	});
	it('takes at least 1 known price for each channel, all of them if wanted, and the TV\'s slide times', () => {
		expect(displayProblem(choice([], ['sell:1']), defaultParameters)).toBe('Pilih paling sedikit 1 harga acuan untuk website.');
		const all = allKeys(defaultParameters);
		expect(all.length).toBeGreaterThan(20);
		expect(all).toContain('other:xrf');
		expect(displayProblem(choice(all, all), defaultParameters)).toBeNull();
		const timed = (queueSeconds: number, priceSeconds: number) => ({ ...choice(['sell:1'], ['sell:1']), tv: { ...choice(['sell:1'], ['sell:1']).tv, queueSeconds, priceSeconds } });
		expect(displayProblem(timed(5, 60), defaultParameters)).toBeNull();
		expect(displayProblem(timed(4, 10), defaultParameters)).toBe('Lama slide antrean harus 5–120 detik.');
		expect(displayProblem(timed(121, 10), defaultParameters)).toBe('Lama slide antrean harus 5–120 detik.');
		expect(displayProblem(timed(15, 61), defaultParameters)).toBe('Lama setiap slide harga harus 5–60 detik.');
		expect(displayProblem(timed(15, 7.5), defaultParameters)).toBe('Lama setiap slide harga harus 5–60 detik.');
		expect(displayProblem(choice(['sell:1'], []), defaultParameters)).toBe('Pilih paling sedikit 1 harga acuan untuk TV.');
		expect(displayProblem(choice(['sell:7'], ['sell:1']), defaultParameters)).toMatch(/website memuat harga yang sudah tidak ada/);
		expect(displayProblem(choice(['sell:1'], ['sell:1', 'sell:1']), defaultParameters)).toMatch(/TV memuat harga/);
		expect(displayProblem({ ...choice(['sell:1'], ['sell:1']), tv: { prices: ['sell:1'], market: { gold: 'ya' } } } as unknown as PriceDisplay, defaultParameters)).toMatch(/data pasar di TV/);
	});
	it('stores only known fields, keys in the sheet\'s order', () => {
		const messy = { website: { prices: ['jewelry:K18', 'sell:1'], market: { gold: true, antamBuy: false, antamBuyback: true, extra: 1 } }, tv: { prices: ['other:xrf', 'buyback:retro', 'sell:100'], market: off, queueSeconds: 20, priceSeconds: 8, extra: 1 }, extra: true } as unknown as PriceDisplay;
		expect(cleanDisplay(messy, defaultParameters)).toEqual({ website: { prices: ['sell:1', 'jewelry:K18'], market: { gold: true, antamBuy: false, antamBuyback: true } }, tv: { prices: ['sell:100', 'buyback:retro', 'other:xrf'], market: off, queueSeconds: 20, priceSeconds: 8 } });
	});
	it('reads an unreadable stored part as the formula\'s choice', () => {
		expect(readDisplay({ website: { prices: 'x' }, tv: { prices: ['sell:1'], market: off } }, defaultParameters)).toEqual({ website: displayFromFormula(defaultParameters).website, tv: { prices: ['sell:1'], market: off, queueSeconds: 15, priceSeconds: 10 } });
		expect(readDisplay({ tv: { prices: ['sell:1'], market: off, queueSeconds: 30, priceSeconds: 999 } }, defaultParameters).tv).toEqual({ prices: ['sell:1'], market: off, queueSeconds: 30, priceSeconds: 10 });
		expect(readDisplay(null, defaultParameters)).toEqual(displayFromFormula(defaultParameters));
	});
	it('shows only the market prices switched on', () => {
		expect(shownMarket(market, { gold: true, antamBuy: true, antamBuyback: true })).toEqual(market);
		expect(shownMarket(market, off)).toEqual({ gold: null, antam: null });
		expect(shownMarket(market, { gold: false, antamBuy: false, antamBuyback: true })).toEqual({ gold: null, antam: { ...market.antam, idr_per_gram: null } });
		expect(shownMarket({ ...market, antam: { ...market.antam, buyback_idr_per_gram: null } }, { gold: false, antamBuy: false, antamBuyback: true })).toEqual({ gold: null, antam: null });
		// Each row carries the change the source reports, when there is one, and when it was fetched.
		expect(marketRows(market, { gold: true, antamBuy: false, antamBuyback: true })).toEqual([{ label: 'Emas dunia', amount: '2300000', change: '1000', updated_at: '2026-12-17T02:00:00.000Z' }, { label: 'Buyback Antam', amount: '2350000', updated_at: '2026-12-17T02:00:00.000Z' }]);
		expect(marketRows({ gold: null, antam: null }, { gold: true, antamBuy: true, antamBuyback: true })).toEqual([]);
	});
});
