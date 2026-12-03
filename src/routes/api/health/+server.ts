import { authPool } from '../../../lib/server/auth';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async () => {
	try {
		await authPool.query('SELECT 1 FROM "user" LIMIT 0');
		await authPool.query('SELECT 1 FROM queue_tickets LIMIT 0');
		return new Response('ok', { headers: { 'cache-control': 'no-store' } });
	} catch {
		return new Response('unavailable', { status: 503, headers: { 'cache-control': 'no-store' } });
	}
};
