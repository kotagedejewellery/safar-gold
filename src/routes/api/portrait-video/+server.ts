import { json } from '@sveltejs/kit';
import { authPool } from '../../../lib/server/auth';
import { currentVideo } from '../../../lib/server/portrait-video';
export async function GET() {
	const current = await currentVideo(authPool);
	return json(current ? { id: current.id, version: current.version } : null, { headers: { 'cache-control': 'no-store' } });
}
