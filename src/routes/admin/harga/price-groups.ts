import { formatAmount } from '../../tv/price-format';

// A published price as the website list stores it ("Jual LM 1 gr", "Buyback LM RM 1-2 gr", "Buyback perhiasan K24").
export type Entry = { name: string; unit: string; amount: string };
export type GroupId = 'sell' | 'buyback' | 'jewelry' | 'other';
export type GroupRow = { key: string; label: string; entry: Entry };
export type Group = { id: GroupId; title: string; unit: string | null; rows: GroupRow[] };

const titles: Record<GroupId, string> = { sell: 'Jual logam mulia', buyback: 'Buyback logam mulia', jewelry: 'Buyback perhiasan', other: 'Lainnya' };
const prefixes: [GroupId, string][] = [['sell', 'Jual LM '], ['buyback', 'Buyback LM '], ['jewelry', 'Buyback perhiasan ']];

/** The same price in two lists: by name and unit, as the review always compared them. */
export const rowKey = (entry: Entry) => `${entry.name.trim().toLowerCase()}|${entry.unit.trim().toLowerCase()}`;

/**
 * A list grouped as the daily sheet is (sell, logam mulia buyback, jewelry buyback, then anything else), each row named
 * without its group's prefix. The group is read from the name, so publications typed by hand before the daily sheet
 * group the same way; a name that fits no group lands in Lainnya. Empty groups are left out; the list order is kept.
 */
export function groupEntries(list: Entry[]): Group[] {
	const groups = new Map<GroupId, GroupRow[]>(['sell', 'buyback', 'jewelry', 'other'].map((id) => [id as GroupId, []]));
	for (const entry of list) {
		const name = entry.name.trim();
		const match = prefixes.find(([, prefix]) => name.toLowerCase().startsWith(prefix.toLowerCase()) && name.length > prefix.length);
		groups.get(match ? match[0] : 'other')!.push({ key: rowKey(entry), label: match ? name.slice(match[1].length) : name, entry });
	}
	return [...groups].filter(([, rows]) => rows.length).map(([id, rows]) => {
		// A group shows its unit once when all its rows share it (per keping, per gram); otherwise each row shows its own.
		const units = new Set(rows.map((row) => row.entry.unit.trim().toLowerCase()));
		return { id, title: titles[id], unit: units.size === 1 ? rows[0].entry.unit.trim() : null, rows };
	});
}

const amountPattern = /^(\d+)(?:[.,](\d+))?$/;
const scaled = (amount: string, scale: number) => { const [, whole, fraction = ''] = amountPattern.exec(amount.trim()) ?? []; return BigInt(whole + fraction.padEnd(scale, '0')); };
/** The difference between two stored amounts, exactly: its sign and the size as shown ("20.000", "1.234,5"). */
export function difference(next: string, previous: string) {
	const scale = Math.max(...[next, previous].map((value) => amountPattern.exec(value.trim())?.[2]?.length ?? 0));
	const delta = scaled(next, scale) - scaled(previous, scale), size = (delta < 0n ? -delta : delta).toString().padStart(scale + 1, '0');
	return { delta, text: formatAmount(scale ? `${size.slice(0, -scale)}.${size.slice(-scale)}` : size) };
}

export type Change = { tone: 'new' | 'up' | 'down' | 'same'; before: string | null; text: string };
/** A price against the same price of an earlier list: new when the earlier list has none (or no amount to compare). */
export function changeOf(entry: Entry, before: Map<string, Entry>): Change {
	const old = before.get(rowKey(entry));
	if (!old || !amountPattern.test(old.amount.trim()) || !amountPattern.test(entry.amount.trim())) return { tone: 'new', before: null, text: '' };
	const { delta, text } = difference(entry.amount, old.amount);
	return { tone: delta === 0n ? 'same' : delta > 0n ? 'up' : 'down', before: old.amount, text };
}

export const byKey = (list: Entry[]) => new Map(list.map((entry) => [rowKey(entry), entry]));

/** How a list moved from an earlier one: prices up, down, unchanged, new, and earlier prices no longer listed. */
export function changeSummary(list: Entry[], earlier: Entry[]) {
	const before = byKey(earlier), keys = new Set(list.map(rowKey));
	const counts = { up: 0, down: 0, same: 0, new: 0, removed: earlier.filter((entry) => !keys.has(rowKey(entry))).length };
	for (const entry of list) counts[changeOf(entry, before).tone]++;
	return counts;
}

/** "9 naik · 3 turun · 1 baru"; "Tidak ada perubahan" when nothing moved. */
export function summaryText(counts: ReturnType<typeof changeSummary>) {
	const parts = [counts.up && `${counts.up} naik`, counts.down && `${counts.down} turun`, counts.new && `${counts.new} baru`, counts.removed && `${counts.removed} tidak tampil lagi`].filter(Boolean);
	return parts.length ? parts.join(' · ') : 'Tidak ada perubahan';
}
