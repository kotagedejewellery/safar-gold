import { describe, expect, it } from 'vitest';
import { inspectionComparison, inspectionValue, type CustomerInspection } from './customer-inspection';

describe('customer inspection comparison', () => {
	it('pairs the recorded phases by kind and distinguishes missing and pending results', () => {
		const base = { weight_grams: null, purity_percent: null, customer_result: null };
		const inspections: CustomerInspection[] = [
			{ ...base, phase: 'validation', kind: 'xrf', status: 'pending' },
			{ ...base, phase: 'initial', kind: 'xrf', status: 'recorded', purity_percent: '75.1234567890123456789', customer_result: 'Hasil awal' },
			{ ...base, phase: 'validation', kind: 'weight', status: 'recorded', weight_grams: '1.000000000000001' }
		];
		const rows = inspectionComparison(inspections);
		expect(rows.map((row) => row.kind)).toEqual(['weight', 'xrf']);
		expect(inspectionValue(rows[0].initial)).toBe('Belum dicatat');
		expect(inspectionValue(rows[0].validation)).toBe('1.000000000000001 gram');
		expect(inspectionValue(rows[1].initial)).toBe('75.1234567890123456789%');
		expect(rows[1].initial?.customer_result).toBe('Hasil awal');
		expect(inspectionValue(rows[1].validation)).toBe('Tertunda');
		expect(inspectionComparison([])).toEqual([]);
	});
});
