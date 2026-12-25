// Browser test of the Finance alarm (owner, 2026-12-24) on the admin layout, with the synthetic Finance account:
// - the first click on the page reaches what was clicked (the activation banner leaves only after it: regression of a
//   first click on "Konfirmasi" that was swallowed when the banner disappeared under the pointer);
// - the alarm toggle is on by default and the tab title counts the waiting payments;
// - a request arriving as new rings (two-tone tones counted), rings again after 20 seconds, stops when the request is
//   opened on Pembayaran or marked seen, and the per-device off switch survives a reload.
// Nothing is written: a waiting request is hidden from, then shown to, the layout's poll by wrapping window.fetch, so
// it arrives as new. It needs at least one waiting payment request in the database.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const base = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(base.hostname)) throw new Error('Loopback test server required');
const { SAFAR_UI_FINANCE_EMAIL: email, SAFAR_UI_FINANCE_PASSWORD: password } = process.env;
if (!email?.endsWith('@example.test') || !password) throw new Error('Synthetic Finance account required');
const shots = process.env.SAFAR_UI_SCREENSHOT_DIR;
const session = `safar-finance-alarm-${randomUUID()}`;
function run(...args) {
	const result = spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error || result.status) throw new Error(`${args[0]}: ${result.error ?? result.stderr ?? result.stdout}`);
	return result.stdout.trim();
}
const read = (expression) => JSON.parse(JSON.parse(run('eval', `JSON.stringify(${expression})`)));
const check = (ok, label) => { if (!ok) throw new Error(`FAILED: ${label}`); console.log(`ok - ${label}`); };
const state = () => read(`({ title: document.title, fresh: document.querySelector('.alarm-notice.fresh')?.textContent ?? null, idle: !!document.querySelector('.alarm-notice:not(.fresh)'), tones: window.__tones ?? 0, toggle: document.querySelector('.alarm-toggle')?.getAttribute('aria-pressed') ?? null })`);
const page = (path) => new URL(path, base).href;
const shot = (name) => { if (shots) run('screenshot', `${shots}/${name}`); };

try {
	run('set', 'viewport', '1440', '900');
	run('open', page('/login'));
	waitForLoginHydration(run);
	run('fill', '#email', email);
	run('fill', '#password', password);
	run('click', 'button[type=submit]');
	run('wait', '--url', '**/admin');
	run('open', page('/admin/pembayaran'));
	run('wait', '.alarm-notice');
	run('wait', 'table.pay-table tbody tr');
	run('wait', '3000');
	let s = state();
	check(s.toggle === 'true', 'alarm toggle shows on by default');
	check(s.idle, 'banner asks to turn the alarm on before any click');
	check(/^\(\d+\) /.test(s.title), `tab title counts waiting payments: ${s.title}`);
	// The first click on the page, on a row's action, opens that request although the banner then disappears.
	const clicked = read(`document.querySelector('table.pay-table tbody tr:first-child .row-actions button').getAttribute('aria-label').split(' ').pop()`);
	run('click', 'table.pay-table tbody tr:first-child .row-actions button');
	run('wait', '1500');
	check(read(`document.querySelector('dialog.sheet').open && document.querySelector('dialog.sheet').innerText.includes(${JSON.stringify(clicked)})`), `the first click on the page opens the clicked request ${clicked}`);
	check(!state().idle, 'activation banner gone after that first click');
	run('press', 'Escape');
	run('wait', '500');

	// Count the tones and pick one waiting request to hide, then reveal.
	const target = JSON.parse(JSON.parse(run('eval', `(async () => { const r = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: '{ financePayments(status: "pending") { requests { id invoice_number } } }' }) }); return JSON.stringify((await r.json()).data.financePayments.requests[0] ?? null); })()`)));
	check(target?.id, `waiting request used: ${target?.invoice_number}`);
	run('open', page('/admin'));
	// A full load resets the page: the wrapper is set again, after a click that lets the alarm sound.
	run('wait', '.alarm-notice');
	read(`(() => { const make = AudioContext.prototype.createOscillator; AudioContext.prototype.createOscillator = function () { window.__tones = (window.__tones ?? 0) + 1; return make.call(this); };
		window.__hide = ${JSON.stringify(target.id)}; const real = window.fetch;
		window.fetch = async (input, init) => { const response = await real(input, init); if (!window.__hide || !String(init?.body ?? '').includes('financePayments(status: \\\\"pending\\\\")')) return response;
			const body = await response.json(); body.data.financePayments.requests = body.data.financePayments.requests.filter((r) => r.id !== window.__hide); return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } }); };
		return 'patched'; })()`);
	run('click', '.alarm-notice:not(.fresh) button');
	run('wait', '800');
	check(!state().idle, '"Aktifkan alarm" turns the sound on');
	run('wait', '11000'); // a poll without the request
	read(`(() => { window.__hide = null; return 'shown'; })()`);
	run('wait', '11000'); // the next poll sees it as new
	s = state();
	check(s.fresh?.includes('1 pembayaran baru'), `new request banner: ${s.fresh}`);
	check(s.tones >= 8, `alarm rang: ${s.tones} tones`);
	shot('finance-alarm-fresh.png');
	run('wait', '20500');
	const before = s.tones; s = state();
	check(s.tones >= before + 8, `alarm rang again after 20 s: ${s.tones} tones`);
	// Opening the request on Pembayaran stops it.
	run('click', '.alarm-notice.fresh a');
	run('wait', '--url', '**/admin/pembayaran');
	run('wait', '2500');
	check(/^\(\d+\) .*Pembayaran/i.test(state().title), `title kept after client navigation: ${state().title}`);
	run('click', `button[aria-label$="${target.invoice_number}"]`);
	run('wait', '1500');
	s = state();
	check(s.fresh === null, 'opening the request clears the new-request banner');
	const quiet = s.tones;
	run('press', 'Escape');
	run('wait', '21000');
	check(state().tones === quiet, 'no more alarm after the request was opened');
	// Marked seen, then the per-device switch.
	read(`(() => { window.__hide = ${JSON.stringify(target.id)}; return 'hidden'; })()`);
	run('wait', '11000');
	read(`(() => { window.__hide = null; return 'shown'; })()`);
	run('wait', '11000');
	check(state().fresh?.includes('1 pembayaran baru'), 'request arrives again');
	run('click', '.alarm-notice.fresh button');
	run('wait', '500');
	check(state().fresh === null, '"Tandai sudah dilihat" clears the banner');
	run('click', '.alarm-toggle');
	run('wait', '300');
	check(state().toggle === 'false', 'alarm can be switched off');
	run('open', page('/admin'));
	run('wait', '2500');
	s = state();
	check(s.toggle === 'false' && !s.idle, 'off is kept on this device after reload, without the activation banner');
	run('click', '.alarm-toggle');
	run('wait', '500');
	check(state().toggle === 'true', 'alarm switched back on');
	console.log('Finance alarm UI passed: first click reaches its target, ringing, repeat, opened, marked seen and the kept switch.');
} finally { try { run('close'); } catch { /* already closed */ } }
