// Browser check for Video TV (/admin/video) with the synthetic admin account. The video list is answered by the
// browser, files are only chosen (never uploaded) and publishing is either cancelled at its confirmation or
// stopped in the browser, so nothing is stored or published. Covers the Indonesian file picker, checks on choosing
// a file, the "on air" card, card details, the publish confirmation and message placement, and the 390px layout.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const origin = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(origin.hostname)) throw new Error('Loopback test server required');
if (!process.env.SAFAR_UI_ADMIN_EMAIL?.endsWith('@example.test')) throw new Error('Synthetic admin account required');
const session = `safar-video-page-${randomUUID()}`;
function run(...args) {
	const result = spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error) throw result.error;
	if (result.status !== 0) throw new Error(`Browser command failed: ${args.join(' ').slice(0, 120)}: ${result.stdout}${result.stderr}`);
	return result.stdout ?? '';
}
const value = (script) => { let parsed = JSON.parse(run('eval', `JSON.stringify(${script})`).trim()); if (typeof parsed === 'string') { try { parsed = JSON.parse(parsed); } catch { /* plain text */ } } return parsed; };
function assert(condition, message) { if (!condition) throw new Error(message); }
const clickText = (scope, text) => run('eval', `[...document.querySelectorAll(${JSON.stringify(scope)})].find((b) => b.textContent.trim() === ${JSON.stringify(text)}).click()`);

const mock = { videos: [
	{ id: '11111111-1111-4111-8111-111111111111', filename: 'promo-desember-2026.mp4', size_bytes: 18874368, uploaded_at: '2026-12-13 09:15:00+07', active: false },
	{ id: '22222222-2222-4222-8222-222222222222', filename: 'harga-emas-minggu-ini.mp4', size_bytes: 9437184, uploaded_at: '2026-12-10 14:02:00+07', active: true },
	{ id: '33333333-3333-4333-8333-333333333333', filename: 'safar-gold-profil-toko-versi-panjang-final-revisi.mp4', size_bytes: 47185920, uploaded_at: '2026-11-28 08:40:00+07', active: false }],
	current: { id: '22222222-2222-4222-8222-222222222222', size_bytes: 9437184, version: 3, published_at: '2026-12-10 15:00:00+07' } };
// Local files to choose; only their names, types and sizes are read by the page.
const folder = mkdtempSync(join(tmpdir(), 'safar-video-files-'));
const text = join(folder, 'catatan.txt'), video = join(folder, 'promo-uji.mp4');
writeFileSync(text, 'bukan video');
writeFileSync(video, Buffer.alloc(2048));

try {
	run('open', new URL('/login', origin).href);
	waitForLoginHydration(run);
	const login = run('snapshot', '-i');
	const field = (label) => `@${login.split('\n').find((line) => line.includes(label)).match(/\bref=(e\d+)\]/)[1]}`;
	run('fill', field('textbox "Email"'), process.env.SAFAR_UI_ADMIN_EMAIL);
	run('fill', field('textbox "Kata sandi"'), process.env.SAFAR_UI_ADMIN_PASSWORD);
	run('click', field('button "Masuk"'));
	run('wait', '--url', '**/admin');
	run('network', 'route', '**/api/portrait-videos', '--body', JSON.stringify(mock));
	run('network', 'route', '**/api/portrait-videos?publish=1', '--abort');
	run('set', 'viewport', '1440', '900');
	run('open', new URL('/admin/video', origin).href);
	run('wait', '.videos');

	// Title, wording and the "on air" card.
	const top = value(`({ title: document.querySelector('h1').textContent, intro: document.querySelector('h1 + p').textContent, air: document.querySelector('.on-air')?.innerText.replace(/\\s+/g, ' ').trim() })`);
	assert(top.title === 'Video TV' && top.intro.includes('50 MB') && !top.intro.includes('MiB'), `Title or wording wrong: ${JSON.stringify(top)}`);
	assert(/^Sedang tayang di TV harga-emas-minggu-ini\.mp4 Diterbitkan 10 Desember 2026 pukul 15\.00 WIB$/i.test(top.air ?? ''), `On-air card wrong: ${top.air}`);

	// Cards: four across at 1440px, size and date, the active one marked instead of a faded button, long names cut.
	const cards = value(`(() => { const items = [...document.querySelectorAll('.videos li')]; const tops = items.map((li) => Math.round(li.getBoundingClientRect().top)); return { perRow: tops.filter((t) => t === tops[0]).length, meta: items.map((li) => li.querySelector('.meta').textContent), active: items[1].querySelector('.pill')?.textContent, activeButton: !!items[1].querySelector('button'), cut: getComputedStyle(items[2].querySelector('h3')).textOverflow, title: items[2].querySelector('h3').title }; })()`);
	assert(cards.perRow === 3 && JSON.stringify(cards.meta) === JSON.stringify(['18 MB, 13 Des 2026', '9 MB, 10 Des 2026', '45 MB, 28 Nov 2026']), `Cards wrong: ${JSON.stringify(cards)}`);
	assert(cards.active === 'Sedang tayang' && !cards.activeButton && cards.cut === 'ellipsis' && cards.title.endsWith('revisi.mp4'), `Active card or long name wrong: ${JSON.stringify(cards)}`);

	// Choosing a file: checked at once with its name; a good file replaces the problem and shows name and size.
	const picker = value(`({ label: document.querySelector('label.pick').textContent, info: document.querySelector('#video-file-info').textContent.trim() })`);
	assert(picker.label === 'Pilih video' && picker.info === 'Belum ada file dipilih. MP4, maksimal 50\u00a0MB.', `Picker wrong: ${JSON.stringify(picker)}`);
	run('upload', '#video-file', text);
	assert(value(`document.querySelector('.upload-panel .error')?.textContent`) === 'catatan.txt bukan video MP4.' && value(`document.querySelector('.upload-panel button').disabled`), 'Wrong file not refused on choosing');
	run('upload', '#video-file', video);
	const chosen = value(`({ error: !!document.querySelector('.upload-panel .error'), info: document.querySelector('#video-file-info').textContent.trim(), label: document.querySelector('label.pick').textContent, ready: !document.querySelector('.upload-panel button').disabled, unsaved: document.querySelector('main').dataset.unsaved })`);
	assert(!chosen.error && chosen.info === 'promo-uji.mp4, 2 KB' && chosen.label === 'Ganti video' && chosen.ready && chosen.unsaved === 'true', `Chosen file wrong: ${JSON.stringify(chosen)}`);

	// Publishing asks first; cancelling sends nothing. Continuing (stopped in the browser) reports in the list panel.
	clickText('.videos button', 'Terbitkan');
	run('wait', 'dialog[open]');
	assert(value(`document.querySelector('dialog[open]').textContent`).includes('Ganti video di TV dari harga-emas-minggu-ini.mp4 ke promo-desember-2026.mp4?'), 'Publish confirmation wrong');
	clickText('dialog[open] button', 'Batal');
	assert(!value(`!!document.querySelector('.list-panel .error, .list-panel .success')`), 'Cancelled publish still did something');
	clickText('.videos button', 'Terbitkan');
	run('wait', 'dialog[open]');
	clickText('dialog[open] button', 'Lanjutkan');
	run('wait', '.list-panel .error');
	assert(!value(`!!document.querySelector('.upload-panel .error, .upload-panel .success')`), 'Publish result shown in the upload panel');

	// 390px: two cards per row, no horizontal overflow.
	run('set', 'viewport', '390', '844');
	run('wait', '300');
	run('eval', `document.querySelector('.list-panel button').click()`);
	run('wait', '.videos');
	const narrow = value(`(() => { const tops = [...document.querySelectorAll('.videos li')].map((li) => Math.round(li.getBoundingClientRect().top)); return { width: document.documentElement.scrollWidth, perRow: tops.filter((t) => t === tops[0]).length }; })()`);
	assert(narrow.width <= 390 && narrow.perRow === 2, `390px layout wrong: ${JSON.stringify(narrow)}`);
	// Clear the chosen file so leaving the page does not ask.
	run('eval', `const input = document.querySelector('#video-file'); input.value = ''; input.dispatchEvent(new Event('change', { bubbles: true }))`);
	console.log('Video page UI passed: title and wording, on-air card, card details, file checks on choosing, publish confirmation and result placement, 390px.');
} finally {
	spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, 'close'], { windowsHide: true });
	rmSync(folder, { recursive: true, force: true });
}
