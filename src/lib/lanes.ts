// One source for the queue service names. Customer-facing screens (kiosk, printed ticket, TV, customer tablet) use the
// full name; staff tables keep the short one. The lane codes and number prefixes are unchanged.
export type Lane = 'lm' | 'perhiasan';
export const laneNames: Record<Lane, { full: string; short: string; prefix: string }> = {
	lm: { full: 'Jual Beli Logam Mulia', short: 'Logam mulia', prefix: 'LM' },
	perhiasan: { full: 'Perhiasan Buyback', short: 'Perhiasan', prefix: 'P' }
};
