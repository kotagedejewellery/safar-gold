import { describe, expect, it } from 'vitest';
import { terbilang } from './terbilang';
import { karatOf } from './karat';
import { akadParts } from './akad';

const text = (parts: { text: string }[]) => parts.map((part) => part.text).join('');

describe('terbilang', () => {
	it('reads rupiah amounts in Indonesian words', () => {
		expect(terbilang('1890599')).toBe('satu juta delapan ratus sembilan puluh ribu lima ratus sembilan puluh sembilan rupiah');
		expect(terbilang('1000')).toBe('seribu rupiah');
		expect(terbilang('111')).toBe('seratus sebelas rupiah');
		expect(terbilang('15000000')).toBe('lima belas juta rupiah');
		expect(terbilang('2001000100')).toBe('dua miliar satu juta seratus rupiah');
		expect(terbilang('0')).toBe('nol rupiah');
	});
	it('refuses what is not whole rupiah', () => {
		expect(terbilang('12.5')).toBeNull();
		expect(terbilang('')).toBeNull();
	});
});

describe('karatOf', () => {
	it('reads the karat group from the reference price ranges', () => {
		expect(karatOf('69,58')).toBe(16);
		expect(karatOf('70.83')).toBe(17);
		expect(karatOf('70,82')).toBe(16);
		expect(karatOf('99,99')).toBe(24);
		expect(karatOf('99,90')).toBe(24);
		expect(karatOf('99,89')).toBe(23);
		expect(karatOf('25')).toBe(6);
	});
	it('gives no karat below K6 or for what is not a purity', () => {
		expect(karatOf('24,99')).toBeNull();
		expect(karatOf('abc')).toBeNull();
		expect(karatOf('100,01')).toBeNull();
		expect(karatOf(null)).toBeNull();
	});
});

describe('akadParts', () => {
	it('names one item with its weight, karat, price and transfer account', () => {
		const parts = akadParts({ salutation: 'Bapak', items: [{ description: 'cincin emas', weight: '1.32', karat: 16 }], total: '1890599', method: 'transfer', payout: { bank: 'BCA', name: 'Ahmad' } });
		expect(text(parts[0])).toBe('Bapak menjual cincin emas ini kepada Safar Gold, berat bersih 1,32 gram, golongan 16 karat, seharga Rp 1.890.599, dibayar lunas ke rekening BCA atas nama Ahmad.');
		expect(text(parts[1])).toBe('Dan saya, atas nama Safar Gold, menerima dan membeli cincin emas Bapak dengan harga tersebut.');
		expect(text(parts[2])).toBe('Bapak rida dan setuju?');
		expect(parts[0].filter((part) => part.value).map((part) => part.text)).toEqual(['Bapak', 'cincin emas', '1,32 gram', '16 karat', 'Rp 1.890.599', 'BCA', 'Ahmad']);
	});
	it('refers several items to the details with their total weight, paid in cash', () => {
		const parts = akadParts({ salutation: '', items: [{ description: 'gelang', weight: '3.55', karat: 17 }, { description: 'cincin', weight: '1,01', karat: 15 }], total: '5800830', method: 'cash' });
		expect(text(parts[0])).toBe('Bapak/Ibu menjual 2 barang perhiasan sebagaimana rincian dalam nota kepada Safar Gold, total berat bersih 4,56 gram, seharga Rp 5.800.830, dibayar lunas secara tunai.');
	});
});
