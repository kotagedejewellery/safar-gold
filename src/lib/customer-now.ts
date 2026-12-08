import type { ServiceStage } from './service-stage';

// The one sentence under the stepper on the customer tablet. A question waiting for the customer comes first,
// because then the service waits on them; otherwise the sentence follows the stage in the customer's words.
const stageSentence: Record<ServiceStage, string> = {
	welcome: 'CS sedang menyambut Anda dan mencatat keperluan Anda.',
	inspection: 'CS sedang memeriksa barang Anda. Hasilnya tampil di bawah setelah dicatat.',
	validation: 'CS sedang memeriksa ulang barang untuk memastikan hasilnya.',
	review: 'Silakan tinjau informasi di layar ini bersama CS sebelum melanjutkan.'
};

export function customerNow(stage: ServiceStage | null, itemsRecorded: number, waitingForAnswer: boolean) {
	if (waitingForAnswer) return 'Mohon jawab pertanyaan di bawah. CS menunggu jawaban Anda.';
	if (!stage) return 'CS akan memulai pelayanan sebentar lagi.';
	if (stage === 'inspection' && itemsRecorded === 0) return 'CS sedang menyiapkan pemeriksaan barang Anda.';
	return stageSentence[stage];
}
