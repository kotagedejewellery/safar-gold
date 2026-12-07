import { spawnSync } from 'node:child_process';
import { waitForLoginHydration } from './ui-login-hydration.mjs';
import { randomUUID } from 'node:crypto';

const base = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(base.hostname)) throw new Error('Loopback test server required');
const session = `safar-login-ui-${randomUUID()}`;
function run(...args) {
	const result = spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error || result.status) throw new Error(`${args[0]}: ${result.error ?? result.stderr ?? result.stdout}`);
	return result.stdout;
}
function check(expression, message) {
	if (!run('eval', expression).trim().includes('true')) throw new Error(message);
}
// On a cold dev server (CI) client modules can still be compiling after the page renders. Before hydration the
// password toggle and the JavaScript sign-in handler do nothing, so wait until the toggle reacts, then restore it.
try {
	// Before hydration the submit button must be disabled, so Enter cannot post to the raw auth API.
	// Block every script (production /_app/immutable/*.js and Vite dev modules) so the page cannot hydrate.
	for (const pattern of ['**/*.js', '**/*.js?*', '**/*.svelte?*', '**/*.ts?*', '**/*.ts']) run('network', 'route', pattern, '--abort');
	run('open', new URL('/login', base).href);
	run('wait', '.submit');
	run('wait', '2000');
	if (!run('eval', 'document.querySelector(".submit").disabled').includes('true')) throw new Error('Login must stay disabled until the page hydrates');
	run('network', 'unroute');
	run('open', new URL('/login', base).href);
	waitForLoginHydration(run);
	if (!run('eval', 'document.querySelector(".submit").disabled').includes('false')) throw new Error('Login must be enabled after hydration');
	run('snapshot', '-i');
	for (const [width, height, compact] of [[1920, 1080, false], [768, 1024, true], [320, 568, true], [901, 400, true]]) {
		run('set', 'viewport', String(width), String(height));
		check(`document.documentElement.scrollWidth <= innerWidth && (getComputedStyle(document.querySelector('.identity-content')).display === 'none') === ${compact}`, `Login layout failed at ${width}x${height}`);
		check('document.querySelector(".password-toggle").offsetWidth >= 44 && document.querySelector(".password-toggle").offsetHeight >= 44', 'Password control is too small');
	}
	run('set', 'viewport', '1280', '800');
	run('eval', 'document.body.style.zoom = "2"');
	check('document.documentElement.scrollWidth <= innerWidth && document.querySelector("button[type=submit]").getBoundingClientRect().width > 0', 'Login overflows at 200% content zoom');
	run('eval', 'document.body.style.zoom = ""');
	run('set', 'viewport', '320', '568');
	run('fill', '#password', 'synthetic-password');
	check('document.querySelector("#password").type === "password"', 'Password should be hidden initially');
	run('focus', '#password'); run('press', 'Tab');
	check('document.activeElement?.getAttribute("aria-label") === "Tampilkan kata sandi"', 'Password toggle is not keyboard reachable');
	run('press', 'Space'); run('snapshot', '-i');
	check('document.querySelector("#password").type === "text" && document.querySelector("#password").value === "synthetic-password"', 'Password reveal failed');
	run('press', 'Space'); run('snapshot', '-i');
	check('document.querySelector("#password").type === "password" && document.querySelector("#password").value === "synthetic-password"', 'Password hide failed');
	run('fill', '#email', 'login-ui@example.test');
	run('eval', `window.__status = 401; window.fetch = async (input) => { if (!String(input).endsWith('/api/auth/sign-in/email')) throw new Error('Unexpected request'); if (window.__status === 0) throw new Error('Offline'); return new Response('{}', { status: window.__status }); }`);
	for (const [status, text] of [[401, 'Email atau kata sandi tidak sesuai'], [429, 'Terlalu banyak percobaan'], [500, 'Layanan masuk sedang bermasalah'], [0, 'Tidak dapat terhubung']]) {
		run('eval', `window.__status = ${status}`);
		run('click', 'button[type=submit]');
		run('wait', '--text', text);
		run('snapshot', '-i');
		check('!!document.querySelector("[role=alert]") && !document.querySelector("button[type=submit]").disabled', `Error ${status} was not recoverable`);
	}
	console.log('Login UI passed: responsive layout, keyboard password control and error states.');
} finally { try { run('close'); } catch {} }
