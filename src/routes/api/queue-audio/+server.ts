import { error, json } from '@sveltejs/kit';
import { authPool } from '../../../lib/server/auth';
import { publicQueueAudio } from '../../../lib/server/queue';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url }) => {
	const after = url.searchParams.get('after');
	if (after !== null && (!/^(0|[1-9]\d{0,18})$/.test(after) || BigInt(after) > 9223372036854775807n)) error(400, 'Invalid cursor');
	return json(await publicQueueAudio(authPool, after), { headers: { 'cache-control': 'no-store' } });
};
