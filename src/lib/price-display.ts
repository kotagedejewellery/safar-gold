// Which prices the website and the queue TV show (admin "Tampilan harga"), kept apart from the formula: the reference
// prices chosen per channel by key, the market data (world gold, Antam's price and Antam's buyback) on or off, and how
// long the TV shows its queue slide and each price slide.
// Shared by the admin page and the server, which checks a choice again before storing it.
import { allKeys, type FormulaParameters, type PublicRow } from './reference-price-formula';

export type MarketChoice = { gold: boolean; antamBuy: boolean; antamBuyback: boolean };
export type ChannelDisplay = { prices: string[]; market: MarketChoice };
export type TvDisplay = ChannelDisplay & { queueSeconds: number; priceSeconds: number };
export type PriceDisplay = { website: ChannelDisplay; tv: TvDisplay };
export const queueSecondsRange = [5, 120] as const, priceSecondsRange = [5, 60] as const;
export const defaultTiming = { queueSeconds: 15, priceSeconds: 10 };
const inRange = (value: unknown, [low, high]: readonly [number, number]) => Number.isInteger(value) && (value as number) >= low && (value as number) <= high;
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
		tv: { prices: [...p.tv], market: { gold: false, antamBuy: false, antamBuyback: false }, ...defaultTiming }
	};
}

/** Why a choice cannot be stored with this formula, or null. Each channel takes at least 1 price. */
export function displayProblem(d: PriceDisplay, p: FormulaParameters): string | null {
	const known = new Set(allKeys(p));
	for (const [channel, place] of [['website', 'website'], ['tv', 'TV']] as const) {
		const part = d?.[channel];
		if (!part || !Array.isArray(part.prices) || !part.prices.every((key) => typeof key === 'string')) return `Pilihan tampil di ${place} tidak terbaca.`;
		if (!part.market || !marketItems.every((item) => typeof part.market[item.key] === 'boolean')) return `Pilihan data pasar di ${place} tidak terbaca.`;
		if (new Set(part.prices).size !== part.prices.length || !part.prices.every((key) => known.has(key))) return `Pilihan tampil di ${place} memuat harga yang sudah tidak ada. Muat ulang halaman.`;
	}
	if (d.website.prices.length < 1) return 'Pilih paling sedikit 1 harga acuan untuk website.';
	if (d.tv.prices.length < 1) return 'Pilih paling sedikit 1 harga acuan untuk TV.';
	if (!inRange(d.tv.queueSeconds, queueSecondsRange)) return `Lama slide antrean harus ${queueSecondsRange[0]}–${queueSecondsRange[1]} detik.`;
	if (!inRange(d.tv.priceSeconds, priceSecondsRange)) return `Lama setiap slide harga harus ${priceSecondsRange[0]}–${priceSecondsRange[1]} detik.`;
	return null;
}

/** Only the known fields, keys in the formula's order, so a stored choice never carries anything the browser added. */
export function cleanDisplay(d: PriceDisplay, p: FormulaParameters): PriceDisplay {
	const order = allKeys(p);
	const part = (c: ChannelDisplay): ChannelDisplay => ({
		prices: order.filter((key) => c.prices.includes(key)),
		market: { gold: c.market.gold, antamBuy: c.market.antamBuy, antamBuyback: c.market.antamBuyback }
	});
	return { website: part(d.website), tv: { ...part(d.tv), queueSeconds: d.tv.queueSeconds, priceSeconds: d.tv.priceSeconds } };
}

export type ChannelChanges = { added: string[]; removed: string[]; marketOn: (keyof MarketChoice)[]; marketOff: (keyof MarketChoice)[]; timing: { field: 'queueSeconds' | 'priceSeconds'; from: number; to: number }[] };

/**
 * What a draft changes against the choice in force, per channel, in the sheet's order: prices added and removed,
 * market rows switched on and off, and (TV) the slide seconds. Both sides are cleaned first, so rows no longer in
 * the formula do not count as changes.
 */
export function displayChanges(before: PriceDisplay, after: PriceDisplay, p: FormulaParameters): Record<Channel, ChannelChanges> {
	const was = cleanDisplay(before, p), now = cleanDisplay(after, p);
	const channel = (c: Channel): ChannelChanges => ({
		added: now[c].prices.filter((key) => !was[c].prices.includes(key)),
		removed: was[c].prices.filter((key) => !now[c].prices.includes(key)),
		marketOn: marketItems.map((item) => item.key).filter((key) => now[c].market[key] && !was[c].market[key]),
		marketOff: marketItems.map((item) => item.key).filter((key) => !now[c].market[key] && was[c].market[key]),
		timing: c === 'tv' ? (['queueSeconds', 'priceSeconds'] as const).filter((field) => was.tv[field] !== now.tv[field]).map((field) => ({ field, from: was.tv[field], to: now.tv[field] })) : []
	});
	return { website: channel('website'), tv: channel('tv') };
}

/** A stored choice as read back; anything unreadable in it falls back to the formula's choice for that part. */
export function readDisplay(stored: unknown, p: FormulaParameters): PriceDisplay {
	const fallback = displayFromFormula(p);
	const s = stored as Partial<PriceDisplay> | null;
	const part = (value: Partial<ChannelDisplay> | undefined, base: ChannelDisplay): ChannelDisplay => ({
		prices: Array.isArray(value?.prices) && value.prices.every((key) => typeof key === 'string') ? [...value.prices] : base.prices,
		market: value?.market && marketItems.every((item) => typeof value.market?.[item.key] === 'boolean') ? { ...value.market } : base.market
	});
	const tv = s?.tv as Partial<TvDisplay> | undefined;
	return {
		website: part(s?.website, fallback.website),
		tv: {
			...part(tv, fallback.tv),
			queueSeconds: inRange(tv?.queueSeconds, queueSecondsRange) ? tv!.queueSeconds! : defaultTiming.queueSeconds,
			priceSeconds: inRange(tv?.priceSeconds, priceSecondsRange) ? tv!.priceSeconds! : defaultTiming.priceSeconds
		}
	};
}

type MarketPrice = { idr_per_gram: string; buyback_idr_per_gram?: string | null; fetched_at?: string; change_idr_per_gram?: string | null; buyback_change_idr_per_gram?: string | null } | null;
type PublicMarket = { gold: (MarketPrice & object) | null; antam: (MarketPrice & object) | null };

/** The market data a channel shows: a price switched off reads as null (Antam's row is null when both are off). */
export function shownMarket<M extends PublicMarket>(market: M, choice: MarketChoice) {
	const antam = market.antam && (choice.antamBuy || choice.antamBuyback)
		? { ...market.antam, idr_per_gram: choice.antamBuy ? market.antam.idr_per_gram : null, buyback_idr_per_gram: choice.antamBuyback ? (market.antam.buyback_idr_per_gram ?? null) : null }
		: null;
	return { gold: choice.gold ? market.gold : null, antam: antam && (antam.idr_per_gram || antam.buyback_idr_per_gram) ? antam : null } as { gold: M['gold']; antam: (NonNullable<M['antam']> & { idr_per_gram: string | null; buyback_idr_per_gram: string | null }) | null };
}

/**
 * The market data as rows for the TV's "Harga pasar" band, per gram, with the change the source reports (world gold:
 * against the day before; Antam: as published) and when the value was fetched, when known.
 */
export function marketRows(market: PublicMarket, choice: MarketChoice): PublicRow[] {
	const shown = shownMarket(market, choice);
	const extra = (change: string | null | undefined, fetched: string | undefined) => ({ ...(change ? { change } : {}), ...(fetched ? { updated_at: fetched } : {}) });
	return [
		...(shown.gold ? [{ label: 'Emas dunia', amount: shown.gold.idr_per_gram, ...extra(shown.gold.change_idr_per_gram, shown.gold.fetched_at) }] : []),
		...(shown.antam?.idr_per_gram ? [{ label: 'Emas Antam', amount: shown.antam.idr_per_gram, ...extra(shown.antam.change_idr_per_gram, shown.antam.fetched_at) }] : []),
		...(shown.antam?.buyback_idr_per_gram ? [{ label: 'Buyback Antam', amount: shown.antam.buyback_idr_per_gram, ...extra(shown.antam.buyback_change_idr_per_gram, shown.antam.fetched_at) }] : [])
	];
}
