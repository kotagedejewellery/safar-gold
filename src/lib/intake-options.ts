// Fixed choices for the session intake (decided with Safar). Values are stored as their label in the
// existing text columns; "Lainnya" may carry a short detail as "Lainnya: <detail>".
export const discoverySources = ['Instagram', 'TikTok', 'Facebook', 'WhatsApp', 'Google atau Google Maps', 'Rekomendasi teman atau keluarga', 'Melihat toko langsung', 'Pelanggan lama Safar'] as const;
export const goldOwnerships = ['Milik pribadi', 'Warisan', 'Hadiah atau pemberian', 'Milik keluarga, dibawa atas izin'] as const;
export const other = 'Lainnya';
const otherPrefix = `${other}: `;
const maxLength = 200;
/** Longest "Lainnya" detail that still fits the 200-character column. */
export const maxDetailLength = maxLength - otherPrefix.length;

/** Splits a stored value into the selected option and the "Lainnya" detail. Legacy free text becomes "Lainnya". */
export function splitChoice(value: string | null | undefined, options: readonly string[]) {
	if (!value) return { choice: '', detail: '' };
	if (options.includes(value)) return { choice: value, detail: '' };
	if (value === other) return { choice: other, detail: '' };
	return { choice: other, detail: value.startsWith(otherPrefix) ? value.slice(otherPrefix.length) : value };
}

/** Builds the stored value from a selected option and detail; null when nothing is selected. Never truncates: check validChoice. */
export function joinChoice(choice: string, detail: string) {
	if (!choice) return null;
	if (choice !== other) return choice;
	const trimmed = detail.trim();
	return trimmed ? `${otherPrefix}${trimmed}` : other;
}

export function validChoice(value: string | null, options: readonly string[]) {
	if (value === null) return true;
	if (value.length > maxLength) return false;
	return options.includes(value) || value === other || (value.startsWith(otherPrefix) && value.slice(otherPrefix.length).trim().length > 0);
}
