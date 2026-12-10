// A published amount is stored as typed (digits with an optional decimal part, never rounded). The TV groups the
// rupiah digits for reading from across the room and keeps any decimal part as it was published.
export function formatAmount(amount: string) {
	const match = /^(\d+)(?:[.,](\d+))?$/.exec(amount.trim());
	if (!match) return amount;
	const whole = match[1].replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
	return match[2] ? `${whole},${match[2]}` : whole;
}
