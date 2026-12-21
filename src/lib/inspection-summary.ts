export type InspectionNote = { id: string; item_id: string; phase: string; kind: string; status: string; note: string; weight_grams?: string | null; customer_result?: string | null; purity_percent?: string | null; created_at: string; item_description?: string | null };

// Input follows the server's newest-first order, including its ID tie-breaker.
export function latestInspectionNotes(notes: InspectionNote[]) {
	const byItem = new Map<string, InspectionNote[]>();
	const seen = new Set<string>();
	for (const entry of notes) {
		const key = `${entry.item_id}:${entry.phase}:${entry.kind}`;
		if (seen.has(key)) continue;
		seen.add(key);
		const itemNotes = byItem.get(entry.item_id) ?? [];
		itemNotes.push(entry);
		byItem.set(entry.item_id, itemNotes);
	}
	return byItem;
}
