import type { DisplayStage } from './service-stage';

// The one sentence under the stepper on the customer tablet. A question waiting for the customer comes first,
// because then the service waits on them; otherwise the sentence follows the stage in the customer's words.
// The welcome names the service the customer took a ticket for, and only what this screen will really show.
const welcome = {
	lm: 'Selamat datang di layanan logam mulia. CS sedang mencatat keperluan Anda; rincian dan nilainya tampil di layar ini untuk Anda setujui.',
	perhiasan: 'Selamat datang di layanan perhiasan. CS sedang mencatat keperluan Anda dan barang yang dibawa; hasil pemeriksaan tampil di layar ini setelah dicatat.'
};
const stageSentence: Record<Exclude<DisplayStage, 'welcome'>, string> = {
	inspection: 'CS sedang memeriksa barang Anda. Hasilnya tampil di bawah setelah dicatat.',
	validation: 'CS sedang memeriksa ulang barang untuk memastikan hasilnya.',
	review: 'Silakan tinjau informasi di layar ini bersama CS sebelum melanjutkan.',
	agreement: 'Persetujuan Anda sudah tercatat. Mohon tunggu, CS sedang memproses pembayaran.',
	done: 'Pelayanan selesai. Terima kasih.'
};

export function customerNow(stage: DisplayStage | null, itemsRecorded: number, waitingForAnswer: boolean, lane: string) {
	if (waitingForAnswer) return 'Mohon jawab pertanyaan di bawah. CS menunggu jawaban Anda.';
	if (!stage) return 'CS akan memulai pelayanan sebentar lagi.';
	if (stage === 'welcome') return lane === 'lm' ? welcome.lm : welcome.perhiasan;
	if (stage === 'inspection' && itemsRecorded === 0) return 'CS sedang menyiapkan pemeriksaan barang Anda.';
	return stageSentence[stage];
}
