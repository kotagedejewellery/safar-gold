export const serviceStages = {
	welcome: 'Sambutan',
	inspection: 'Pemeriksaan',
	validation: 'Validasi ulang',
	review: 'Tinjau informasi'
} as const;

export type ServiceStage = keyof typeof serviceStages;
