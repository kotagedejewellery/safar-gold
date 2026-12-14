// Browser test of Penilaian CS with synthetic figures: the 30-day summary, the low-score tile that filters the list,
// per-CS averages with "sedikit data", the 1-5 spread, response counts, low rows marked, relative times, the
// filters and the CS choice, the empty filter result, and cards without sideways scrolling on narrow screens.
// The page's data is answered in the browser (SvelteKit's client data request), so the database is only read for login.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { stringify } from 'devalue'; // SvelteKit's own data encoding, installed with @sveltejs/kit
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const base = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(base.hostname)) throw new Error('Loopback test server required');
const { SAFAR_UI_ADMIN_EMAIL: email, SAFAR_UI_ADMIN_PASSWORD: password } = process.env;
if (!email?.endsWith('@example.test') || !password) throw new Error('Synthetic admin account required');
const session = `safar-review-recap-${randomUUID()}`;
function run(...args) {
	const result = spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error || result.status) throw new Error(`${args[0]}: ${result.error ?? result.stderr ?? result.stdout}`);
	return result.stdout;
}
function ref(snapshot, label) {
	const match = snapshot.split('\n').find((line) => line.includes(label))?.match(/\bref=(e\d+)\]/);
	if (!match) throw new Error(`Missing ${label}`);
	return `@${match[1]}`;
}
const read = (expression) => JSON.parse(JSON.parse(run('eval', `JSON.stringify(${expression})`).trim()));
const check = (expression, message) => { if (read(`Boolean(${expression})`) !== true) throw new Error(message); };
const press = (text) => run('eval', `{ const button = [...document.querySelectorAll('button')].find((b) => b.innerText.replace(/\\s+/g, ' ').trim().startsWith(${JSON.stringify(text)})); button.scrollIntoView({ block: 'center' }); button.click(); }`);
const rows = `[...document.querySelectorAll('table.latest tbody tr')]`;
const row = (name) => `[...document.querySelectorAll('table.recap tbody tr')].find((r) => r.querySelector('.name')?.textContent === ${JSON.stringify(name)})`;

const ago = (hours) => new Date(Date.now() - hours * 3600e3).toISOString();
const entry = (number, cs, rating, comment, hours) => ({ ticket_id: randomUUID(), lane: 'perhiasan', number, cs_name: cs, rating, comment, created_at: ago(hours) });
const page = {
	people: [
		{ id: 'cs-budi', name: 'Budi Santoso', recent_count: 3, recent_average: '4.7', total_count: 3, total_average: '4.7', skipped_count: 0, low_count: 0, spread: [0, 0, 0, 1, 2], completed_count: 4 },
		{ id: 'cs-rina', name: 'Rina Kusuma', recent_count: 10, recent_average: '4.1', total_count: 30, total_average: '4.3', skipped_count: 2, low_count: 1, spread: [1, 0, 1, 2, 6], completed_count: 14 },
		{ id: 'cs-sari', name: 'Sari Dewi', recent_count: 0, recent_average: null, total_count: 0, total_average: null, skipped_count: 0, low_count: 0, spread: [0, 0, 0, 0, 0], completed_count: 4 }
	],
	latest: [
		entry(21, 'Rina Kusuma', 1, 'Menunggu terlalu lama di meja.', 0.05),
		entry(20, 'Budi Santoso', 5, 'Ramah dan jelas.', 0.1),
		entry(18, 'Rina Kusuma', 4, null, 30),
		entry(12, 'Budi Santoso', 3, null, 80)
	]
};
const body = JSON.stringify({ type: 'data', nodes: [{ type: 'skip' }, { type: 'skip' }, { type: 'data', data: JSON.parse(stringify(page)), uses: {} }] });
try {
	run('open', 'about:blank');
	run('set', 'viewport', '1280', '800');
	run('open', new URL('/login', base).href); waitForLoginHydration(run);
	const login = run('snapshot', '-i');
	run('fill', ref(login, 'textbox "Email"'), email); run('fill', ref(login, 'textbox "Kata sandi"'), password);
	run('click', ref(login, 'button "Masuk"')); run('wait', '--url', '**/admin');
	run('network', 'route', '**/admin/penilaian-cs/__data.json*', '--body', body);
	// A client-side visit asks SvelteKit for the page data, which the route above answers.
	run('eval', `{ const link = document.createElement('a'); link.href = '/admin/penilaian-cs'; document.body.append(link); link.click(); }`);
	run('wait', '--text', 'Rina Kusuma'); run('wait', '--text', 'Menunggu terlalu lama');

	const summary = read(`document.querySelector('.summary').innerText.replace(/\\s+/g, ' ')`);
	// 13 scores: (1 + 3 + 3×4 + 8×5) / 13 = 4,3; answered 13 + 2 skipped of 22 completed = 68%.
	for (const text of ['Rata-rata 30 hari 4,3 dari 13 nilai', 'Penilaian 30 hari 13 2 dilewati pelanggan', 'Nilai rendah 30 hari 1', 'Tingkat respons 68% 15 dari 22 pelayanan selesai']) if (!summary.includes(text)) throw new Error(`Summary missing "${text}": ${summary}`);
	check(`${row('Budi Santoso')}.innerText.includes('sedikit data') && !${row('Rina Kusuma')}.innerText.includes('sedikit data')`, '"sedikit data" not only on few scores');
	check(`${row('Rina Kusuma')}.querySelector('.spread').getAttribute('aria-label') === 'Sebaran: nilai 5: 6, nilai 4: 2, nilai 3: 1, nilai 2: 0, nilai 1: 1'`, 'Spread label wrong');
	check(`${row('Rina Kusuma')}.innerText.includes('12 / 14') && ${row('Sari Dewi')}.innerText.includes('0 / 4')`, 'Response counts wrong');
	check(`${rows}.length === 4 && ${rows}[0].classList.contains('low') && !${rows}[1].classList.contains('low')`, 'Low row not marked');
	check(`${rows}[0].innerText.includes('Hari ini, ') && /\\d{1,2} \\w{3} \\d{4}, \\d{2}\\.\\d{2}/.test(${rows}[3].innerText)`, 'Relative times missing');

	press('Nilai rendah 30 hari');
	run('wait', '--fn', `${rows}.length === 1`);
	check(`document.querySelector('.filters button[aria-pressed="true"]').innerText.startsWith('Nilai rendah') && ${rows}[0].innerText.includes('P-021')`, 'Low tile did not filter');
	press('Ada komentar'); run('wait', '--fn', `${rows}.length === 2`);
	run('select', '.cs-filter select', 'Budi Santoso'); run('wait', '--fn', `${rows}.length === 1 && ${rows}[0].innerText.includes('P-020')`);
	press('Nilai rendah (1–2)'); run('wait', '--text', 'Tidak ada penilaian yang cocok.');
	press('Tampilkan semua'); run('wait', '--fn', `${rows}.length === 4`);

	for (const [width, height] of [[1280, 800], [1024, 768], [768, 1024], [390, 844]]) {
		run('set', 'viewport', String(width), String(height));
		check(`document.documentElement.scrollWidth <= window.innerWidth && [...document.querySelectorAll('.table-wrap')].every((wrap) => wrap.scrollWidth <= wrap.clientWidth + 1)`, `Sideways scrolling at ${width}px`);
		if (process.env.SAFAR_UI_SCREENSHOT_DIR) run('screenshot', '--full', `${process.env.SAFAR_UI_SCREENSHOT_DIR}/review-${width}.png`);
	}
	check(`getComputedStyle(document.querySelector('table.latest tr')).display === 'block'`, 'Rows are not cards at 390px');
	console.log('Review recap UI passed: summary, low tile filter, sedikit data, spread, responses, low rows, relative times, filters, CS choice, empty result, cards.');
} finally { try { run('close'); } catch {} }
