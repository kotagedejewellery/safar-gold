// Browser client for the camera pilot: one go2rtc server on the store's mini PC, reached over HTTPS, plays one camera
// over WebRTC and returns a still frame. Nothing here is stored on the Safar server.

// token: the reservation token the store's camera server checks with Safar before it answers (Tahap 3).
export type CameraAddress = { base: string; name: string; token?: string | null };

const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']);

// The camera server must be HTTPS (the app is served over HTTPS); plain HTTP is accepted only on this computer for
// development. The camera name is a go2rtc stream name.
export function cameraAddress(server: string, name: string): CameraAddress | null {
	let url: URL;
	try { url = new URL(server.trim()); } catch { return null; }
	if (url.username || url.password || url.search || url.hash) return null;
	if (url.protocol !== 'https:' && !(url.protocol === 'http:' && localHosts.has(url.hostname))) return null;
	const stream = name.trim();
	if (!/^[A-Za-z0-9_-]{1,40}$/.test(stream)) return null;
	return { base: url.origin + url.pathname.replace(/\/+$/, ''), name: stream };
}

const query = (a: CameraAddress) => `src=${encodeURIComponent(a.name)}${a.token ? `&t=${encodeURIComponent(a.token)}` : ''}`;
export const webrtcUrl = (a: CameraAddress) => `${a.base}/api/webrtc?${query(a)}`;
export const frameUrl = (a: CameraAddress) => `${a.base}/api/frame.jpeg?${query(a)}`;

// Waits until the browser has gathered its candidates (a LAN needs no STUN, so this is quick), or the time runs out.
function gathered(pc: RTCPeerConnection, ms: number) {
	if (pc.iceGatheringState === 'complete') return Promise.resolve();
	return new Promise<void>((resolve) => {
		const done = () => { clearTimeout(timer); pc.removeEventListener('icegatheringstatechange', check); resolve(); };
		const check = () => { if (pc.iceGatheringState === 'complete') done(); };
		const timer = setTimeout(done, ms);
		pc.addEventListener('icegatheringstatechange', check);
	});
}

// Opens a receive-only WebRTC session: the offer is posted as plain text (no preflight) and go2rtc answers with SDP.
export async function openStream(address: CameraAddress, video: HTMLVideoElement, signal: AbortSignal) {
	const pc = new RTCPeerConnection();
	try {
		pc.addTransceiver('video', { direction: 'recvonly' });
		pc.ontrack = (event) => { video.srcObject = event.streams[0] ?? new MediaStream([event.track]); };
		await pc.setLocalDescription(await pc.createOffer());
		await gathered(pc, 2000);
		const response = await fetch(webrtcUrl(address), { method: 'POST', body: pc.localDescription?.sdp ?? '', headers: { 'content-type': 'text/plain' }, signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]), cache: 'no-store' });
		if (!response.ok) throw new Error(`Server kamera menjawab ${response.status}`);
		await pc.setRemoteDescription({ type: 'answer', sdp: await response.text() });
		return pc;
	} catch (error) {
		pc.close();
		throw error;
	}
}

// Frames decoded so far, used to notice a stalled picture even while the connection still looks open.
export async function framesDecoded(pc: RTCPeerConnection) {
	let frames = 0;
	(await pc.getStats()).forEach((report) => { if (report.type === 'inbound-rtp' && report.kind === 'video') frames = Number(report.framesDecoded ?? 0); });
	return frames;
}

// Counts seconds without a new frame; the picture is stalled after `limit` such seconds in a row. Before the first frame
// the connection gets `firstLimit` seconds, since a viewer joining a running stream waits for the camera's next keyframe.
export function stallWatch(limit = 3, firstLimit = 10) {
	let last = -1, still = 0;
	return (frames: number) => {
		still = frames > last ? 0 : still + 1;
		last = Math.max(last, frames);
		return still >= (last > 0 ? limit : firstLimit);
	};
}

export async function takeFrame(address: CameraAddress, signal: AbortSignal) {
	const response = await fetch(frameUrl(address), { signal, cache: 'no-store' });
	if (!response.ok) throw new Error(`Server kamera menjawab ${response.status}`);
	const blob = await response.blob();
	if (!blob.type.startsWith('image/')) throw new Error('Jawaban server kamera bukan gambar');
	return blob;
}
