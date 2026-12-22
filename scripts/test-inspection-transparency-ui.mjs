// Browser check of the check transparency on the desk tablet. A selling session of the fixed local CS is placed at the
// fixed desk with one item, a recorded first weighing and an XRF check under way. The CS adds an item photo from a
// large camera-sized image (shrunk in the browser to fit 1 MiB) and an evidence photo on the weighing; the tablet then
// shows the item photo, the four check cards with their status, the check under way and the evidence photo, and opens
// a photo large. Uses the fixed local accounts, desk and tablet from `npm run seed:local-accounts`; everything it
// creates (a 1900-01-01 ticket, never shown in today's queue) is removed by id afterwards.
import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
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
const sessions = { cs: `safar-transparency-cs-${run}`, tablet: `safar-transparency-tablet-${run}` };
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

// A camera-sized PNG (2400 x 1600, gradient with grain) well over 1 MiB, so the browser has to shrink it.
function cameraImage(path) {
	const width = 2400, height = 1600, rows = Buffer.alloc((width * 3 + 1) * height);
	let seed = 7;
	for (let y = 0; y < height; y++) {
		const row = y * (width * 3 + 1);
		for (let x = 0; x < width; x++) {
			seed = (seed * 1103515245 + 12345) & 0x7fffffff;
			const grain = (seed >> 16) % 13 - 6, at = row + 1 + x * 3;
			rows[at] = Math.max(0, Math.min(255, 180 + (x * 60) / width + grain));
			rows[at + 1] = Math.max(0, Math.min(255, 140 + (y * 50) / height + grain));
			rows[at + 2] = Math.max(0, Math.min(255, 60 + grain));
		}
	}
	const chunk = (type, data) => { const head = Buffer.from(type), size = Buffer.alloc(4), crc = Buffer.alloc(4); size.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(Buffer.concat([head, data])) >>> 0); return Buffer.concat([size, head, data, crc]); };
	const header = Buffer.alloc(13); header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = 2;
	writeFileSync(path, Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]));
}

const ticketId = randomUUID(), assignmentId = randomUUID(), itemId = randomUUID(), weightNote = randomUUID(), xrfNote = randomUUID(), waterNote = randomUUID();
const folder = mkdtempSync(join(tmpdir(), 'safar-transparency-'));
const image = join(folder, 'kamera.png');
let created = false;
try {
	cameraImage(image);
	expect(statSync(image).size > 1048576, 'Test image must be larger than 1 MiB');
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
		await client.query("INSERT INTO queue_tickets (id, service_date, lane, number) VALUES ($1, '1900-01-01', 'perhiasan', $2)", [ticketId, number]);
		await client.query("INSERT INTO service_sessions (ticket_id, owner_id, transaction_intent, item_count, service_stage) VALUES ($1, $2, 'customer_sells', 1, 'inspection')", [ticketId, csId]);
		await client.query("INSERT INTO service_items (id, ticket_id, description) VALUES ($1, $2, 'Cincin transparansi')", [itemId, ticketId]);
		await client.query(`INSERT INTO inspection_notes (id, item_id, actor_id, phase, kind, status, note, weight_grams, created_at) VALUES
			($1, $3, $4, 'initial', 'weight', 'recorded', 'Timbangan meja', 1.32, now() - interval '2 minutes'),
			($2, $3, $4, 'initial', 'xrf', 'pending', '', NULL, now() - interval '1 minute'),
			($5, $3, $4, 'initial', 'water', 'recorded', '', NULL, now() - interval '2 minutes')`, [weightNote, xrfNote, itemId, csId, waterNote]);
		await client.query('INSERT INTO service_desk_assignments (id, ticket_id, desk_label, assigned_by) VALUES ($1, $2, $3, $4)', [assignmentId, ticketId, desk, csId]);
		await client.query('UPDATE customer_pairings SET device_hash = NULL, device_expires_at = NULL WHERE device_hash = $1', [hash]);
		await client.query("INSERT INTO customer_pairings (desk_assignment_id, device_hash, device_expires_at, created_by) VALUES ($1, $2, 'infinity', $3)", [assignmentId, hash, csId]);
		await client.query('COMMIT');
		created = true;
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }

	// CS: an item photo from the large image, then the evidence photo of the weighing.
	login(cs, accounts.cs, '/admin');
	cs('set', 'viewport', '1440', '1000');
	cs('open', new URL(`/admin/antrean?sesi=${ticketId}`, origin).href);
	cs('wait', '#tab-items');
	cs('click', '#tab-items');
	cs('wait', '--text', 'Foto barang');
	cs('select', '.photos select', itemId);
	cs('upload', '.photos input[type=file]', image);
	cs('eval', '[...document.querySelectorAll(".photos button")].find((b) => b.textContent.trim() === "Simpan foto").click()');
	cs('wait', '--text', 'Foto berhasil disimpan.');
	const photo = (await pool.query('SELECT content_type, octet_length(content) AS size FROM item_photos WHERE item_id = $1 AND note_id IS NULL', [itemId])).rows;
	expect(photo.length === 1 && photo[0].content_type === 'image/jpeg' && photo[0].size <= 1048576, `Item photo not shrunk to a JPEG within 1 MiB: ${JSON.stringify(photo)}`);
	cs('upload', 'input[aria-label^="Foto bukti Berat pemeriksaan awal"]', image);
	cs('wait', '--text', 'Foto bukti tersimpan');
	const evidence = (await pool.query('SELECT id FROM item_photos WHERE note_id = $1', [weightNote])).rows;
	expect(evidence.length === 1, 'Evidence photo not linked to the weighing');
	expect(read(cs, 'document.querySelector(".evidence a")?.textContent ?? ""') === 'Foto bukti 1', 'Evidence link missing for the CS');
	cs('click', '.photos button.secondary');
	cs('wait', '1000');
	expect(read(cs, 'document.querySelectorAll(".photos li").length') === 1, 'Evidence photo listed among the item photos');
	cs('eval', 'document.querySelector(".evidence").scrollIntoView({ block: "center" })');
	cs('wait', '300');
	shot(cs, 'transparency-cs-evidence-1440.png');

	// Tablet: item photo, the check strip (the water scale shows its weight, P13), the check under way and the result fixed with its photo.
	login(tablet, accounts.tablet, '/pelanggan');
	tablet('set', 'viewport', '1280', '800');
	tablet('wait', '--text', 'Cincin transparansi');
	tablet('wait', '--fn', 'document.querySelector(".photo-card .photo-fill img")?.complete && document.querySelector(".photo-card .photo-fill img").naturalWidth > 0 && document.querySelector(".device.fixed .photo img")?.complete && document.querySelector(".device.fixed .photo img").naturalWidth > 0');
	const cards = read(tablet, '[...document.querySelectorAll(".strip li")].map((li) => li.className.replace(/ ?svelte-\\S+/g, "").trim() + ":" + li.querySelector(".label").firstChild.textContent + ":" + (li.querySelector("strong, em")?.textContent ?? ""))');
	expect(JSON.stringify(cards) === JSON.stringify(['waiting:Magnet:', 'done:Timbangan air:1,32 gram', 'active:XRF:Berjalan']), `Check strip wrong: ${JSON.stringify(cards)}`);
	expect(read(tablet, 'document.querySelector(".strip")?.getAttribute("aria-label") ?? ""') === 'Pemeriksaan Cincin transparansi', 'Item under check not named');
	// The XRF under way is drawn at work (beam and waves) in place of the dot; the other checks keep their dots.
	expect(read(tablet, '[...document.querySelectorAll(".strip li")].map((li) => li.querySelector("svg.motion")?.getAttribute("class").replace(/ ?svelte-\\S+/g, "") ?? (li.querySelector(".dot") ? "dot" : "")).join(",")') === 'dot,dot,motion xrf', 'XRF under way not drawn at work');
	expect(read(tablet, 'getComputedStyle(document.querySelector(".strip svg.motion .beam")).animationName') !== 'none', 'XRF beam does not move');
	expect(read(tablet, 'document.querySelector(".device.fixed h3")?.textContent ?? ""').startsWith('Berat') && read(tablet, 'document.querySelector(".device.fixed .result-tag strong")?.textContent ?? ""') === '1,32 gram', 'Weighing result missing in the fixed panel');
	tablet('eval', 'document.querySelector(".strip").scrollIntoView({ block: "start" })');
	tablet('wait', '300');
	shot(tablet, 'transparency-tablet-1280.png');
	tablet('click', '.device.fixed button.photo');
	tablet('wait', '--fn', 'document.querySelector("dialog.photo-view")?.open && document.querySelector("dialog.photo-view img")?.complete && document.querySelector("dialog.photo-view img").naturalWidth > 0');
	expect(read(tablet, 'document.querySelector("dialog.photo-view img").alt') === 'Foto saat ditetapkan: Berat, Cincin transparansi', 'Large photo not labelled');
	shot(tablet, 'transparency-tablet-photo-1280.png');
	tablet('eval', '[...document.querySelectorAll("dialog.photo-view button")].find((b) => b.textContent.trim() === "Tutup").click()');
	tablet('wait', '--fn', '!document.querySelector("dialog.photo-view").open');
	tablet('set', 'viewport', '390', '844');
	tablet('wait', '400');
	const width = Number(tablet('eval', 'document.documentElement.scrollWidth').trim());
	expect(width <= 390, `Tablet overflows at 390px: ${width}`);
	tablet('eval', 'document.querySelector(".strip").scrollIntoView({ block: "start" })');
	tablet('wait', '300');
	shot(tablet, 'transparency-tablet-390.png');

	// Released desk: the tablet no longer opens the photos.
	await pool.query('UPDATE service_desk_assignments SET released_at = now() WHERE id = $1', [assignmentId]);
	const status = Number(tablet('eval', `fetch("/pelanggan/foto/${evidence[0].id}").then((r) => r.status)`).trim());
	expect(status === 404, `Photo still served after the desk was released: ${status}`);
	console.log('Inspection transparency UI passed: a camera-sized image is shrunk to a JPEG within 1 MiB, the evidence photo is linked to its weighing, the tablet shows the item photo, the check strip with the water-scale weight and the check under way, the weighing fixed with its evidence photo and a large view, fits 390px, and stops serving photos once the desk is released.');
} finally {
	for (const runner of [cs, tablet]) { try { runner('close'); } catch { /* already closed */ } }
	rmSync(folder, { recursive: true, force: true });
	if (created) {
		await pool.query('DELETE FROM item_photos WHERE item_id = $1', [itemId]);
		await pool.query('DELETE FROM photo_request_cancellations WHERE item_id = $1', [itemId]);
		await pool.query('DELETE FROM inspection_notes WHERE item_id = $1', [itemId]);
		await pool.query('DELETE FROM service_stage_events WHERE ticket_id = $1', [ticketId]);
		await pool.query('DELETE FROM service_items WHERE id = $1 AND ticket_id = $2', [itemId, ticketId]);
		await pool.query('DELETE FROM customer_pairings WHERE desk_assignment_id = $1', [assignmentId]);
		await pool.query('DELETE FROM service_desk_assignments WHERE ticket_id = $1', [ticketId]);
		await pool.query('DELETE FROM service_sessions WHERE ticket_id = $1', [ticketId]);
		await pool.query('DELETE FROM queue_tickets WHERE id = $1 AND service_date = $2', [ticketId, '1900-01-01']);
	}
	await pool.end();
}
