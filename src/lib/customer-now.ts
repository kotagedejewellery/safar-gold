import type { DisplayStage } from './service-stage';
import { paymentMethodForCustomer } from './payment-method';

// What the customer tablet says now: a short status line and, when it helps, one line on what to expect.
// A question waiting for the customer comes first (ask), because then the service waits on them; otherwise the
// lines follow the stage. The CS greets the customer in person, so the tablet does not repeat a welcome.
export type CustomerNow = { title: string; detail: string | null; ask: boolean };

const stageLines: Record<Exclude<DisplayStage, 'welcome'>, [string, string | null]> = {
	inspection: ['CS sedang memeriksa barang Anda.', 'Hasilnya tampil di bawah setelah dicatat.'],
	validation: ['CS sedang memeriksa ulang barang Anda.', 'Untuk memastikan hasilnya.'],
	review: ['Silakan tinjau informasi di layar ini bersama CS.', 'Sebelum melanjutkan.'],
	agreement: ['Persetujuan Anda sudah tercatat.', 'Mohon tunggu, CS sedang memproses pembayaran.'],
	done: ['Pelayanan selesai.', 'Terima kasih.']
};

// What the tablet knows about the transaction: buying has no inspection, and after the signature the line says who
// pays whom, how much and how (the agreed method), then that it was paid.
export type NowContext = { intent?: 'customer_buys' | 'customer_sells' | null; total?: string | null; method?: string | null; paid?: boolean };

export function customerNow(stage: DisplayStage | null, itemsRecorded: number, waitingForAnswer: boolean, lane: string, context: NowContext = {}): CustomerNow {
	const lines = (title: string, detail: string | null = null) => ({ title, detail, ask: false });
	if (waitingForAnswer) return { title: 'Mohon jawab pertanyaan di bawah.', detail: 'CS menunggu jawaban Anda.', ask: true };
	if (!stage) return lines('CS akan memulai pelayanan sebentar lagi.');
	const buys = context.intent === 'customer_buys', sells = context.intent === 'customer_sells';
	if (buys && stage === 'welcome') return lines('CS sedang mencatat keperluan Anda.', 'Barang yang Anda pilih tampil di sini.');
	if (buys && stage === 'inspection') return lines('CS sedang menyiapkan barang pilihan Anda.', itemsRecorded ? 'Barang yang dipilih tampil di bawah.' : null);
	if (stage === 'agreement' && (buys || sells) && context.total) {
		const amount = `Rp ${BigInt(context.total).toLocaleString('id-ID')}`;
		if (context.paid) return buys ? lines('Pembayaran Anda sudah diterima.', 'CS sedang menyelesaikan pelayanan.') : lines(`Pembayaran ${amount} kepada Anda sudah dilakukan.`, 'CS sedang menyelesaikan pelayanan.');
		const how = context.method ? paymentMethodForCustomer(context.method, sells) : null;
		return buys ? lines(`Silakan selesaikan pembayaran ${amount}.`, how ? `${how}. Ikuti arahan CS.` : 'Ikuti arahan CS.')
			: lines(`Safar sedang memproses pembayaran ${amount} kepada Anda.`, how ? `${how}.` : null);
	}
	if (stage === 'welcome') return lane === 'lm'
		? lines('CS sedang mencatat keperluan Anda.', 'Rincian dan nilainya tampil di sini untuk Anda setujui.')
		: lines('CS sedang mencatat keperluan dan barang Anda.', 'Hasil pemeriksaan tampil di sini setelah dicatat.');
	if (stage === 'inspection' && itemsRecorded === 0) return lines('CS sedang menyiapkan pemeriksaan barang Anda.');
	return lines(...stageLines[stage]);
}
