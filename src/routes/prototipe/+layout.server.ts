import { error } from '@sveltejs/kit';
import { dev } from '$app/env';

// Design prototypes with mock data (Tahap A, specs/modul-cs-pelanggan.md): available on the dev server only.
export const load = () => {
	if (!dev) error(404, 'Not found');
};
