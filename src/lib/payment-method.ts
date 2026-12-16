// How the money of a signed agreement moves. The CS chooses it before sending; Finance confirms the same way.
export type PaymentMethod = 'cash' | 'transfer';
export const paymentMethods: PaymentMethod[] = ['cash', 'transfer'];

/** Neutral wording for the CS screen and the signed PDF. */
export function paymentMethodText(method: string, sells: boolean) {
	if (method === 'cash') return sells ? 'Tunai, dibayarkan Safar kepada pelanggan di tempat' : 'Tunai, dibayar pelanggan di tempat';
	return sells ? 'Transfer ke rekening pelanggan' : 'Transfer ke rekening Safar';
}

/** The same, addressed to the customer on the tablet. */
export function paymentMethodForCustomer(method: string, sells: boolean) {
	if (method === 'cash') return sells ? 'Tunai, Safar membayar Anda di tempat' : 'Tunai, Anda membayar di tempat';
	return sells ? 'Transfer ke rekening Anda' : 'Transfer ke rekening Safar';
}
