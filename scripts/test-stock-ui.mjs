// Browser check for Stok barang (/admin/stok) with the synthetic admin account. Every GraphQL request is answered
// with browser-only data, so nothing is written to the database: the list, the chosen item, the history rows,
// a reviewed and saved movement, the correction form under its row and the narrow card layout.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const origin = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(origin.hostname)) throw new Error('Loopback test server required');
if (!process.env.SAFAR_UI_ADMIN_EMAIL?.endsWith('@example.test')) throw new Error('Synthetic admin account required');
const session = `safar-stock-${randomUUID()}`;
function run(...args) {
	const result = spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error) throw result.error;
	if (result.status !== 0) throw new Error(`Browser command failed: ${args.join(' ').slice(0, 120)}: ${result.stdout}${result.stderr}`);
	return result.stdout ?? '';
}
const value = (script) => { let parsed = JSON.parse(run('eval', `JSON.stringify(${script})`).trim()); if (typeof parsed === 'string') { try { parsed = JSON.parse(parsed); } catch { /* plain text */ } } return parsed; };
function assert(condition, message) { if (!condition) throw new Error(message); }
function ref(snapshot, label) {
	const match = snapshot.split('\n').find((line) => line.includes(label))?.match(/\bref=(e\d+)\]/);
	if (!match) throw new Error(`Element not found: ${label}`);
	return `@${match[1]}`;
}
const click = (text) => run('eval', `[...document.querySelectorAll('button')].filter((b) => b.textContent.trim() === ${JSON.stringify(text)}).at(-1).click()`);
const fill = (selector, values) => run('eval', `(() => { const inputs = document.querySelectorAll(${JSON.stringify(selector)}); ${JSON.stringify(values)}.forEach((v, i) => { inputs[i].value = v; inputs[i].dispatchEvent(new Event('input', { bubbles: true })); }); })()`);

const original = 'b9a1c2d3-1111-4111-8111-111111111111';
const items = [{ id: 'a1111111-1111-4111-8111-111111111111', name: 'Kotak perhiasan beludru', unit: 'pcs', balance: '24' }, { id: 'a2222222-2222-4222-8222-222222222222', name: 'Emas batangan 1 gram', unit: 'gram', balance: '1250.5' }];
const movements = [
	{ id: 'c1111111-1111-4111-8111-111111111111', direction: 'in', quantity: '10', reason: 'Koreksi hitung', balance: '24', actor_name: 'Admin contoh', created_at: '2026-12-14T03:00:00Z', kind: 'replacement', corrected: false, correction_original_id: original },
	{ id: 'c2222222-2222-4222-8222-222222222222', direction: 'out', quantity: '12', reason: 'Koreksi hitung', balance: '14', actor_name: 'Admin contoh', created_at: '2026-12-14T03:00:00Z', kind: 'reversal', corrected: false, correction_original_id: original },
	{ id: original, direction: 'in', quantity: '12', reason: 'Kiriman pemasok', balance: '26', actor_name: 'Admin contoh', created_at: '2026-12-13T02:00:00Z', kind: 'manual', corrected: true, correction_original_id: null },
	{ id: 'c4444444-4444-4444-8444-444444444444', direction: 'out', quantity: '2', reason: 'Dipakai untuk pembeli', balance: '14', actor_name: 'Admin contoh', created_at: '2026-12-12T02:00:00Z', kind: 'manual', corrected: false, correction_original_id: null }];
const mock = { data: { adminStockCatalog: { rows: [], published_at: null }, adminStockItems: { items, nextCursor: null }, adminStockItem: items[0], adminStockHistory: { movements, nextCursor: null },
	adminStockAdjustmentPreview: { current_balance: '24', resulting_balance: '29', version: '7', allowed: true },
	adminStockCorrectionPreview: { current_balance: '24', resulting_balance: '26', original_quantity: '2', version: '7', allowed: true },
	adjustStock: { id: 'd1111111-1111-4111-8111-111111111111', balance: '29' } } };

try {
	run('open', new URL('/login', origin).href);
	waitForLoginHydration(run);
	const login = run('snapshot', '-i');
	run('fill', ref(login, 'textbox "Email"'), process.env.SAFAR_UI_ADMIN_EMAIL);
	run('fill', ref(login, 'textbox "Kata sandi"'), process.env.SAFAR_UI_ADMIN_PASSWORD);
	run('click', ref(login, 'button "Masuk"'));
	run('wait', '--url', '**/admin');
	run('network', 'route', '**/api/graphql', '--body', JSON.stringify(mock));
	run('set', 'viewport', '1440', '900');
	run('open', new URL('/admin/stok', origin).href);
	run('wait', '.stock-table');

	// The list groups balances with the decimal comma, right-aligned, with a one-line "Pilih".
	const list = value(`({ text: document.querySelector('.stock-table tbody').innerText.replace(/\\s+/g, ' '), align: getComputedStyle(document.querySelector('.stock-table td.num')).textAlign, button: document.querySelector('.stock-table .act button').getBoundingClientRect().height })`);
	assert(list.text.includes('1.250,5 gram') && list.align === 'right' && list.button < 48, `Stock list wrong: ${JSON.stringify(list)}`);

	// Choosing an item marks its row and moves focus to the item heading with the balance.
	run('eval', `document.querySelector('.stock-table .act button').click()`);
	run('wait', '--fn', `document.activeElement?.tagName === 'H2' && document.activeElement.textContent === 'Kotak perhiasan beludru'`);
	const chosen = value(`({ tag: document.querySelector('tr.chosen .chosen-tag')?.textContent, balance: document.querySelector('.balance strong')?.textContent, history: document.querySelector('.moves')?.innerText.replace(/\\s+/g, ' ') })`);
	assert(chosen.tag === 'Dipilih' && chosen.balance === '24 pcs', `Chosen item wrong: ${JSON.stringify(chosen)}`);
	// History rows: no middle dots or raw ids; signed quantities, kinds as pills and the corrected movement named by its time.
	for (const text of ['Tambah +10 pcs', 'Kurangi −12 pcs', 'Pengganti koreksi', 'Pembalik koreksi', 'Dikoreksi', 'Saldo 24 pcs', 'Mengoreksi pergerakan 13 Des 2026']) assert(chosen.history.includes(text), `History lacks "${text}": ${chosen.history}`);
	assert(!chosen.history.includes('·') && !chosen.history.includes(original), `History shows dots or a raw id: ${chosen.history}`);

	// Review: one card from before to after, the review button steps back, and the result shows in this panel.
	fill('.selected-panel > form input', ['5', 'Kiriman pemasok']);
	click('Tinjau pergerakan');
	run('wait', '.review');
	const reviewed = value(`({ card: document.querySelector('.review').innerText.replace(/\\s+/g, ' '), secondary: [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Tinjau pergerakan').classList.contains('secondary') })`);
	assert(reviewed.card.includes('24 pcs') && reviewed.card.includes('29 pcs') && reviewed.card.includes('(+5 pcs)') && reviewed.secondary, `Review card wrong: ${JSON.stringify(reviewed)}`);
	click('Simpan pergerakan');
	run('wait', '--text', 'Pergerakan tersimpan. Saldo kini 29 pcs.');
	assert(value(`Boolean(document.querySelector('.selected-panel .message.ok'))`) === true, 'The saved message must show in the item panel');

	// The correction form opens under the row it corrects.
	run('eval', `document.querySelectorAll('.moves .move')[3].querySelector('button').click()`);
	run('wait', '.correct');
	assert(value(`document.querySelectorAll('.moves .move')[3].contains(document.querySelector('.correct'))`) === true, 'Correction form is not under its row');

	// Narrow: the list becomes cards and nothing runs off the screen.
	run('set', 'viewport', '390', '844');
	run('wait', '500');
	const narrow = value(`({ display: getComputedStyle(document.querySelector('.stock-table tr')).display, width: document.documentElement.scrollWidth })`);
	assert(narrow.display === 'grid' && narrow.width <= 390, `Narrow layout wrong: ${JSON.stringify(narrow)}`);
	// Empty the forms so leaving the page does not ask to discard them.
	run('eval', `document.querySelectorAll('input').forEach((input) => { input.value = ''; input.dispatchEvent(new Event('input', { bubbles: true })); })`);
	run('eval', `[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Batalkan')?.click()`);
	console.log('Stock UI passed: grouped balances, chosen item with focus, readable history, review card and saved message in the panel, correction under its row, 390px cards.');
} finally {
	spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, 'close'], { windowsHide: true });
}
