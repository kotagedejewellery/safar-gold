export type CustomerInspection = {
	phase: 'initial' | 'validation';
	kind: 'magnet' | 'weight' | 'water' | 'xrf';
	status: 'pending' | 'recorded';
	weight_grams: string | null;
	purity_percent: string | null;
	customer_result: string | null;
	photo_id?: string | null;
	photo_source?: 'upload' | 'camera' | null;
	// The device's display area in a camera photo (x, y, width, height in percent), shown enlarged on the tablet.
	photo_area?: number[] | null;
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

// The tablet's check cards. The water scale also gives the weight (P13), so its card shows the weight too.
export const checkKinds = ['magnet', 'water', 'xrf'] as const;
export type CheckStatus = 'none' | 'active' | 'recorded' | 'validated';
// One status per check for the tablet's check cards: a pending note in the latest step means the check is under way;
// otherwise validated once the re-check is recorded, recorded after the first check, or not started.
export function checkStatus(inspections: CustomerInspection[], kind: CustomerInspection['kind']): CheckStatus {
	const initial = inspections.find((item) => item.kind === kind && item.phase === 'initial');
	const validation = inspections.find((item) => item.kind === kind && item.phase === 'validation');
	const latest = validation ?? initial;
	if (!latest) return 'none';
	if (latest.status === 'pending') return 'active';
	return validation ? 'validated' : 'recorded';
}
