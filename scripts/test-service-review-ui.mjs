// Browser check of the customer's review after a completed service. A session of the fixed local CS is placed at the
// fixed desk and completed directly in the database (as completeServiceSession does after a confirmed payment: the desk
// is released in the same transaction). The desk tablet then asks for a review; the customer picks 4, writes a comment
// and sends it, sees the thank-you, and the administrator finds the review on Penilaian CS. Uses the fixed local
// accounts, desk and tablet from `npm run seed:local-accounts`; the session it creates (a 1900-01-01 ticket, never
// shown in today's queue) and its review are removed by id afterwards.
import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import pg from 'pg';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const origin = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(origin.hostname)) throw new Error('Loopback test server required');
const env = process.env;
const accounts = { admin: [env.SAFAR_UI_ADMIN_EMAIL, env.SAFAR_UI_ADMIN_PASSWORD], cs: [env.SAFAR_UI_CS_EMAIL, env.SAFAR_UI_CS_PASSWORD], tablet: [env.SAFAR_UI_TABLET_EMAIL, env.SAFAR_UI_TABLET_PASSWORD] };
if (Object.values(accounts).flat().some((value) => !value) || !env.DATABASE_URL) throw new Error('Provide the fixed local accounts (SAFAR_UI_{ADMIN,CS,TABLET}_{EMAIL,PASSWORD}) and DATABASE_URL (npm run seed:local-accounts)');
const desk = env.SAFAR_UI_DESK_LABEL ?? 'Meja 1';
const shots = env.SAFAR_UI_SCREENSHOT_DIR;
const run = randomUUID();
const comment = `Pelayanan ramah, uji otomatis ${run}`;
const sessions = { admin: `safar-review-admin-${run}`, tablet: `safar-review-tablet-${run}` };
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
const admin = as('admin'), tablet = as('tablet');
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

const ticketId = randomUUID(), assignmentId = randomUUID();
let created = false;
try {
	const user = async (email) => (await pool.query('SELECT id FROM "user" WHERE lower(email) = lower($1)', [email])).rows[0]?.id;
	const [csId, tabletId] = [await user(accounts.cs[0]), await user(accounts.tablet[0])];
	expect(csId && tabletId, 'Fixed CS or tablet account missing; run npm run seed:local-accounts');
	if ((await pool.query('SELECT 1 FROM service_desk_assignments WHERE lower(btrim(desk_label)) = lower(btrim($1)) AND released_at IS NULL', [desk])).rowCount) throw new Error(`${desk} is in use; free it before this check`);
	// The tablet's device hash, as the server derives it from the tablet account.
	const token = createHash('sha256').update(`safar-customer-tablet:${tabletId}`).digest('base64url');
	const hash = createHash('sha256').update(token).digest('hex');
	const number = 900000000 + Math.floor(Math.random() * 99999999);
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await client.query("INSERT INTO queue_tickets (id, service_date, lane, number) VALUES ($1, '1900-01-01', 'lm', $2)", [ticketId, number]);
		await client.query('INSERT INTO service_sessions (ticket_id, owner_id) VALUES ($1, $2)', [ticketId, csId]);
		await client.query('INSERT INTO service_desk_assignments (id, ticket_id, desk_label, assigned_by) VALUES ($1, $2, $3, $4)', [assignmentId, ticketId, desk, csId]);
		await client.query('UPDATE customer_pairings SET device_hash = NULL, device_expires_at = NULL WHERE device_hash = $1', [hash]);
		await client.query("INSERT INTO customer_pairings (desk_assignment_id, device_hash, device_expires_at, created_by) VALUES ($1, $2, 'infinity', $3)", [assignmentId, hash, csId]);
		await client.query('COMMIT');
		created = true;
		await client.query('BEGIN');
		await client.query('UPDATE service_sessions SET completed_at = now(), completed_by = $2 WHERE ticket_id = $1', [ticketId, csId]);
		await client.query('UPDATE service_desk_assignments SET released_at = now() WHERE id = $1', [assignmentId]);
		await client.query('COMMIT');
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }

	// The tablet asks for a review of the completed service.
	login(tablet, accounts.tablet, '/pelanggan');
	tablet('wait', '--text', 'Bagaimana pelayanan kami hari ini?');
	const prompt = read(tablet, 'document.querySelector("main").innerText');
	expect(prompt.includes(`LM-${number}`), 'Ticket number missing on the review card');
	const sendDisabled = () => read(tablet, '[...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Kirim penilaian").disabled');
	expect(sendDisabled() === true, 'Send must wait for a score');
	expect(['Pelayanan', 'Kecepatan', 'Penampilan', 'Catatan'].every((text) => prompt.includes(text)) && !prompt.includes('tidak wajib'), 'Three aspects and the Catatan label expected');
	shot(tablet, 'review-tablet-prompt.png');
	// Pelayanan 4, Kecepatan 5, Penampilan 2: sending waits until all three are chosen.
	tablet('click', 'label:has(input[name="rating"][value="4"])');
	tablet('click', 'label:has(input[name="speed"][value="5"])');
	expect(sendDisabled() === true, 'Send must wait for all three aspects');
	tablet('click', 'label:has(input[name="appearance"][value="2"])');
	expect(read(tablet, 'document.querySelector("input[name=rating][value=\\"4\\"]").checked') === true, 'Score 4 not chosen');
	expect(sendDisabled() === false, 'Send must be possible after three scores');
	tablet('fill', '#review-comment', comment);
	shot(tablet, 'review-tablet-filled.png');
	tablet('eval', '[...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Kirim penilaian").click()');
	tablet('wait', '--text', 'Penilaian Anda sudah kami terima');
	shot(tablet, 'review-tablet-thanks.png');
	const saved = (await pool.query('SELECT cs_id, rating, speed_rating, appearance_rating, comment FROM service_reviews WHERE ticket_id = $1', [ticketId])).rows;
	expect(saved.length === 1 && saved[0].cs_id === csId && saved[0].rating === 4 && saved[0].speed_rating === 5 && saved[0].appearance_rating === 2 && saved[0].comment === comment, `Review not stored as sent: ${JSON.stringify(saved)}`);

	// The administrator reads it on Penilaian CS.
	login(admin, accounts.admin, '/admin');
	admin('open', new URL('/admin/penilaian-cs', origin).href);
	admin('wait', '--text', comment);
	const recap = read(admin, 'document.querySelector("main").innerText.replace(/\\s+/g, " ")');
	expect(recap.includes('Rekap per CS') && recap.includes('Pelayanan 4') && recap.includes('Kecepatan 5') && recap.includes('Penampilan 2'), 'Recap missing');
	shot(admin, 'review-admin-recap.png');
	console.log('Service review UI check passed');
} finally {
	for (const runner of [admin, tablet]) { try { runner('close'); } catch { /* already closed */ } }
	if (created) {
		await pool.query('DELETE FROM service_reviews WHERE ticket_id = $1', [ticketId]);
		await pool.query('DELETE FROM customer_pairings WHERE desk_assignment_id = $1', [assignmentId]);
		await pool.query('DELETE FROM service_desk_assignments WHERE id = $1 AND ticket_id = $2', [assignmentId, ticketId]);
		await pool.query('DELETE FROM service_sessions WHERE ticket_id = $1', [ticketId]);
		await pool.query('DELETE FROM queue_tickets WHERE id = $1 AND service_date = $2', [ticketId, '1900-01-01']);
	}
	await pool.end();
}
