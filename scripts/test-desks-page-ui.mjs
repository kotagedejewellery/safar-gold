// Browser check for Meja & tablet (/admin/meja) with the synthetic admin account. Nothing is submitted: every save
// is stopped by the page's own checks or left unsent, so no desk, tablet or device changes. Covers the usage
// column, renaming (focus, Escape, gold save, Indonesian check), the new-desk and new-device checks including the
// camera pair, the unsaved-changes mark and the 390px card layout. Assumes the local data from
// seed:local-accounts ("Meja 1" with its tablet); when that desk is serving today, renaming is checked as blocked.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const origin = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(origin.hostname)) throw new Error('Loopback test server required');
if (!process.env.SAFAR_UI_ADMIN_EMAIL?.endsWith('@example.test')) throw new Error('Synthetic admin account required');
const desk = process.env.SAFAR_UI_DESK_LABEL ?? 'Meja 1';
const session = `safar-desks-page-${randomUUID()}`;
function run(...args) {
	const result = spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error) throw result.error;
	if (result.status !== 0) throw new Error(`Browser command failed: ${args.join(' ').slice(0, 120)}: ${result.stdout}${result.stderr}`);
	return result.stdout ?? '';
}
const value = (script) => { let parsed = JSON.parse(run('eval', `JSON.stringify(${script})`).trim()); if (typeof parsed === 'string') { try { parsed = JSON.parse(parsed); } catch { /* plain text */ } } return parsed; };
function assert(condition, message) { if (!condition) throw new Error(message); }
const unsaved = () => value(`document.querySelector('main[data-unsaved]').dataset.unsaved`);
const errorsIn = (scope) => value(`[...document.querySelectorAll('${scope} .field-error')].map((p) => p.textContent.trim())`);
const row = `[...document.querySelectorAll('.desk-table tbody tr')].find((r) => r.cells[0].textContent.trim() === ${JSON.stringify(desk)})`;
const gold = 'rgb(200, 145, 22)';

try {
	run('open', new URL('/login', origin).href);
	waitForLoginHydration(run);
	const login = run('snapshot', '-i');
	const field = (label) => `@${login.split('\n').find((line) => line.includes(label)).match(/\bref=(e\d+)\]/)[1]}`;
	run('fill', field('textbox "Email"'), process.env.SAFAR_UI_ADMIN_EMAIL);
	run('fill', field('textbox "Kata sandi"'), process.env.SAFAR_UI_ADMIN_PASSWORD);
	run('click', field('button "Masuk"'));
	run('wait', '--url', '**/admin');
	run('set', 'viewport', '1440', '900');
	run('open', new URL('/admin/meja', origin).href);
	run('wait', '.desk-table');
	// Typing into the new desk field marks the page once it is interactive.
	run('fill', '.desk-form input[name=label]', 'x');
	run('wait', '--fn', `document.querySelector('main').dataset.unsaved === 'true'`);
	run('fill', '.desk-form input[name=label]', '');
	assert(unsaved() === 'false', 'Emptying the field should clear the unsaved mark');

	// Usage column and the developer file path gone from the device text.
	const info = value(`(() => { const r = ${row}; return { headers: [...document.querySelectorAll('.desk-table th')].map((th) => th.textContent.trim()), usage: r.cells[2].innerText.replace(/\\s+/g, ' ').trim(), serving: r.cells[2].textContent.includes('Melayani hari ini'), rename: r.querySelector('button[id^=rename-button]').disabled, readme: document.body.textContent.includes('README') }; })()`);
	assert(JSON.stringify(info.headers) === JSON.stringify(['Meja', 'Tablet pelanggan', 'Pemakaian', 'Tindakan']), `Desk columns wrong: ${info.headers}`);
	assert(/Dipilih .+|Belum dipilih CS/.test(info.usage) && !info.readme, `Usage or device text wrong: ${JSON.stringify(info)}`);
	assert(info.rename === info.serving, 'Rename must be blocked exactly while the desk serves today');

	if (!info.serving) {
		// Rename: the field takes focus with its text selected; Escape cancels and returns focus; save is gold.
		run('eval', `${row}.querySelector('button[id^=rename-button]').click()`);
		run('wait', '.rename input[name=label]');
		const open = value(`(() => { const input = document.querySelector('.rename input[name=label]'); return { focus: document.activeElement === input, selected: input.selectionEnd - input.selectionStart === input.value.length, save: getComputedStyle([...document.querySelectorAll('.row-actions button')].find((b) => b.textContent.trim() === 'Simpan nama')).backgroundColor, hint: document.querySelector('.rename .hint').textContent }; })()`);
		assert(open.focus && open.selected && open.save === gold && open.hint.startsWith('Maksimal 40 karakter'), `Rename open wrong: ${JSON.stringify(open)}`);
		run('fill', '.rename input[name=label]', '');
		run('eval', `[...document.querySelectorAll('.row-actions button')].find((b) => b.textContent.trim() === 'Simpan nama').click()`);
		assert(JSON.stringify(errorsIn('.rename')) === JSON.stringify(['Isi nama meja.']) && unsaved() === 'true', 'Rename check or unsaved mark wrong');
		run('press', 'Escape');
		run('wait', '--fn', `!document.querySelector('.rename')`);
		const after = value(`({ focus: document.activeElement?.id ?? document.activeElement?.tagName, unsaved: document.querySelector('main').dataset.unsaved })`);
		assert(after.focus?.startsWith('rename-button-') && after.unsaved === 'false', `Escape did not cancel the rename cleanly: ${JSON.stringify(after)}`);
	}

	// New desk and new device: Indonesian checks with focus; the camera pair must be complete and use https.
	run('eval', `document.querySelector('.desk-form button').click()`);
	assert(JSON.stringify(errorsIn('.desk-form')) === JSON.stringify(['Isi nama meja.']) && value(`document.activeElement.name`) === 'label', 'New desk check wrong');
	run('fill', '.desk-form input[name=label]', '');
	const device = '.device-form.new';
	run('fill', `${device} input[name=cameraUrl]`, 'http://kamera');
	run('eval', `document.querySelector('${device} > button').click()`);
	assert(JSON.stringify(errorsIn(device)) === JSON.stringify(['Isi nama alat.', 'Pilih jenis alat.', 'Alamat server harus diawali https://, misalnya https://kamera.contoh.id (http://localhost hanya untuk uji di komputer pengembang).', 'Isi juga nama kamera, atau kosongkan alamat server.']), `New device checks wrong: ${JSON.stringify(errorsIn(device))}`);
	assert(value(`getComputedStyle(document.querySelector('${device} input[name=label]')).borderTopColor`) === 'rgb(180, 35, 24)', 'Invalid field border is not red');
	// Plain HTTP is accepted on localhost only, as on the server (UAT on the developer's computer).
	run('fill', `${device} input[name=cameraUrl]`, 'http://localhost:1984');
	run('fill', `${device} input[name=cameraStream]`, 'air2');
	run('eval', `document.querySelector('${device} > button').click()`);
	assert(JSON.stringify(errorsIn(device)) === JSON.stringify(['Isi nama alat.', 'Pilih jenis alat.']), `Localhost camera refused: ${JSON.stringify(errorsIn(device))}`);
	run('fill', `${device} input[name=cameraStream]`, '');
	run('fill', `${device} input[name=cameraUrl]`, '');
	assert(JSON.stringify(errorsIn(device)) === JSON.stringify(['Isi nama alat.', 'Pilih jenis alat.']), 'Emptying the camera pair should clear its errors');
	assert(value(`document.querySelector('${device} fieldset legend').textContent`) === 'Kamera (opsional)', 'Camera fields are not grouped');
	run('fill', `${device} input[name=label]`, '');
	assert(unsaved() === 'false', 'Unsaved mark stays after emptying the forms');

	// 390px: desks become cards without horizontal overflow.
	run('set', 'viewport', '390', '844');
	run('wait', '300');
	const narrow = value(`({ width: document.documentElement.scrollWidth, card: getComputedStyle(document.querySelector('.desk-table tbody tr')).display, head: getComputedStyle(document.querySelector('.desk-table thead')).display })`);
	assert(narrow.width <= 390 && narrow.card === 'grid' && narrow.head === 'none', `390px layout wrong: ${JSON.stringify(narrow)}`);
	console.log(`Desks page UI passed: usage column${info.serving ? ' (desk serving, rename blocked)' : ', rename focus, Escape and check'}, new desk and device checks with the camera pair, unsaved mark, 390px cards.`);
} finally {
	spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, 'close'], { windowsHide: true });
}
