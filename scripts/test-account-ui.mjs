// Browser check for Akun saya (/admin/akun) with the synthetic CS account. The password is never changed: the one
// real request carries a wrong current password, which the server rejects, and the successful save is answered
// with a browser-only response. Covers the profile card, the username hint for password managers, Indonesian
// field errors with focus, the name saved and put back, a new email refused without the right password, the character count and match mark, the "must differ" rule, and the 390px layout.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const origin = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(origin.hostname)) throw new Error('Loopback test server required');
if (!process.env.SAFAR_UI_CS_EMAIL?.endsWith('@example.test')) throw new Error('Synthetic CS account required');
const session = `safar-account-${randomUUID()}`;
function run(...args) {
	const result = spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error) throw result.error;
	if (result.status !== 0) throw new Error(`Browser command failed: ${args.join(' ').slice(0, 120)}: ${result.stdout}${result.stderr}`);
	return result.stdout ?? '';
}
const value = (script) => { let parsed = JSON.parse(run('eval', `JSON.stringify(${script})`).trim()); if (typeof parsed === 'string') { try { parsed = JSON.parse(parsed); } catch { /* plain text */ } } return parsed; };
function assert(condition, message) { if (!condition) throw new Error(message); }
const current = '#account-current-password';
const next = '#account-new-password';
const confirm = '#account-confirm-password';
const submit = () => run('eval', `document.querySelector('#keamanan button[type=submit]').click()`);
const state = () => value(`({ focus: document.activeElement?.id, hint: document.querySelector('#account-new-hint')?.textContent.trim(), errors: [...document.querySelectorAll('.field-error')].map((p) => p.textContent.trim()), invalid: [...document.querySelectorAll('#keamanan input[aria-invalid=true]')].map((i) => i.id), match: document.querySelector('.match')?.textContent.trim(), status: document.querySelector('#keamanan [role=status], #keamanan [role=alert]')?.textContent.trim() })`);

try {
	run('open', new URL('/login', origin).href);
	waitForLoginHydration(run);
	const login = run('snapshot', '-i');
	const field = (label) => `@${login.split('\n').find((line) => line.includes(label)).match(/\bref=(e\d+)\]/)[1]}`;
	run('fill', field('textbox "Email"'), process.env.SAFAR_UI_CS_EMAIL);
	run('fill', field('textbox "Kata sandi"'), process.env.SAFAR_UI_CS_PASSWORD);
	run('click', field('button "Masuk"'));
	run('wait', '--url', '**/admin');
	run('set', 'viewport', '1440', '900');
	run('open', new URL('/admin/akun', origin).href);
	run('wait', next);
	// The live count proves the page is interactive before anything is submitted.
	run('fill', next, 'abcde');
	run('wait', '--fn', `document.querySelector('#account-new-hint').textContent.trim() === '5 / minimal 12 karakter'`);
	run('fill', next, '');

	// Profile beside the password form, with the signed-in email also given to password managers.
	const profile = value(`(() => { const form = document.querySelector('#keamanan').getBoundingClientRect(); const box = document.querySelector('#profil').getBoundingClientRect(); const user = document.querySelector('#keamanan input[autocomplete=username]'); return { beside: box.left >= form.right, name: document.querySelector('#account-name').value, email: document.querySelector('#account-email').value, role: document.querySelector('#profil .note').textContent, password: !!document.querySelector('#account-email-password'), save: document.querySelector('#profil button[type=submit]').disabled, username: user?.value, hidden: user?.hidden }; })()`);
	assert(profile.beside && profile.name && profile.email === process.env.SAFAR_UI_CS_EMAIL && profile.role === 'Peran: Customer Service' && !profile.password && profile.save, `Profile wrong: ${JSON.stringify(profile)}`);
	assert(profile.username === process.env.SAFAR_UI_CS_EMAIL && profile.hidden, 'Username hint for password managers missing');

	// The name saves on its own and shows in the header at once; it is put back afterwards.
	const saveProfile = () => run('eval', `document.querySelector('#profil button[type=submit]').click()`);
	const saved = () => run('wait', '--fn', `document.querySelector('#profil [role=status]')?.textContent === 'Profil disimpan.'`);
	run('fill', '#account-name', `${profile.name} Uji`);
	saveProfile(); saved();
	assert(value(`document.querySelector('.account-trigger').getAttribute('aria-label')`) === `Menu akun ${profile.name} Uji`, 'New name not shown in the header');
	run('fill', '#account-name', profile.name);
	saveProfile();
	run('wait', '--fn', `document.querySelector('.account-trigger').getAttribute('aria-label') === ${JSON.stringify(`Menu akun ${profile.name}`)}`);

	// A new email asks for the current password; a wrong one is named on its field and nothing changes.
	run('fill', '#account-email', 'bukan-email');
	saveProfile();
	assert(value(`({ focus: document.activeElement.id, text: document.querySelector('#account-email-error').textContent })`).focus === 'account-email', 'Invalid email not focused');
	run('fill', '#account-email', 'cs-email-baru@example.test');
	saveProfile();
	assert(value(`document.activeElement.id`) === 'account-email-password' && value(`document.querySelector('#account-email-password-error').textContent`) === 'Isi kata sandi saat ini untuk mengganti email.', 'Password not asked for the new email');
	run('fill', '#account-email-password', 'contoh-sandi-keliru-01');
	saveProfile();
	run('wait', '--fn', `document.querySelector('#account-email-password-error')?.textContent === 'Kata sandi saat ini salah.'`);
	run('fill', '#account-email', process.env.SAFAR_UI_CS_EMAIL);
	run('wait', '--fn', `!document.querySelector('#account-email-password') && document.querySelector('#profil button[type=submit]').disabled`);

	// Empty save: Indonesian errors under the fields, focus on the first one, no browser bubble.
	submit();
	let seen = state();
	assert(value(`getComputedStyle(document.querySelector('${current}')).borderTopColor`) === 'rgb(180, 35, 24)', 'Invalid field border is not red');
	assert(seen.focus === 'account-current-password' && JSON.stringify(seen.errors) === JSON.stringify(['Isi kata sandi saat ini.', 'Isi kata sandi baru.', 'Ulangi kata sandi baru.']) && seen.invalid.length === 3, `Empty save wrong: ${JSON.stringify(seen)}`);

	// Too short, then equal to the current password.
	run('fill', current, 'contoh-sandi-keliru-01');
	run('fill', next, 'pendek');
	submit();
	seen = state();
	assert(seen.focus === 'account-new-password' && seen.hint === 'Kata sandi baru minimal 12 karakter, baru 6 karakter.', `Short password wrong: ${JSON.stringify(seen)}`);
	run('fill', next, 'contoh-sandi-keliru-01');
	assert(state().hint === 'Kata sandi baru harus berbeda dari kata sandi saat ini.', 'Same-as-current rule missing');

	// Confirmation mismatch, then the match mark.
	run('fill', next, 'contoh-sandi-baru-0001');
	run('fill', confirm, 'contoh-sandi-baru-0002');
	seen = state();
	assert(seen.errors.includes('Konfirmasi tidak cocok dengan kata sandi baru.') && seen.hint === '22 / minimal 12 karakter', `Mismatch wrong: ${JSON.stringify(seen)}`);
	run('fill', confirm, 'contoh-sandi-baru-0001');
	seen = state();
	assert(seen.match === '✓ Cocok' && seen.errors.length === 0 && seen.invalid.length === 0, `Match wrong: ${JSON.stringify(seen)}`);

	// A wrong current password is rejected by the server and named on its field; editing it clears the error.
	submit();
	run('wait', '--fn', `document.querySelector('#account-current-error')?.textContent === 'Kata sandi saat ini salah.'`);
	run('wait', '--fn', `document.activeElement?.id === 'account-current-password'`);
	assert(!value(`document.querySelector('${current}').disabled`), 'Fields stayed disabled after the rejection');
	run('fill', current, 'contoh-sandi-lain-01');
	assert(!state().errors.length, 'Current password error did not clear after editing');

	// Successful save, answered by the browser only: fields locked while saving, then emptied with the message.
	run('network', 'route', '**/api/auth/change-password', '--body', '{"status":true}');
	submit();
	run('wait', '--fn', `document.querySelector('#keamanan [role=status]')?.textContent.includes('berhasil')`);
	assert(value(`[...document.querySelectorAll('#keamanan input:not([hidden])')].every((i) => i.value === '' && !i.disabled)`), 'Fields not emptied after success');
	run('network', 'unroute');

	// 390px: the profile drops below the form without horizontal overflow.
	run('set', 'viewport', '390', '844');
	run('wait', '300');
	const narrow = value(`({ width: document.documentElement.scrollWidth, below: document.querySelector('#profil').getBoundingClientRect().top > document.querySelector('#keamanan').getBoundingClientRect().bottom })`);
	assert(narrow.width <= 390 && narrow.below, `390px layout wrong: ${JSON.stringify(narrow)}`);
	console.log('Account UI passed: profile beside the form, name saved and restored, email change guarded by the password, username hint, Indonesian field errors with focus, count, must-differ rule, match mark, wrong current password from the server, mocked success, 390px.');
} finally {
	spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, 'close'], { windowsHide: true });
}
