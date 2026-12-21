// One CSV cell. Text that a spreadsheet would run as a formula (=, +, -, @, tab or CR first)
// gets a leading apostrophe; plain numbers such as -2 or 1.5 stay numbers.
export function csvCell(value: string | number | null | undefined) {
	if (value === null || value === undefined) return '';
	let text = String(value);
	if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text) && !/^[-+]?\d+(?:[.,]\d+)?$/.test(text)) text = `'${text}`;
	return /[",\n\r;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
