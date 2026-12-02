import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ parent, params, setHeaders }) => {
	const { user } = await parent();
	if (user.role !== 'admin' && user.role !== 'cs') error(403, 'Akses tidak tersedia.');
	setHeaders({ 'cache-control': 'private, no-store' });
	if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(params.id)) error(404, 'Tiket tidak ditemukan.');
	const { authPool } = await import('../../../../../lib/server/auth');
	const result = await authPool.query(
		`SELECT lane, number, service_date::text AS service_date FROM queue_tickets
		 WHERE id = $1 AND status IN ('waiting', 'called') AND service_date = (now() AT TIME ZONE 'Asia/Jakarta')::date`, [params.id]
	);
	if (!result.rows.length) error(404, 'Tiket tidak tersedia untuk dicetak.');
	return { ticket: result.rows[0] as { lane: 'lm' | 'perhiasan'; number: number; service_date: string } };
};
