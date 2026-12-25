import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const base = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(base.hostname)) throw new Error('UI test requires a loopback-only test server');
const { SAFAR_UI_CS_EMAIL: email, SAFAR_UI_CS_PASSWORD: password, SAFAR_UI_CS_TICKET: ticket } = process.env;
if (!email || !password || !ticket) throw new Error('Provide a synthetic CS account and its open ticket (no items yet) via SAFAR_UI_CS_EMAIL, SAFAR_UI_CS_PASSWORD and SAFAR_UI_CS_TICKET');
const session = `safar-transaction-detail-${randomUUID()}`;
function browser(...args) {
	const result = spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error) throw result.error;
	return { status: result.status, output: (result.stdout ?? '') + (result.stderr ?? '') };
}
function run(...args) {
	const result = browser(...args);
	if (result.status !== 0) throw new Error(`Browser command failed: ${args[0]}: ${result.output}`);
	return result.output;
}
function ref(snapshot, label) {
	const match = snapshot.split('\n').find((line) => line.includes(label))?.match(/\bref=(e\d+)\]/);
	if (!match) throw new Error(`Element not found: ${label}`);
	return `@${match[1]}`;
}
const text = (js) => { const value = JSON.parse(run('eval', `JSON.stringify(${js})`).trim()); return typeof value === 'string' && /^["[]/.test(value) ? JSON.parse(value) : value; };
// Data the test needs but does not exercise (intent, items, checks) is recorded through the page's own GraphQL session.
const call = (body) => run('eval', `(async () => {
	const call = async (query, variables) => { const r = await (await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) })).json(); if (r.errors) throw new Error(JSON.stringify(r.errors)); return r.data; };
	const ticketId = document.querySelector('.stage [id^="stage-title-"]').id.slice('stage-title-'.length);
	${body}
})()`);
const note = (itemId, kind) => `await call('mutation($ticketId: ID!, $input: InspectionInput!) { addInspectionNote(ticketId: $ticketId, input: $input) { id } }', { ticketId, input: { id: crypto.randomUUID(), itemId: ${itemId}, phase: 'validation', kind: '${kind}', status: 'recorded', note: 'Uji rincian'${kind === 'weight' ? ", weight_grams: '1.10'" : ''} } });`;
// The amounts are typed by hand here, away from Harga acuan, so each needs its reason.
const purity = (itemId) => `await call('mutation($ticketId: ID!, $input: ItemPurityInput!) { saveItemPurity(ticketId: $ticketId, input: $input) { status } }', { ticketId, input: { id: crypto.randomUUID(), itemId: ${itemId}, phase: 'validation', karat: 'K8' } });`;
// The draft follows by itself; a reload reads what was recorded outside the page. The version history is folded.
const reloadDraft = () => { run('reload'); run('wait', '#tab-draft'); run('click', '#tab-draft'); run('wait', '.detail .lines li'); run('wait', '1500'); run('eval', 'const f = document.querySelector(".detail details.folded:has(.versions)"); if (f) f.open = true; true'); };
try {
	run('open', new URL('/login', base).href);
	waitForLoginHydration(run);
	let snapshot = run('snapshot', '-i');
	run('fill', ref(snapshot, 'textbox "Email"'), email);
	run('fill', ref(snapshot, 'textbox "Kata sandi"'), password);
	run('click', ref(snapshot, 'button "Masuk"'));
	run('wait', '--url', '**/admin');
	run('open', new URL('/admin/antrean', base).href);
	run('wait', `button[aria-label^="Buka sesi ${ticket} tanggal "]`);
	snapshot = run('snapshot', '-i');
	run('click', ref(snapshot, `button "Buka sesi ${ticket} tanggal `));
	run('wait', '.stage [id^="stage-title-"]');
	call(`const { serviceIntake } = await call('query($ticketId: ID!) { serviceIntake(ticketId: $ticketId) { intake_version } }', { ticketId });
		await call('mutation($ticketId: ID!, $intent: TransactionIntent, $version: Int!) { saveTransactionIntent(ticketId: $ticketId, intent: $intent, version: $version) { intake_version } }', { ticketId, intent: 'customer_sells', version: serviceIntake.intake_version });
		for (const [id, description] of [['${randomUUID()}', 'Cincin uji rincian'], ['${randomUUID()}', 'Gelang uji rincian']]) await call('mutation($ticketId: ID!, $id: ID!, $description: String!) { addServiceItem(ticketId: $ticketId, id: $id, description: $description) { id } }', { ticketId, id, description });
		await call('mutation($ticketId: ID!) { openDraftOrder(ticketId: $ticketId) { id } }', { ticketId });`);
	// The intent changed outside the page: reopen the session so the page reads it.
	run('reload');
	run('wait', '#tab-draft');
	run('click', '#tab-draft');
	run('wait', '--text', 'Rincian transaksi');
	if (!text('document.querySelector(".detail")?.textContent ?? ""').includes('kadar final')) throw new Error('Readiness hint missing before validation');
	if (!text('[...document.querySelectorAll(".detail button")].find((b) => b.textContent.startsWith("Simpan rincian"))?.disabled ?? false')) throw new Error('Save enabled before the session is ready');
	call(`const { serviceItems } = await call('query($ticketId: ID!) { serviceItems(ticketId: $ticketId) { id } }', { ticketId });
		for (const item of serviceItems) { const itemId = item.id; ${['magnet', 'weight', 'xrf', 'water'].map((kind) => note('itemId', kind)).join(' ')} ${purity('itemId')} }`);
	reloadDraft();
	// Only the readiness hint (role=status) must go; the WhatsApp note in the test report stays while consent is missing.
	run('wait', '--fn', '!document.querySelector(".detail .hint[role=status]")');

	// Type both amounts (grouped as rupiah while typing), save version 1.
	snapshot = run('snapshot', '-i');
	run('fill', ref(snapshot, 'textbox "Nominal Cincin uji rincian"'), '1500000');
	run('fill', ref(snapshot, 'textbox "Nominal Gelang uji rincian"'), '2250000');
	run('eval', '(() => { for (const label of document.querySelectorAll(".detail .lines label")) { const input = label.textContent.includes("Alasan nominal") && label.querySelector("input, textarea"); if (input) { input.value = "Uji rincian"; input.dispatchEvent(new Event("input", { bubbles: true })); } } return true; })()');
	if (text('document.querySelector(".detail .total strong").textContent') !== 'Rp 3.750.000') throw new Error('Total is not the sum of the amounts');
	snapshot = run('snapshot', '-i');
	run('click', ref(snapshot, 'button "Simpan rincian (versi 1)"'));
	run('wait', '--text', 'Rincian versi 1 tersimpan.');
	run('eval', 'document.querySelector(".detail details.folded:has(.versions)").open = true; true');
	if (!text('document.querySelector(".versions li .status")?.textContent ?? ""').includes('Terbaru')) throw new Error('Version 1 is not marked current');
	if (!text('[...document.querySelectorAll(".detail button")].find((b) => b.textContent.startsWith("Simpan rincian"))?.disabled ?? false')) throw new Error('Save stays enabled with the amounts of the current version');

	// A later check makes version 1 stale; version 2 keeps the typed amounts and supersedes it.
	call(`const { serviceItems } = await call('query($ticketId: ID!) { serviceItems(ticketId: $ticketId) { id } }', { ticketId }); const itemId = serviceItems[0].id; ${note('itemId', 'xrf')}`);
	reloadDraft();
	run('wait', '--fn', '(document.querySelector(".versions li .status")?.textContent ?? "").includes("Tidak sesuai")');
	snapshot = run('snapshot', '-i');
	// Edit in the middle of the grouped amount: delete the 5 of 1.500.000 and type 6. The caret must stay put while the
	// digits are regrouped, so the result is 1.600.000 rather than a digit added at the end.
	const field = 'document.querySelector(".detail .lines li:first-child input")';
	run('eval', `(() => { const input = ${field}; input.focus(); input.setSelectionRange(3, 3); })()`);
	run('press', 'Backspace');
	run('press', '6');
	const edited = text(`${field}.value`);
	if (edited !== '1.600.000') throw new Error(`Caret did not stay in place while editing: ${edited}`);
	snapshot = run('snapshot', '-i');
	run('click', ref(snapshot, 'button "Simpan rincian (versi 2)"'));
	run('wait', '--text', 'Rincian versi 2 tersimpan.');
	const history = text('[...document.querySelectorAll(".versions > li")].map((li) => li.querySelector("summary").innerText.replace(/\\s+/g, " ").trim())');
	if (!/^Versi 2 Rp 3\.850\.000 Terbaru/.test(history[0]) || !/^Versi 1 Rp 3\.750\.000 Digantikan/.test(history[1])) throw new Error(`Unexpected history: ${JSON.stringify(history)}`);

	// 390px: one column, nothing wider than the screen.
	run('set', 'viewport', '390', '844');
	run('wait', '400');
	const width = Number(run('eval', 'document.documentElement.scrollWidth').trim());
	if (width > 390) throw new Error(`Horizontal overflow at 390px: ${width}`);
	console.log('Transaction detail UI passed: save disabled with a readiness hint until every item is validated, rupiah amounts grouped and totalled, version 1 saved and marked current with saving the same amounts again disabled, a later check marked it stale, an edit in the middle of the amount kept the caret in place, version 2 saved and version 1 superseded, 390px layout.');
} catch (error) {
	// Show what the CS saw, so a failure names its cause.
	console.error(browser('eval', 'document.querySelector(".detail")?.innerText ?? "(no transaction detail)"').output);
	throw error;
} finally {
	browser('close');
}
