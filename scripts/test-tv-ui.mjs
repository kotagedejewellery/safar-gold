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
	...Array.from({ length: 5 }, (_, i) => ({ lane, number: i + 2, status: 'waiting', waiting_total: lane === 'lm' ? 128 : 5 }))
]);
// Short slide times so the price slides come round quickly: queue 5 s, each price slide 5 s.
const timing = { queueSeconds: 5, priceSeconds: 5 };
const prices = { published_at: '2026-12-01T10:00:00Z', entries: Array.from({ length: 20 }, (_, i) => ({ name: i === 0 ? 'W'.repeat(100) : `Price ${i + 1}`, amount: '9'.repeat(30), unit: 'W'.repeat(40) })), tv_timing: timing };
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
function waitFor(expression, ms = 20000) {
	const end = Date.now() + ms;
	while (Date.now() < end) { if (evaluate(`!!(${expression})`)) return; sleep(250); }
	throw new Error(`Timeout: ${expression}`);
}
// The price slide on screen: its title, part, cards and anything outside the screen or the slide.
const slideState = `(() => { const slide = document.querySelector('.price-slide'); if (!slide) return null; const box = slide.getBoundingClientRect(); const cards = [...slide.querySelectorAll('.card')]; return { title: slide.querySelector('.slide-title h2')?.innerText.replace(/\\s+/g, ' ').trim(), cards: cards.length, values: cards.map((card) => card.querySelector('.card-value').textContent.replace(/\\s+/g, ' ').trim()), tabs: cards.map((card) => card.querySelector('.card-tab').textContent), overflow: document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight, outside: [...slide.querySelectorAll('.card, .slide-head, .slide-foot')].filter((el) => { const r = el.getBoundingClientRect(); return r.left < box.left - 1 || r.right > box.right + 1 || r.bottom > innerHeight + 1; }).map((el) => el.className), strip: slide.querySelector('.queue-strip')?.innerText.replace(/\\s+/g, ' ').trim() }; })()`;
try {
	run('open', new URL('/tv', base).href); run('snapshot', '-i');
	run('network', 'route', '**/api/queue-display', '--body', JSON.stringify(tickets));
	run('network', 'route', '**/api/reference-prices', '--body', JSON.stringify(prices));
	run('reload'); run('wait', '--text', 'LM-002'); run('snapshot', '-i');
	if (!evaluate('document.title === "TV antrean | Safar Gold" && /^\\d{2}\\.\\d{2} WIB$/.test(document.querySelector(".clock strong")?.textContent ?? "")')) throw new Error('TV title or clock missing');
	if (!evaluate('!!document.querySelector(".audio-control button svg[aria-hidden=true]") && !!document.querySelector(".number.empty svg[aria-hidden=true]")')) throw new Error('TV state icons missing');
	if (!evaluate('document.querySelectorAll(".lane .number:not(.empty)").length === 1 && document.querySelectorAll(".lane .number.empty").length === 1 && document.querySelector(".lane-perhiasan .desk strong")?.textContent === "W".repeat(40) && document.querySelectorAll(".waiting span").length === 10')) throw new Error('Called and waiting states are not displayed correctly');
	// The waiting count comes from the server's lane total, not the five listed numbers; an idle lane points to the kiosk.
	if (!evaluate('[...document.querySelectorAll(".count")].map((el) => el.textContent).join("|") === "128 orang menunggu|5 orang menunggu" && document.querySelector(".lane-lm .hint")?.textContent === "Silakan ambil nomor di kiosk" && !document.querySelector(".lane-perhiasan .hint") && document.querySelectorAll(".waiting .first").length === 2')) throw new Error('Waiting count, kiosk hint or next number emphasis missing');
	// The screen opens on the queue slide, which fits every screen size.
	for (const [width, height] of [[1280, 720], [1920, 1080], [1024, 576]]) {
		run('set', 'viewport', String(width), String(height));
		if (width === 1280 && process.env.SAFAR_UI_SCREENSHOT_DIR) run('screenshot', `${process.env.SAFAR_UI_SCREENSHOT_DIR}/safar-tv-reference.png`);
		const result = evaluate(`(() => { const elements = [...document.querySelectorAll('.lane h1, .label, .number, .hint, .count, .desk, .waiting, .waiting span, .audio-control button')]; return { slide: !!document.querySelector('.price-slide'), overflow: document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight, outside: elements.filter(el => { const r = el.getBoundingClientRect(), p = el.closest('.lane, header').getBoundingClientRect(); return r.left < p.left || r.right > p.right || r.top < p.top || r.bottom > p.bottom || r.bottom > innerHeight; }).map(el => el.className || el.tagName), separator: document.querySelector('.waiting').textContent, deskLines: (() => { const el = document.querySelector('.lane-perhiasan .desk strong'); return Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)); })() }; })()`);
		if (result.slide || result.overflow || result.outside.length || !result.separator.includes('LM-002') || result.separator.includes('?') || result.deskLines !== 1) throw new Error(`TV queue slide failed at ${width}x${height}: ${JSON.stringify(result)}`);
	}
	// Then the price slides: twenty long prices typed by hand make two slides of up to twelve cards, each fitting the screen.
	for (const [width, height] of [[1920, 1080], [1280, 720], [1024, 576]]) {
		run('set', 'viewport', String(width), String(height));
		waitFor(`document.querySelector('.price-slide .slide-part')?.textContent.trim() === '1/2'`);
		const slide = evaluate(slideState);
		if (slide.cards !== 12 || slide.tabs[0] !== 'W'.repeat(100) || slide.overflow || slide.outside.length || !/belum ada panggilan/.test(slide.strip) || !/P-001/.test(slide.strip)) throw new Error(`TV price slide failed at ${width}x${height}: ${JSON.stringify(slide)}`);
	}
	// A realistic hand-typed list: four prices on one slide, digits grouped, no part counter.
	run('network', 'unroute', '**/api/reference-prices');
	run('network', 'route', '**/api/reference-prices', '--body', JSON.stringify({ published_at: '2026-12-10T02:00:00Z', entries: [{ name: 'Logam mulia Antam 1 gram', unit: 'gram', amount: '2650000' }, { name: 'Logam mulia Antam 5 gram', unit: 'keping', amount: '12950000' }, { name: 'Perhiasan emas 24 karat', unit: 'gram', amount: '2310000' }, { name: 'Perhiasan emas 17 karat', unit: 'gram', amount: '1580000.5' }], tv_timing: timing }));
	run('network', 'unroute', '**/api/queue-display');
	run('network', 'route', '**/api/queue-display', '--body', JSON.stringify(tickets.map((ticket) => ticket.desk ? { ...ticket, desk: 'Meja 2' } : ticket)));
	run('reload'); run('wait', '--text', 'LM-002');
	for (const [width, height] of [[1920, 1080], [1280, 720]]) {
		run('set', 'viewport', String(width), String(height));
		waitFor(`document.querySelectorAll('.price-slide .card').length === 4`);
		if (process.env.SAFAR_UI_SCREENSHOT_DIR) run('screenshot', `${process.env.SAFAR_UI_SCREENSHOT_DIR}/safar-tv-board-${width}.png`);
		const slide = evaluate(slideState);
		const part = evaluate(`!!document.querySelector('.price-slide .slide-part')`);
		if (slide.title !== 'Harga acuan' || slide.values.join('|') !== 'Rp 2.650.000|Rp 12.950.000|Rp 2.310.000|Rp 1.580.000,5' || part || slide.overflow || slide.outside.length || !/P-001 ke Meja 2/.test(slide.strip)) throw new Error(`TV price board failed at ${width}x${height}: ${JSON.stringify(slide)}`);
	}
	// A list published from the daily sheet: one list a slide, in the sheet's order, from LM sell per weight.
	const rows = (labels, first, step) => labels.map((label, i) => ({ label, amount: String(first - i * step) }));
	const grouped = { published_at: '2026-12-16T02:10:00Z', entries: [{ name: 'Jual LM 0,5 gr', unit: 'keping', amount: '1362500' }], tv_timing: timing, groups: {
		sell: [['0,5 gr', '1362500'], ['1 gr', '2550000'], ['2 gr', '5080000'], ['3 gr', '7560000'], ['5 gr', '12300000'], ['10 gr', '24500000']].map(([label, amount]) => ({ label, amount })),
		buyback: rows(['RM 1-2 gr', 'RM 3-5 gr', 'RM 10-25 gr', 'RM 50-100 gr', 'Non RM', 'Retro', 'Lainnya'], 2200000, 50000),
		jewelry: rows(['K24 99,99%', 'K24', 'K23', 'K22', 'K20', 'K18', 'K17'], 1800000, 70000) } };
	run('network', 'unroute', '**/api/reference-prices');
	run('network', 'route', '**/api/reference-prices', '--body', JSON.stringify(grouped));
	run('reload'); run('wait', '--text', 'LM-002');
	for (const [width, height] of [[1920, 1080], [1280, 720]]) {
		run('set', 'viewport', String(width), String(height));
		waitFor(`/Jual logam mulia/.test(document.querySelector('.price-slide .slide-title h2')?.textContent ?? '')`);
		if (process.env.SAFAR_UI_SCREENSHOT_DIR) run('screenshot', `${process.env.SAFAR_UI_SCREENSHOT_DIR}/safar-tv-groups-${width}.png`);
		const slide = evaluate(slideState);
		if (slide.cards !== 6 || slide.tabs[0] !== '0,5 gr' || slide.values[0] !== 'Rp 1.362.500' || slide.overflow || slide.outside.length) throw new Error(`TV grouped prices failed at ${width}x${height}: ${JSON.stringify(slide)}`);
	}
	// Back on the queue slide for the audio checks below.
	waitFor(`!document.querySelector('.price-slide')`);
	run('set', 'viewport', '1280', '720');
	run('press', 'Tab');
	if (!evaluate('document.activeElement?.tagName === "BUTTON"')) throw new Error('Audio control is not keyboard reachable');
	run('network', 'route', '**/api/queue-audio*', '--body', JSON.stringify({ cursor: '0', calls: [] }));
	run('eval', 'Object.defineProperty(window, "speechSynthesis", { configurable: true, value: { getVoices: () => [{lang: "id-ID", localService: true}], speak: u => setTimeout(() => u.onstart?.(), 0), cancel: () => {} } }); window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };');
	run('press', 'Enter'); run('wait', '--text', 'Suara aktif'); run('snapshot', '-i');
	function checkAudioLayout(state) {
		for (const [width, height] of [[1280, 720], [1024, 576]]) {
			run('set', 'viewport', String(width), String(height));
			const layout = evaluate(`(() => { const elements = [...document.querySelectorAll('.audio-control button, .audio-control span, .audio-control p, .lane h1, .number, .waiting, .card, .slide-head')]; return { overflow: document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight, outside: elements.filter(el => { const r = el.getBoundingClientRect(), p = el.closest('.lane, .price-slide, header').getBoundingClientRect(); return r.left < p.left || r.right > p.right || r.top < p.top || r.bottom > p.bottom || r.bottom > innerHeight; }).map(el => el.className || el.tagName) }; })()`);
			if (layout.overflow || layout.outside.length) throw new Error(`${state} audio layout failed at ${width}x${height}: ${JSON.stringify(layout)}`);
		}
	}
	checkAudioLayout('active');
	run('network', 'unroute', '**/api/queue-audio*'); run('network', 'route', '**/api/queue-audio*', '--abort');
	run('wait', '--text', 'Koneksi suara terputus'); run('snapshot', '-i'); checkAudioLayout('offline');
	run('network', 'unroute', '**/api/reference-prices'); run('network', 'route', '**/api/reference-prices', '--abort');
	// Without prices the screen stays on the queue slide: no stale price slide comes round.
	waitFor(`!document.querySelector('.price-slide')`);
	sleep(12000); run('snapshot', '-i');
	if (evaluate('document.querySelector(".price-slide") !== null')) throw new Error('Stale price remains visible');
	run('network', 'unroute', '**/api/queue-display'); run('network', 'route', '**/api/queue-display', '--abort');
	run('wait', '--text', 'Antrean belum dapat diperbarui'); run('snapshot', '-i');
	if (evaluate('document.querySelector(".lane") !== null')) throw new Error('Stale queue remains visible');
	if (!evaluate('/^Terakhir diperbarui pukul \\d{2}\\.\\d{2} WIB$/.test(document.querySelector(".notice-time")?.textContent ?? "")')) throw new Error('Offline notice does not say when the queue was last updated');
	console.log('TV UI passed: waiting counts and kiosk hint, the queue slide at 720p, 1080p and a compact viewport, price slides of up to twelve gold cards (long names, two parts), one-line desk names, title and clock, a realistic hand-typed slide with grouped digits, the daily sheet one list a slide, the queue strip on price slides, offline prices staying on the queue slide, offline notice with the last update, full queue, keyboard audio control and offline states.');
} finally { try { run('close'); } catch {} }
