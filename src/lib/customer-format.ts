/** NIK shown in lists: first 4 and last 4 digits, the rest hidden. */
export function maskNik(nik: string) {
	return nik.length === 16 ? `${nik.slice(0, 4)} •••• •••• ${nik.slice(12)}` : '••••';
}

export const intentLabels: Record<string, string> = { customer_buys: 'Pelanggan membeli', customer_sells: 'Pelanggan menjual' };

export function ticketNumber(visit: { lane: 'lm' | 'perhiasan'; number: number }) {
	return `${visit.lane === 'lm' ? 'LM' : 'P'}-${String(visit.number).padStart(3, '0')}`;
}

/** A queue's service date (YYYY-MM-DD) in Indonesian, e.g. "14 Des 2026". */
export function serviceDate(value: string) {
	return new Intl.DateTimeFormat('id-ID', { timeZone: 'UTC', dateStyle: 'medium' }).format(new Date(`${value}T00:00:00Z`));
}
