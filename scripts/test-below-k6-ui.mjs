// Browser check of an item below K6 (owner, 2026-12-24): Safar does not buy it. A selling session of the fixed local
// CS at validation, placed at the fixed desk, has two jewelry items with both checklists done: "Cincin terima" with
// Kadar final K17 and "Gelang rendah" with only an estimate. Prices come from a test publication (1900-01-01, fixed
// for the session). The CS picks "Di bawah K6 (tidak diterima)" for the bracelet: its card says Tidak diterima with
// Harga final Rp 0 and offers to take it out; the tablet row shows the karat "Di bawah K6", Rp 0 and Tidak diterima;
// under Tinjau & akad its amount cannot be typed and the details cannot be saved. Taken out with the reason
// "Kadar di bawah K6", the details carry on with the ring. Uses the fixed local accounts, desk and tablet from
// `npm run seed:local-accounts`; everything it creates is removed by id afterwards.
import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import pg from 'pg';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const origin = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(origin.hostname)) throw new Error('Loopback test server required');
const env = process.env;
const accounts = { cs: [env.SAFAR_UI_CS_EMAIL, env.SAFAR_UI_CS_PASSWORD], tablet: [env.SAFAR_UI_TABLET_EMAIL, env.SAFAR_UI_TABLET_PASSWORD] };
if (Object.values(accounts).flat().some((value) => !value) || !env.DATABASE_URL) throw new Error('Provide the fixed local accounts (SAFAR_UI_{CS,TABLET}_{EMAIL,PASSWORD}) and DATABASE_URL (npm run seed:local-accounts)');
const desk = env.SAFAR_UI_DESK_LABEL ?? 'Meja 1';
const shots = env.SAFAR_UI_SCREENSHOT_DIR;
const run = randomUUID();
const sessions = { cs: `safar-belowk6-cs-${run}`, tablet: `safar-belowk6-tablet-${run}` };
const pool = new pg.Pool({ connectionString: env.DATABASE_URL });
function browser(session, ...args) {
	const result = spawnSync(env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error) throw result.error;
	return { status: result.status, output: (result.stdout ?? '') + (result.stderr ?? '') };
}
const as = (who) => (...args) => {
	const result = browser(sessions[who], ...args);
	if (result.status !== 0) throw new Error(`Browser command failed (${who}): ${args.join(' ').slice(0, 120)}: ${result.output}`);
	return result.output;
};
const cs = as('cs'), tablet = as('tablet');
const read = (runner, js) => { let value = JSON.parse(runner('eval', `JSON.stringify(${js})`).trim()); if (typeof value === 'string') { try { value = JSON.parse(value); } catch { /* plain text */ } } return value; };
function ref(snapshot, label) {
	const match = snapshot.split('\n').find((line) => line.includes(label))?.match(/\bref=(e\d+)\]/);
	if (!match) throw new Error(`Element not found: ${label}`);
	return `@${match[1]}`;
}
function login(runner, [email, password], landing) {
	runner('open', new URL('/login', origin).href);
	waitForLoginHydration(runner);
	const snapshot = runner('snapshot', '-i');
	runner('fill', ref(snapshot, 'textbox "Email"'), email);
	runner('fill', ref(snapshot, 'textbox "Kata sandi"'), password);
	runner('click', ref(snapshot, 'button "Masuk"'));
	runner('wait', '--url', `**${landing}`);
}
const shot = (runner, name) => { if (shots) runner('screenshot', join(shots, name)); };
function expect(condition, message) { if (!condition) throw new Error(message); }

let created = false;
const ticketId = randomUUID(), assignmentId = randomUUID(), publicationId = randomUUID(), draftId = randomUUID();
const ringId = randomUUID(), braceletId = randomUUID();
const table = { jewelry: [{ key: 'jewelry:K17', label: 'K17', purity: '70,83%–74,99%', percent: '80,00%', amount: '1306000' }], sell: [], buyback: [], other: [] };
try {
	const user = async (email) => (await pool.query('SELECT id FROM "user" WHERE lower(email) = lower($1)', [email])).rows[0]?.id;
	const [csId, tabletId] = [await user(accounts.cs[0]), await user(accounts.tablet[0])];
	expect(csId && tabletId, 'Fixed CS or tablet account missing; run npm run seed:local-accounts');
	if ((await pool.query('SELECT 1 FROM service_desk_assignments WHERE lower(btrim(desk_label)) = lower(btrim($1)) AND released_at IS NULL', [desk])).rowCount) throw new Error(`${desk} is in use; free it before this check`);
	const token = createHash('sha256').update(`safar-customer-tablet:${tabletId}`).digest('base64url');
	const hash = createHash('sha256').update(token).digest('hex');
	const number = 900000000 + Math.floor(Math.random() * 99999999);
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await client.query("INSERT INTO reference_price_publications (id, published_by, published_at, entries, inputs, parameters, price_table) VALUES ($1, $2, '1900-01-01', $3, '{}', '{}', $4)",
			[publicationId, csId, JSON.stringify([{ name: 'Buyback perhiasan K17', unit: 'gram', amount: '1306000' }]), JSON.stringify(table)]);
		await client.query("INSERT INTO queue_tickets (id, service_date, lane, number) VALUES ($1, '1900-01-01', 'perhiasan', $2)", [ticketId, number]);
		await client.query("INSERT INTO service_sessions (ticket_id, owner_id, transaction_intent, item_count, service_stage, price_publication_id) VALUES ($1, $2, 'customer_sells', 2, 'validation', $3)", [ticketId, csId, publicationId]);
		await client.query('INSERT INTO order_drafts (id, ticket_id, created_by) VALUES ($1, $2, $3)', [draftId, ticketId, csId]);
		for (const [order, [id, name]] of [[ringId, 'Cincin terima'], [braceletId, 'Gelang rendah']].entries()) {
			await client.query("INSERT INTO service_items (id, ticket_id, description, created_at) VALUES ($1, $2, $3, now() - make_interval(mins => $4))", [id, ticketId, name, 60 - order]);
			for (const phase of ['initial', 'validation']) for (const [index, kind] of ['magnet', 'weight', 'xrf', 'water'].entries())
				await client.query(`INSERT INTO inspection_notes (id, item_id, actor_id, phase, kind, status, note, weight_grams, purity_percent, created_at) VALUES ($1, $2, $3, $4, $5, 'recorded', '', $6, $7, now() - make_interval(mins => $8))`,
					[randomUUID(), id, csId, phase, kind, kind === 'weight' ? (phase === 'initial' ? '1.32' : '1.30') : null, kind === 'xrf' ? '71.05' : null, (phase === 'initial' ? 20 : 10) - index]);
			await client.query("INSERT INTO item_purity_assessments (id, item_id, actor_id, phase, purity_percent, created_at) VALUES ($1, $2, $3, 'initial', 71.05, now() - interval '15 minutes')", [randomUUID(), id, csId]);
		}
		await client.query("INSERT INTO item_purity_assessments (id, item_id, actor_id, phase, karat, created_at) VALUES ($1, $2, $3, 'validation', 'K17', now() - interval '5 minutes')", [randomUUID(), ringId, csId]);
		await client.query('INSERT INTO service_desk_assignments (id, ticket_id, desk_label, assigned_by) VALUES ($1, $2, $3, $4)', [assignmentId, ticketId, desk, csId]);
		await client.query('UPDATE customer_pairings SET device_hash = NULL, device_expires_at = NULL WHERE device_hash = $1', [hash]);
		await client.query("INSERT INTO customer_pairings (desk_assignment_id, device_hash, device_expires_at, created_by) VALUES ($1, $2, 'infinity', $3)", [assignmentId, hash, csId]);
		await client.query('COMMIT');
		created = true;
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }

	// CS: the bracelet's Kadar final is picked as below K6.
	login(cs, accounts.cs, '/admin');
	cs('set', 'viewport', '1440', '1000');
	cs('open', new URL(`/admin/antrean?sesi=${ticketId}`, origin).href);
	cs('wait', '#tab-validation');
	cs('click', '#tab-validation');
	cs('wait', 'section[aria-label="Checklist validasi"]');
	const card = 'document.querySelectorAll(\'section[aria-label="Checklist validasi"] .card\')[1]';
	cs('wait', '--fn', `${card}?.querySelector(".purity select:not([disabled])")`, '--timeout', '15000');
	cs('eval', `(() => { const s = ${card}.querySelector(".purity select"); s.value = "below"; s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
	cs('eval', `${card}.querySelector(".purity button").click()`);
	cs('wait', '--text', 'Kadar final tersimpan.');
	const saved = (await pool.query("SELECT purity_percent, karat FROM item_purity_assessments WHERE item_id = $1 AND phase = 'validation'", [braceletId])).rows;
	expect(saved.length === 1 && saved[0].karat === 'below' && saved[0].purity_percent === null, `Below K6 not stored: ${JSON.stringify(saved)}`);
	cs('wait', '--fn', `${card}.querySelector(".rejected")`, '--timeout', '10000');
	const dl = read(cs, `[...${card}.querySelectorAll(".estimate dl div")].map((d) => d.querySelector("dt").textContent + ":" + d.querySelector("dd").textContent)`);
	expect(dl[0] === 'Karat:Di bawah K6' && dl[2] === 'Harga final:Rp 0', `Card values wrong: ${JSON.stringify(dl)}`);
	expect(read(cs, `${card}.querySelector(".rejected").textContent`).includes('Tidak diterima.'), 'Rejected notice missing');
	cs('eval', `${card}.scrollIntoView({ block: "center" })`);
	cs('wait', '300');
	shot(cs, 'below-k6-cs-card-1440.png');

	// Tablet: Rp 0, Tidak diterima and the karat "Di bawah K6" on the bracelet's row; the ring keeps 17K and its price.
	login(tablet, accounts.tablet, '/pelanggan');
	tablet('set', 'viewport', '1280', '800');
	tablet('wait', '--fn', 'document.querySelectorAll(".results tbody tr")[1]?.querySelector(".refused")', '--timeout', '20000');
	const rows = read(tablet, '[...document.querySelectorAll(".results tbody tr")].map((tr) => ({ karat: tr.querySelector(".karat")?.textContent, price: tr.lastElementChild.innerText.replace(/\\s+/g, " ").trim() }))');
	expect(JSON.stringify(rows) === JSON.stringify([{ karat: '17K', price: 'Rp 1.698.000' }, { karat: 'Di bawah K6', price: 'Rp 0 Tidak diterima' }]), `Tablet rows wrong: ${JSON.stringify(rows)}`);
	tablet('eval', 'document.querySelector(".results").scrollIntoView({ block: "center" })');
	tablet('wait', '300');
	shot(tablet, 'below-k6-tablet-1280.png');
	tablet('set', 'viewport', '390', '844');
	tablet('wait', '400');
	const width = Number(tablet('eval', 'document.documentElement.scrollWidth').trim());
	expect(width <= 390, `Tablet overflows at 390px: ${width}`);

	// Tinjau & akad: no amount can be typed for the bracelet, and the details cannot be saved.
	const openDraft = () => { cs('click', '#tab-draft'); cs('wait', '--fn', 'document.querySelectorAll(".detail .lines li").length > 0', '--timeout', '15000'); };
	const saveButton = '[...document.querySelectorAll(".detail button")].find((b) => b.textContent.startsWith("Simpan rincian"))';
	openDraft();
	const lines = () => read(cs, '[...document.querySelectorAll(".detail .lines > li")].map((li) => ({ name: li.querySelector("strong").textContent, disabled: li.querySelector("input[inputmode=numeric]").disabled, value: li.querySelector("input[inputmode=numeric]").value, rejected: li.querySelector(".formula.rejected")?.textContent.trim() ?? null }))');
	cs('wait', '--fn', 'document.querySelector(".detail .formula.rejected")', '--timeout', '15000');
	const before = lines();
	expect(before.length === 2 && before[0].value === '1.698.000' && !before[0].rejected && before[1].disabled && before[1].value === '' && before[1].rejected?.startsWith('Tidak diterima · Rp 0.'), `Detail lines wrong: ${JSON.stringify(before)}`);
	expect(read(cs, `${saveButton}?.disabled`) === true, 'Save offered with an item below K6');
	expect(read(cs, 'document.querySelector(".detail").innerText').includes('Rincian dapat disimpan setelah barang dengan kadar di bawah K6 dikeluarkan dari transaksi.'), 'Below K6 hint missing');
	cs('eval', 'document.querySelector(".detail .formula.rejected").scrollIntoView({ block: "center" })');
	cs('wait', '300');
	shot(cs, 'below-k6-cs-detail-1440.png');

	// Taken out from its card after a second click, with the reason "Kadar di bawah K6".
	cs('click', '#tab-validation');
	cs('wait', '--fn', `${card}?.querySelector(".rejected button")`, '--timeout', '15000');
	cs('eval', `${card}.querySelector(".rejected button").click()`);
	cs('wait', '--fn', `${card}.querySelector(".reject-actions")`, '--timeout', '5000');
	cs('eval', `${card}.querySelector(".reject-actions button.danger").click()`);
	cs('wait', '--text', 'Barang dikeluarkan dari transaksi.');
	const removed = (await pool.query('SELECT removed_at IS NOT NULL AS removed, removal_reason FROM service_items WHERE id = $1', [braceletId])).rows[0];
	expect(removed.removed && removed.removal_reason === 'Kadar di bawah K6', `Bracelet not taken out: ${JSON.stringify(removed)}`);
	cs('wait', '--fn', 'document.querySelectorAll(\'section[aria-label="Checklist validasi"] .card\').length === 1', '--timeout', '10000');
	openDraft();
	cs('wait', '--fn', 'document.querySelectorAll(".detail .lines > li").length === 1', '--timeout', '15000');
	const after = lines();
	expect(after.length === 1 && after[0].name === 'Cincin terima' && after[0].value === '1.698.000', `Detail after removal wrong: ${JSON.stringify(after)}`);
	cs('wait', '--fn', `${saveButton}?.disabled === false`, '--timeout', '10000');
	console.log('Below K6 UI passed: Kadar final "Di bawah K6" is stored as a karat, the CS card says Tidak diterima with Rp 0, the tablet row shows Di bawah K6, Rp 0 and Tidak diterima, the amount is locked and the details cannot be saved until the item is taken out with the reason "Kadar di bawah K6"; then the details carry on with the remaining item.');
} finally {
	for (const runner of [cs, tablet]) { try { runner('close'); } catch { /* already closed */ } }
	if (created) {
		const items = [ringId, braceletId];
		await pool.query('DELETE FROM item_purity_assessments WHERE item_id = ANY($1)', [items]);
		await pool.query('DELETE FROM inspection_notes WHERE item_id = ANY($1)', [items]);
		await pool.query('DELETE FROM service_stage_events WHERE ticket_id = $1', [ticketId]);
		await pool.query('DELETE FROM service_items WHERE id = ANY($1) AND ticket_id = $2', [items, ticketId]);
		await pool.query('DELETE FROM order_drafts WHERE id = $1 AND ticket_id = $2', [draftId, ticketId]);
		await pool.query('DELETE FROM customer_pairings WHERE desk_assignment_id = $1', [assignmentId]);
		await pool.query('DELETE FROM service_desk_assignments WHERE ticket_id = $1', [ticketId]);
		await pool.query('DELETE FROM service_sessions WHERE ticket_id = $1', [ticketId]);
		await pool.query('DELETE FROM queue_tickets WHERE id = $1 AND service_date = $2', [ticketId, '1900-01-01']);
		await pool.query('DELETE FROM reference_price_publications WHERE id = $1', [publicationId]);
	}
	await pool.end();
}
