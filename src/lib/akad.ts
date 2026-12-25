import { karatOf } from './karat';

// The akad read aloud by the CS and shown on the customer tablet, built from the transaction so what is read always
// matches what is signed. Each part is plain text or a value taken from the transaction (shown highlighted).
export type AkadPart = { text: string; value?: boolean };
export type AkadItem = { description: string; weight: string; karat: number | null };
export type AkadInput = {
	salutation: string;
	items: AkadItem[];
	total: string;
	method: 'cash' | 'transfer';
	payout?: { bank: string; name: string } | null;
};

const decimal = (value: string) => value.replace('.', ',');
const rupiah = (digits: string) => `Rp ${BigInt(digits).toLocaleString('id-ID')}`;

/** Grams with two decimals (sum of item weights), as "1,32". */
function totalWeight(items: AkadItem[]) {
	const hundredths = items.reduce((sum, item) => {
		const [whole, fraction = ''] = item.weight.replace(',', '.').split('.');
		return sum + Number(whole) * 100 + Number(fraction.padEnd(2, '0').slice(0, 2));
	}, 0);
	return `${Math.floor(hundredths / 100)},${String(hundredths % 100).padStart(2, '0')}`;
}

/** Two paragraphs and the question, as parts; one item names its weight and karat, several refer to the details. */
export function akadParts(input: AkadInput): AkadPart[][] {
	const you = input.salutation.trim() || 'Bapak/Ibu';
	const single = input.items.length === 1 ? input.items[0] : null;
	const goods = single ? single.description.trim() : `${input.items.length} barang perhiasan`;
	const paid: AkadPart[] = input.method === 'transfer' && input.payout
		? [{ text: ', dibayar lunas ke rekening ' }, { text: input.payout.bank, value: true }, { text: ' atas nama ' }, { text: input.payout.name, value: true }, { text: '.' }]
		: [{ text: ', dibayar lunas secara tunai.' }];
	const first: AkadPart[] = [
		{ text: you, value: true }, { text: ' menjual ' }, { text: goods, value: true },
		{ text: single ? ' ini kepada Safar Gold, berat bersih ' : ' sebagaimana rincian dalam nota kepada Safar Gold, total berat bersih ' },
		{ text: `${single ? decimal(single.weight) : totalWeight(input.items)} gram`, value: true },
		...(single && single.karat !== null ? [{ text: ', golongan ' }, { text: `${single.karat} karat`, value: true }] : []),
		{ text: ', seharga ' }, { text: rupiah(input.total), value: true }, ...paid
	];
	const second: AkadPart[] = [
		{ text: 'Dan saya, atas nama Safar Gold, menerima dan membeli ' }, { text: goods, value: true }, { text: ' ' },
		{ text: you, value: true }, { text: ' dengan harga tersebut.' }
	];
	return [first, second, [{ text: you, value: true }, { text: ' rida dan setuju?' }]];
}

// The akad text an admin sets in Naskah persetujuan may hold placeholders filled from the transaction sent to the
// tablet, so what the CS reads, what the tablet shows and the signed PDF always carry the same figures. A text
// without placeholders reads as written (texts set before placeholders existed).
export const akadPlaceholders = ['sapaan', 'barang', 'berat', 'golongan', 'harga', 'pembayaran'] as const;
export type AkadPlaceholder = (typeof akadPlaceholders)[number];
export const akadPlaceholderHelp: Record<AkadPlaceholder, string> = {
	sapaan: 'Sapaan yang dipilih CS diikuti nama lengkap pelanggan sesuai KTP, contoh "Bapak Ahmad Fauzi"; tanpa nama: Bapak, Ibu atau Bapak/Ibu',
	barang: 'Nama barang, atau "2 barang perhiasan sebagaimana rincian dalam nota"',
	berat: 'Berat bersih (total), contoh "3,55 gram"',
	golongan: 'Golongan karat satu barang, contoh "17 karat"; beberapa barang: "sesuai rincian nota"',
	harga: 'Total harga, contoh "Rp 4.636.000"',
	pembayaran: '"secara tunai" atau "ke rekening BCA atas nama …"'
};
// The akad for a customer buying from Safar has no checked weight or karat to name; its placeholders read for a purchase.
export const purchaseAkadPlaceholders = ['sapaan', 'barang', 'harga', 'pembayaran'] as const satisfies readonly AkadPlaceholder[];
export const purchaseAkadPlaceholderHelp: Record<(typeof purchaseAkadPlaceholders)[number], string> = {
	sapaan: akadPlaceholderHelp.sapaan,
	barang: 'Nama barang dan jumlahnya, contoh "LM 5 gram, 2 keping"; beberapa barang: "barang sebagaimana rincian dalam nota"',
	harga: akadPlaceholderHelp.harga,
	pembayaran: '"secara tunai" atau "melalui transfer ke rekening Safar Gold BCA atas nama …"'
};
export const salutations = ['Bapak/Ibu', 'Bapak', 'Ibu'] as const;
export type AkadValueItem = { description: string; weight: string | null; purity: string | null };

/**
 * The value of every placeholder for one transaction; when the customer buys, the money goes to Safar. name: the
 * customer's full name (as on the KTP) read after the salutation, "Bapak Ahmad Fauzi" (owner, 2026-12-24).
 */
export function akadValues(input: { salutation: string | null; name?: string | null; items: AkadValueItem[]; total: string; method: string | null; payout?: { bank: string | null; name: string | null } | null; buys?: boolean }): Record<AkadPlaceholder, string> {
	const single = input.items.length === 1 ? input.items[0] : null;
	const weights = input.items.map((item) => item.weight);
	const karat = single ? karatOf(single.purity) : null;
	return {
		sapaan: [input.salutation?.trim() || 'Bapak/Ibu', input.name?.trim()].filter(Boolean).join(' '),
		// A purchase line holds several keping, so counting lines would understate them; several lines refer to the nota.
		barang: single ? single.description.trim() : input.buys ? 'barang sebagaimana rincian dalam nota' : `${input.items.length} barang perhiasan sebagaimana rincian dalam nota`,
		berat: weights.every((weight) => weight) ? `${totalWeight(weights.map((weight) => ({ description: '', weight: weight!, karat: null })))} gram` : 'sesuai rincian nota',
		golongan: karat !== null ? `${karat} karat` : 'sesuai rincian nota',
		harga: rupiah(input.total),
		pembayaran: input.buys ? (input.method !== 'transfer' ? 'secara tunai' : input.payout?.bank && input.payout.name ? `melalui transfer ke rekening Safar Gold ${input.payout.bank} atas nama ${input.payout.name}` : 'melalui transfer ke rekening Safar Gold')
			: input.method === 'transfer' && input.payout?.bank && input.payout.name ? `ke rekening ${input.payout.bank} atas nama ${input.payout.name}` : input.method === 'transfer' ? 'ke rekening pelanggan' : 'secara tunai'
	};
}

/** The text holds at least one known placeholder. */
export const hasAkadPlaceholder = (template: string) => [...template.matchAll(/\{(\w+)\}/g)].some((match) => (akadPlaceholders as readonly string[]).includes(match[1]));

/** The text with its placeholders filled, as paragraphs of parts (filled values marked). Unknown {words} stay as written. */
export function fillAkad(template: string, values: Record<AkadPlaceholder, string>): AkadPart[][] {
	return template.replace(/\r\n?/g, '\n').split(/\n\s*\n/).map((paragraph) => paragraph.trim()).filter(Boolean).map((paragraph) => {
		const parts: AkadPart[] = [];
		let last = 0;
		for (const match of paragraph.matchAll(/\{(\w+)\}/g)) {
			const key = match[1] as AkadPlaceholder;
			if (!(akadPlaceholders as readonly string[]).includes(key)) continue;
			if (match.index! > last) parts.push({ text: paragraph.slice(last, match.index) });
			parts.push({ text: values[key], value: true });
			last = match.index! + match[0].length;
		}
		if (last < paragraph.length) parts.push({ text: paragraph.slice(last) });
		return parts;
	});
}
/** The filled text as plain text, paragraphs separated by a blank line (for the PDF). */
export const akadText = (parts: AkadPart[][]) => parts.map((paragraph) => paragraph.map((part) => part.text).join('')).join('\n\n');
