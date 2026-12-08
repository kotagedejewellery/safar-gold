import { expect, it } from 'vitest';
import { customerNow } from './customer-now';

it('puts a waiting question first and matches the sentence to what is recorded', () => {
	expect(customerNow('inspection', 2, true)).toBe('Mohon jawab pertanyaan di bawah. CS menunggu jawaban Anda.');
	expect(customerNow(null, 0, false)).toBe('CS akan memulai pelayanan sebentar lagi.');
	expect(customerNow('inspection', 0, false)).toBe('CS sedang menyiapkan pemeriksaan barang Anda.');
	expect(customerNow('inspection', 1, false)).toBe('CS sedang memeriksa barang Anda. Hasilnya tampil di bawah setelah dicatat.');
	expect(customerNow('welcome', 0, false)).toBe('CS sedang menyambut Anda dan mencatat keperluan Anda.');
	expect(customerNow('validation', 1, false)).toBe('CS sedang memeriksa ulang barang untuk memastikan hasilnya.');
	expect(customerNow('review', 1, false)).toBe('Silakan tinjau informasi di layar ini bersama CS sebelum melanjutkan.');
});
