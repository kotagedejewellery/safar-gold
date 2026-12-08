export type CustomerInspection = {
	phase: 'initial' | 'validation';
	kind: 'magnet' | 'weight' | 'water' | 'xrf';
	status: 'pending' | 'recorded';
	weight_grams: string | null;
	purity_percent: string | null;
	customer_result: string | null;
};

export function inspectionComparison(inspections: CustomerInspection[]) {
	return (['magnet', 'weight', 'water', 'xrf'] as const)
		.map((kind) => ({ kind, initial: inspections.find((item) => item.kind === kind && item.phase === 'initial'), validation: inspections.find((item) => item.kind === kind && item.phase === 'validation') }))
		.filter((row) => row.initial || row.validation);
}

// Shown on the customer tablet, so decimals use the Indonesian comma.
const decimal = (value: string) => value.replace('.', ',');
export function inspectionValue(inspection: CustomerInspection | undefined) {
	if (!inspection) return 'Belum dicatat';
	if (inspection.status === 'pending') return 'Tertunda';
	if (inspection.weight_grams !== null) return `${decimal(inspection.weight_grams)} gram`;
	if (inspection.purity_percent !== null) return `${decimal(inspection.purity_percent)}%`;
	return 'Dicatat';
}
