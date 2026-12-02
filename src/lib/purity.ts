export function validPurity(value: string) {
	if (value.length > 100 || !/^\d+(?:[.,]\d+)?$/.test(value)) return false;
	const [whole, fraction = ''] = value.split(/[.,]/);
	const integer = whole.replace(/^0+/, '') || '0';
	return integer.length < 3 || (integer === '100' && !/[1-9]/.test(fraction));
}
