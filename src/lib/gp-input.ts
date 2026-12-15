// GP as an admin types it, read the same way in the browser and on the server: whole rupiah, digits optionally
// grouped with dots ("1.250.000"), a leading minus ("-" or "−") for a loss, at most 12 digits. Anything else
// (decimals, letters, an empty field) is not read.
export function parseGp(value: string): bigint | null {
	const text = value.trim().replace(/^[−-]\s*/, '-');
	if (!/^-?(\d{1,3}(\.\d{3})+|\d+)$/.test(text)) return null;
	const digits = text.replaceAll('.', '');
	return digits.replace('-', '').length > 12 ? null : BigInt(digits);
}

// "Rp 150.000", or "− Rp 50.000" for a loss.
export const gpRupiah = (value: bigint | string) => {
	const amount = BigInt(value);
	return `${amount < 0n ? '− ' : ''}Rp ${(amount < 0n ? -amount : amount).toLocaleString('id-ID')}`;
};
