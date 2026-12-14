// Browser test of the portrait video screen /tv/video. The current-video answer is mocked in the browser and a canvas
// stream stands in for the published file, so nothing is uploaded or published.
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
	run('set', 'viewport', '1080', '1920');
	run('network', 'route', '**/api/portrait-video', '--body', 'null');
	run('reload'); run('wait', '--text', 'Belum ada video yang diterbitkan.');
	let state = evaluate(idle);
	if (state.brand !== 'Safar Gold' || !state.logo || state.video || state.overflow || state.statusSize < 20 || !state.font.includes('Safar Manrope')) throw new Error(`Branded idle screen failed: ${JSON.stringify(state)}`);
	run('set', 'viewport', '720', '1280');
	if (evaluate(idle).overflow) throw new Error('Idle screen overflows at 720x1280');
	run('set', 'viewport', '1080', '1920');

	unroute('**/api/portrait-video'); run('network', 'route', '**/api/portrait-video', '--abort');
	run('reload'); run('wait', '--text', 'Koneksi belum tersedia');
	if (evaluate(idle).brand !== 'Safar Gold') throw new Error('Offline screen lost its branding');

	// A video that cannot be played leaves the idle screen up and is loaded again at the next check.
	unroute('**/api/portrait-video'); run('network', 'route', '**/api/portrait-video', '--body', JSON.stringify({ id: missing, version: 3 }));
	run('network', 'requests', '--clear');
	run('reload'); run('wait', '--text', 'Video tidak dapat diputar');
	if (evaluate(`document.querySelectorAll('video').length`) !== 0) throw new Error('A failed video stays on screen');
	run('wait', '12000');
	const attempts = run('network', 'requests', '--filter', `portrait-video/${missing}`).split('\n').filter((line) => line.includes(missing)).length;
	if (attempts < 2) throw new Error(`Failed video was not loaded again (requests: ${attempts})`);

	// Playing: every new player gets a canvas stream instead of the file.
	unroute('**/api/portrait-video'); run('network', 'route', '**/api/portrait-video', '--body', 'null');
	run('reload'); run('wait', '--text', 'Belum ada video yang diterbitkan.');
	run('eval', `(() => { const c = document.createElement('canvas'); c.width = 270; c.height = 480; const x = c.getContext('2d'); let t = 0; setInterval(() => { x.fillStyle = t++ % 2 ? '#6b4f1d' : '#152534'; x.fillRect(0, 0, 270, 480); }, 100); const stream = c.captureStream(10); const swap = (video) => { video.srcObject = stream; }; const set = Element.prototype.setAttribute; Element.prototype.setAttribute = function (name, value) { if (this instanceof HTMLVideoElement && name === 'src') return swap(this); return set.call(this, name, value); }; Object.defineProperty(HTMLMediaElement.prototype, 'src', { configurable: true, set(value) { swap(this); }, get() { return ''; } }); return true; })()`);
	unroute('**/api/portrait-video'); run('network', 'route', '**/api/portrait-video', '--body', JSON.stringify({ id: missing, version: 4 }));
	run('wait', '--fn', `document.querySelector('video.ready') !== null`);
	let playing = evaluate(`(() => { const v = document.querySelector('video'); return { idle: !!document.querySelector('.idle'), controls: v.controls, opacity: getComputedStyle(v).opacity, paused: v.paused, badge: !!document.querySelector('.badge') }; })()`);
	if (playing.idle || playing.controls || playing.opacity !== '1' || playing.paused || playing.badge) throw new Error(`Playing state failed: ${JSON.stringify(playing)}`);

	// A lost connection keeps the video playing and only adds a small corner note.
	unroute('**/api/portrait-video'); run('network', 'route', '**/api/portrait-video', '--abort');
	run('wait', '--text', 'Koneksi terputus. Video tetap diputar.');
	const offline = evaluate(`(() => { const v = document.querySelector('video'), b = document.querySelector('.badge').getBoundingClientRect(); return { idle: !!document.querySelector('.idle'), paused: v.paused, ready: v.classList.contains('ready'), corner: b.right > innerWidth * .6 && b.bottom > innerHeight * .9, small: b.width < innerWidth * .6 }; })()`);
	if (offline.idle || offline.paused || !offline.ready || !offline.corner || !offline.small) throw new Error(`Offline while playing failed: ${JSON.stringify(offline)}`);

	// The pointer shows while the mouse moves and hides after three still seconds.
	run('mouse', 'move', '500', '900'); run('mouse', 'move', '520', '920');
	if (evaluate(`getComputedStyle(document.querySelector('main')).cursor`) === 'none') throw new Error('Cursor hidden while the mouse moves');
	run('wait', '3600');
	if (evaluate(`getComputedStyle(document.querySelector('main')).cursor`) !== 'none') throw new Error('Cursor still shows after three still seconds');
	if (process.env.SAFAR_UI_SCREENSHOT_DIR) run('screenshot', `${process.env.SAFAR_UI_SCREENSHOT_DIR}/safar-tv-video-offline.png`);
	console.log('TV video UI passed: branded idle, offline and failed screens, automatic reload of a failed video, playing without browser controls, corner note while offline, hidden idle cursor.');
} finally { try { run('close'); } catch { /* already closed */ } }
