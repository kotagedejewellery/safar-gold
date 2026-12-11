export const serviceStages = {
	welcome: 'Sambutan',
	inspection: 'Pemeriksaan',
	validation: 'Validasi ulang',
	review: 'Tinjau informasi'
} as const;

export type ServiceStage = keyof typeof serviceStages;

// The stepper shows two more steps that are never stored or chosen by hand: Persetujuan while the customer's
// signed agreement covers the current transaction version, and Selesai once the CS completed the service.
export const displayStages = { ...serviceStages, agreement: 'Persetujuan', done: 'Selesai' } as const;

export type DisplayStage = keyof typeof displayStages;

export function displayStage(stage: ServiceStage | null, agreed: boolean, completed: boolean): DisplayStage | null {
	if (completed) return 'done';
	if (agreed) return 'agreement';
	return stage;
}
