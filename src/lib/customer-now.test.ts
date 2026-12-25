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

it('speaks to a buying customer about the chosen items and to each side about where the money stands', () => {
	const say = (title: string, detail: string | null = null) => ({ title, detail, ask: false });
	const buys = { intent: 'customer_buys' as const }, sells = { intent: 'customer_sells' as const };
	// Buying from stock has no inspection.
	expect(customerNow('welcome', 0, false, 'perhiasan', buys)).toEqual(say('CS sedang mencatat keperluan Anda.', 'Barang yang Anda pilih tampil di sini.'));
	expect(customerNow('inspection', 0, false, 'perhiasan', buys)).toEqual(say('CS sedang menyiapkan barang pilihan Anda.'));
	expect(customerNow('inspection', 2, false, 'lm', buys)).toEqual(say('CS sedang menyiapkan barang pilihan Anda.', 'Barang yang dipilih tampil di bawah.'));
	// After the signature: who pays whom, how much and how, then that it was paid.
	expect(customerNow('agreement', 1, false, 'lm', { ...buys, total: '2813000', method: 'cash', paid: false }))
		.toEqual(say('Silakan selesaikan pembayaran Rp 2.813.000.', 'Tunai, Anda membayar di tempat. Ikuti arahan CS.'));
	expect(customerNow('agreement', 1, false, 'lm', { ...buys, total: '2813000', method: 'transfer', paid: true })).toEqual(say('Pembayaran Anda sudah diterima.', 'CS sedang menyelesaikan pelayanan.'));
	expect(customerNow('agreement', 1, false, 'perhiasan', { ...sells, total: '1500000', method: 'transfer', paid: false }))
		.toEqual(say('Safar sedang memproses pembayaran Rp 1.500.000 kepada Anda.', 'Transfer ke rekening Anda.'));
	expect(customerNow('agreement', 1, false, 'perhiasan', { ...sells, total: '1500000', method: 'cash', paid: true })).toEqual(say('Pembayaran Rp 1.500.000 kepada Anda sudah dilakukan.', 'CS sedang menyelesaikan pelayanan.'));
	// A waiting question still comes first.
	expect(customerNow('agreement', 1, true, 'lm', { ...buys, total: '1', method: 'cash', paid: false }).ask).toBe(true);
});

it('shows Persetujuan and Selesai over the stored stage', async () => {
	const { displayStage } = await import('./service-stage');
	expect(displayStage('review', false, false, 'perhiasan')).toBe('review');
	expect(displayStage(null, false, false, null)).toBe(null);
	expect(displayStage('review', true, false, 'lm')).toBe('agreement');
	expect(displayStage('review', true, true, 'lm')).toBe('done');
	expect(displayStage('validation', false, true, 'perhiasan')).toBe('done');
	// Logam mulia has one check: a session left at the old second one reads as Pemeriksaan.
	expect(displayStage('validation', false, false, 'lm')).toBe('inspection');
	expect(displayStage('validation', false, false, 'perhiasan')).toBe('validation');
});
