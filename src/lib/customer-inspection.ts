export type CustomerInspection = {
	phase: 'initial' | 'validation';
	kind: 'magnet' | 'weight' | 'water' | 'xrf' | 'pmv';
	status: 'pending' | 'recorded';
	weight_grams: string | null;
	purity_percent: string | null;
	customer_result: string | null;
	// Waiting with a reason the CS gave (the reason itself stays internal): put off, counted done like the CS checklist.
	deferred?: boolean;
	photo_id?: string | null;
	photo_source?: 'upload' | 'camera' | null;
	// The device's display area in a camera photo (x, y, width, height in percent), shown enlarged on the tablet.
	photo_area?: number[] | null;
};

// The order of the checks at the desk (owner, 2026-12-24): magnet, the dry weight on the water scale, XRF, then the
// water test on the same scale. Every list of checks (CS checklist, tablet, documents) follows it. PMV is only for
// logam mulia, after XRF.
export const checkOrder = ['magnet', 'weight', 'xrf', 'pmv', 'water'] as const;
export type Lane = 'lm' | 'perhiasan';
// Logam mulia the customer sells is checked once, by XRF and PMV, without cutting or validation (owner, 2026-12-25);
// its weight is read from the packaging or certificate, so it is recorded but is not a check. Jewellery has the four checks.
const laneChecks = { lm: ['xrf', 'pmv'], perhiasan: ['magnet', 'weight', 'xrf', 'water'] } as const;
export const checksFor = (lane: Lane | null | undefined): readonly CustomerInspection['kind'][] => laneChecks[lane === 'lm' ? 'lm' : 'perhiasan'];
/** Whether a new note of this kind and phase may be recorded for an item of this lane. */
export const checkAllowed = (lane: Lane, phase: string, kind: string) =>
	lane === 'lm' ? phase === 'initial' && (kind === 'weight' || (checksFor('lm') as readonly string[]).includes(kind)) : (checksFor(lane) as readonly string[]).includes(kind);
/** The verdict of a PMV check (Precious Metal Verifier), kept as its customer result. */
export const pmvMatch = 'Sesuai', pmvMismatch = 'Tidak sesuai';
/** SQL sort key of a check kind column in checkOrder, for lists built in the database. */
export const checkOrderSql = (column: string) => `array_position(ARRAY['${checkOrder.join("','")}']::text[], ${column}::text)`;
/** The shared device a check is measured on: the weight is read from the water scale (P13). */
export const deviceKindOf = (kind: string) => (kind === 'weight' ? 'water' : kind);

export function inspectionComparison(inspections: CustomerInspection[]) {
	return checkOrder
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
	if (inspection.kind === 'pmv' && inspection.customer_result) return inspection.customer_result;
	return 'Dicatat';
}

/** A check counts as done once recorded or put off with a reason (the CS checklist's rule, item-pricing checklistComplete). */
export const checkDone = (entry: CustomerInspection | undefined) => entry?.status === 'recorded' || Boolean(entry?.deferred);
/** A check is under way while it waits without a reason: started, its result not recorded yet. */
export const checkRunning = (entry: CustomerInspection | undefined) => entry?.status === 'pending' && !entry.deferred;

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
