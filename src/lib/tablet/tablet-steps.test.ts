import { describe, expect, it } from 'vitest';
import { tabletStep, tabletSteps } from './tablet-steps';

describe('tablet steps', () => {
	it('follows the stored stage in the customer words when the customer sells', () => {
		expect(tabletSteps('customer_sells')).toHaveLength(6);
		expect(tabletStep('welcome', 'customer_sells')).toBe(0);
		expect(tabletStep('inspection', 'customer_sells')).toBe(1);
		expect(tabletStep('inspection', 'customer_sells', { consent: 'open' })).toBe(2);
		expect(tabletStep('inspection', 'customer_sells', { consent: 'agree' })).toBe(2);
		expect(tabletStep('inspection', 'customer_sells', { consent: 'decline' })).toBe(1);
		expect(tabletStep('validation', 'customer_sells')).toBe(3);
		expect(tabletStep('review', 'customer_sells')).toBe(4);
		expect(tabletStep('agreement', 'customer_sells')).toBe(4);
		expect(tabletStep('agreement', 'customer_sells', { paid: true })).toBe(5);
		expect(tabletStep(null, 'customer_sells')).toBe(-1);
	});
	it('skips the cut consent and validation when the customer buys', () => {
		expect(tabletSteps('customer_buys')).toEqual(['Selamat datang', 'Pilih barang', 'Tinjau & akad', 'Selesai']);
		expect(tabletStep('inspection', 'customer_buys', { consent: 'open' })).toBe(1);
		expect(tabletStep('review', 'customer_buys')).toBe(2);
		expect(tabletStep('agreement', 'customer_buys', { paid: true })).toBe(3);
	});
	it('does not assume selling for a logam mulia customer whose purpose is not recorded yet', () => {
		expect(tabletSteps(null, 'lm')).toEqual(['Selamat datang', 'Keperluan Anda', 'Tinjau & akad', 'Selesai']);
		expect(tabletSteps(null, 'perhiasan')).toHaveLength(6);
		expect(tabletSteps('customer_sells', 'perhiasan')).toHaveLength(6);
		expect(tabletStep('welcome', null)).toBe(0);
	});
	it('leaves out the cut consent and the validation when the customer sells logam mulia', () => {
		expect(tabletSteps('customer_sells', 'lm')).toEqual(['Selamat datang', 'Cek emas', 'Tinjau & akad', 'Selesai']);
		const lm = { lane: 'lm' };
		expect(tabletStep('inspection', 'customer_sells', { ...lm, consent: 'open' })).toBe(1);
		expect(tabletStep('validation', 'customer_sells', lm)).toBe(1);
		expect(tabletStep('review', 'customer_sells', lm)).toBe(2);
		expect(tabletStep('agreement', 'customer_sells', lm)).toBe(2);
		expect(tabletStep('agreement', 'customer_sells', { ...lm, paid: true })).toBe(3);
		expect(tabletStep('review', 'customer_buys', lm)).toBe(2);
	});
});
