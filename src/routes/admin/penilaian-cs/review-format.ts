// Formatting for Penilaian CS: Indonesian averages, relative times in WIB and the store-wide 30-day summary.
type Person = { recent_count: number; skipped_count: number; low_count: number; spread: number[]; completed_count: number; recent_aspect_count?: number; recent_speed_sum?: number; recent_appearance_sum?: number };
const oneDecimal = (mean: number | null) => mean === null ? '–' : (Math.round(mean * 10) / 10).toFixed(1).replace('.', ',');

const jakartaDay = (value: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(value);
const clock = (value: Date) => new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' }).format(value);

/** "4,6" from "4.6"; a dash when there is no score. */
export const average = (value: string | null) => value === null ? '–' : value.replace('.', ',');

/** "Hari ini, 09.41", "Kemarin, 16.38" or "11 Des 2026, 16.38" in WIB. */
export function reviewTime(value: string, now = new Date()) {
	const date = new Date(value);
	const day = jakartaDay(date), today = jakartaDay(now), yesterday = jakartaDay(new Date(now.getTime() - 86400000));
	if (day === today) return `Hari ini, ${clock(date)}`;
	if (day === yesterday) return `Kemarin, ${clock(date)}`;
	return `${new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium' }).format(date)}, ${clock(date)}`;
}

/** Store-wide figures for the last 30 days, from the per-CS rows. */
export function storeSummary(people: Person[]) {
	const spread = [0, 0, 0, 0, 0];
	let skipped = 0, low = 0, completed = 0, aspects = 0, speed = 0, appearance = 0;
	for (const person of people) {
		person.spread.forEach((count, index) => { spread[index] += count; });
		skipped += person.skipped_count; low += person.low_count; completed += person.completed_count;
		aspects += person.recent_aspect_count ?? 0; speed += person.recent_speed_sum ?? 0; appearance += person.recent_appearance_sum ?? 0;
	}
	const scored = spread.reduce((sum, count) => sum + count, 0);
	const mean = scored ? spread.reduce((sum, count, index) => sum + count * (index + 1), 0) / scored : null;
	const answered = scored + skipped;
	return {
		scored, skipped, low, completed, answered,
		average: oneDecimal(mean),
		// Kecepatan and Penampilan: only reviews made since the three aspects were introduced carry them.
		speedAverage: oneDecimal(aspects ? speed / aspects : null), appearanceAverage: oneDecimal(aspects ? appearance / aspects : null),
		// Reviews can only follow a completed service, so this stays at or below 100% apart from edge timing at the 30-day boundary.
		responseRate: completed ? `${Math.min(100, Math.round((answered / completed) * 100))}%` : '–'
	};
}

/** Fewer scores than this make an average shaky. */
export const fewScores = 5;
