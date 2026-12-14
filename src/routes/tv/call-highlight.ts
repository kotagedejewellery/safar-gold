// A lane's shown call: its number, or the number with its recall count ("12#2") so each recall is a new call.
export type CalledByLane = Record<string, number | string | undefined>;
export type SeenCalls = { day: string; lanes: Record<string, Set<number | string>> };

/** Service day in Jakarta time, matching the queue's service_date. */
export function serviceDay(now = new Date()) {
	return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(now);
}

/**
 * Returns the lanes whose shown call is a call this screen has not shown before on the service day.
 * The first snapshot is a baseline. A recall carries a new recall count, so it is new again; an older call
 * that reappears unchanged after the latest one is marked absent is not new. A lane without any call, or a new service day,
 * resets the lane, so restarted numbers are new again even if the screen was offline at midnight.
 */
export function detectNewCalls(seen: SeenCalls | null, called: CalledByLane, day: string): { lanes: string[]; seen: SeenCalls } {
	const previous = seen && seen.day === day ? seen.lanes : {};
	const next: SeenCalls = { day, lanes: {} };
	const lanes: string[] = [];
	for (const [lane, number] of Object.entries(called)) {
		const shown = new Set(previous[lane] ?? []);
		if (number === undefined) { next.lanes[lane] = new Set(); continue; }
		if (seen && !shown.has(number)) lanes.push(lane);
		shown.add(number);
		next.lanes[lane] = shown;
	}
	return { lanes, seen: next };
}
