// A published amount is stored as typed (digits with an optional decimal part, never rounded). The TV groups the
// rupiah digits for reading from across the room and keeps any decimal part as it was published.
/**
 * A price's change from the previous publication for its card: "naik Rp 20.000" or "turun Rp 15.000" (decimals
 * kept as published). No change, or none to compare, shows nothing.
 */
export function formatChange(change: string | undefined) {
	const match = /^(-?)(\d+(?:\.\d+)?)$/.exec(change?.trim() ?? '');
	if (!match || /^0+(?:\.0+)?$/.test(match[2])) return null;
	const down = match[1] === '-';
	return { trend: down ? 'down' : 'up', text: `${down ? 'turun' : 'naik'} Rp ${formatAmount(match[2])}` } as const;
}

/**
 * A market price's move for the TV's market band: up, down or unchanged, the rupiah amount and its share of the value
 * before ("0,72%"). Without a change to compare (none reported, or not a whole rupiah amount) it shows nothing.
 */
export function marketMove(amount: string, change: string | undefined) {
	const now = /^\d+$/.test(amount.trim()) ? Number(amount) : NaN;
	const match = /^(-?)(\d+)$/.exec(change?.trim() ?? '');
	if (!match || !Number.isFinite(now)) return null;
	const delta = Number(match[2]) * (match[1] ? -1 : 1), before = now - delta;
	if (delta === 0) return { trend: 'flat', amount: 'Tetap', percent: '' } as const;
	const percent = before > 0 ? `${(Math.abs(delta) / before * 100).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%` : '';
	return { trend: delta > 0 ? 'up' : 'down', amount: `Rp ${formatAmount(match[2])}`, percent } as const;
}

export function formatAmount(amount: string) {
	const match = /^(\d+)(?:[.,](\d+))?$/.exec(amount.trim());
	if (!match) return amount;
	const whole = match[1].replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
	return match[2] ? `${whole},${match[2]}` : whole;
}
