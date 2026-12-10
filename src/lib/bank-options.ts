// Banks offered in the payout bank list (agreed with Safar on 10 December 2026). The bank is stored as plain text in
// the existing column; "Lainnya" lets the CS type a bank that is not listed, and a stored name outside the list opens
// as "Lainnya" with that name.
export const banks = ['BCA', 'BRI', 'BNI', 'Mandiri', 'BSI', 'BTN', 'BPD DIY', 'Bank Jateng', 'CIMB Niaga', 'Permata', 'Danamon', 'Muamalat', 'OCBC', 'Maybank', 'Panin', 'Bank Jago', 'SeaBank', 'blu (BCA Digital)'] as const;
export const otherBank = 'Lainnya';

/** The list choice and typed name for a stored bank name. */
export function splitBank(value: string) {
	if (!value) return { choice: '', detail: '' };
	return (banks as readonly string[]).includes(value) ? { choice: value, detail: '' } : { choice: otherBank, detail: value };
}

/** The bank name to store for a list choice and typed name. */
export const joinBank = (choice: string, detail: string) => choice === otherBank ? detail : choice;
