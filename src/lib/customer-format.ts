/** NIK shown in lists: first 4 and last 4 digits, the rest hidden. */
export function maskNik(nik: string) {
	return nik.length === 16 ? `${nik.slice(0, 4)} •••• •••• ${nik.slice(12)}` : '••••';
}

export const intentLabels: Record<string, string> = { customer_buys: 'Pelanggan membeli', customer_sells: 'Pelanggan menjual' };

export function ticketNumber(visit: { lane: 'lm' | 'perhiasan'; number: number }) {
	return `${visit.lane === 'lm' ? 'LM' : 'P'}-${String(visit.number).padStart(3, '0')}`;
}
