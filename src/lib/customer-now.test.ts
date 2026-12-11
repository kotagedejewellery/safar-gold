import { expect, it } from 'vitest';
import { customerNow } from './customer-now';

it('puts a waiting question first and matches the lines to what is recorded, without a welcome', () => {
	const ask = { title: 'Mohon jawab pertanyaan di bawah.', detail: 'CS menunggu jawaban Anda.', ask: true };
	const say = (title: string, detail: string | null = null) => ({ title, detail, ask: false });
	expect(customerNow('inspection', 2, true, 'perhiasan')).toEqual(ask);
	expect(customerNow('welcome', 0, true, 'lm')).toEqual(ask);
	expect(customerNow(null, 0, false, 'perhiasan')).toEqual(say('CS akan memulai pelayanan sebentar lagi.'));
	expect(customerNow('welcome', 0, false, 'lm')).toEqual(say('CS sedang mencatat keperluan Anda.', 'Rincian dan nilainya tampil di sini untuk Anda setujui.'));
	expect(customerNow('welcome', 0, false, 'perhiasan')).toEqual(say('CS sedang mencatat keperluan dan barang Anda.', 'Hasil pemeriksaan tampil di sini setelah dicatat.'));
	expect(customerNow('inspection', 0, false, 'perhiasan')).toEqual(say('CS sedang menyiapkan pemeriksaan barang Anda.'));
	expect(customerNow('inspection', 1, false, 'perhiasan')).toEqual(say('CS sedang memeriksa barang Anda.', 'Hasilnya tampil di bawah setelah dicatat.'));
	expect(customerNow('validation', 1, false, 'perhiasan')).toEqual(say('CS sedang memeriksa ulang barang Anda.', 'Untuk memastikan hasilnya.'));
	expect(customerNow('review', 1, false, 'perhiasan')).toEqual(say('Silakan tinjau informasi di layar ini bersama CS.', 'Sebelum melanjutkan.'));
	expect(customerNow('agreement', 1, false, 'perhiasan')).toEqual(say('Persetujuan Anda sudah tercatat.', 'Mohon tunggu, CS sedang memproses pembayaran.'));
	expect(customerNow('done', 1, false, 'perhiasan')).toEqual(say('Pelayanan selesai.', 'Terima kasih.'));
	for (const stage of ['welcome', 'inspection', 'validation', 'review', 'agreement', 'done'] as const)
		for (const lane of ['lm', 'perhiasan']) expect(customerNow(stage, 1, false, lane).title).not.toMatch(/selamat datang/i);
});

it('shows Persetujuan and Selesai over the stored stage', async () => {
	const { displayStage } = await import('./service-stage');
	expect(displayStage('review', false, false)).toBe('review');
	expect(displayStage(null, false, false)).toBe(null);
	expect(displayStage('review', true, false)).toBe('agreement');
	expect(displayStage('review', true, true)).toBe('done');
	expect(displayStage('validation', false, true)).toBe('done');
});
