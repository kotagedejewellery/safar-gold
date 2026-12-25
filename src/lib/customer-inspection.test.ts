import { describe, expect, it } from 'vitest';
import { checkAllowed, checkOrderSql, checksFor, checkStatus, deviceKindOf, inspectionComparison, inspectionValue, type CustomerInspection } from './customer-inspection';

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
		expect(inspectionValue(rows[0].validation)).toBe('1,000000000000001 gram');
		expect(inspectionValue(rows[1].initial)).toBe('75,1234567890123456789%');
		expect(rows[1].initial?.customer_result).toBe('Hasil awal');
		expect(inspectionValue(rows[1].validation)).toBe('Tertunda');
		expect(inspectionComparison([])).toEqual([]);
	});
});

describe('check order', () => {
	it('lists magnet, weight, XRF, then the water test, and measures the weight on the water scale', () => {
		const base = { weight_grams: null, purity_percent: null, customer_result: null, status: 'recorded' as const, phase: 'initial' as const };
		const kinds = (['water', 'xrf', 'weight', 'magnet'] as const).map((kind) => ({ ...base, kind }));
		expect(inspectionComparison(kinds).map((row) => row.kind)).toEqual(['magnet', 'weight', 'xrf', 'water']);
		expect(checkOrderSql('n.kind')).toBe("array_position(ARRAY['magnet','weight','xrf','pmv','water']::text[], n.kind::text)");
		expect(deviceKindOf('weight')).toBe('water');
		expect(deviceKindOf('xrf')).toBe('xrf');
	});
	it('checks logam mulia once by XRF and PMV, and jewellery by its four checks twice', () => {
		expect(checksFor('lm')).toEqual(['xrf', 'pmv']);
		expect(checksFor('perhiasan')).toEqual(['magnet', 'weight', 'xrf', 'water']);
		expect(['magnet', 'weight', 'xrf', 'pmv', 'water'].filter((kind) => checkAllowed('lm', 'initial', kind))).toEqual(['weight', 'xrf', 'pmv']);
		expect(checkAllowed('lm', 'validation', 'xrf')).toBe(false);
		expect(checkAllowed('perhiasan', 'validation', 'xrf')).toBe(true);
		expect(checkAllowed('perhiasan', 'initial', 'pmv')).toBe(false);
		expect(inspectionValue({ phase: 'initial', kind: 'pmv', status: 'recorded', weight_grams: null, purity_percent: null, customer_result: 'Sesuai' })).toBe('Sesuai');
	});
});

describe('check status for the tablet cards', () => {
	it('follows the latest step of each check', () => {
		const base = { weight_grams: null, purity_percent: null, customer_result: null };
		const inspections: CustomerInspection[] = [
			{ ...base, phase: 'initial', kind: 'weight', status: 'recorded' },
			{ ...base, phase: 'initial', kind: 'xrf', status: 'recorded' },
			{ ...base, phase: 'validation', kind: 'xrf', status: 'pending' },
			{ ...base, phase: 'initial', kind: 'water', status: 'recorded' },
			{ ...base, phase: 'validation', kind: 'water', status: 'recorded' }
		];
		expect(checkStatus(inspections, 'magnet')).toBe('none');
		expect(checkStatus(inspections, 'weight')).toBe('recorded');
		expect(checkStatus(inspections, 'xrf')).toBe('active');
		expect(checkStatus(inspections, 'water')).toBe('validated');
		expect(checkStatus([{ ...base, phase: 'initial', kind: 'magnet', status: 'pending' }], 'magnet')).toBe('active');
	});
});
