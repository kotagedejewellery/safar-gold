import { describe, expect, it } from 'vitest';
import { filledAkad } from './sale-agreements';

const template = '{sapaan} menjual {barang} kepada Safar Gold, berat bersih {berat}, golongan {golongan}, seharga {harga}, dibayar lunas {pembayaran}.\n\nDan saya menerima {barang} {sapaan}. {tidak_dikenal}\n\n{sapaan} rida dan setuju?';
const ring = { description: 'Gelang', inspections: [], weight_grams: '3.55', purity_percent: '71.05' };

describe('filledAkad', () => {
	it('fills one item from the version, the salutation and the payout account', () => {
		const akad = filledAkad(template, { salutation: 'Ibu', total_rupiah: '4636300', payment_method: 'transfer', payout_bank: 'BCA', payout_name: 'Nissa Rahmawati', items: [ring] });
		expect(akad.text).toBe('Ibu menjual Gelang kepada Safar Gold, berat bersih 3,55 gram, golongan 17 karat, seharga Rp 4.636.300, dibayar lunas ke rekening BCA atas nama Nissa Rahmawati.\n\nDan saya menerima Gelang Ibu. {tidak_dikenal}\n\nIbu rida dan setuju?');
		expect(akad.parts![0][0]).toEqual({ text: 'Ibu', value: true });
	});
	it('reads the full name kept on the request after the salutation; a request without one reads the salutation alone', () => {
		const named = filledAkad(template, { salutation: 'Bapak', akad_name: 'Ahmad Fauzi', total_rupiah: '4636000', payment_method: 'cash', items: [ring] });
		expect(named.text.startsWith('Bapak Ahmad Fauzi menjual Gelang')).toBe(true);
		expect(named.text.endsWith('Bapak Ahmad Fauzi rida dan setuju?')).toBe(true);
		expect(named.parts![0][0]).toEqual({ text: 'Bapak Ahmad Fauzi', value: true });
		expect(filledAkad(template, { salutation: 'Bapak', akad_name: null, total_rupiah: '4636000', payment_method: 'cash', items: [ring] }).text.startsWith('Bapak menjual Gelang')).toBe(true);
	});
	it('refers several items to the receipt and reads older versions from their checks', () => {
		const older = { description: 'Cincin', weight_grams: null, purity_percent: null, inspections: [
			{ phase: 'initial', kind: 'weight', status: 'recorded', weight_grams: '1.2', purity_percent: null },
			{ phase: 'validation', kind: 'weight', status: 'recorded', weight_grams: '1.10', purity_percent: null }] };
		const akad = filledAkad(template, { salutation: null, total_rupiah: '6000000', payment_method: 'cash', items: [ring, older] });
		expect(akad.text).toContain('Bapak/Ibu menjual 2 barang perhiasan sebagaimana rincian dalam nota kepada Safar Gold, berat bersih 4,65 gram, golongan sesuai rincian nota, seharga Rp 6.000.000, dibayar lunas secara tunai.');
	});
	it('reads a purchase: several items without "perhiasan", and a transfer goes to Safar', () => {
		const purchase = '{sapaan} membeli {barang} dari Safar Gold seharga {harga}, dibayar lunas {pembayaran}.';
		const lm = { description: 'LM 5 gram, 2 keping', inspections: [] };
		expect(filledAkad(purchase, { intent: 'customer_buys', salutation: 'Bapak', total_rupiah: '19000000', payment_method: 'transfer', items: [lm] }).text)
			.toBe('Bapak membeli LM 5 gram, 2 keping dari Safar Gold seharga Rp 19.000.000, dibayar lunas melalui transfer ke rekening Safar Gold.');
		expect(filledAkad(purchase, { intent: 'customer_buys', salutation: 'Ibu', total_rupiah: '28500000', payment_method: 'cash', items: [lm, { ...lm, description: 'LM 10 gram, 1 keping' }] }).text)
			.toBe('Ibu membeli barang sebagaimana rincian dalam nota dari Safar Gold seharga Rp 28.500.000, dibayar lunas secara tunai.');
	});
	it('keeps a text without placeholders as written', () => {
		expect(filledAkad('Akad lama.\nBaris kedua.', { salutation: 'Ibu', total_rupiah: '1', payment_method: 'cash', items: [ring] })).toEqual({ parts: null, text: 'Akad lama.\nBaris kedua.' });
	});
});
