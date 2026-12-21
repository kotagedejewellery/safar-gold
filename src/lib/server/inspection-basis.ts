export type InspectionEntry = { phase: string; kind: string; status: string; weight_grams: string | null; purity_percent: string | null };

// What an amount rests on: the latest validated weight and purity, otherwise the first check's. Also the weight and
// purity an item enters Barang masuk with. A version saved since purities are typed per item keeps the basis it was
// priced on (saved); its values come first.
export function inspectionBasis(inspections: InspectionEntry[], saved?: { weight: string | null; purity: string | null }) {
	const pick = (kind: string, field: 'weight_grams' | 'purity_percent') => ['validation', 'initial']
		.map((phase) => inspections.find((entry) => entry.phase === phase && entry.kind === kind && entry.status === 'recorded')?.[field]).find((value) => value != null) ?? null;
	return { weight: saved?.weight ?? pick('weight', 'weight_grams'), purity: saved?.purity ?? pick('xrf', 'purity_percent') };
}
