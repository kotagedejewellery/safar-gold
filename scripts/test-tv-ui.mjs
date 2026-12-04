import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

const base = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(base.hostname)) throw new Error('Loopback test server required');
const session = `safar-tv-ui-${randomUUID()}`;
function run(...args) {
	const result = spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error || result.status) throw new Error(`${args[0]}: ${result.error ?? result.stderr ?? result.stdout}`);
	return result.stdout;
}
function evaluate(expression) {
	const result = JSON.parse(run('eval', `JSON.stringify(${expression})`));
	return typeof result === 'string' ? JSON.parse(result) : result;
}
const tickets = ['lm', 'perhiasan'].flatMap(lane => [
	...(lane === 'perhiasan' ? [{ lane, number: 1, status: 'called', desk: 'W'.repeat(40) }] : []),
	...Array.from({ length: 5 }, (_, i) => ({ lane, number: i + 2, status: 'waiting' }))
]);
const prices = { published_at: '2026-12-01T10:00:00Z', entries: Array.from({ length: 20 }, (_, i) => ({ name: i === 0 ? 'W'.repeat(100) : `Price ${i + 1}`, amount: '9'.repeat(30), unit: 'W'.repeat(40) })) };
try {
	run('open', new URL('/tv', base).href); run('snapshot', '-i');
	run('network', 'route', '**/api/queue-display', '--body', JSON.stringify(tickets));
	run('network', 'route', '**/api/reference-prices', '--body', JSON.stringify(prices));
	run('reload'); run('wait', '--text', 'LM-002'); run('snapshot', '-i');
	if (!evaluate('!!document.querySelector(".audio-control button svg[aria-hidden=true]") && !!document.querySelector(".number.empty svg[aria-hidden=true]")')) throw new Error('TV state icons missing');
	if (!evaluate('document.querySelectorAll(".lane .number:not(.empty)").length === 1 && document.querySelectorAll(".lane .number.empty").length === 1 && document.querySelector(".lane-perhiasan .desk strong")?.textContent === "W".repeat(40) && document.querySelectorAll(".waiting span").length === 10')) throw new Error('Called and waiting states are not displayed correctly');
	for (const [width, height] of [[1280, 720], [1920, 1080], [1024, 576]]) {
		run('set', 'viewport', String(width), String(height));
		if (width === 1280 && process.env.SAFAR_UI_SCREENSHOT_DIR) run('screenshot', `${process.env.SAFAR_UI_SCREENSHOT_DIR}/safar-tv-reference.png`);
		const result = evaluate(`(() => { const elements = [...document.querySelectorAll('.lane h1, .label, .number, .desk, .waiting, .waiting span, .price-heading, .price-entry span, .price-entry strong, .price-count, .audio-control button')]; return { overflow: document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight, outside: elements.filter(el => { const r = el.getBoundingClientRect(), p = el.closest('.lane, .prices, header').getBoundingClientRect(); return r.left < p.left || r.right > p.right || r.top < p.top || r.bottom > p.bottom || r.bottom > innerHeight; }).map(el => el.className || el.tagName), separator: document.querySelector('.waiting').textContent, price: document.querySelector('.price-entry span').textContent }; })()`);
		if (result.overflow || result.outside.length || !result.separator.includes('LM-002') || result.separator.includes('?') || result.price !== 'W'.repeat(100)) throw new Error(`TV layout failed at ${width}x${height}: ${JSON.stringify(result)}`);
	}
	run('press', 'Tab');
	if (!evaluate('document.activeElement?.tagName === "BUTTON"')) throw new Error('Audio control is not keyboard reachable');
	run('network', 'route', '**/api/queue-audio*', '--body', JSON.stringify({ cursor: '0', calls: [] }));
	run('eval', 'Object.defineProperty(window, "speechSynthesis", { configurable: true, value: { getVoices: () => [{lang: "id-ID", localService: true}], speak: u => setTimeout(() => u.onstart?.(), 0), cancel: () => {} } }); window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };');
	run('press', 'Enter'); run('wait', '--text', 'Suara aktif'); run('snapshot', '-i');
	function checkAudioLayout(state) {
		for (const [width, height] of [[1280, 720], [1024, 576]]) {
			run('set', 'viewport', String(width), String(height));
			const layout = evaluate(`(() => { const elements = [...document.querySelectorAll('.audio-control button, .audio-control span, .audio-control p, .lane h1, .number, .waiting, .price-heading, .price-entry')]; return { overflow: document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight, outside: elements.filter(el => { const r = el.getBoundingClientRect(), p = el.closest('.lane, .prices, header').getBoundingClientRect(); return r.left < p.left || r.right > p.right || r.top < p.top || r.bottom > p.bottom || r.bottom > innerHeight; }).map(el => el.className || el.tagName) }; })()`);
			if (layout.overflow || layout.outside.length) throw new Error(`${state} audio layout failed at ${width}x${height}: ${JSON.stringify(layout)}`);
		}
	}
	checkAudioLayout('active');
	run('network', 'unroute', '**/api/queue-audio*'); run('network', 'route', '**/api/queue-audio*', '--abort');
	run('wait', '--text', 'Koneksi suara terputus'); run('snapshot', '-i'); checkAudioLayout('offline');
	run('network', 'unroute', '**/api/reference-prices'); run('network', 'route', '**/api/reference-prices', '--abort');
	run('wait', '--text', 'Harga belum dapat diperbarui'); run('snapshot', '-i');
	if (evaluate('document.querySelector(".price-entry") !== null')) throw new Error('Stale price remains visible');
	run('network', 'unroute', '**/api/queue-display'); run('network', 'route', '**/api/queue-display', '--abort');
	run('wait', '--text', 'Antrean belum dapat diperbarui'); run('snapshot', '-i');
	if (evaluate('document.querySelector(".lane") !== null')) throw new Error('Stale queue remains visible');
	console.log('TV UI passed: 720p, 1080p, compact viewport, long prices, full queue, keyboard audio control and offline states.');
} finally { try { run('close'); } catch {} }
