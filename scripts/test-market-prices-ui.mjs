// Browser check for the "Data pasar" panel and the formula form on /admin/harga, opened by the synthetic admin account.
// It adds five market snapshots directly in the local database (two world-gold values, two Antam values and one
// failed Antam attempt) and deletes exactly those rows afterwards; run it only against the local database.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { waitForLoginHydration } from './ui-login-hydration.mjs';
import { computePriceTable, defaultInputs, defaultParameters, publicEntries } from '../src/lib/reference-price-formula.ts';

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
			outside: [...document.querySelectorAll('main *')].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.right > innerWidth + 1 && !el.closest('.table-wrap'); }).length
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
	// Harga hari ini, with browser-only data so nothing is published: the last publication (the daily sheet's example)
	// prefills both jewelry bases and the Sebelum columns; "Naik" 25.000 on the sell shift moves every sell price per gram,
	// one weight can still be typed by itself, the review compares the public list, and earlier publications are linked on Riwayat harga acuan.
	run('set', 'viewport', '1440', '900');
	const inputs = defaultInputs;
	const table = computePriceTable(inputs, defaultParameters), entries = publicEntries(table, defaultParameters);
	const status = { configured: true, last_attempt_at: null, last_status: null, last_error: null, next_run_at: null, behind: false };
	const publication = { id: '11111111-1111-4111-8111-111111111111', published_at: '2026-12-14T02:10:00Z', entries, inputs };
	const mock = { data: { adminMarketPrices: { gold: null, antam: null, goldStatus: status, antamStatus: status },
		adminReferenceFormula: { id: null, saved_at: null, saved_by_name: null, parameters: defaultParameters },
		adminReferencePrices: { ...publication, price_table: table },
		adminReferencePriceHistory: { publications: [{ ...publication, publisher_name: 'Admin contoh' }], nextCursor: null } } };
	run('network', 'route', '**/api/graphql', '--body', JSON.stringify(mock));
	run('open', new URL('/admin/harga', origin).href);
	run('wait', '--text', 'Admin contoh');
	run('wait', '.shift-row');
	const listRows = (i) => `[...document.querySelectorAll('.list-table')[${i}].querySelectorAll('tbody tr')].map((tr) => [...tr.children].map((c) => (c.querySelector('input')?.value ?? c.innerText).replace(/\\s+/g, ' ').trim()))`;
	const before = value(`({ cards: [...document.querySelectorAll('.input-cell')].filter((f) => f.querySelector('input[required]')).map((f) => f.querySelector('legend').firstChild.textContent + '|' + f.querySelector('.cell-last strong').textContent + '|' + f.querySelector('input[required]').value), shifts: document.querySelectorAll('.shift-row').length, sell: ${listRows(0)}, buyback: ${listRows(1)}, historyLink: document.querySelector('.history-link a')?.getAttribute('href') })`);
	assert(JSON.stringify(before.cards) === JSON.stringify(['Harga buyback hari ini|Rp 2.100.000|2.100.000', 'Buyback K24 99,99%|Rp 1.800.000|1.800.000', 'Buyback RM 1-2 gr per gram|Rp 2.200.000|2.200.000']) && before.shifts === 1, `Input cells wrong: ${JSON.stringify(before.cards)}`);
	assert(before.sell.length === 9 && before.sell[1][0] === '1 gr' && before.sell[1][1] === 'Rp 2.550.000' && before.sell[1].at(-1) === '2.550.000', `Sell table wrong: ${JSON.stringify(before.sell)}`);
	assert(before.buyback.length === 7 && before.buyback[0][0] === 'RM 1-2 gr' && before.buyback[6][0] === 'Lainnya' && before.buyback[6][2] === '50.000' && before.buyback[6].at(-1).endsWith('Rp 1.900.000'), `Buyback table wrong: ${JSON.stringify(before.buyback)}`);
	// Earlier publications and their inputs are listed on Riwayat harga acuan; this page links there.
	assert(before.historyLink === '/admin/riwayat/harga', `History link wrong: ${before.historyLink}`);
	run('eval', `(() => { const change = document.querySelectorAll('.shift-row')[0].querySelector('.field input'); change.value = '25.000'; change.dispatchEvent(new Event('input', { bubbles: true })); })()`);
	run('eval', `(() => { const input = document.querySelectorAll('.list-table')[0].querySelectorAll('tbody tr')[4].querySelector('input'); input.value = '2500000'; input.dispatchEvent(new Event('input', { bubbles: true })); })()`);
	const after = value(`({ sell: ${listRows(0)}, buyback: ${listRows(1)}, read: [...document.querySelectorAll('.base-read')][2].textContent })`);
	assert(after.sell[0].at(-1) === '2.750.000' && after.sell[0][2].includes('Rp 1.375.000') && after.sell[1][2].includes('Rp 2.575.000') && after.sell[4][2].includes('Rp 12.500.000') && after.read === '9 dari 9 berat berubah dari terbitan terakhir; 1 berat diatur sendiri.', `Sell shift wrong: ${JSON.stringify(after)}`);
	assert(after.buyback.every((row, i) => row.at(-1) === before.buyback[i].at(-1)), `Buyback moved with the sell shift: ${JSON.stringify(after.buyback)}`);
	// Buyback: RM 1-2 gr turns down 20.000 (a sign sets Turun); "Selisih antar jenis" 40.000 sets every row below; one row's selisih is its own.
	run('eval', `(() => { const input = [...document.querySelectorAll('.input-cell')][3].querySelector('.cell-row .field input'); input.value = '-20000'; input.dispatchEvent(new Event('input', { bubbles: true })); })()`);
	run('eval', `(() => { const input = [...document.querySelectorAll('.input-cell')][4].querySelector('input'); input.value = '40.000'; input.dispatchEvent(new Event('input', { bubbles: true })); })()`);
	run('eval', `(() => { const input = document.querySelectorAll('.list-table')[1].querySelectorAll('tbody tr')[5].querySelector('input'); input.value = '100000'; input.dispatchEvent(new Event('input', { bubbles: true })); })()`);
	const chain = value(listRows(1));
	assert(chain[0].at(-1).includes('Rp 2.180.000') && chain[1].at(-1).includes('Rp 2.140.000') && chain[5].at(-1).includes('Rp 1.920.000') && chain[6].at(-1).includes('Rp 1.880.000'), `Buyback chain wrong: ${JSON.stringify(chain)}`);
	run('eval', `[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Kembalikan ke terbitan terakhir').click()`);
	run('eval', `(() => { const change = document.querySelectorAll('.shift-row')[0].querySelector('.field input'); change.value = '+25.000'; change.dispatchEvent(new Event('input', { bubbles: true })); })()`);
	run('eval', `(() => { const input = document.querySelectorAll('.list-table')[0].querySelectorAll('tbody tr')[4].querySelector('input'); input.value = '2500000'; input.dispatchEvent(new Event('input', { bubbles: true })); })()`);
	// "Ikuti geser" puts the row back on the shift; "+10000" typed in a row adds to its shifted price; a typo hides only its own row.
	run('eval', `document.querySelectorAll('.list-table')[0].querySelectorAll('tbody tr')[4].querySelector('.own-row button').click()`);
	run('eval', `(() => { const input = document.querySelectorAll('.list-table')[0].querySelectorAll('tbody tr')[5].querySelector('.row-money input'); input.value = '+10000'; input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true })); })()`);
	run('eval', `(() => { const input = document.querySelectorAll('.list-table')[0].querySelectorAll('tbody tr')[2].querySelector('.row-money input'); input.value = 'abc'; input.dispatchEvent(new Event('input', { bubbles: true })); })()`);
	const rowsNow = value(listRows(0));
	assert(rowsNow[4].at(-1) === '2.485.000' && rowsNow[5].at(-1) === '2.485.000' && rowsNow[2][2].endsWith('—') && rowsNow[3][2].includes('Rp 7.635.000'), `Row edits wrong: ${JSON.stringify(rowsNow)}`);
	run('eval', `[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Kembalikan ke terbitan terakhir').click()`);
	run('eval', `(() => { const change = document.querySelectorAll('.shift-row')[0].querySelector('.field input'); change.value = '+25.000'; change.dispatchEvent(new Event('input', { bubbles: true })); })()`);
	run('eval', `(() => { const input = document.querySelectorAll('.list-table')[0].querySelectorAll('tbody tr')[4].querySelector('input'); input.value = '2500000'; input.dispatchEvent(new Event('input', { bubbles: true })); })()`);
	// "Ubah susunan" makes weights and buyback names fields in place; an added weight is computed at once; cancelling restores the saved list.
	run('eval', `[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Ubah susunan').click()`);
	run('wait', '.edit-bar');
	run('eval', `[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Tambah berat').click()`);
	run('eval', `(() => { const weight = [...document.querySelectorAll('.weight-field input')].at(-1); weight.value = '250'; weight.dispatchEvent(new Event('change', { bubbles: true })); })()`);
	run('eval', `(() => { const price = [...document.querySelectorAll('.list-table')[0].querySelectorAll('tbody tr')].at(-1).querySelector('.row-money input'); price.value = '2400000'; price.dispatchEvent(new Event('input', { bubbles: true })); })()`);
	const added = value(`[...document.querySelectorAll('.list-table')[0].querySelectorAll('tbody tr')].at(-1).innerText.replace(/\\s+/g, ' ')`);
	assert(added.includes('Rp 600.000.000'), `Added weight not computed: ${added}`);
	run('eval', `[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Batalkan perubahan').click()`);
	run('wait', '--fn', `!document.querySelector('.edit-bar') && document.querySelectorAll('.list-table')[0].querySelectorAll('tbody tr').length === 9`);
	run('eval', `[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Tinjau harga').click()`);
	// The review is a dialog: the daily fields as typed, then only the website prices that moved (six of twenty), with a switch to all.
	run('wait', '.review-dialog[open] .review-inputs');
	const review = value(`({ head: document.querySelector('.review-head p').innerText, ups: [...document.querySelectorAll('.review-dialog .groups .change.up')].map((c) => c.textContent.replace(/^\\D+/, '')), others: document.querySelectorAll('.review-dialog .groups .change:not(.up)').length, filters: [...document.querySelectorAll('.review-dialog .filters button')].map((b) => b.textContent + '=' + b.getAttribute('aria-pressed')) })`);
	assert(review.head.startsWith('6 naik di website, dari 20 harga.') && JSON.stringify(review.ups) === JSON.stringify(['12.500', '25.000', '50.000', '75.000', '200.000', '250.000']) && review.others === 0 && JSON.stringify(review.filters) === JSON.stringify(['Hanya yang berubah=true', 'Semua 20 harga=false']), `Review wrong: ${JSON.stringify(review)}`);
	const outside = value(`[...document.querySelectorAll('main *')].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.right > innerWidth + 1 && !el.closest('.table-wrap'); }).length`);
	assert(outside === 0, 'Elements outside the viewport on the formula form');
	run('eval', `[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Ubah isian harian').click()`);
	run('eval', `[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Kembalikan ke terbitan terakhir').click()`);
	run('network', 'unroute', '**/api/graphql');
	console.log('Market data panel: ok');
} finally {
	await pool.query('DELETE FROM market_price_snapshots WHERE id = ANY($1::uuid[])', [ids]);
	await pool.end();
	spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, 'close'], { windowsHide: true });
}
