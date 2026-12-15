// Browser test of the TV screen /tv/video on a landscape screen. The playlist answer is mocked in the browser, a canvas
// stream stands in for video files and an inline picture for images, so nothing is uploaded or published.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

const base = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(base.hostname)) throw new Error('Loopback test server required');
const session = `safar-tv-video-ui-${randomUUID()}`;
function run(...args) {
	const result = spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error || result.status) throw new Error(`${args[0]}: ${result.error ?? result.stderr ?? result.stdout}`);
	return result.stdout;
}
function evaluate(expression) {
	const result = JSON.parse(run('eval', `JSON.stringify(${expression})`));
	return typeof result === 'string' ? JSON.parse(result) : result;
}
const unroute = (glob) => { try { run('network', 'unroute', glob); } catch { /* not routed */ } };
const missing = '99999999-9999-4999-8999-999999999999';
const idle = `(() => ({ brand: document.querySelector('.idle .brand')?.textContent, logo: !!document.querySelector('.idle img'), status: document.querySelector('.idle .status')?.textContent.trim(), statusSize: parseFloat(getComputedStyle(document.querySelector('.idle .status') ?? document.body).fontSize), font: getComputedStyle(document.querySelector('.idle .status') ?? document.body).fontFamily, video: document.querySelectorAll('video').length, overflow: document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight }))()`;
try {
	run('open', new URL('/tv/video', base).href); run('wait', 'main');
	run('set', 'viewport', '1920', '1080');
	const answer = (value) => { unroute('**/api/tv-playlist'); run('network', 'route', '**/api/tv-playlist', '--body', JSON.stringify(value.zones ? value : { ...value, template: 'full', zones: [{ items: value.items }] })); };
	answer({ version: 0, paused: false, items: [] });
	run('reload'); run('wait', '--text', 'Belum ada konten yang diterbitkan.');
	let state = evaluate(idle);
	if (state.brand !== 'Safar Gold' || !state.logo || state.video || state.overflow || state.statusSize < 20 || !state.font.includes('Safar Manrope')) throw new Error(`Branded idle screen failed: ${JSON.stringify(state)}`);
	run('set', 'viewport', '1280', '720');
	if (evaluate(idle).overflow) throw new Error('Idle screen overflows at 1280x720');
	run('set', 'viewport', '1920', '1080');

	unroute('**/api/tv-playlist'); run('network', 'route', '**/api/tv-playlist', '--abort');
	run('reload'); run('wait', '--text', 'Koneksi belum tersedia');
	if (evaluate(idle).brand !== 'Safar Gold') throw new Error('Offline screen lost its branding');

	// Content that cannot be played leaves the idle screen up and is loaded again at the next check.
	answer({ version: 3, paused: false, items: [{ id: missing, kind: 'video', duration: null }] });
	run('network', 'requests', '--clear');
	run('reload'); run('wait', '--text', 'Konten tidak dapat diputar');
	if (evaluate(`document.querySelectorAll('video').length`) !== 0) throw new Error('A failed video stays on screen');
	run('wait', '12000');
	const attempts = run('network', 'requests', '--filter', `portrait-video/${missing}`).split('\n').filter((line) => line.includes(missing)).length;
	if (attempts < 2) throw new Error(`Failed video was not loaded again (requests: ${attempts})`);

	// Paused: only the brand, no status for customers to read.
	answer({ version: 4, paused: true, items: [] });
	run('reload'); run('wait', '--fn', `document.querySelector('.idle .brand') !== null && document.readyState === 'complete'`);
	run('wait', '1500');
	const paused = evaluate(`({ brand: document.querySelector('.idle .brand')?.textContent, status: document.querySelector('.idle .status')?.textContent ?? null, media: document.querySelectorAll('video, .slide').length })`);
	if (paused.brand !== 'Safar Gold' || paused.status !== null || paused.media) throw new Error(`Paused screen failed: ${JSON.stringify(paused)}`);

	// Playing a list: an image for its duration, then the next item. Players get a canvas stream, images an inline picture.
	answer({ version: 4, paused: false, items: [] });
	run('reload'); run('wait', '--text', 'Belum ada konten yang diterbitkan.');
	run('eval', `(() => { const c = document.createElement('canvas'); c.width = 270; c.height = 480; const x = c.getContext('2d'); let t = 0; setInterval(() => { x.fillStyle = t++ % 2 ? '#6b4f1d' : '#152534'; x.fillRect(0, 0, 270, 480); }, 100); const stream = c.captureStream(10); const swap = (video) => { video.srcObject = stream; }; const set = Element.prototype.setAttribute; Element.prototype.setAttribute = function (name, value) { if (this instanceof HTMLVideoElement && name === 'src') return swap(this); return set.call(this, name, value); }; Object.defineProperty(HTMLMediaElement.prototype, 'src', { configurable: true, set(value) { swap(this); }, get() { return ''; } }); return true; })()`);
	run('eval', `(() => { const picture = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><rect width="1600" height="900" fill="#6b4f1d"/></svg>'); const set = Element.prototype.setAttribute; Element.prototype.setAttribute = function (name, value) { if (this instanceof HTMLImageElement && name === 'src' && String(value).includes('/api/portrait-video/')) return set.call(this, name, picture); return set.call(this, name, value); }; const own = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src'); Object.defineProperty(HTMLImageElement.prototype, 'src', { configurable: true, set(value) { own.set.call(this, String(value).includes('/api/portrait-video/') ? picture : value); }, get() { return own.get.call(this); } }); return true; })()`);
	const image = '88888888-8888-4888-8888-888888888888';
	answer({ version: 5, paused: false, items: [{ id: image, kind: 'image', duration: 5 }, { id: missing, kind: 'video', duration: null }] });
	run('wait', '--fn', `document.querySelector('img.slide.ready') !== null`);
	const slide = evaluate(`(() => { const r = document.querySelector('img.slide').getBoundingClientRect(); return { idle: !!document.querySelector('.idle'), fit: getComputedStyle(document.querySelector('img.slide')).objectFit, full: r.width === innerWidth && r.height === innerHeight }; })()`);
	if (slide.idle || slide.fit !== 'contain' || !slide.full) throw new Error(`Image slide failed: ${JSON.stringify(slide)}`);
	run('wait', '--fn', `document.querySelector('video.ready') !== null && !document.querySelector('img.slide')`);
	let playing = evaluate(`(() => { const v = document.querySelector('video'); return { idle: !!document.querySelector('.idle'), controls: v.controls, loop: v.loop, opacity: getComputedStyle(v).opacity, paused: v.paused, badge: !!document.querySelector('.badge') }; })()`);
	if (playing.idle || playing.controls || playing.loop || playing.opacity !== '1' || playing.paused || playing.badge) throw new Error(`Playing state failed: ${JSON.stringify(playing)}`);

	// Zones: the template places each zone in percent of the screen; each plays its own list, an empty zone shows the logo.
	answer({ version: 6, paused: false, template: 'main-two', zones: [{ items: [{ id: image, kind: 'image', duration: 30 }] }, { items: [{ id: missing, kind: 'video', duration: null }] }, { items: [] }], items: [] });
	run('wait', '--fn', `document.querySelectorAll('.zone').length === 3 && document.querySelector('[data-zone="1"] img.slide.ready') !== null && document.querySelector('[data-zone="2"] video.ready') !== null`);
	const zones = evaluate(`[...document.querySelectorAll('.zone')].map((zone) => { const r = zone.getBoundingClientRect(); return { x: Math.round(r.left / innerWidth * 100), y: Math.round(r.top / innerHeight * 100), w: Math.round(r.width / innerWidth * 100), h: Math.round(r.height / innerHeight * 100), logo: !!zone.querySelector('.placeholder'), video: !!zone.querySelector('video') }; })`);
	if (JSON.stringify(zones) !== JSON.stringify([{ x: 0, y: 0, w: 70, h: 100, logo: false, video: false }, { x: 70, y: 0, w: 30, h: 50, logo: false, video: true }, { x: 70, y: 50, w: 30, h: 50, logo: true, video: false }])) throw new Error(`Zones wrong: ${JSON.stringify(zones)}`);
	if (evaluate(`!!document.querySelector('.idle')`)) throw new Error('Idle screen stays over zones');
	if (process.env.SAFAR_UI_SCREENSHOT_DIR) run('screenshot', `${process.env.SAFAR_UI_SCREENSHOT_DIR}/safar-tv-zones.png`);

	// YouTube/Vimeo: a muted player without controls that never takes focus, shown for its duration, then the next item.
	answer({ version: 7, paused: false, template: 'full', zones: [{ items: [{ id: image, kind: 'youtube', duration: 5, src: 'about:blank' }, { id: missing, kind: 'video', duration: null }] }], items: [] });
	run('wait', '--fn', `document.querySelector('iframe.player.ready') !== null`);
	const frame = evaluate(`(() => { const f = document.querySelector('iframe.player'); return { sandbox: f.getAttribute('sandbox'), allow: f.getAttribute('allow'), tab: f.tabIndex, pointer: getComputedStyle(f).pointerEvents, referrer: f.referrerPolicy, border: getComputedStyle(f).borderStyle }; })()`);
	if (frame.sandbox !== 'allow-scripts allow-same-origin allow-presentation' || !frame.allow.includes('autoplay') || frame.tab !== -1 || frame.pointer !== 'none' || frame.referrer !== 'strict-origin-when-cross-origin' || frame.border !== 'none') throw new Error(`Player frame wrong: ${JSON.stringify(frame)}`);
	run('wait', '--fn', `document.querySelector('video.ready') !== null && !document.querySelector('iframe.player')`);

	// A single video loops on its own.
	answer({ version: 8, paused: false, items: [{ id: missing, kind: 'video', duration: null }] });
	run('wait', '--fn', `document.querySelector('video.ready')?.loop === true`);

	// A lost connection keeps the content showing and only adds a small corner note.
	unroute('**/api/tv-playlist'); run('network', 'route', '**/api/tv-playlist', '--abort');
	run('wait', '--text', 'Koneksi terputus. Tayangan tetap berjalan.');
	const offline = evaluate(`(() => { const v = document.querySelector('video'), b = document.querySelector('.badge').getBoundingClientRect(); return { idle: !!document.querySelector('.idle'), paused: v.paused, ready: v.classList.contains('ready'), corner: b.right > innerWidth * .6 && b.bottom > innerHeight * .9, small: b.width < innerWidth * .6 }; })()`);
	if (offline.idle || offline.paused || !offline.ready || !offline.corner || !offline.small) throw new Error(`Offline while playing failed: ${JSON.stringify(offline)}`);

	// The pointer shows while the mouse moves and hides after three still seconds.
	run('mouse', 'move', '900', '500'); run('mouse', 'move', '920', '520');
	if (evaluate(`getComputedStyle(document.querySelector('main')).cursor`) === 'none') throw new Error('Cursor hidden while the mouse moves');
	run('wait', '3600');
	if (evaluate(`getComputedStyle(document.querySelector('main')).cursor`) !== 'none') throw new Error('Cursor still shows after three still seconds');
	if (process.env.SAFAR_UI_SCREENSHOT_DIR) run('screenshot', `${process.env.SAFAR_UI_SCREENSHOT_DIR}/safar-tv-video-offline.png`);
	console.log('TV video UI passed: branded idle, offline, failed and paused screens, automatic reload of failed content, an image for its duration then the next video, zones placed by the template with a logo in an empty zone, a YouTube/Vimeo player for its duration, a single video looping, no browser controls, corner note while offline, hidden idle cursor.');
} finally { try { run('close'); } catch { /* already closed */ } }
