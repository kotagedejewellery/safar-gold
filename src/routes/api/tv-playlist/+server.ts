import { json } from '@sveltejs/kit';
import { authPool } from '../../../lib/server/auth';
import { publicPlaylist } from '../../../lib/server/portrait-video';
// What /tv/video plays: enabled items in order, nothing while paused.
export async function GET() {
	return json(await publicPlaylist(authPool), { headers: { 'cache-control': 'no-store' } });
}
