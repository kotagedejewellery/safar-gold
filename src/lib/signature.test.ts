import { describe, expect, it } from 'vitest';
import { parseSignature, signaturePath } from './signature';

const line: [number, number][] = [[100, 200], [300, 220], [500, 180]];

describe('drawn signature', () => {
	it('accepts strokes on the pad that are long enough, as JSON or as an array', () => {
		expect(parseSignature(JSON.stringify([line]))).toEqual([line]);
		expect(parseSignature([line, [[600, 100]]])).toEqual([line, [[600, 100]]]);
	});
	it('refuses a blank, a dot, a short dash and anything off the pad or malformed', () => {
		for (const value of ['', 'null', '[]', '[[]]', JSON.stringify([[[10, 10]]]), JSON.stringify([[[10, 10], [60, 10]]]), JSON.stringify([[[0, 0], [1001, 0]]]),
			JSON.stringify([[[0, 0], [500, -1]]]), JSON.stringify([[[0.5, 0], [500, 0]]]), JSON.stringify([[[0, 0, 0], [500, 0]]]), '{"a":1}', 'not json'])
			expect(parseSignature(value)).toBeNull();
		expect(parseSignature(JSON.stringify(Array.from({ length: 61 }, () => line)))).toBeNull();
		expect(parseSignature(JSON.stringify([Array.from({ length: 4001 }, (_, i) => [i % 1000, i % 400])]))).toBeNull();
	});
	it('draws every stroke as one SVG path', () => {
		expect(signaturePath([line, [[600, 100]]])).toBe('M100 200L300 220L500 180M600 100h1');
	});
});
