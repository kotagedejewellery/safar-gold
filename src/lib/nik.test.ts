import { describe, expect, it } from 'vitest';
import { nikProblem } from './nik';

describe('NIK rule', () => {
	it('accepts an empty NIK or 16 digits that do not start with 0', () => {
		expect(nikProblem('')).toBeNull();
		expect(nikProblem('3401234567890012')).toBeNull();
	});
	it('names what is wrong: length, non-digits or a leading 0', () => {
		expect(nikProblem('032135468484')).toBe('NIK harus 16 digit; yang diisi 12 digit.');
		expect(nikProblem('34012345678900a2')).toBe('NIK hanya berisi angka.');
		expect(nikProblem('0321354684840001')).toBe('NIK tidak diawali angka 0. Periksa kembali dari KTP.');
	});
});
