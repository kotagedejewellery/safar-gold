// Which prices the website and the queue TV show (admin "Tampilan harga"), kept apart from the formula: the reference
// prices chosen per channel by key, and the market data (world gold, Antam's price and Antam's buyback) on or off.
// Shared by the admin page and the server, which checks a choice again before storing it.
import { allKeys, maxPublic, type FormulaParameters, type PublicRow } from './reference-price-formula';

export type MarketChoice = { gold: boolean; antamBuy: boolean; antamBuyback: boolean };
export type ChannelDisplay = { prices: string[]; market: MarketChoice };
export type PriceDisplay = { website: ChannelDisplay; tv: ChannelDisplay };
export type Channel = keyof PriceDisplay;

export const marketItems: { key: keyof MarketChoice; label: string; hint: string }[] = [
	{ key: 'gold', label: 'Emas dunia', hint: 'Harga emas internasional dalam rupiah per gram' },
	{ key: 'antamBuy', label: 'Emas Antam', hint: 'Harga jual Antam per gram' },
	{ key: 'antamBuyback', label: 'Buyback Antam', hint: 'Harga buyback Antam per gram' }
];

/** The choice before anything is saved: the formula's own lists, market data on the website and off on the TV. */
export function displayFromFormula(p: FormulaParameters): PriceDisplay {
	return {
		website: { prices: [...p.public], market: { gold: true, antamBuy: true, antamBuyback: true } },
		tv: { prices: [...p.tv], market: { gold: false, antamBuy: false, antamBuyback: false } }
	};
}

/** Why a choice cannot be stored with this formula, or null. The website takes 1 to 20 prices, the TV 1 or more. */
export function displayProblem(d: PriceDisplay, p: FormulaParameters): string | null {
	const known = new Set(allKeys(p));
	for (const [channel, place] of [['website', 'website'], ['tv', 'TV']] as const) {
		const part = d?.[channel];
		if (!part || !Array.isArray(part.prices) || !part.prices.every((key) => typeof key === 'string')) return `Pilihan tampil di ${place} tidak terbaca.`;
		if (!part.market || !marketItems.every((item) => typeof part.market[item.key] === 'boolean')) return `Pilihan data pasar di ${place} tidak terbaca.`;
		if (new Set(part.prices).size !== part.prices.length || !part.prices.every((key) => known.has(key))) return `Pilihan tampil di ${place} memuat harga yang sudah tidak ada. Muat ulang halaman.`;
	}
	if (d.website.prices.length < 1 || d.website.prices.length > maxPublic) return `Pilih 1 sampai ${maxPublic} harga acuan untuk website.`;
	if (d.tv.prices.length < 1) return 'Pilih paling sedikit 1 harga acuan untuk TV.';
	return null;
}

/** Only the known fields, keys in the formula's order, so a stored choice never carries anything the browser added. */
export function cleanDisplay(d: PriceDisplay, p: FormulaParameters): PriceDisplay {
	const order = allKeys(p);
	const part = (c: ChannelDisplay): ChannelDisplay => ({
		prices: order.filter((key) => c.prices.includes(key)),
		market: { gold: c.market.gold, antamBuy: c.market.antamBuy, antamBuyback: c.market.antamBuyback }
	});
	return { website: part(d.website), tv: part(d.tv) };
}

/** A stored choice as read back; anything unreadable in it falls back to the formula's choice for that part. */
export function readDisplay(stored: unknown, p: FormulaParameters): PriceDisplay {
	const fallback = displayFromFormula(p);
	const s = stored as Partial<PriceDisplay> | null;
	const part = (value: Partial<ChannelDisplay> | undefined, base: ChannelDisplay): ChannelDisplay => ({
		prices: Array.isArray(value?.prices) && value.prices.every((key) => typeof key === 'string') ? [...value.prices] : base.prices,
		market: value?.market && marketItems.every((item) => typeof value.market?.[item.key] === 'boolean') ? { ...value.market } : base.market
	});
	return { website: part(s?.website, fallback.website), tv: part(s?.tv, fallback.tv) };
}

type MarketPrice = { idr_per_gram: string; buyback_idr_per_gram?: string | null } | null;
type PublicMarket = { gold: (MarketPrice & object) | null; antam: (MarketPrice & object) | null };

/** The market data a channel shows: a price switched off reads as null (Antam's row is null when both are off). */
export function shownMarket<M extends PublicMarket>(market: M, choice: MarketChoice) {
	const antam = market.antam && (choice.antamBuy || choice.antamBuyback)
		? { ...market.antam, idr_per_gram: choice.antamBuy ? market.antam.idr_per_gram : null, buyback_idr_per_gram: choice.antamBuyback ? (market.antam.buyback_idr_per_gram ?? null) : null }
		: null;
	return { gold: choice.gold ? market.gold : null, antam: antam && (antam.idr_per_gram || antam.buyback_idr_per_gram) ? antam : null } as { gold: M['gold']; antam: (NonNullable<M['antam']> & { idr_per_gram: string | null; buyback_idr_per_gram: string | null }) | null };
}

/** The market data as rows for the TV's "Harga pasar" list, per gram. */
export function marketRows(market: PublicMarket, choice: MarketChoice): PublicRow[] {
	const shown = shownMarket(market, choice);
	return [
		...(shown.gold ? [{ label: 'Emas dunia', amount: shown.gold.idr_per_gram }] : []),
		...(shown.antam?.idr_per_gram ? [{ label: 'Emas Antam', amount: shown.antam.idr_per_gram }] : []),
		...(shown.antam?.buyback_idr_per_gram ? [{ label: 'Buyback Antam', amount: shown.antam.buyback_idr_per_gram }] : [])
	];
}
