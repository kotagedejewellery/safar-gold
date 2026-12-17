// The line under "Harga acuan" on the TV. Prices published on an earlier day (in WIB) stay on screen, but the line names
// their day and says they have not been updated today, so nobody reads them as today's prices.
const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' });
const long = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'long', timeStyle: 'short' });
const weekday = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/** The WIB calendar day of a moment, e.g. "2026-12-17". */
export const wibDay = (moment: Date) => day.format(moment);

export function priceStamp(publishedAt: string, todayWib: string) {
	const published = new Date(publishedAt);
	if (wibDay(published) === todayWib) return { stale: false, text: `Diperbarui ${long.format(published)} WIB` };
	return { stale: true, text: `Harga per ${weekday.format(published)}, belum diperbarui hari ini` };
}
