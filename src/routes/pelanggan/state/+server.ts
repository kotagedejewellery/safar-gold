import { json } from '@sveltejs/kit';
import { authPool } from '../../../lib/server/auth';
import { customerView } from '../../../lib/server/customer-pairing';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ cookies }) => {
	const token = cookies.get('safar_customer_device');
	return json(token ? await customerView(authPool, token) : null, { headers: { 'cache-control': 'private, no-store' } });
};
