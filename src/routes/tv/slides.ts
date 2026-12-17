// The queue TV turns between its queue slide and the price slides: queue, price 1, queue, price 2, … so the queue is
// never away for longer than one price slide. A step counts through that cycle (even steps are the queue).

export type Slide = { kind: 'queue' } | { kind: 'price'; index: number };
export const slideAt = (step: number, prices: number): Slide => (prices > 0 && step % 2 === 1 ? { kind: 'price', index: ((step - 1) / 2) % prices } : { kind: 'queue' });
export const nextStep = (step: number, prices: number) => (prices > 0 ? (step + 1) % (prices * 2) : 0);
/** The queue step to show for a call: the one after a price slide, so the turn goes on from there afterwards. */
export const queueStep = (step: number, prices: number) => (slideAt(step, prices).kind === 'queue' ? step : nextStep(step, prices));

/**
 * A call holds the queue slide until the CS opens a session for every number it called (in_service), a later call on
 * that lane takes its place, or two minutes pass, so an absent customer never holds the screen.
 */
export type Hold = { since: number; lanes: Record<string, string> };
export type CalledNow = Record<string, { key: string; inService: boolean } | undefined>;
export const holdLimitMs = 2 * 60 * 1000;
export function holding(hold: Hold | null, called: CalledNow, now: number): boolean {
	if (!hold || now - hold.since >= holdLimitMs) return false;
	return Object.entries(hold.lanes).some(([lane, key]) => called[lane]?.key === key && !called[lane]!.inService);
}
