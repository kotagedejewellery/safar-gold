import type { RequestHandler } from './$types';

// Asked by Caddy on the store's camera server (forward_auth) before it passes a WebRTC offer or a still-frame request to
// go2rtc. Caddy sends the original address in X-Forwarded-Uri; it carries the stream (src) and the reservation token (t).
// Answers 204 only while that reservation is in force and its camera is that stream; otherwise 403.
const paths = new Set(['/api/webrtc', '/api/frame.jpeg']);
const headers = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };

export const GET: RequestHandler = async ({ request }) => {
	let target: URL;
	try { target = new URL(request.headers.get('x-forwarded-uri') ?? '', 'https://camera.invalid'); } catch { return new Response(null, { status: 403, headers }); }
	const stream = target.searchParams.get('src') ?? '', token = target.searchParams.get('t') ?? '';
	if (!paths.has(target.pathname) || !stream || !token) return new Response(null, { status: 403, headers });
	const [{ authPool }, { cameraAllowed }] = await Promise.all([import('../../../lib/server/auth'), import('../../../lib/server/inspection-devices')]);
	const allowed = await cameraAllowed(authPool, token, stream).catch(() => false);
	return new Response(null, { status: allowed ? 204 : 403, headers });
};
