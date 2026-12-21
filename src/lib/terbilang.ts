// A rupiah amount in Indonesian words, as printed under a total ("satu juta delapan ratus ... rupiah").
const ones = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
const scales = ['', 'ribu', 'juta', 'miliar', 'triliun'];

function below1000(n: number): string {
	if (n < 12) return ones[n];
	if (n < 20) return `${ones[n - 10]} belas`;
	if (n < 100) return [`${ones[Math.floor(n / 10)]} puluh`, ones[n % 10]].filter(Boolean).join(' ');
	const hundreds = Math.floor(n / 100), rest = n % 100;
	return [hundreds === 1 ? 'seratus' : `${ones[hundreds]} ratus`, below1000(rest)].filter(Boolean).join(' ');
}

/** Whole rupiah given as digits (up to 999 triliun); null when the value is not such a number. */
export function terbilang(digits: string): string | null {
	if (!/^\d{1,15}$/.test(digits)) return null;
	let value = BigInt(digits);
	if (value === 0n) return 'nol rupiah';
	const groups: number[] = [];
	while (value > 0n) { groups.push(Number(value % 1000n)); value /= 1000n; }
	const words = groups.map((group, index) => {
		if (!group) return '';
		if (index === 1 && group === 1) return 'seribu';
		return [below1000(group), scales[index]].filter(Boolean).join(' ');
	}).reverse().filter(Boolean);
	return `${words.join(' ')} rupiah`;
}
