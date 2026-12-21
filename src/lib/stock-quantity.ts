// Stock quantities as typed ("1,5" or "1.5"): logam mulia in whole keping, fine gold in gram with up to 4 decimals, and
// any other item with up to 7 digits and 6 decimals.
export const otherQuantity = /^\d{1,7}(?:[.,]\d{1,6})?$/;
const keping = /^\d{1,6}$/, gram = /^\d{1,6}(?:[.,]\d{1,4})?$/;

/** The pattern a quantity of a stock item follows, by the item's catalog key (null for other items). */
export const quantityPatternFor = (catalogKey: string | null | undefined) => catalogKey?.startsWith('lm:') ? keping : catalogKey === 'pure' ? gram : otherQuantity;

/** A valid quantity without padding: "1,50" → "1.5", "007" → "7", "1,0" → "1". */
export function plainQuantity(value: string) {
	const [whole, part = ''] = value.replace(',', '.').split('.');
	const fraction = part.replace(/0+$/, '');
	return `${BigInt(whole)}${fraction ? `.${fraction}` : ''}`;
}
