import { describe, expect, it } from 'vitest';
import { priceSlides, slideColumns } from './price-pages';

const rows = (count: number, prefix: string) => Array.from({ length: count }, (_, index) => ({ label: `${prefix}${index + 1}`, amount: '2550000' }));
const sizes = (slides: ReturnType<typeof priceSlides>) => slides.map((slide) => `${slide.key}:${slide.rows.length}${slide.pages > 1 ? ` ${slide.page + 1}/${slide.pages}` : ''}`);

describe('TV price slides', () => {
	it('shows one list a slide in the sheet\'s order, with the market rows last', () => {
		const groups = { sell: rows(6, 'S'), buyback: rows(7, 'B'), jewelry: rows(7, 'K'), other: [{ label: 'Jasa XRF', amount: '50000', unit: 'tes' }] };
		const slides = priceSlides(groups, [], rows(2, 'M'));
		expect(sizes(slides)).toEqual(['sell:6', 'buyback:7', 'jewelry:7', 'other:1', 'market:2']);
		expect(slides.map((slide) => slide.rows[0].unit)).toEqual(['keping', 'gram', 'gram', 'tes', 'gram']);
		expect(slides[3].title).toBe('Buyback & jasa lainnya');
	});
	it('carries each Safar price\'s change to its card', () => {
		const slides = priceSlides({ sell: [{ label: '1 gr', amount: '2550000', change: '-15000' }, { label: '2 gr', amount: '5080000' }], buyback: [], jewelry: [] }, [], rows(1, 'M'));
		expect(slides[0].rows).toEqual([{ label: '1 gr', amount: '2550000', unit: 'keping', change: '-15000' }, { label: '2 gr', amount: '5080000', unit: 'keping' }]);
		expect(slides[1].rows[0]).not.toHaveProperty('change');
	});
	it('splits a list of more than twelve into slides and leaves out empty lists', () => {
		expect(sizes(priceSlides({ sell: rows(14, 'S'), buyback: [], jewelry: [] }, []))).toEqual(['sell:12 1/2', 'sell:2 2/2']);
		expect(priceSlides({ sell: [], buyback: [], jewelry: [] }, [])).toEqual([]);
	});
	it('shows a hand-typed list as one list "Harga acuan"', () => {
		const slides = priceSlides(null, [{ name: 'Emas 24K', unit: 'gram', amount: '2000000' }], rows(1, 'M'));
		expect(sizes(slides)).toEqual(['list:1', 'market:1']);
		expect(slides[0]).toMatchObject({ title: 'Harga acuan', rows: [{ label: 'Emas 24K', unit: 'gram', amount: '2000000' }] });
	});
	it('lays the cards out up to four a row, three for six and nine', () => {
		expect([1, 3, 4, 5, 6, 7, 8, 9, 10, 12].map(slideColumns)).toEqual([1, 3, 4, 3, 3, 4, 4, 3, 4, 4]);
	});
});
