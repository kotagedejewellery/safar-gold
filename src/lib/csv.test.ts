import { describe, expect, it } from 'vitest';
import { csvCell } from './csv';

describe('csvCell', () => {
	it('neutralises text that a spreadsheet would run as a formula', () => {
		expect(csvCell('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`);
		expect(csvCell('+62 812')).toBe("'+62 812");
		expect(csvCell('-cmd')).toBe("'-cmd");
		expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)");
		expect(csvCell('\tx')).toBe("'\tx");
		expect(csvCell('\rx')).toBe(`"'\rx"`);
	});
	it('leaves numbers and ordinary text alone', () => {
		expect(csvCell('-2')).toBe('-2');
		expect(csvCell('1.5')).toBe('1.5');
		expect(csvCell('-0,25')).toBe('"-0,25"');
		expect(csvCell(-3)).toBe('-3');
		expect(csvCell('J-20261208-001')).toBe('J-20261208-001');
		expect(csvCell('a, "b"')).toBe('"a, ""b"""');
		expect(csvCell(null)).toBe('');
	});
});
