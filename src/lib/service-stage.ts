import type { Lane } from './customer-inspection';

// The same names and order as the CS's tabs and the customer tablet's steps (tablet-steps.ts), so everyone at the desk
// speaks of the same step (UAT 2026-12-25, T9).
export const serviceStages = {
	welcome: 'Sambutan',
	inspection: 'Cek emas',
	validation: 'Validasi emas',
	review: 'Tinjau & akad'
} as const;

export type ServiceStage = keyof typeof serviceStages;

// The stepper shows two more steps that are never stored or chosen by hand: Tanda tangan while the customer's
// signed agreement covers the current transaction version, and Selesai once the CS completed the service.
export const displayStages = { ...serviceStages, agreement: 'Tanda tangan', done: 'Selesai' } as const;

export type DisplayStage = keyof typeof displayStages;

// A logam mulia session left at "validation" from before its single check (owner, 2026-12-25) reads as Cek emas.
export function displayStage(stage: ServiceStage | null, agreed: boolean, completed: boolean, lane: Lane | null): DisplayStage | null {
	if (completed) return 'done';
	if (agreed) return 'agreement';
	return lane === 'lm' && stage === 'validation' ? 'inspection' : stage;
}

export type Intent = 'customer_buys' | 'customer_sells' | null;

// When the customer buys there is nothing to check: the stored "inspection" step reads "Pilih barang" and there is
// no Validasi emas; logam mulia the customer sells is checked once, so it has none either. Every screen that shows the steps (CS session, desk lists, customer tablet) uses these two.
export function stageTrack(intent: Intent, lane: Lane | null): DisplayStage[] {
	const keys = Object.keys(displayStages) as DisplayStage[];
	return intent === 'customer_buys' || lane === 'lm' ? keys.filter((key) => key !== 'validation') : keys;
}
export function stageName(key: DisplayStage, intent: Intent): string {
	return intent === 'customer_buys' && key === 'inspection' ? 'Pilih barang' : displayStages[key];
}

// Why a correction by hand cannot pick this step yet, or null when it can (checked again by the server).
export function correctionProblem(stage: ServiceStage, intent: Intent, lane: Lane | null, hasItem: boolean, reviewReady: boolean): string | null {
	if (stage === 'validation' && intent === 'customer_buys') return 'Tidak ada validasi saat pelanggan membeli.';
	if (stage === 'validation' && lane === 'lm') return 'Logam mulia diperiksa satu kali, tanpa validasi.';
	if (stage === 'validation' && !hasItem) return 'Catat barang terlebih dahulu.';
	if (stage === 'review' && !reviewReady) return intent === 'customer_buys' ? 'Pilih barang dan siapkan draf order terlebih dahulu.' : lane === 'lm' ? 'Semua barang perlu berat, kadar XRF dan hasil PMV yang sesuai.' : 'Semua barang perlu keempat pemeriksaan validasi dan kadar final, tanpa pemeriksaan tertunda.';
	return null;
}
