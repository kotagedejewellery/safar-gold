import { expect, it } from 'vitest';
import { customerNow } from './customer-now';

it('puts a waiting question first and matches the sentence to what is recorded', () => {
	expect(customerNow('inspection', 2, true, 'perhiasan')).toBe('Mohon jawab pertanyaan di bawah. CS menunggu jawaban Anda.');
	expect(customerNow(null, 0, false, 'perhiasan')).toBe('CS akan memulai pelayanan sebentar lagi.');
	expect(customerNow('inspection', 0, false, 'perhiasan')).toBe('CS sedang menyiapkan pemeriksaan barang Anda.');
	expect(customerNow('inspection', 1, false, 'perhiasan')).toBe('CS sedang memeriksa barang Anda. Hasilnya tampil di bawah setelah dicatat.');
	expect(customerNow('welcome', 0, false, 'perhiasan')).toBe('Selamat datang di layanan perhiasan. CS sedang mencatat keperluan Anda dan barang yang dibawa; hasil pemeriksaan tampil di layar ini setelah dicatat.');
	expect(customerNow('welcome', 0, false, 'lm')).toBe('Selamat datang di layanan logam mulia. CS sedang mencatat keperluan Anda; rincian dan nilainya tampil di layar ini untuk Anda setujui.');
	expect(customerNow('welcome', 0, true, 'lm')).toBe('Mohon jawab pertanyaan di bawah. CS menunggu jawaban Anda.');
	expect(customerNow('validation', 1, false, 'perhiasan')).toBe('CS sedang memeriksa ulang barang untuk memastikan hasilnya.');
	expect(customerNow('review', 1, false, 'perhiasan')).toBe('Silakan tinjau informasi di layar ini bersama CS sebelum melanjutkan.');
	expect(customerNow('agreement', 1, false, 'perhiasan')).toBe('Persetujuan Anda sudah tercatat. Mohon tunggu, CS sedang memproses pembayaran.');
	expect(customerNow('done', 1, false, 'perhiasan')).toBe('Pelayanan selesai. Terima kasih.');
});

it('shows Persetujuan and Selesai over the stored stage', async () => {
	const { displayStage } = await import('./service-stage');
	expect(displayStage('review', false, false)).toBe('review');
	expect(displayStage(null, false, false)).toBe(null);
	expect(displayStage('review', true, false)).toBe('agreement');
	expect(displayStage('review', true, true)).toBe('done');
	expect(displayStage('validation', false, true)).toBe('done');
});
