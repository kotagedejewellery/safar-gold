import type { DisplayStage, Intent } from '../service-stage';

// The steps the customer tablet shows, in the customer's words. "Persetujuan potong" is not a stored stage: it lights
// while a consent for an inspection action is asked or agreed during the first check. Selesai lights once paid.
export const sellSteps = ['Selamat datang', 'Cek emas', 'Persetujuan potong', 'Validasi emas', 'Tinjau & akad', 'Selesai'];
export const buySteps = ['Selamat datang', 'Pilih barang', 'Tinjau & akad', 'Selesai'];
// Logam mulia is never cut and is checked once (owner, 2026-12-25): selling it has no "Persetujuan potong" or "Validasi emas".
export const lmSellSteps = ['Selamat datang', 'Cek emas', 'Tinjau & akad', 'Selesai'];

// A logam mulia customer may buy or sell: until the CS records which, the tablet does not assume selling.
export const undecidedSteps = ['Selamat datang', 'Keperluan Anda', 'Tinjau & akad', 'Selesai'];

export function tabletSteps(intent: Intent, lane: string | null = null) { return intent === 'customer_buys' ? buySteps : lane === 'lm' ? (intent ? lmSellSteps : undecidedSteps) : sellSteps; }

export function tabletStep(stage: DisplayStage | null, intent: Intent, context: { consent?: 'open' | 'agree' | 'decline' | null; paid?: boolean; lane?: string | null } = {}): number {
	if (!stage) return -1;
	const buys = intent === 'customer_buys';
	// Selling logam mulia skips the cut consent and the validation, so every later step sits two places earlier.
	const lm = !buys && context.lane === 'lm' ? 2 : 0;
	if (stage === 'done' || (stage === 'agreement' && context.paid)) return buys ? 3 : 5 - lm;
	if (stage === 'review' || stage === 'agreement') return buys ? 2 : 4 - lm;
	if (stage === 'validation') return buys || lm ? 1 : 3;
	if (stage === 'inspection') return !buys && !lm && (context.consent === 'open' || context.consent === 'agree') ? 2 : 1;
	return 0;
}
