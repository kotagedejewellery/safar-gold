// Browser test of Ringkasan harian with synthetic figures: turnover and its change from the day before, weights and
// price per gram, buybacks, cash difference, services, the cash-closing pill, the GP figures and the GP editor (read-back,
// check before saving, history, Escape; saving itself is covered by the server test), the 30-day chart (selected
// day marked and labelled, tooltip on keyboard focus, table view), the per-CS table, date navigation links, and no
// sideways scrolling with cards on narrow screens.
// The page's data is answered in the browser (SvelteKit's client data request), so the database is only read for login.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { stringify } from 'devalue'; // SvelteKit's own data encoding, installed with @sveltejs/kit
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const base = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(base.hostname)) throw new Error('Loopback test server required');
const { SAFAR_UI_ADMIN_EMAIL: email, SAFAR_UI_ADMIN_PASSWORD: password } = process.env;
if (!email?.endsWith('@example.test') || !password) throw new Error('Synthetic admin account required');
const session = `safar-daily-summary-${randomUUID()}`;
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
const text = (selector) => read(`document.querySelector(${JSON.stringify(selector)}).innerText.replace(/\\s+/g, ' ')`);
const has = (selector, expected) => { const actual = text(selector); if (!actual.includes(expected)) throw new Error(`${selector} missing "${expected}": ${actual}`); };

// 30 days ending 10 December 2026; the day before had Rp 2.000.000.
const day = '2026-12-10';
const trend = Array.from({ length: 30 }, (_, index) => {
	const date = new Date(Date.parse(`${day}T00:00:00Z`) - (29 - index) * 86400000).toISOString().slice(0, 10);
	const sales = index === 29 ? 8813000 : index === 28 ? 2000000 : index % 3 === 0 ? 0 : 1500000 + index * 100000;
	return { date, sales_count: sales ? 2 : 0, sales_total: String(sales), buyback_total: index % 4 ? '0' : '900000' };
});
const summary = {
	date: day,
	sales: { count: 2, total: '8813000', cash: '3813000', transfer: '5000000', items: 3, items_without_weight: 1, grams: '2.99', per_gram: '2613043' },
	buyback: { count: 1, total: '4500000', cash: '4500000', transfer: '0', items: 1, items_without_weight: 0, grams: '3.5', per_gram: '1285714' },
	net_cash: '-687000',
	by_cs: [
		{ id: 'cs-budi', name: 'Budi Santoso', sales_count: 1, sales_total: '5000000', buyback_count: 0, buyback_total: '0' },
		{ id: 'cs-rina', name: 'Rina Kusuma', sales_count: 1, sales_total: '3813000', buyback_count: 1, buyback_total: '4500000' }
	],
	trend,
	services: { completed: 3, cancelled: 1, cancel_reasons: [{ reason: 'Harga kurang sesuai', count: 1 }] },
	closing: { closed: false, closed_at: null, closed_by_name: null },
	pending_payments: 2,
	transactions: [
		{ id: '11111111-1111-4111-8111-111111111111', invoice_number: 'J-20261210-001', direction: 'receive', total: '3813000', method: 'cash', lane: 'lm', number: 12, confirmed_at: '2026-12-10T03:05:00Z', cs_name: 'Rina Kusuma', gp: '120000', gp_sequence: 2,
			gp_history: [{ gp: '120000', note: 'Koreksi modal', actor_name: 'Admin Uji', created_at: '2026-12-10T08:00:00Z' }, { gp: '150000', note: null, actor_name: 'Admin Uji', created_at: '2026-12-10T07:00:00Z' }] },
		{ id: '22222222-2222-4222-8222-222222222222', invoice_number: 'J-20261210-002', direction: 'receive', total: '5000000', method: 'transfer', lane: 'lm', number: 14, confirmed_at: '2026-12-10T04:10:00Z', cs_name: 'Budi Santoso', gp: null, gp_sequence: 0, gp_history: [] },
		{ id: '33333333-3333-4333-8333-333333333333', invoice_number: 'BB-20261210-001', direction: 'pay', total: '4500000', method: 'cash', lane: 'perhiasan', number: 7, confirmed_at: '2026-12-10T05:20:00Z', cs_name: 'Rina Kusuma', gp: '-50000', gp_sequence: 1,
			gp_history: [{ gp: '-50000', note: null, actor_name: 'Admin Uji', created_at: '2026-12-10T08:30:00Z' }] }
	],
	gp: { total: '70000', sales: '120000', buyback: '-50000', filled: 2, count: 3, sales_margin: '3.1' }
};
const body = JSON.stringify({ type: 'data', nodes: [{ type: 'skip' }, { type: 'skip' }, { type: 'data', data: JSON.parse(stringify({ summary })), uses: {} }] });
try {
	run('open', 'about:blank');
	run('set', 'viewport', '1280', '800');
	run('open', new URL('/login', base).href); waitForLoginHydration(run);
	const login = run('snapshot', '-i');
	run('fill', ref(login, 'textbox "Email"'), email); run('fill', ref(login, 'textbox "Kata sandi"'), password);
	run('click', ref(login, 'button "Masuk"')); run('wait', '--url', '**/admin');
	// The rail offers the page to the admin, under the Laporan group.
	check(`[...document.querySelectorAll('aside button.rail-control')].some((b) => b.getAttribute('aria-label') === 'Laporan')`, 'Laporan group missing for admin');
	run('network', 'route', '**/admin/ringkasan-harian/__data.json*', '--body', body);
	run('eval', `{ const link = document.createElement('a'); link.href = '/admin/ringkasan-harian?tanggal=${day}'; document.body.append(link); link.click(); }`);
	run('wait', '--text', 'Budi Santoso');

	has('.day-title', 'Kamis, 10 Desember 2026');
	has('.day-title', 'Kas belum ditutup');
	check(`document.querySelector('.day-title a').getAttribute('href') === '/admin/tutup-kas?tanggal=${day}'`, 'Tutup kas link wrong');
	// A past date: no "waiting" callout (waiting payments would count on the day they are confirmed).
	check(`!document.querySelector('.callout')`, 'Callout shown for a past date');
	has('.group.sales', 'Omzet Rp 8.813.000');
	has('.group.sales', 'Naik Rp 6.813.000 dari hari sebelumnya');
	has('.group.sales', 'Tunai Rp 3.813.000, transfer Rp 5.000.000');
	has('.group.sales', '2,99 gram');
	has('.group.sales', '3 barang, 1 tanpa gramasi');
	has('.group.sales', 'Rp 2.613.043');
	has('.groups', 'Total buyback Rp 4.500.000');
	has('.groups', '3,5 gram');
	has('.groups', 'Selisih tunai − Rp 687.000');
	has('.groups', 'Pelayanan selesai 3');
	has('.groups', 'Pelayanan dibatalkan 1');
	has('.groups', 'GP Rp 70.000 Penjualan Rp 120.000, buyback − Rp 50.000');
	has('.groups', 'Margin penjualan 3,1%');
	has('.groups', 'GP terisi 2 dari 3 Isi GP 1 transaksi');
	check(`document.querySelector('.figure.attention a').getAttribute('href') === '#gp-panel'`, 'GP missing figure not linked');

	// The GP table: the missing value marked, a loss signed, one action per row.
	const gpRows = `[...document.querySelectorAll('table.gp-table tbody tr:not(.editor)')]`;
	check(`${gpRows}.length === 3 && ${gpRows}[1].innerText.includes('Belum diisi') && ${gpRows}[2].querySelector('.loss').innerText === '− Rp 50.000'`, 'GP rows wrong');
	check(`${gpRows}[0].innerText.includes('J-20261210-001') && ${gpRows}[0].innerText.includes('LM-012') && ${gpRows}[2].innerText.includes('Buyback')`, 'GP row facts wrong');
	// Opening the editor focuses the field; it reads typed amounts back and stops an unreadable one before sending.
	run('eval', `document.getElementById('gp-open-22222222-2222-4222-8222-222222222222').click()`);
	run('wait', '--fn', `document.activeElement?.id === 'gp-input-22222222-2222-4222-8222-222222222222'`);
	check(`document.querySelector('.gp-form input[name="expectedSequence"]').value === '0' && /^[0-9a-f-]{36}$/.test(document.querySelector('.gp-form input[name="id"]').value)`, 'Editor hidden fields wrong');
	run('type', '#gp-input-22222222-2222-4222-8222-222222222222', '-250.000');
	run('wait', '--fn', `document.querySelector('.gp-form .read').innerText === 'Terbaca: − Rp 250.000'`);
	check(`document.querySelector('.gp-form').dataset.unsaved === 'true'`, 'Unsaved input not marked');
	run('fill', '#gp-input-22222222-2222-4222-8222-222222222222', '12,5');
	run('eval', `document.querySelector('.gp-form button[type="submit"]').click()`);
	check(`location.pathname === '/admin/ringkasan-harian' && document.querySelector('.gp-form .read.bad') && document.activeElement?.id === 'gp-input-22222222-2222-4222-8222-222222222222' && document.activeElement.getAttribute('aria-invalid') === 'true'`, 'Unreadable GP not stopped');
	run('press', 'Escape');
	run('wait', '--fn', `!document.querySelector('.gp-form') && document.activeElement?.id === 'gp-open-22222222-2222-4222-8222-222222222222'`);
	// A filled GP opens with its value and its history, the newest marked as the one in force.
	run('eval', `document.getElementById('gp-open-11111111-1111-4111-8111-111111111111').click()`);
	run('wait', '--fn', `document.querySelector('.gp-form .history')`);
	check(`document.getElementById('gp-input-11111111-1111-4111-8111-111111111111').value === '120.000' && document.querySelector('.gp-form input[name="expectedSequence"]').value === '2'`, 'Editor not filled with the current GP');
	has('.gp-form .history', 'Rp 120.000 oleh Admin Uji');
	has('.gp-form .history', 'Berlaku');
	has('.gp-form .history', 'Koreksi modal');
	has('.gp-form .history', 'Rp 150.000');
	// A valid save is no longer "unsaved" when the page is sent, so leaving to save asks nothing (the send is stopped here).
	run('fill', '#gp-input-11111111-1111-4111-8111-111111111111', '130.000');
	check(`document.querySelector('.gp-form').dataset.unsaved === 'true'`, 'Changed GP not marked unsaved');
	run('eval', `document.addEventListener('submit', (event) => { event.preventDefault(); setTimeout(() => { window.__unsavedAtSend = document.querySelector('.gp-form').dataset.unsaved; }); }, { once: true }); document.querySelector('.gp-form').requestSubmit(); 1`);
	run('wait', '--fn', `window.__unsavedAtSend !== undefined`);
	check(`window.__unsavedAtSend === 'false' && !document.querySelector('[data-unsaved="true"]')`, 'Valid GP save still marked unsaved when sent');
	check(`document.querySelector('.day-form a[href="?tanggal=2026-12-09"]') && document.querySelector('.day-form a[href="?tanggal=2026-12-11"]')`, 'Day links missing');

	// Chart: 30 links, the selected one marked and labelled, the tallest full height.
	check(`document.querySelectorAll('.chart a.col').length === 30`, 'Chart columns missing');
	check(`document.querySelector('.chart a[aria-current="date"]').getAttribute('aria-label') === '10 Des 2026: omzet Rp 8.813.000, 2 penjualan'`, 'Selected bar label wrong');
	check(`document.querySelector('.chart a[aria-current="date"] .value').innerText === 'Rp 8.813.000'`, 'Selected value label missing');
	check(`document.querySelector('.chart a[aria-current="date"] .bar').style.height === '100%'`, 'Peak bar not full height');
	// A real Tab from the bar before it, so the focus is a keyboard focus.
	run('eval', `document.querySelector('.chart a.col:nth-child(28)').focus()`);
	run('press', 'Tab');
	check(`document.activeElement === document.querySelector('.chart a.col:nth-child(29)')`, 'Tab did not reach the next bar');
	check(`getComputedStyle(document.querySelector('.chart a.col:nth-child(29) .tip')).display === 'block'`, 'Tooltip not shown on keyboard focus');
	run('eval', `document.querySelector('.table-view summary').click()`);
	check(`document.querySelectorAll('.table-view tbody tr').length === 30 && document.querySelector('.table-view tbody tr').innerText.includes('Rp 8.813.000')`, 'Table view wrong');

	const csRows = `[...document.querySelectorAll('table.by-cs tbody tr')]`;
	check(`${csRows}.length === 2 && ${csRows}[0].innerText.includes('Budi Santoso') && ${csRows}[1].innerText.includes('Rp 4.500.000')`, 'Per-CS table wrong');

	for (const [width, height] of [[1280, 800], [1024, 768], [768, 1024], [390, 844]]) {
		run('set', 'viewport', String(width), String(height));
		check(`document.documentElement.scrollWidth <= window.innerWidth && [...document.querySelectorAll('.table-wrap')].every((wrap) => wrap.scrollWidth <= wrap.clientWidth + 1)`, `Sideways scrolling at ${width}px`);
		if (process.env.SAFAR_UI_SCREENSHOT_DIR) run('screenshot', '--full', `${process.env.SAFAR_UI_SCREENSHOT_DIR}/daily-summary-${width}.png`);
	}
	check(`getComputedStyle(document.querySelector('table.by-cs tr')).display === 'block'`, 'Per-CS rows are not cards at 390px');
	console.log('Daily summary UI passed: GP save not blocked, Escape keeps focus, change, weights, per gram, buyback, cash, services, closing pill, GP figures, GP editor, chart, tooltip, table view, per CS, day links, no sideways scrolling, cards.');
} finally { try { run('close'); } catch {} }
