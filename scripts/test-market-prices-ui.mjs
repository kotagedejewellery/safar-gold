// Browser check for the "Data pasar" panel on /admin/harga, opened by the synthetic admin account.
// It adds five market snapshots directly in the local database (two world-gold values, two Antam values and one
// failed Antam attempt) and deletes exactly those rows afterwards; run it only against the local database.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const origin = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(origin.hostname)) throw new Error('Loopback test server required');
if (process.env.DATABASE_URL !== 'postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55440/safar_system_local') throw new Error('Local database required');
if (!process.env.SAFAR_UI_ADMIN_EMAIL?.endsWith('@example.test')) throw new Error('Synthetic admin account required');
const session = `safar-market-${randomUUID()}`;
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const ids = [randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID()];

function run(...args) {
	const result = spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error) throw result.error;
	if (result.status !== 0) throw new Error(`Browser command failed: ${args.join(' ').slice(0, 120)}: ${result.stdout}${result.stderr}`);
	return result.stdout ?? '';
}
const value = (script) => JSON.parse(JSON.parse(run('eval', `JSON.stringify(${script})`).trim()));
function assert(condition, message) { if (!condition) throw new Error(message); }
function ref(snapshot, label) {
	const match = snapshot.split('\n').find((line) => line.includes(label))?.match(/\bref=(e\d+)\]/);
	if (!match) throw new Error(`Element not found: ${label}`);
	return `@${match[1]}`;
}
const gold = (idr) => JSON.stringify({ xau_usd_oz: '4000.00', xag_usd_oz: '50.00', xpd_usd_oz: null, usd_idr: '16500.00', usd_idr_source: 'metalpriceapi', idr_per_gram: idr });

try {
	await pool.query(`INSERT INTO market_price_snapshots (id, source, trigger, fetched_at, status, data, error_type) VALUES
		($1, 'metalpriceapi', 'schedule', now() - interval '3 hours', 'ok', $6::jsonb, NULL),
		($2, 'metalpriceapi', 'schedule', now() - interval '2 hours', 'ok', $7::jsonb, NULL),
		($3, 'antam', 'schedule', now() - interval '5 hours', 'ok', $8::jsonb, NULL),
		($4, 'antam', 'schedule', now() - interval '4 hours', 'ok', $9::jsonb, NULL),
		($5, 'antam', 'schedule', now() - interval '1 hour', 'failed', NULL, 'parse_failed')`,
		[...ids, gold('2121951'), gold('2148478'),
			JSON.stringify({ idr_per_gram: '2525000', buyback_idr_per_gram: '2250000', source_updated_at: '2026-12-07T23:02:00.000Z' }),
			// Antam's own change read for the buy price only: the buyback falls back to the stored comparison.
			JSON.stringify({ idr_per_gram: '2510000', buyback_idr_per_gram: '2235000', source_updated_at: '2026-12-08T23:02:00.000Z', change_idr_per_gram: '-15000', buyback_change_idr_per_gram: null })]);
	if (process.env.SAFAR_UI_BROWSER_PATH) run('--executable-path', process.env.SAFAR_UI_BROWSER_PATH, 'open', new URL('/login', origin).href);
	else run('open', new URL('/login', origin).href);
	waitForLoginHydration(run);
	const login = run('snapshot', '-i');
	run('fill', ref(login, 'textbox "Email"'), process.env.SAFAR_UI_ADMIN_EMAIL);
	run('fill', ref(login, 'textbox "Kata sandi"'), process.env.SAFAR_UI_ADMIN_PASSWORD);
	run('click', ref(login, 'button "Masuk"'));
	run('wait', '--url', '**/admin');

	for (const width of [1440, 390]) {
		run('set', 'viewport', String(width), '900');
		run('open', new URL('/admin/harga', origin).href);
		run('wait', '.market-card');
		const panel = value(`({
			gold: document.getElementById('market-metalpriceapi')?.closest('article')?.innerText.replace(/\\s+/g, ' '),
			antam: document.getElementById('market-antam')?.closest('article')?.innerText.replace(/\\s+/g, ' '),
			buttons: [...document.querySelectorAll('.market-card button')].map((button) => button.disabled),
			columns: getComputedStyle(document.querySelector('.market-grid')).gridTemplateColumns.split(' ').length,
			outside: [...document.querySelectorAll('main *')].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.right > innerWidth + 1; }).length
		})`);
		assert(panel.gold?.includes('Rp 2.148.478 per gram') && panel.gold.includes('Naik Rp 26.527 dari pengambilan sebelumnya'), `World gold card wrong: ${panel.gold}`);
		assert(panel.gold.includes('USD 4.000,00 / troy ounce') && panel.gold.includes('Rp 16.500,00 per USD (MetalpriceAPI)') && panel.gold.includes('Perak') && !panel.gold.includes('Palladium'), `World gold facts wrong: ${panel.gold}`);
		// Antam: buy price and buyback with their change, Antam's own update time, and the later failure kept apart.
		for (const text of ['Harga beli emas', 'Rp 2.510.000 per gram', 'Turun Rp 15.000 menurut Logam Mulia', 'Turun Rp 15.000 dari harga Antam Selasa, 8 Desember pukul 06.02 WIB', 'Buyback', 'Rp 2.235.000 per gram', 'Diperbarui Antam', 'Rabu, 9 Desember pukul 06.02 WIB', 'Tampilan situsnya mungkin berubah', 'Angka di atas adalah data terakhir yang berhasil']) {
			assert(panel.antam?.includes(text), `Antam card lacks "${text}": ${panel.antam}`);
		}
		assert((panel.antam.match(/Turun Rp 15\.000/g) ?? []).length === 2, `Antam card should show both changes: ${panel.antam}`);
		// A source without an API key says so and its button is disabled; with a key the next scheduled fetch is shown.
		[panel.gold, panel.antam].forEach((text, index) => {
			const missing = text.includes('Kunci API belum diatur');
			assert(missing ? panel.buttons[index] : !panel.buttons[index] && text.includes('Pengambilan otomatis berikutnya'), `Key state wrong: ${text}`);
		});
		assert(panel.columns === (width >= 1000 ? 2 : 1), `Card columns wrong at ${width}px: ${panel.columns}`);
		assert(panel.outside === 0, `Elements outside the viewport at ${width}px`);
		if (process.env.SAFAR_UI_SCREENSHOT_DIR) run('screenshot', `${process.env.SAFAR_UI_SCREENSHOT_DIR}/market-${width}.png`);
	}
	// The draft can be filled from the latest Antam data; filling twice updates the same rows. Nothing is published.
	run('set', 'viewport', '1440', '900');
	const fill = () => run('eval', `[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Isi dari harga Antam terbaru').click()`);
	const rows = () => value(`[...document.querySelectorAll('form fieldset')].filter((f) => f.querySelector('legend')?.textContent.startsWith('Harga ')).map((f) => [...f.querySelectorAll('input')].map((i) => i.value).join('|'))`);
	fill();
	run('wait', '--text', 'Sesuaikan nama dan harga dengan harga Safar');
	assert(JSON.stringify(rows()) === JSON.stringify(['Harga beli emas Antam|gram|2510000', 'Buyback emas Antam|gram|2235000']), `Antam fill wrong: ${JSON.stringify(rows())}`);
	fill();
	assert(rows().length === 2, `Filling twice duplicated rows: ${JSON.stringify(rows())}`);
	// World gold fills its own row next to Antam's, and filling it twice updates that row.
	const fillGold = () => run('eval', `[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Isi dari harga emas dunia terbaru').click()`);
	fillGold();
	run('wait', '--text', 'Diisi dari data emas dunia');
	fillGold();
	assert(JSON.stringify(rows()) === JSON.stringify(['Harga beli emas Antam|gram|2510000', 'Buyback emas Antam|gram|2235000', 'Harga emas dunia|gram|2148478']), `World gold fill wrong: ${JSON.stringify(rows())}`);
	// The amount field reads the typed value back grouped (never rounded); on a wide form each price is one line.
	run('eval', `(() => { const input = document.querySelectorAll('form fieldset input')[2]; input.value = '1320000.50'; input.dispatchEvent(new Event('input', { bubbles: true })); })()`);
	const form = value(`({ read: document.querySelector('.amount-read')?.textContent, oneLine: new Set([...document.querySelector('.price-row').querySelectorAll('input')].map((input) => Math.round(input.getBoundingClientRect().top))).size === 1, prefix: document.querySelector('.money > span')?.textContent })`);
	assert(form.read === 'Terbaca: Rp 1.320.000,50' && form.prefix === 'Rp' && form.oneLine, `Amount field or row layout wrong: ${JSON.stringify(form)}`);

	// Review against a published list, with browser-only data so nothing is published: grouped amounts, a mark per row,
	// removed rows listed, Indonesian dates and the live publication marked in the history.
	const entries = [{ name: 'Emas 24 karat', unit: 'gram', amount: '1450000' }, { name: 'Emas 22 karat', unit: 'gram', amount: '1320000.50' }, { name: 'Perak', unit: 'gram', amount: '15000' }];
	const status = { configured: true, last_attempt_at: null, last_status: null, last_error: null, next_run_at: null, behind: false };
	const mock = { data: { adminMarketPrices: { gold: null, antam: null, goldStatus: status, antamStatus: status },
		adminReferencePrices: { id: '11111111-1111-4111-8111-111111111111', published_at: '2026-12-14T02:10:00Z', entries },
		adminReferencePriceHistory: { publications: [{ id: '11111111-1111-4111-8111-111111111111', published_at: '2026-12-14T02:10:00Z', publisher_name: 'Admin contoh', entries }], nextCursor: null } } };
	// Empty the draft first so leaving the page does not ask to discard it.
	run('eval', `document.querySelectorAll('form fieldset input').forEach((input) => { input.value = ''; input.dispatchEvent(new Event('input', { bubbles: true })); })`);
	run('network', 'route', '**/api/graphql', '--body', JSON.stringify(mock));
	run('open', new URL('/admin/harga', origin).href);
	run('wait', '--text', 'Admin contoh');
	const published = value(`({ current: document.querySelector('.page-grid .page-panel .price-rows')?.innerText.replace(/\\s+/g, ' '), history: document.querySelector('.history')?.innerText.replace(/\\s+/g, ' '), hint: [...document.querySelectorAll('.hint')].map((hint) => hint.textContent).join(' ') })`);
	assert(published.current?.includes('Rp 1.450.000 per gram') && published.current.includes('Rp 1.320.000,50 per gram'), `Published list not grouped: ${published.current}`);
	assert(published.history?.includes('Senin, 14 Desember pukul 09.10 WIB, Admin contoh') && published.history.includes('Berlaku') && !published.history.includes('·'), `History heading wrong: ${published.history}`);
	assert(published.hint.includes('tersedia setelah data Antam berhasil diambil') && published.hint.includes('tersedia setelah data emas dunia berhasil diambil'), `Fill hints missing: ${published.hint}`);
	run('eval', `(() => { const add = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Tambah harga'); add.click(); add.click(); })()`);
	run('wait', '400');
	run('eval', `(() => { const rows = [['Emas 24 karat', 'gram', '1465000'], ['Emas 22 karat', 'gram', '1320000,50'], ['Emas 18 karat', 'gram', '990000']]; document.querySelectorAll('form fieldset').forEach((f, i) => f.querySelectorAll('input').forEach((input, j) => { input.value = rows[i][j]; input.dispatchEvent(new Event('input', { bubbles: true })); })); [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Tinjau harga').click(); })()`);
	run('wait', '--text', 'Tinjau harga');
	run('wait', '.mark');
	const marks = value(`[...document.querySelectorAll('.price-rows .mark')].map((mark) => mark.textContent)`);
	assert(JSON.stringify(marks) === JSON.stringify(['Naik Rp 15.000', 'Tetap', 'Baru', 'Dihapus']), `Review marks wrong: ${JSON.stringify(marks)}`);
	run('network', 'unroute', '**/api/graphql');
	console.log('Market data panel: ok');
} finally {
	await pool.query('DELETE FROM market_price_snapshots WHERE id = ANY($1::uuid[])', [ids]);
	await pool.end();
	spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, 'close'], { windowsHide: true });
}
