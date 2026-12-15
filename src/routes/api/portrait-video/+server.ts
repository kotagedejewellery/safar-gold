import { json } from '@sveltejs/kit';
import { authPool } from '../../../lib/server/auth';
import { legacyVideo } from '../../../lib/server/portrait-video';
// Kept for screens still running the single-video page: they get the first enabled video until they reload.
export async function GET() {
	return json(await legacyVideo(authPool), { headers: { 'cache-control': 'no-store' } });
}
