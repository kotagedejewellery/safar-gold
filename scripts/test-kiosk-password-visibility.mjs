import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const base = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4181');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(base.hostname)) throw new Error('Loopback server required');
const { SAFAR_UI_KIOSK_EMAIL: email, SAFAR_UI_KIOSK_PASSWORD: password } = process.env;
if (!email?.endsWith('@example.test') || !password) throw new Error('Synthetic kiosk account required');
const session = `safar-kiosk-visibility-${randomUUID()}`;
function run(...args) {
	const result = spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error || result.status) throw new Error(`${args[0]}: ${result.error ?? result.stderr ?? result.stdout}`);
	return result.stdout;
}
function ref(snapshot, label) {
	const match = snapshot.split('\n').find(line => line.includes(label))?.match(/\bref=(e\d+)\]/);
	if (!match) throw new Error(`Missing ${label}`);
	return `@${match[1]}`;
}
function check(expression, message) { if (!run('eval', expression).includes('true')) throw new Error(message); }
try {
	run('open', new URL('/login', base).href); waitForLoginHydration(run); let snapshot = run('snapshot', '-i');
	run('fill', ref(snapshot, 'textbox "Email"'), email); run('fill', ref(snapshot, 'textbox "Kata sandi"'), password);
	run('click', ref(snapshot, 'button "Masuk"')); run('wait', '--url', '**/kios'); run('wait', '--text', 'Ambil nomor antrean');
	snapshot = run('snapshot', '-i'); run('click', ref(snapshot, 'button "Petugas"')); snapshot = run('snapshot', '-i');
	check('!!document.querySelector(".password-toggle svg[aria-hidden=true]")', 'Password icon missing');
	check('document.querySelector("#kiosk-password").type === "password"', 'Password is not hidden initially');
	check('(() => { const input = document.querySelector("#kiosk-password").getBoundingClientRect(); const button = document.querySelector(".password-toggle").getBoundingClientRect(); return button.left >= input.left && button.right <= input.right && button.top >= input.top && button.bottom <= input.bottom; })()', 'Visibility control is not inside the input');
	run('set', 'viewport', '320', '640');
	check('(() => { const input = document.querySelector("#kiosk-password").getBoundingClientRect(); const button = document.querySelector(".password-toggle").getBoundingClientRect(); return input.width > 0 && button.width >= 44 && button.height >= 44 && button.right <= innerWidth; })()', 'Password controls do not fit or are too small');
	run('focus', '#kiosk-password'); run('press', 'Tab');
	check('document.activeElement?.getAttribute("aria-label") === "Tampilkan kata sandi"', 'Visibility control is not keyboard reachable');
	run('press', 'Space'); run('snapshot', '-i');
	check('document.querySelector("#kiosk-password").type === "text"', 'Keyboard cannot reveal password');
	run('press', 'Space'); snapshot = run('snapshot', '-i');
	run('fill', '#kiosk-password', 'synthetic-password'); run('click', ref(snapshot, 'button "Tampilkan kata sandi"'));
	snapshot = run('snapshot', '-i'); check('document.querySelector("#kiosk-password").type === "text" && document.querySelector("#kiosk-password").value === "synthetic-password"', 'Reveal lost the password');
	run('click', ref(snapshot, 'button "Sembunyikan kata sandi"')); snapshot = run('snapshot', '-i');
	check('document.querySelector("#kiosk-password").type === "password" && document.querySelector("#kiosk-password").value === "synthetic-password"', 'Hide lost the password');
	run('click', ref(snapshot, 'button "Tampilkan kata sandi"')); run('press', 'Escape'); snapshot = run('snapshot', '-i');
	run('click', ref(snapshot, 'button "Petugas"')); snapshot = run('snapshot', '-i');
	check('document.querySelector("#kiosk-password").type === "password" && document.querySelector("#kiosk-password").value === ""', 'Reopened dialog retained password or visibility');
	run('fill', '#kiosk-password', 'synthetic-password'); run('click', ref(snapshot, 'button "Tampilkan kata sandi"')); snapshot = run('snapshot', '-i');
	run('click', ref(snapshot, 'button "Batal"')); snapshot = run('snapshot', '-i'); run('click', ref(snapshot, 'button "Petugas"')); snapshot = run('snapshot', '-i');
	check('document.querySelector("#kiosk-password").type === "password" && document.querySelector("#kiosk-password").value === ""', 'Cancel retained password or visibility');
	run('fill', '#kiosk-password', 'synthetic-password'); run('click', ref(snapshot, 'button "Tampilkan kata sandi"')); snapshot = run('snapshot', '-i');
	run('network', 'route', '**/api/auth/kiosk-sign-out', '--abort'); run('click', ref(snapshot, 'button "Keluar dari kios"'));
	run('wait', '--text', 'Koneksi belum dapat dipastikan'); run('snapshot', '-i');
	check('document.querySelector("#kiosk-password").type === "password" && document.querySelector("#kiosk-password").value === ""', 'Failed submission retained password or visibility');
	console.log('Kiosk password visibility passed: toggle, value, Escape, reopen and failed submission.');
} finally { try { run('close'); } catch {} }
