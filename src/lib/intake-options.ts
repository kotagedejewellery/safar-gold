// Fixed choices for the session intake (decided with Safar). Values are stored as their label in the
// existing text columns; "Lainnya" may carry a short detail as "Lainnya: <detail>".
// Sumber mengenal Safar, as decided on 18 December 2026 (specs/modul-cs-pelanggan.md, bagian 6).
export const discoverySources = ['Organik Instagram', 'Organik KOL', 'TikTok', 'Iklan Meta/Facebook', 'Google atau Google Maps', 'Organik offline', 'Grup WhatsApp', 'Repeat order', 'Teman'] as const;
// The list before it. Sessions that hold one of these keep and show it as it is (P8); it can still be saved unchanged.
export const legacyDiscoverySources = ['Instagram', 'Facebook', 'WhatsApp', 'Rekomendasi teman atau keluarga', 'Melihat toko langsung', 'Pelanggan lama Safar'] as const;
/** Every value a stored discovery source may hold: today's options and the earlier ones. */
export const storedDiscoverySources = [...discoverySources, ...legacyDiscoverySources] as const;
// Asal usul perolehan (P9), part of the Pernyataan asal barang when the customer sells.
export const goldOrigins = ['Beli', 'Warisan'] as const;
// Why a customer stopped (bagian 7). Stored in the session's cancel reason as the label or "Lainnya: <detail>".
export const cancelReasons = ['Harga kurang sesuai', 'Tidak berkenan perhiasan dipotong', 'Hanya cek saja', 'Barang bukan emas', 'Kadar di bawah K6', 'Hasil PMV tidak sesuai'] as const;
// Why the CS takes an item out of a selling session (spec bagian 9c). Stored as the label or "Lainnya: <detail>".
export const removalReasons = ['Bukan emas', 'Kadar di bawah K6', 'Hasil PMV tidak sesuai', 'Pelanggan batal menjual barang ini', 'Salah catat'] as const;
/** The reason an item below K6 leaves the transaction: Safar does not buy it (owner, 2026-12-24). */
export const belowK6Reason = 'Kadar di bawah K6';
/** The reason a logam mulia item leaves the transaction when PMV finds it not matching (owner, 2026-12-25). */
export const pmvMismatchReason = 'Hasil PMV tidak sesuai';
// Jenis barang for a jewellery item the customer sells (UAT 24 December 2026). The item keeps one plain name in its
// existing description: the kind, or the typed name for "Lainnya", then an optional note after " · ".
export const jewelleryKinds = ['Cincin', 'Gelang', 'Kalung', 'Liontin', 'Anting', 'Giwang', 'Bros'] as const;
const itemNoteSeparator = ' · ';
/** The item description from the chosen kind (or the typed name for "Lainnya") and an optional note. */
export function joinItemName(kind: string, otherKind: string, note: string) {
	const name = (kind === other ? otherKind : kind).trim();
	return name && note.trim() ? `${name}${itemNoteSeparator}${note.trim()}` : name;
}
/** Splits a description back into kind, typed name and note; a name that is not a listed kind reads as "Lainnya". */
export function splitItemName(description: string) {
	const at = description.indexOf(itemNoteSeparator);
	const name = (at < 0 ? description : description.slice(0, at)).trim(), note = at < 0 ? '' : description.slice(at + itemNoteSeparator.length).trim();
	if (!name) return { kind: '', otherKind: '', note };
	return (jewelleryKinds as readonly string[]).includes(name) ? { kind: name, otherKind: '', note } : { kind: other, otherKind: name, note };
}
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
