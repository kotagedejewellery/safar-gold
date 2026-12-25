// Browser check of selling logam mulia (owner, 2026-12-25): one check by XRF and PMV, no cutting and no validation.
// A selling LM session of the fixed local CS with a saved identity and payout account, placed at the fixed desk. The
// tablet asks the customer to check their data with the account in full and "Rekening" among the parts to fix. The CS
// page has no Validasi tab; an item needs its buyback category; its weight, XRF percent and PMV verdict are recorded on
// its card. A bar PMV finds not matching shows Tidak diterima and is taken out; the other goes straight to Tinjau &
// akad at the category's price. Uses the fixed local accounts, desk and tablet from `npm run seed:local-accounts`;
// everything it creates is removed by id afterwards.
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
const sessions = { cs: `safar-lm-cs-${run}`, tablet: `safar-lm-tablet-${run}` };
const pool = new pg.Pool({ connectionString: env.DATABASE_URL });
const as = (who) => (...args) => {
	const result = spawnSync(env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', sessions[who], ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error) throw result.error;
	if (result.status !== 0) throw new Error(`Browser command failed (${who}): ${args.join(' ').slice(0, 160)}: ${(result.stdout ?? '') + (result.stderr ?? '')}`);
	return (result.stdout ?? '') + (result.stderr ?? '');
};
const cs = as('cs'), tablet = as('tablet');
const read = (runner, js) => { let value = JSON.parse(runner('eval', `JSON.stringify(${js})`).trim()); if (typeof value === 'string') { try { value = JSON.parse(value); } catch { /* plain text */ } } return value; };
const until = (runner, js, ms = '15000') => runner('wait', '--fn', js, '--timeout', ms);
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
const q = (value) => JSON.stringify(value);

let created = false;
const ticketId = randomUUID(), assignmentId = randomUUID(), publicationId = randomUUID(), requestId = randomUUID();
const table = { jewelry: [], sell: [], buyback: [{ id: 'rm-3-5', label: 'RM 3-5 gr', perGram: '2100000' }], other: [] };
try {
	const user = async (email) => (await pool.query('SELECT id FROM "user" WHERE lower(email) = lower($1)', [email])).rows[0]?.id;
	const [csId, tabletId] = [await user(accounts.cs[0]), await user(accounts.tablet[0])];
	expect(csId && tabletId, 'Fixed CS or tablet account missing; run npm run seed:local-accounts');
	if ((await pool.query('SELECT 1 FROM service_desk_assignments WHERE lower(btrim(desk_label)) = lower(btrim($1)) AND released_at IS NULL', [desk])).rowCount) throw new Error(`${desk} is in use; free it before this check`);
	const token = createHash('sha256').update(`safar-customer-tablet:${tabletId}`).digest('base64url');
	const hash = createHash('sha256').update(token).digest('hex');
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await client.query("INSERT INTO reference_price_publications (id, published_by, published_at, entries, inputs, parameters, price_table) VALUES ($1, $2, '1900-01-01', $3, '{}', '{}', $4)",
			[publicationId, csId, JSON.stringify([{ name: 'Buyback RM 3-5 gr', unit: 'gram', amount: '2100000' }]), JSON.stringify(table)]);
		await client.query("INSERT INTO queue_tickets (id, service_date, lane, number) VALUES ($1, '1900-01-01', 'lm', $2)", [ticketId, 900000000 + Math.floor(Math.random() * 99999999)]);
		await client.query(`INSERT INTO service_sessions (ticket_id, owner_id, transaction_intent, item_count, service_stage, price_publication_id, customer_name, customer_phone, customer_nik, payout_bank, payout_account_number, payout_account_name)
			VALUES ($1, $2, 'customer_sells', 2, 'welcome', $3, 'Pelanggan Uji LM', '081234567890', '3401234567890012', 'BCA', '1234567890', 'Pelanggan Uji LM')`, [ticketId, csId, publicationId]);
		await client.query('INSERT INTO service_desk_assignments (id, ticket_id, desk_label, assigned_by) VALUES ($1, $2, $3, $4)', [assignmentId, ticketId, desk, csId]);
		await client.query('UPDATE customer_pairings SET device_hash = NULL, device_expires_at = NULL WHERE device_hash = $1', [hash]);
		await client.query("INSERT INTO customer_pairings (desk_assignment_id, device_hash, device_expires_at, created_by) VALUES ($1, $2, 'infinity', $3)", [assignmentId, hash, csId]);
		await client.query('COMMIT');
		created = true;
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }

	login(tablet, accounts.tablet, '/pelanggan');
	tablet('set', 'viewport', '1280', '800');
	until(tablet, 'document.querySelector(".journey")');
	expect(read(tablet, '[...document.querySelectorAll(".journey strong")].map((e) => e.textContent)').join() === 'Cek emas,Tinjau & akad', 'Welcome still names cutting or validation');
	shot(tablet, 'lm-tablet-welcome-1280.png');

	login(cs, accounts.cs, '/admin');
	cs('set', 'viewport', '1440', '1000');
	cs('open', new URL(`/admin/antrean?sesi=${ticketId}`, origin).href);
	cs('wait', '#tab-items');
	expect(read(cs, '[...document.querySelectorAll("[role=tab]")].map((e) => e.textContent.trim())').join('|') === 'Pelanggan|Cek emas|Tinjau & akad', 'CS tabs wrong');
	expect(!read(cs, '[...document.querySelectorAll(".stage .track .name")].map((e) => e.textContent)').includes('Validasi ulang'), 'Stage strip still has Validasi ulang');

	// The customer checks the data: the account in full, and "Rekening" can be marked as wrong.
	const post = (js) => cs('eval', `(async () => { ${js} })()`);
	const version = (await pool.query('SELECT identity_version FROM service_sessions WHERE ticket_id = $1', [ticketId])).rows[0].identity_version;
	const wording = (await import('../src/lib/whatsapp-consent.ts')).whatsappConsentWording.version;
	await pool.query('INSERT INTO customer_confirmation_requests (id, ticket_id, identity_version, wording_version, assignment_id, device_hash, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7)', [requestId, ticketId, version, wording, assignmentId, hash, csId]);
	until(tablet, 'document.querySelector(".identity .account-number")', '20000');
	expect(read(tablet, 'document.querySelector(".identity").innerText').includes('1234567890'), 'Account not shown in full');
	tablet('eval', 'document.querySelector("input[name=identity][value=fix]").click()');
	until(tablet, 'document.querySelector("input[name=fix][value=account]")');
	shot(tablet, 'lm-tablet-identity-1280.png');
	tablet('set', 'viewport', '390', '844');
	tablet('wait', '300');
	expect(Number(tablet('eval', 'document.documentElement.scrollWidth').trim()) <= 390, 'Identity screen overflows at 390px');
	shot(tablet, 'lm-tablet-identity-390.png');
	tablet('set', 'viewport', '1280', '800');
	tablet('eval', 'document.querySelector("input[name=fix][value=account]").click()');
	tablet('wait', '200');
	tablet('eval', '[...document.querySelectorAll("button.primary")].find((b) => b.textContent.trim() === "Kirim jawaban").click()');
	tablet('wait', '--text', 'Rekening perlu diperbaiki');
	expect((await pool.query('SELECT fix_fields FROM customer_confirmation_answers WHERE request_id = $1', [requestId])).rows[0].fix_fields.join() === 'account', 'Rekening not stored as the part to fix');

	// Two bars; without a category the item cannot be added.
	cs('click', '#tab-items');
	const label = (text) => `[...document.querySelectorAll("#panel-items form label")].find((l) => l.textContent.trim().startsWith(${q(text)}))`;
	const addButton = '[...document.querySelectorAll("#panel-items button")].find((b) => b.textContent.trim() === "Tambah barang")';
	const set = (element, value, event) => post(`const e = ${element}; e.value = ${q(value)}; e.dispatchEvent(new Event(${q(event)}, { bubbles: true }));`);
	until(cs, `${label('Kategori buyback')}?.querySelector("option[value=rm-3-5]")`);
	for (const name of ['Antam 5 gram uji', 'Batangan palsu uji']) {
		set(`${label('Nama atau keterangan')}.querySelector("input")`, name, 'input');
		expect(read(cs, `${addButton}.disabled`) === true, 'Item offered without a category');
		set(`${label('Kategori buyback')}.querySelector("select")`, 'rm-3-5', 'change');
		until(cs, `!${addButton}.disabled`);
		post(`${addButton}.click()`);
		until(cs, `[...document.querySelectorAll('.card h5')].some((e) => e.textContent.includes(${q(name)}))`);
	}
	const card = (index) => `document.querySelectorAll('section[aria-label="Checklist pemeriksaan logam mulia"] .card')[${index}]`;
	const row = (index, name) => `[...${card(index)}.querySelectorAll(".checks li")].find((li) => li.querySelector(".name").textContent === ${q(name)})`;
	expect(read(cs, `[...${card(0)}.querySelectorAll(".checks .name")].map((e) => e.textContent)`).join('|') === 'Berat (kemasan atau sertifikat)|XRF|PMV', 'Checklist rows wrong');
	expect(read(cs, `${row(0, 'Berat (kemasan atau sertifikat)')}.querySelector("input[type=file]") === null`), 'Weight from the packaging asks for a device photo');
	const photo = (index, name) => post(`const c = document.createElement("canvas"); c.width = 320; c.height = 200; const x = c.getContext("2d"); x.fillStyle = "#234"; x.fillRect(0, 0, 320, 200); x.fillStyle = "#fff"; x.font = "28px sans-serif"; x.fillText(${q(name)}, 20, 100);
		const blob = await new Promise((r) => c.toBlob(r, "image/png")); const d = new DataTransfer(); d.items.add(new File([blob], "layar.png", { type: "image/png" })); const i = ${row(index, name)}.querySelector("input[type=file]"); i.files = d.files; i.dispatchEvent(new Event("change", { bubbles: true }));`);
	const save = (index, name) => { post(`${row(index, name)}.querySelector("button").click()`); until(cs, `${row(index, name)}.querySelector(".state.done")`); };
	const record = (index, verdict) => {
		set(`${row(index, 'Berat (kemasan atau sertifikat)')}.querySelector("input")`, '5,00', 'input'); save(index, 'Berat (kemasan atau sertifikat)');
		until(cs, `${row(index, 'XRF')}.querySelector("input[inputmode=decimal]:not(:disabled)")`);
		set(`${row(index, 'XRF')}.querySelector("input[inputmode=decimal]")`, '99,99', 'input'); photo(index, 'XRF'); save(index, 'XRF');
		until(cs, `${row(index, 'PMV')}.querySelector("select:not(:disabled)")`);
		if (index === 0) { cs('eval', `${card(0)}.scrollIntoView({ block: "center" })`); cs('wait', '300'); shot(cs, 'lm-cs-card-1440.png'); }
		set(`${row(index, 'PMV')}.querySelector("select")`, verdict, 'change'); photo(index, 'PMV'); save(index, 'PMV');
	};
	record(0, 'Sesuai');
	until(tablet, '[...document.querySelectorAll(".results tbody tr")][0]?.innerText.includes("Sesuai")', '20000');
	until(tablet, 'document.querySelector(".device.fixed img")', '20000');
	expect(read(tablet, '[...document.querySelectorAll(".strip .label")].map((e) => e.firstChild.textContent)').join() === 'XRF,PMV', 'Tablet strip wrong');
	expect(read(tablet, '[...document.querySelectorAll(".results th")].map((e) => e.textContent)').join('|') === 'No|Barang|Status|Berat|Kadar XRF|PMV|Kategori|Harga', 'Tablet columns wrong');
	shot(tablet, 'lm-tablet-check-1280.png');
	expect((await pool.query("SELECT count(*)::int AS n FROM item_photos p JOIN inspection_notes n ON n.id = p.note_id JOIN service_items i ON i.id = n.item_id WHERE i.ticket_id = $1 AND n.kind IN ('xrf', 'pmv')", [ticketId])).rows[0].n === 2, 'Evidence photos missing');

	// PMV finds the second bar not matching: Rp 0, Tidak diterima, taken out with its reason; the first goes on.
	record(1, 'Tidak sesuai');
	until(cs, `${card(1)}.querySelector(".rejected")`);
	expect(read(cs, `${card(1)}.querySelector(".rejected").textContent`).includes('Hasil PMV tidak sesuai'), 'Rejected notice missing');
	cs('eval', `${card(1)}.scrollIntoView({ block: "center" })`); cs('wait', '300');
	shot(cs, 'lm-cs-rejected-1440.png');
	until(tablet, 'document.querySelector(".results .refused")', '20000');
	tablet('set', 'viewport', '390', '844'); tablet('wait', '400');
	expect(Number(tablet('eval', 'document.documentElement.scrollWidth').trim()) <= 390, 'Tablet overflows at 390px');
	shot(tablet, 'lm-tablet-rejected-390.png');
	tablet('set', 'viewport', '1280', '800'); tablet('wait', '300');
	shot(tablet, 'lm-tablet-rejected-1280.png');
	const stageOf = async () => (await pool.query('SELECT service_stage FROM service_sessions WHERE ticket_id = $1', [ticketId])).rows[0].service_stage;
	expect(await stageOf() === 'inspection', 'A rejected bar reached Tinjau informasi');
	post(`${card(1)}.querySelector(".rejected button").click()`);
	until(cs, `${card(1)}.querySelector(".reject-actions")`);
	post(`${card(1)}.querySelector(".reject-actions .danger").click()`);
	cs('wait', '--text', 'Barang dikeluarkan dari transaksi.');
	expect(await stageOf() === 'review', 'The remaining bar did not reach Tinjau informasi');
	tablet('wait', '--text', 'Hasil PMV tidak sesuai');
	expect(read(cs, 'document.querySelector(".tab-panel.active .step-bar button").textContent').includes('Tinjau & akad'), 'Cek emas does not lead to Tinjau & akad');
	post('document.querySelector(".tab-panel.active .step-bar button").click()');
	until(cs, '[...document.querySelectorAll("#panel-draft button")].some((b) => b.textContent.trim() === "Siapkan draf order")');
	post('[...document.querySelectorAll("#panel-draft button")].find((b) => b.textContent.trim() === "Siapkan draf order").click()');
	const saveButton = '[...document.querySelectorAll(".detail button")].find((b) => b.textContent.startsWith("Simpan rincian"))';
	until(cs, `${saveButton}?.disabled === false`);
	expect(read(cs, 'document.querySelector(".detail .lines input[inputmode=numeric]").value') === '10.500.000', 'Amount is not weight × category price');
	post(`${saveButton}.click()`);
	const from = Date.now();
	while (!(await pool.query('SELECT 1 FROM transaction_versions WHERE ticket_id = $1', [ticketId])).rowCount) { if (Date.now() - from > 10000) throw new Error('Details not saved'); cs('wait', '300'); }
	console.log('LM buyback UI passed: no cutting or validation on the CS page and tablet, account in full with "Rekening" to fix, category required, weight from the packaging, XRF percent and PMV verdict with photos, a mismatching bar taken out, and the other bar saved at weight × category price.');
} finally {
	for (const runner of [cs, tablet]) { try { runner('close'); } catch { /* already closed */ } }
	if (created) {
		const items = (await pool.query('SELECT id FROM service_items WHERE ticket_id = $1', [ticketId])).rows.map((entry) => entry.id);
		await pool.query('DELETE FROM transaction_version_items WHERE version_id IN (SELECT id FROM transaction_versions WHERE ticket_id = $1)', [ticketId]);
		await pool.query('DELETE FROM transaction_versions WHERE ticket_id = $1', [ticketId]);
		await pool.query('DELETE FROM item_photos WHERE item_id = ANY($1)', [items]);
		await pool.query('DELETE FROM inspection_notes WHERE item_id = ANY($1)', [items]);
		await pool.query('DELETE FROM service_stage_events WHERE ticket_id = $1', [ticketId]);
		await pool.query('DELETE FROM service_items WHERE ticket_id = $1', [ticketId]);
		await pool.query('DELETE FROM order_drafts WHERE ticket_id = $1', [ticketId]);
		await pool.query('DELETE FROM customer_confirmation_answers WHERE request_id = $1', [requestId]);
		await pool.query('DELETE FROM customer_confirmation_requests WHERE ticket_id = $1', [ticketId]);
		await pool.query('DELETE FROM customer_pairings WHERE desk_assignment_id = $1', [assignmentId]);
		await pool.query('DELETE FROM service_desk_assignments WHERE ticket_id = $1', [ticketId]);
		await pool.query('DELETE FROM service_sessions WHERE ticket_id = $1', [ticketId]);
		await pool.query('DELETE FROM queue_tickets WHERE id = $1 AND service_date = $2', [ticketId, '1900-01-01']);
		await pool.query('DELETE FROM reference_price_publications WHERE id = $1', [publicationId]);
	}
	await pool.end();
}
