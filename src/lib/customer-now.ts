import type { DisplayStage } from './service-stage';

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

export function customerNow(stage: DisplayStage | null, itemsRecorded: number, waitingForAnswer: boolean, lane: string): CustomerNow {
	const lines = (title: string, detail: string | null = null) => ({ title, detail, ask: false });
	if (waitingForAnswer) return { title: 'Mohon jawab pertanyaan di bawah.', detail: 'CS menunggu jawaban Anda.', ask: true };
	if (!stage) return lines('CS akan memulai pelayanan sebentar lagi.');
	if (stage === 'welcome') return lane === 'lm'
		? lines('CS sedang mencatat keperluan Anda.', 'Rincian dan nilainya tampil di sini untuk Anda setujui.')
		: lines('CS sedang mencatat keperluan dan barang Anda.', 'Hasil pemeriksaan tampil di sini setelah dicatat.');
	if (stage === 'inspection' && itemsRecorded === 0) return lines('CS sedang menyiapkan pemeriksaan barang Anda.');
	return lines(...stageLines[stage]);
}
