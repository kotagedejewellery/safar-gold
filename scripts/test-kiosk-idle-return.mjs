// Browser test: a ticket left on the kiosk returns to the start by itself (60 s without a touch, then a 10 s countdown).
// Ticket issue and finish are answered by the browser, so no ticket is issued; the page clock is moved forward
// instead of waiting.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const base = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(base.hostname)) throw new Error('Loopback test server required');
const { SAFAR_UI_KIOSK_EMAIL: email, SAFAR_UI_KIOSK_PASSWORD: password } = process.env;
if (!email?.endsWith('@example.test') || !password) throw new Error('Synthetic kiosk account required');
const session = `safar-kiosk-idle-${randomUUID()}`;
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
const check = (expression, message) => { if (!run('eval', expression).includes('true')) throw new Error(message); };
// Moves the page clock forward and lets the one-second check run.
const advance = (seconds) => { run('eval', `window.__safarClock += ${seconds * 1000}; true`); run('wait', '1300'); };
try {
	run('open', 'about:blank');
	// Requests that could issue or finish a real ticket are answered by the browser from the start.
	run('network', 'route', '**/api/graphql', '--body', JSON.stringify({ data: { issueKioskTicket: { lane: 'lm', number: 31, service_date: '2026-12-14', status: 'waiting' } } }));
	run('network', 'route', '**/kios/request', '--body', '{}');
	run('open', new URL('/login', base).href); waitForLoginHydration(run);
	let snapshot = run('snapshot', '-i');
	run('fill', ref(snapshot, 'textbox "Email"'), email); run('fill', ref(snapshot, 'textbox "Kata sandi"'), password);
	run('click', ref(snapshot, 'button "Masuk"')); run('wait', '--url', '**/kios'); run('wait', '--text', 'Ambil nomor antrean');
	check('document.title === "Kios antrean | Safar Gold"', 'Kiosk title not updated');
	run('eval', `window.__safarClock = 0; { const real = Date.now; Date.now = () => real() + window.__safarClock; } true`);
	run('eval', `window.__safarFinish = 0; { const original = window.fetch; window.fetch = function (input) { if (String(input).endsWith('/kios/request')) window.__safarFinish++; return original.apply(this, arguments); }; } true`);
	run('set', 'viewport', '1024', '600');
	snapshot = run('snapshot', '-i'); run('click', ref(snapshot, 'button "Ambil nomor Jual Beli Logam Mulia"')); run('wait', '#call-name'); run('fill', '#call-name', 'Bu Uji'); run('press', 'Enter'); run('wait', '--text', 'LM-031');
	check('!!document.querySelector(".ticket-instruction svg")', 'Waiting ticket lost its instruction icon');

	advance(55);
	check('!document.querySelector(".print-help.returning") && document.querySelector(".print-help").textContent.includes("Tekan Selesai")', 'Countdown started before a minute without a touch');
	advance(7);
	check('/Kembali ke layar awal dalam \\d+ detik/.test(document.querySelector(".print-help.returning")?.textContent ?? "")', 'Countdown missing after a minute without a touch');
	check('document.documentElement.scrollHeight <= innerHeight && document.querySelector(".actions").getBoundingClientRect().bottom <= innerHeight', 'Countdown pushes the ticket actions off a 1024x600 screen');
	snapshot = run('snapshot', '-i'); run('click', ref(snapshot, 'button "Tetap di sini"'));
	run('wait', '1300');
	check('!document.querySelector(".print-help.returning") && document.querySelector(".number").textContent === "LM-031"', '"Tetap di sini" did not keep the ticket');

	// Any touch restarts the minute.
	advance(62);
	check('!!document.querySelector(".print-help.returning")', 'Countdown missing on the second wait');
	run('mouse', 'move', '20', '590'); run('mouse', 'down'); run('mouse', 'up'); run('wait', '1300');
	check('!document.querySelector(".print-help.returning")', 'A touch did not stop the countdown');

	// The staff dialog pauses the countdown.
	snapshot = run('snapshot', '-i'); run('click', ref(snapshot, 'button "Petugas"'));
	advance(75);
	check('document.querySelector("dialog").open && document.querySelector(".number")?.textContent === "LM-031" && window.__safarFinish === 0', 'Kiosk returned while the staff dialog was open');
	run('press', 'Escape');

	// Left alone, the kiosk runs Selesai and shows the start screen.
	advance(62);
	check('!!document.querySelector(".print-help.returning")', 'Countdown missing before the return');
	advance(10);
	run('wait', '--text', 'Ambil nomor antrean');
	check('window.__safarFinish === 1 && localStorage.getItem("safar-kiosk-ticket-pending") === null', 'Automatic return did not finish the ticket');
	console.log('Kiosk idle return passed: no countdown before a minute, ten-second countdown that fits 1024x600, "Tetap di sini", touch reset, paused by the staff dialog, automatic Selesai.');
} finally {
	try { run('eval', 'localStorage.removeItem("safar-kiosk-ticket-pending"); sessionStorage.removeItem("safar-kiosk-ticket-pending"); true'); } catch { /* page closed */ }
	try { run('close'); } catch { /* already closed */ }
}
