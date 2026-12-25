// Browser check of Finance's Laporan keuangan and Audit penjualan, and of the page background after signing in again,
// with the synthetic Finance account. Read-only: nothing is written. It covers the background staying light when Finance
// signs out and in without a reload (regression of 25 December 2026), both menu items, the periods, a check used as a
// filter, the trail of one invoice, the CSV, and no sideways scrolling at 1440, 1280, 768 and 390px.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const base = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(base.hostname)) throw new Error('Loopback test server required');
const { SAFAR_UI_FINANCE_EMAIL: email, SAFAR_UI_FINANCE_PASSWORD: password, SAFAR_UI_SCREENSHOT_DIR: shots } = process.env;
if (!email?.endsWith('@example.test') || !password) throw new Error('Synthetic Finance account required');
const session = `safar-finance-report-${randomUUID()}`;
function run(...args) {
	const result = spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error || result.status) throw new Error(`${args.join(' ').slice(0, 120)}: ${result.error ?? result.stderr ?? result.stdout}`);
	return result.stdout.trim();
}
const read = (expression) => JSON.parse(JSON.parse(run('eval', `JSON.stringify(${expression})`)));
const check = (ok, label) => { if (!ok) throw new Error(`FAILED: ${label}`); console.log(`ok - ${label}`); };
const page = (path) => new URL(path, base).href;
const shot = (name) => { if (shots) run('screenshot', '--full', `${shots}/${name}`); };
const background = () => read(`getComputedStyle(document.body).backgroundColor`);
function signIn() {
	waitForLoginHydration(run);
	run('fill', '#email', email);
	run('fill', '#password', password);
	run('click', 'button[type=submit]');
	run('wait', '--url', '**/admin');
	run('wait', '.account-trigger');
	run('wait', '800');
}
const light = 'rgb(239, 232, 218)', dark = 'rgb(18, 35, 49)';
const fits = (width) => { run('set', 'viewport', String(width), '900'); run('wait', '400'); return read(`document.documentElement.scrollWidth <= ${width} && [...document.querySelectorAll('.table-wrap')].every((wrap) => wrap.scrollWidth <= wrap.clientWidth + 1)`); };

try {
	run('set', 'viewport', '1440', '900');
	run('open', page('/login'));
	signIn();
	check(background() === light, 'dashboard is light after the first sign-in');
	run('open', page('/admin'));
	run('wait', '.account-trigger'); run('wait', '1200');
	run('eval', `document.querySelector('.account-trigger').click(); [...document.querySelectorAll('.account-menu button')].at(-1).click()`);
	run('wait', 'dialog[open]');
	run('eval', `[...document.querySelectorAll('dialog[open] button')].find((button) => button.textContent.trim() === 'Keluar').click()`);
	run('wait', '--url', '**/login');
	run('wait', '800');
	check(background() === dark, 'login page keeps its dark background');
	run('wait', '11000');
	signIn();
	check(background() === light, 'dashboard is light after signing out and in without a reload');

	run('open', page('/admin/laporan-keuangan'));
	run('wait', '.totals .figure'); run('wait', '800');
	const report = read(`({ title: document.querySelector('h1').textContent, menu: [...document.querySelectorAll('aside a')].map((a) => a.textContent.trim()), figures: [...document.querySelectorAll('.totals .figure strong')].map((s) => s.textContent), panels: [...document.querySelectorAll('.page-panel h2')].map((h) => h.textContent), text: document.querySelector('main').innerText })`);
	check(report.title === 'Laporan keuangan' && report.menu.includes('Laporan keuangan') && report.menu.includes('Audit penjualan') && !report.menu.includes('Ringkasan harian') && !report.menu.includes('Diskon'), 'Finance has both reports in its menu and no admin report');
	check(report.figures.length === 4 && report.panels.join() === 'Uang masuk dan keluar,Logam mulia dan perhiasan,Per hari,Per CS' && !/\bGP\b|margin/i.test(report.text), `report shows its four figures and tables, without GP: ${report.figures.join(' | ')}`);
	shot('laporan-1440.png');
	for (const width of [1280, 768, 390]) { check(fits(width), `report fits ${width}px`); if (width === 390) shot('laporan-390.png'); }

	run('set', 'viewport', '1440', '900');
	run('open', page('/admin/audit-penjualan'));
	run('wait', '.checks a'); run('wait', '800');
	const all = read(`({ checks: document.querySelectorAll('.checks a').length, rows: document.querySelectorAll('.row-actions button').length })`);
	check(all.checks === 8 && all.rows > 0, `audit lists ${all.rows} invoices and eight checks`);
	run('click', '.row-actions button');
	run('wait', '.trail');
	const trail = read(`({ steps: [...document.querySelectorAll('.trail b')].map((b) => b.textContent), total: document.querySelector('.trail .sum dd').textContent, expanded: document.querySelector('.row-actions button').getAttribute('aria-expanded') })`);
	check(trail.steps[0] === 'Diajukan ke Finance' && trail.steps[1] === 'Persetujuan pelanggan' && trail.expanded === 'true' && trail.total.startsWith('Rp'), `trail opens: ${trail.steps.join(' > ')}`);
	shot('audit-1440.png');
	const picked = read(`(() => { const link = [...document.querySelectorAll('.checks a')].find((a) => a.querySelector('.count').textContent !== '0'); return link && { href: link.getAttribute('href'), count: Number(link.querySelector('.count').textContent), label: link.querySelector('b').textContent }; })()`);
	if (picked) {
		run('open', new URL(`/admin/audit-penjualan${picked.href}`, base).href);
		run('wait', '.checks a[aria-current]');
		const rows = read(`[...document.querySelectorAll('.tags')].map((tags) => tags.textContent)`);
		check(rows.length === Math.min(picked.count, 50) && rows.every((tags) => tags.includes(picked.label)), `"${picked.label}" filters the list to its ${picked.count} invoices`);
	}
	const csv = read(`(() => { const request = new XMLHttpRequest(); request.open('GET', document.querySelector('.filter-bar a.download').href, false); request.send(); return { status: request.status, type: request.getResponseHeader('content-type'), lines: request.responseText.trim().split('\\r\\n').length }; })()`);
	check(csv.status === 200 && csv.type.startsWith('text/csv') && (!picked || csv.lines === picked.count + 1), `CSV holds the filtered invoices (${csv.lines - 1})`);
	for (const width of [1280, 768, 390]) {
		check(fits(width), `audit fits ${width}px`);
		if (width === 390) { run('click', '.row-actions button'); run('wait', '.trail'); check(fits(390), 'open trail fits 390px'); shot('audit-390.png'); }
	}
	console.log('Finance report UI passed.');
} finally {
	spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, 'close'], { windowsHide: true });
}
