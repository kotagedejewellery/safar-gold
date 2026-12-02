import { json } from '@sveltejs/kit';
import { authPool } from '../../../lib/server/auth';
import { publicQueueDisplay } from '../../../lib/server/queue';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async () => json(await publicQueueDisplay(authPool), {
	headers: { 'cache-control': 'no-store' }
});
