// When market data is fetched, in Jakarta time (UTC+7, no daylight saving), Monday to Saturday:
// world gold every hour of opening time, and the Antam price three times a day.
export type MarketSource = 'metalpriceapi' | 'antam';
export const marketSources: MarketSource[] = ['metalpriceapi', 'antam'];

const slots: Record<MarketSource, [number, number][]> = {
	metalpriceapi: [9, 10, 11, 12, 13, 14, 15, 16, 17].map((hour) => [hour, 0]),
	antam: [[8, 30], [12, 0], [15, 0]]
};
const WIB = 7 * 60 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;

function slotsOn(source: MarketSource, wibMidnight: number) {
	if (new Date(wibMidnight).getUTCDay() === 0) return [];
	return slots[source].map(([hour, minute]) => new Date(wibMidnight + (hour * 60 + minute) * 60_000 - WIB));
}
const wibMidnight = (now: Date) => Math.floor((now.getTime() + WIB) / DAY) * DAY;

/** The slot now falls in: the latest one today that has started, or null before the first and on Sundays. */
export function currentSlot(source: MarketSource, now: Date): Date | null {
	return slotsOn(source, wibMidnight(now)).filter((slot) => slot <= now).at(-1) ?? null;
}

/** The latest slot that has started, on any earlier day if today has none yet. */
export function previousSlot(source: MarketSource, now: Date): Date {
	for (let day = 0; day < 8; day++) {
		const slot = slotsOn(source, wibMidnight(now) - day * DAY).filter((candidate) => candidate <= now).at(-1);
		if (slot) return slot;
	}
	throw new Error('No market slot found');
}

/**
 * Scheduled fetching runs in the built server and stays off in the Vite dev server, so a developer machine holding
 * the same API keys does not spend the providers' quota alongside production. MARKET_PRICES_SCHEDULE=on or =off
 * overrides that in either direction.
 */
export function scheduleEnabled(dev: boolean, setting: string | undefined) {
	return setting === 'on' || (!dev && setting !== 'off');
}

/** The next slot strictly after now. */
export function nextSlot(source: MarketSource, now: Date): Date {
	for (let day = 0; day < 8; day++) {
		const next = slotsOn(source, wibMidnight(now) + day * DAY).find((slot) => slot > now);
		if (next) return next;
	}
	throw new Error('No market slot found');
}
