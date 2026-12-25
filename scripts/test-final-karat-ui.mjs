// Browser check of the Kadar final picked as a karat (owner, 2026-12-24). A selling session of the fixed local CS at
// validation, placed at the fixed desk, has one jewelry item with both checklists done and an Estimasi kadar awal of
// 71,05%; its prices come from a test publication (1900-01-01, fixed for the session, never the newest). The CS picks
// K17 from the dropdown under the validation checklist: it is stored as the karat with no percent, and the card shows
// "17 karat" and the price of K17. The tablet's validation table has no purity column ("Karat" only) and shows 17K and
// the price. The last choice is "Di bawah K6 (tidak diterima)" (scripts/test-below-k6-ui.mjs). Uses the fixed local accounts, desk and tablet from `npm run seed:local-accounts`; everything it creates
// is removed by id afterwards.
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
const sessions = { cs: `safar-karat-cs-${run}`, tablet: `safar-karat-tablet-${run}` };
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
const ticketId = randomUUID(), assignmentId = randomUUID(), itemId = randomUUID(), publicationId = randomUUID();
const table = { jewelry: [{ key: 'jewelry:K17', label: 'K17', purity: '70,83%–74,99%', percent: '80,00%', amount: '1306000' }, { key: 'jewelry:K18', label: 'K18', purity: '75,00%–79,16%', percent: '80,00%', amount: '1383000' }], sell: [], buyback: [], other: [] };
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
		await client.query("INSERT INTO service_sessions (ticket_id, owner_id, transaction_intent, item_count, service_stage, price_publication_id) VALUES ($1, $2, 'customer_sells', 1, 'validation', $3)", [ticketId, csId, publicationId]);
		await client.query("INSERT INTO service_items (id, ticket_id, description) VALUES ($1, $2, 'Cincin karat')", [itemId, ticketId]);
		for (const phase of ['initial', 'validation']) for (const [index, kind] of ['magnet', 'weight', 'xrf', 'water'].entries())
			await client.query(`INSERT INTO inspection_notes (id, item_id, actor_id, phase, kind, status, note, weight_grams, purity_percent, created_at) VALUES ($1, $2, $3, $4, $5, 'recorded', '', $6, $7, now() - make_interval(mins => $8))`,
				[randomUUID(), itemId, csId, phase, kind, kind === 'weight' ? (phase === 'initial' ? '1.32' : '1.30') : null, kind === 'xrf' ? '71.05' : null, (phase === 'initial' ? 20 : 10) - index]);
		await client.query("INSERT INTO item_purity_assessments (id, item_id, actor_id, phase, purity_percent, created_at) VALUES ($1, $2, $3, 'initial', 71.05, now() - interval '15 minutes')", [randomUUID(), itemId, csId]);
		await client.query('INSERT INTO service_desk_assignments (id, ticket_id, desk_label, assigned_by) VALUES ($1, $2, $3, $4)', [assignmentId, ticketId, desk, csId]);
		await client.query('UPDATE customer_pairings SET device_hash = NULL, device_expires_at = NULL WHERE device_hash = $1', [hash]);
		await client.query("INSERT INTO customer_pairings (desk_assignment_id, device_hash, device_expires_at, created_by) VALUES ($1, $2, 'infinity', $3)", [assignmentId, hash, csId]);
		await client.query('COMMIT');
		created = true;
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }

	// CS: the Kadar final of jewelry is a karat dropdown (Murni, K24 down to K6), not a percent field.
	login(cs, accounts.cs, '/admin');
	cs('set', 'viewport', '1440', '1000');
	cs('open', new URL(`/admin/antrean?sesi=${ticketId}`, origin).href);
	cs('wait', '#tab-validation');
	cs('click', '#tab-validation');
	cs('wait', 'section[aria-label="Checklist validasi"]');
	const card = 'document.querySelector(\'section[aria-label="Checklist validasi"] .card\')';
	cs('wait', '--fn', `${card}?.querySelector(".purity select:not([disabled])")`, '--timeout', '15000');
	const options = read(cs, `[...${card}.querySelectorAll(".purity select option")].map((o) => o.textContent)`);
	expect(options.length === 22 && options[0] === 'Pilih karat' && options[1] === 'Murni (99,99%)' && options[2] === 'K24 (99,90–99,98%)' && options[20] === 'K6 (25,00–29,15%)' && options[21] === 'Di bawah K6 (tidak diterima)', `Karat options wrong: ${JSON.stringify(options)}`);
	expect(!read(cs, `Boolean(${card}.querySelector(".purity input"))`), 'Kadar final still a percent field');
	cs('eval', `(() => { const s = ${card}.querySelector(".purity select"); s.value = "K17"; s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
	cs('eval', `${card}.querySelector(".purity button").click()`);
	cs('wait', '--text', 'Kadar final tersimpan.');
	const saved = (await pool.query("SELECT purity_percent, karat FROM item_purity_assessments WHERE item_id = $1 AND phase = 'validation'", [itemId])).rows;
	expect(saved.length === 1 && saved[0].karat === 'K17' && saved[0].purity_percent === null, `Karat not stored as a karat: ${JSON.stringify(saved)}`);
	cs('wait', '--fn', `${card}.querySelector(".estimate .label strong")?.textContent === "17 karat"`, '--timeout', '10000');
	const dl = read(cs, `[...${card}.querySelectorAll(".estimate dl div")].map((d) => d.querySelector("dt").textContent + ":" + d.querySelector("dd").textContent)`);
	expect(JSON.stringify(dl) === JSON.stringify(['Karat:17 karat', 'Harga acuan per gram:Rp 1.306.000', 'Harga final:Rp 1.698.000']), `Card values wrong: ${JSON.stringify(dl)}`);
	cs('eval', `${card}.scrollIntoView({ block: "center" })`);
	cs('wait', '300');
	shot(cs, 'karat-cs-1440.png');
	// The cut consent form under Cek emas: the only item is chosen and the usual action filled in, editable; an edited
	// action counts as unsaved, the prefilled one does not.
	cs('click', '#tab-items');
	cs('wait', '--fn', 'document.querySelector("section[data-unsaved] form textarea")', '--timeout', '15000');
	const consent = () => read(cs, '(() => { const s = document.querySelector("section[data-unsaved]"); return { item: s.querySelector("form select").value, action: s.querySelector("form textarea").value, unsaved: s.dataset.unsaved }; })()');
	expect(JSON.stringify(consent()) === JSON.stringify({ item: itemId, action: 'Pemotongan kecil untuk uji kadar', unsaved: 'false' }), `Consent form not prefilled: ${JSON.stringify(consent())}`);
	cs('fill', 'section[data-unsaved] form textarea', 'Pemotongan kecil di bagian kait untuk uji kadar');
	expect(consent().unsaved === 'true', 'Edited consent action not counted as unsaved');
	cs('fill', 'section[data-unsaved] form textarea', 'Pemotongan kecil untuk uji kadar');
	expect(consent().unsaved === 'false', 'Restored consent action still counted as unsaved');
	cs('eval', 'document.querySelector("section[data-unsaved] form").scrollIntoView({ block: "center" })');
	cs('wait', '300');
	shot(cs, 'karat-cs-consent-1440.png');

	// Tablet: in validation the table names the karat only; no purity column, no percent.
	login(tablet, accounts.tablet, '/pelanggan');
	tablet('set', 'viewport', '1280', '800');
	tablet('wait', '--fn', '[...document.querySelectorAll(".results td")].at(-1)?.textContent.trim().startsWith("Rp")', '--timeout', '20000');
	const heads = read(tablet, '[...document.querySelectorAll(".results th")].map((th) => th.textContent.trim())');
	expect(JSON.stringify(heads) === JSON.stringify(['No', 'Barang', 'Status', 'Berat awal → validasi', 'Karat', 'Harga']), `Tablet headers wrong: ${JSON.stringify(heads)}`);
	expect(read(tablet, 'document.querySelector(".results .karat")?.textContent') === '17K', 'Tablet karat wrong');
	expect(read(tablet, '[...document.querySelectorAll(".results td")].at(-1).textContent.trim()') === 'Rp 1.698.000', 'Tablet price wrong');
	expect(!read(tablet, 'document.querySelector(".results").innerText.includes("%")'), 'Tablet validation table shows a percent');
	tablet('eval', 'document.querySelector(".results").scrollIntoView({ block: "center" })');
	tablet('wait', '300');
	shot(tablet, 'karat-tablet-1280.png');
	tablet('set', 'viewport', '390', '844');
	tablet('wait', '400');
	const width = Number(tablet('eval', 'document.documentElement.scrollWidth').trim());
	expect(width <= 390, `Tablet overflows at 390px: ${width}`);
	console.log('Final karat UI passed: the cut consent form chooses the only item and fills in the usual action; the CS picks the Kadar final of jewelry from Murni and K24 to K6, stored as the karat without a percent and priced as K17; the tablet validation table shows Karat 17K and the price with no purity column.');
} finally {
	for (const runner of [cs, tablet]) { try { runner('close'); } catch { /* already closed */ } }
	if (created) {
		await pool.query('DELETE FROM item_purity_assessments WHERE item_id = $1', [itemId]);
		await pool.query('DELETE FROM inspection_notes WHERE item_id = $1', [itemId]);
		await pool.query('DELETE FROM service_stage_events WHERE ticket_id = $1', [ticketId]);
		await pool.query('DELETE FROM service_items WHERE id = $1 AND ticket_id = $2', [itemId, ticketId]);
		await pool.query('DELETE FROM customer_pairings WHERE desk_assignment_id = $1', [assignmentId]);
		await pool.query('DELETE FROM service_desk_assignments WHERE ticket_id = $1', [ticketId]);
		await pool.query('DELETE FROM service_sessions WHERE ticket_id = $1', [ticketId]);
		await pool.query('DELETE FROM queue_tickets WHERE id = $1 AND service_date = $2', [ticketId, '1900-01-01']);
		await pool.query('DELETE FROM reference_price_publications WHERE id = $1', [publicationId]);
	}
	await pool.end();
}
