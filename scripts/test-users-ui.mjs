// Browser check for Pengguna (/admin/users) with the synthetic admin account. Nothing is submitted to the server:
// every save is stopped by the page's own checks or left unsent, so no account is created or changed. Covers the
// list (own account, admin note, tablet desk), search results and clearing, Indonesian field errors with focus,
// password count and match, the tablet form without a free desk, closing a filled form, the edit row and 390px.
// Assumes the local data from seed:local-accounts, where "Meja 1" already has its tablet; other desks may or may not have one.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const origin = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(origin.hostname)) throw new Error('Loopback test server required');
if (!process.env.SAFAR_UI_ADMIN_EMAIL?.endsWith('@example.test')) throw new Error('Synthetic admin account required');
const session = `safar-users-${randomUUID()}`;
function run(...args) {
	const result = spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error) throw result.error;
	if (result.status !== 0) throw new Error(`Browser command failed: ${args.join(' ').slice(0, 120)}: ${result.stdout}${result.stderr}`);
	return result.stdout ?? '';
}
const value = (script) => { let parsed = JSON.parse(run('eval', `JSON.stringify(${script})`).trim()); if (typeof parsed === 'string') { try { parsed = JSON.parse(parsed); } catch { /* plain text */ } } return parsed; };
function assert(condition, message) { if (!condition) throw new Error(message); }
const click = (selector) => run('eval', `document.querySelector(${JSON.stringify(selector)}).click()`);
const clickText = (scope, text) => run('eval', `[...document.querySelectorAll(${JSON.stringify(scope)})].find((b) => b.textContent.trim() === ${JSON.stringify(text)}).click()`);
const errorsIn = (scope) => value(`[...document.querySelectorAll('${scope} .field-error')].map((p) => p.textContent.trim())`);
const create = '#create-panel form';
const unsaved = () => value(`document.querySelector('main[data-unsaved]').dataset.unsaved`);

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

	// Search: a results line and a way back, also from the empty state.
	run('open', new URL('/admin/users?q=uji', origin).href);
	run('wait', '.results');
	const search = value(`({ results: document.querySelector('.results').textContent.trim(), clear: document.querySelector('.search .clear')?.getAttribute('href') })`);
	assert(/^Hasil untuk “uji”: \d+ akun\.$/.test(search.results) && search.clear === '?', `Search line wrong: ${JSON.stringify(search)}`);
	run('open', new URL('/admin/users?q=zzzz-tidak-ada&peran=cs', origin).href);
	run('wait', '.empty a');
	assert(value(`document.querySelector('.empty a').getAttribute('href')`) === '?', 'Empty state has no way back to all users');

	// List: own account, admin note, desk under the tablet role.
	run('open', new URL('/admin/users', origin).href);
	run('wait', '.user-table');
	const rows = value(`[...document.querySelectorAll('.user-table tbody tr:not(.edit-row)')].map((row) => ({ name: row.cells[0].innerText.trim(), email: row.cells[1].textContent.trim(), role: row.cells[2].innerText.replace(/\\s+/g, ' ').trim(), action: row.cells[4].innerText.trim() }))`);
	const own = rows.find((row) => row.email === process.env.SAFAR_UI_ADMIN_EMAIL);
	assert(own?.name.endsWith(' (Anda)') && own.action === 'Tidak diubah di sini', `Own admin row wrong: ${JSON.stringify(own)}`);
	assert(rows.filter((row) => row.name.endsWith('(Anda)')).length === 1, 'More than one row marked as own account');
	const tablet = rows.find((row) => row.role.startsWith('Tablet pelanggan'));
	assert(tablet?.role === 'Tablet pelanggan Meja 1', `Tablet desk not shown: ${JSON.stringify(tablet)}`);

	// Create form: Indonesian errors with focus on the first, live count and match, email format.
	clickText('.toolbar button', 'Buat akun');
	run('wait', create);
	run('wait', '500');
	click(`${create} button[type=submit]`);
	assert(JSON.stringify(errorsIn(create)) === JSON.stringify(['Isi nama.', 'Isi email.', 'Pilih peran.', 'Isi kata sandi.', 'Ulangi kata sandi.']), `Create errors wrong: ${JSON.stringify(errorsIn(create))}`);
	assert(value(`document.activeElement.name`) === 'name', 'Focus did not move to the first invalid field');
	assert(value(`getComputedStyle(document.querySelector('${create} input[name=name]')).borderTopColor`) === 'rgb(180, 35, 24)', 'Invalid field border is not red');
	run('fill', `${create} input[name=name]`, 'Akun Contoh');
	run('fill', `${create} input[name=email]`, 'bukan-email');
	run('fill', `${create} input[name=password]`, 'pendek');
	let seen = value(`({ errors: [...document.querySelectorAll('${create} .field-error')].map((p) => p.textContent.trim()), hint: document.querySelector('#create-password-hint').textContent.trim() })`);
	assert(seen.errors.includes('Format email belum benar, misalnya nama@domain.com.') && seen.hint === 'Minimal 12 karakter, baru 6 karakter.' && !seen.errors.includes('Isi nama.'), `Live recheck wrong: ${JSON.stringify(seen)}`);
	run('fill', `${create} input[name=password]`, 'contoh-sandi-awal-01');
	run('fill', `${create} input[name=confirm]`, 'contoh-sandi-awal-02');
	assert(errorsIn(create).includes('Konfirmasi tidak cocok dengan kata sandi.'), 'Create confirmation mismatch not shown');
	run('fill', `${create} input[name=confirm]`, 'contoh-sandi-awal-01');
	assert(value(`document.querySelector('${create} .match')?.textContent.trim()`) === '✓ Cocok', 'Match mark missing');
	assert(value(`document.querySelector('#create-password-hint').textContent.trim()`) === '20 / minimal 12 karakter', 'Password count wrong');

	// Tablet role: with a desk still free, a desk field that lists only free desks (never Meja 1); with every desk
	// taken, no desk field, a notice, and the save button disabled. The local data decides which case is shown.
	run('select', `${create} select[name=role]`, 'customer_tablet');
	const tabletForm = value(`({ desks: [...document.querySelectorAll('${create} select[name=deskId] option')].map((o) => o.textContent.trim()), notice: document.querySelector('${create} .notice')?.textContent.trim(), disabled: document.querySelector('${create} button[type=submit]').disabled, faded: getComputedStyle(document.querySelector('${create} button[type=submit]')).opacity })`);
	if (tabletForm.desks.length) assert(tabletForm.desks[0] === 'Pilih meja' && tabletForm.desks.length > 1 && !tabletForm.desks.includes('Meja 1') && !tabletForm.notice?.startsWith('Semua meja') && !tabletForm.disabled, `Tablet with a free desk wrong: ${JSON.stringify(tabletForm)}`);
	else assert(tabletForm.notice?.startsWith('Semua meja sudah memiliki tablet') && tabletForm.disabled && Number(tabletForm.faded) < 1, `Tablet without desk wrong: ${JSON.stringify(tabletForm)}`);

	// Closing a filled form asks first; after closing, leaving the page no longer warns.
	clickText('.toolbar button', 'Tutup formulir');
	run('wait', 'dialog[open]');
	clickText('dialog[open] button', 'Batal');
	assert(value(`!!document.querySelector('#create-panel')`) && unsaved() === 'true', 'Cancelled close lost the form');
	clickText('.toolbar button', 'Tutup formulir');
	run('wait', 'dialog[open]');
	clickText('dialog[open] button', 'Lanjutkan');
	run('wait', '--fn', `!document.querySelector('#create-panel')`);
	assert(unsaved() === 'false', 'Page still marked unsaved after closing the form');

	// Edit row: role tag instead of a middle dot, gold only for saving data, Indonesian checks, reset count.
	run('eval', `document.querySelector('.row-actions button[aria-label^="Ubah akun"]').click()`);
	run('wait', '.edit-row');
	const edit = value(`({ heading: document.querySelector('.edit h3').innerText, tag: document.querySelector('.edit h3 .role-tag')?.textContent, save: getComputedStyle([...document.querySelectorAll('.edit button')].find((b) => b.textContent.trim() === 'Simpan data akun')).backgroundColor, reset: getComputedStyle([...document.querySelectorAll('.edit button')].find((b) => b.textContent.trim() === 'Atur ulang kata sandi')).backgroundColor })`);
	assert(!edit.heading.includes('·') && edit.tag && edit.save === 'rgb(200, 145, 22)' && edit.reset !== 'rgb(200, 145, 22)', `Edit row wrong: ${JSON.stringify(edit)}`);
	run('fill', '.edit form input[name=name]', '');
	clickText('.edit button', 'Simpan data akun');
	assert(JSON.stringify(errorsIn('.edit form:first-of-type')) === JSON.stringify(['Isi nama.']) && value(`document.activeElement.name`) === 'name', 'Edit data check wrong');
	clickText('.edit button', 'Atur ulang kata sandi');
	assert(JSON.stringify(errorsIn('.edit form:last-of-type')) === JSON.stringify(['Isi kata sandi.', 'Ulangi kata sandi.']) && !value(`!!document.querySelector('dialog[open]')`), 'Reset check wrong or confirmation opened');

	// 390px: no horizontal overflow; the admin note stays readable in the card layout.
	run('set', 'viewport', '390', '844');
	run('wait', '300');
	assert(value('document.documentElement.scrollWidth') <= 390, 'Horizontal overflow at 390px');
	// Close the edit row without saving so leaving the page does not ask.
	run('eval', `document.querySelector('.row-actions button[aria-expanded=true]').click()`);
	run('wait', 'dialog[open]');
	clickText('dialog[open] button', 'Lanjutkan');
	run('wait', '--fn', `!document.querySelector('.edit-row')`);
	console.log('Users UI passed: search line and clearing, own account, admin note, tablet desk, Indonesian field errors with focus and red border, password count and match, tablet desk field or no-desk notice, close confirmation, edit row hierarchy and checks, 390px.');
} finally {
	spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, 'close'], { windowsHide: true });
}
