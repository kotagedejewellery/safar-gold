// Browser check of the check transparency on the desk tablet, in the desk's order (Magnet, Berat, XRF, Timbangan air).
// A selling session of the fixed local CS is placed at the fixed desk with two items: the first at XRF (magnet and the
// weight recorded, XRF under way, the water test not yet), the second not started. The CS adds an item photo from a large
// camera-sized image (shrunk in the browser to fit 1 MiB) and a photo of the scale's screen as the weighing's evidence;
// the tablet shows the item photo, the four check cards, the check under way (strip and middle panel) and the last fixed
// result with its photo. The CS then records XRF and the water test without a device camera (photo of the device screen
// required), puts the second item's magnet off with a reason ("Ditunda", counted done) and starts and ticks it. Uses the fixed local accounts, desk and tablet from `npm run seed:local-accounts`; everything it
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

// A camera-sized PNG (2400 x 1600, gradient with grain) well over 1 MiB, so the browser has to shrink it. screen: a dark
// device display with a lit reading, so a photo of the device screen does not look like the item photo.
function cameraImage(path, screen = false) {
	const width = 2400, height = 1600, rows = Buffer.alloc((width * 3 + 1) * height);
	let seed = 7;
	for (let y = 0; y < height; y++) {
		const row = y * (width * 3 + 1);
		for (let x = 0; x < width; x++) {
			seed = (seed * 1103515245 + 12345) & 0x7fffffff;
			const grain = (seed >> 16) % 13 - 6, at = row + 1 + x * 3;
			const lit = screen && x > width * .25 && x < width * .75 && y > height * .35 && y < height * .65;
			const [r, g, b] = !screen ? [180 + (x * 60) / width, 140 + (y * 50) / height, 60] : lit ? [150, 210, 160] : [28, 36, 48 + (y * 20) / height];
			rows[at] = Math.max(0, Math.min(255, r + grain));
			rows[at + 1] = Math.max(0, Math.min(255, g + grain));
			rows[at + 2] = Math.max(0, Math.min(255, b + grain));
		}
	}
	const chunk = (type, data) => { const head = Buffer.from(type), size = Buffer.alloc(4), crc = Buffer.alloc(4); size.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(Buffer.concat([head, data])) >>> 0); return Buffer.concat([size, head, data, crc]); };
	const header = Buffer.alloc(13); header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = 2;
	writeFileSync(path, Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]));
}

const ticketId = randomUUID(), assignmentId = randomUUID(), itemId = randomUUID(), secondItem = randomUUID(), magnetNote = randomUUID(), weightNote = randomUUID(), xrfNote = randomUUID();
const folder = mkdtempSync(join(tmpdir(), 'safar-transparency-'));
const image = join(folder, 'kamera.png'), screenImage = join(folder, 'layar-alat.png');
let created = false;
try {
	cameraImage(image);
	cameraImage(screenImage, true);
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
		await client.query("INSERT INTO service_sessions (ticket_id, owner_id, transaction_intent, item_count, service_stage) VALUES ($1, $2, 'customer_sells', 2, 'inspection')", [ticketId, csId]);
		await client.query(`INSERT INTO service_items (id, ticket_id, description, created_at) VALUES ($1, $3, 'Cincin transparansi', now() - interval '6 minutes'),
			($2, $3, 'Gelang transparansi', now() - interval '5 minutes')`, [itemId, secondItem, ticketId]);
		// The first item at the XRF step of the desk's order: magnet, then the dry weight on the water scale, XRF started.
		await client.query(`INSERT INTO inspection_notes (id, item_id, actor_id, phase, kind, status, note, weight_grams, created_at) VALUES
			($1, $4, $5, 'initial', 'magnet', 'recorded', '', NULL, now() - interval '4 minutes'),
			($2, $4, $5, 'initial', 'weight', 'recorded', 'Dari timbangan air', 1.32, now() - interval '3 minutes'),
			($3, $4, $5, 'initial', 'xrf', 'pending', '', NULL, now() - interval '1 minute')`, [magnetNote, weightNote, xrfNote, itemId, csId]);
		await client.query('INSERT INTO service_desk_assignments (id, ticket_id, desk_label, assigned_by) VALUES ($1, $2, $3, $4)', [assignmentId, ticketId, desk, csId]);
		await client.query('UPDATE customer_pairings SET device_hash = NULL, device_expires_at = NULL WHERE device_hash = $1', [hash]);
		await client.query("INSERT INTO customer_pairings (desk_assignment_id, device_hash, device_expires_at, created_by) VALUES ($1, $2, 'infinity', $3)", [assignmentId, hash, csId]);
		await client.query('COMMIT');
		created = true;
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }

	// CS: an item photo from the large image, then the photo of the scale's screen as the weighing's evidence.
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
	cs('upload', 'input[aria-label^="Foto bukti Berat pemeriksaan awal"]', screenImage);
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
	// The cut consent form: the usual action is filled in (editable, not counted as unsaved); with two items none is chosen.
	cs('wait', '--fn', 'document.querySelector("section[data-unsaved] form textarea")', '--timeout', '15000');
	expect(read(cs, 'document.querySelector("section[data-unsaved] form textarea").value') === 'Pemotongan kecil untuk uji kadar', 'Consent action not prefilled');
	expect(read(cs, 'document.querySelector("section[data-unsaved] form select").value') === '', 'An item chosen for the consent among two items');
	expect(read(cs, 'document.querySelector("section[data-unsaved]").dataset.unsaved') === 'false', 'Prefilled consent counted as unsaved');

	// Tablet: item photo, the check strip in the desk's order with XRF under way, the middle panel saying so (drawn at work)
	// and the last fixed result, the weighing, with the photo of the scale's screen.
	const strip = () => read(tablet, '[...document.querySelectorAll(".strip li")].map((li) => li.className.replace(/ ?svelte-\\S+/g, "").trim() + ":" + li.querySelector(".label").firstChild.textContent + ":" + (li.querySelector("strong, em")?.textContent ?? ""))');
	const motions = () => read(tablet, '[...document.querySelectorAll(".strip li")].map((li) => li.querySelector("svg.motion")?.getAttribute("class").replace(/ ?svelte-\\S+/g, "") ?? "dot").join(",")');
	const middle = () => read(tablet, '(() => { const p = document.querySelectorAll(".work .device")[0]; return { text: p.querySelector(".center p")?.textContent ?? "", motion: p.querySelector("svg.motion")?.getAttribute("class").replace(/ ?svelte-\\S+/g, "") ?? "" }; })()');
	const watchOnce = (k) => tablet('eval', `window.__once = false; window.__watch?.disconnect(); window.__watch = new MutationObserver(() => { if (document.querySelector(".strip li.done svg.motion.once.${k}")) window.__once = true; }); window.__watch.observe(document.body, { subtree: true, childList: true, attributes: true })`);
	const setForm = (target, kind, status) => cs('eval', `(() => { const s = document.querySelectorAll(".inspection details.folded form select"); const set = (el, v) => { el.value = v; el.dispatchEvent(new Event("change", { bubbles: true })); }; set(s[0], ${JSON.stringify(target)}); set(s[1], "${kind}"); set(s[2], "${status}"); })()`);
	const saveForm = () => cs('eval', 'document.querySelector(".inspection details.folded form .actions button:not(.secondary)").click()');
	login(tablet, accounts.tablet, '/pelanggan');
	tablet('set', 'viewport', '1280', '800');
	tablet('wait', '--text', 'Cincin transparansi');
	tablet('wait', '--fn', 'document.querySelector(".photo-card .photo-fill img")?.complete && document.querySelector(".photo-card .photo-fill img").naturalWidth > 0 && document.querySelector(".device.fixed .photo img")?.complete && document.querySelector(".device.fixed .photo img").naturalWidth > 0');
	expect(JSON.stringify(strip()) === JSON.stringify(['done:Magnet:', 'done:Berat:1,32 gram', 'active:XRF:Berjalan', 'waiting:Timbangan air:']), `Check strip wrong: ${JSON.stringify(strip())}`);
	expect(read(tablet, 'document.querySelector(".strip")?.getAttribute("aria-label") ?? ""') === 'Pemeriksaan Cincin transparansi', 'Item under check not named');
	// The XRF under way is drawn at work (beam and waves) in place of the dot; the other checks keep their dots.
	expect(motions() === 'dot,dot,motion xrf,dot', 'XRF under way not drawn at work');
	expect(read(tablet, 'getComputedStyle(document.querySelector(".strip svg.motion .beam")).animationName') !== 'none', 'XRF beam does not move');
	expect(JSON.stringify(middle()) === JSON.stringify({ text: 'XRF sedang berjalan. Hasilnya dicatat petugas.', motion: 'motion scene xrf' }), `Middle panel wrong: ${JSON.stringify(middle())}`);
	expect(read(tablet, 'document.querySelector(".device.fixed h3")?.firstChild.textContent.trim() ?? ""') === 'Hasil pemeriksaan awal · Berat' && read(tablet, 'document.querySelector(".device.fixed .result-tag strong")?.textContent ?? ""') === '1,32 gram', 'Weighing result missing in the fixed panel');
	tablet('eval', 'document.querySelector(".strip").scrollIntoView({ block: "start" })');
	tablet('wait', '300');
	shot(tablet, 'transparency-tablet-1280.png');
	tablet('click', '.device.fixed button.photo');
	tablet('wait', '--fn', 'document.querySelector("dialog.photo-view")?.open && document.querySelector("dialog.photo-view img")?.complete && document.querySelector("dialog.photo-view img").naturalWidth > 0');
	expect(read(tablet, 'document.querySelector("dialog.photo-view img").alt') === 'Foto hasil: Berat, Cincin transparansi', 'Large photo not labelled');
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
	tablet('set', 'viewport', '1280', '800');

	// The CS checklist marks the next row of the desk's order (guided, never locked): XRF for the first item.
	const row = (card, n) => `document.querySelectorAll(".checklists .card")[${card}].querySelector(".checks li:nth-child(${n})")`;
	const nextRows = () => read(cs, '[...document.querySelectorAll(".checklists .card")].map((card) => [...card.querySelectorAll(".checks li")].findIndex((li) => li.querySelector(".next")))');
	expect(JSON.stringify(nextRows()) === '[2,0]', `Next rows wrong: ${JSON.stringify(nextRows())}`);
	expect(read(cs, `${row(0, 3)}.querySelector(".next")?.textContent ?? ""`) === 'Berikutnya', 'Next row not labelled');

	// No device camera (UAT poin 4): the XRF row asks for a photo of the device screen, refuses the tick without it,
	// and saves it as the XRF note's evidence, which the tablet then shows with the fixed result. Magnet needs none.
	const xrfRow = row(0, 3);
	expect(read(cs, `${xrfRow}.querySelector(".screen")?.firstChild.textContent ?? ""`) === 'Foto manual', 'XRF row does not offer a manual photo of the device screen');
	expect(!read(cs, `Boolean(${row(0, 1)}.querySelector(".screen"))`), 'Magnet row asks for a photo of the device screen');
	cs('eval', 'document.querySelector(\'button[aria-label="Centang XRF untuk Cincin transparansi"]\').click()');
	cs('wait', '--fn', `/foto manual/i.test(${xrfRow}.querySelector(".row-error")?.textContent ?? "")`);
	expect(!(await pool.query("SELECT 1 FROM inspection_notes WHERE item_id = $1 AND kind = 'xrf' AND status = 'recorded'", [itemId])).rowCount, 'XRF saved without a photo of the device screen');
	cs('upload', 'input[aria-label="Foto layar alat XRF untuk Cincin transparansi"]', screenImage);
	cs('wait', '--fn', `${xrfRow}.querySelector(".screen-state")?.textContent === "Foto siap"`);
	cs('eval', `${xrfRow}.scrollIntoView({ block: "center" })`);
	cs('wait', '300');
	shot(cs, 'transparency-cs-screen-photo-1440.png');
	// Each row's controls (photo of the screen, weight, save) stay on one line together at the row's right edge: beside the
	// check's name when they fit, otherwise wrapped below it as one group (never a lone save button on a line of its own).
	const rowLines = () => read(cs, `[...document.querySelectorAll(".checklists .checks li")].filter((li) => li.querySelector(".actions")).map((li) => {
		const mid = (el) => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; };
		const parts = [...li.querySelector(".actions").children].map(mid);
		return { together: Math.max(...parts) - Math.min(...parts) < 8, right: Math.abs(li.querySelector(".actions").getBoundingClientRect().right - (li.getBoundingClientRect().right - parseFloat(getComputedStyle(li).paddingRight))) < 2 };
	})`);
	expect(rowLines().every((line) => line.together && line.right), `Checklist row controls split at 1440: ${JSON.stringify(rowLines())}`);
	cs('set', 'viewport', '390', '844');
	cs('wait', '400');
	expect(Number(cs('eval', 'document.documentElement.scrollWidth').trim()) <= 390, 'CS checklist overflows at 390px with the screen photo');
	cs('eval', `${xrfRow}.scrollIntoView({ block: "center" })`);
	cs('wait', '300');
	shot(cs, 'transparency-cs-screen-photo-390.png');
	cs('set', 'viewport', '1440', '1000');
	// The XRF result about to be recorded plays the XRF motion once on the tablet before its tick.
	watchOnce('xrf');
	cs('eval', 'document.querySelector(\'button[aria-label="Centang XRF untuk Cincin transparansi"]\').click()');
	// The weighing's evidence message is still shown; the XRF note's own evidence link marks this upload.
	cs('wait', '--text', 'Foto layar alat dikirim sebagai foto bukti.', '--timeout', '20000');
	cs('wait', '--fn', 'document.querySelectorAll(".evidence a").length === 2 && !document.querySelector(".evidence-add.disabled")', '--timeout', '20000');
	const screenPhoto = (await pool.query("SELECT p.source, p.content_type FROM item_photos p JOIN inspection_notes n ON n.id = p.note_id WHERE n.item_id = $1 AND n.kind = 'xrf' AND n.status = 'recorded'", [itemId])).rows;
	expect(screenPhoto.length === 1 && screenPhoto[0].source === 'upload' && ['image/jpeg', 'image/png'].includes(screenPhoto[0].content_type), `Screen photo not stored as the XRF evidence: ${JSON.stringify(screenPhoto)}`);
	tablet('wait', '--fn', 'document.querySelector(".device.fixed h3")?.firstChild.textContent.trim() === "Hasil pemeriksaan awal · XRF" && document.querySelector(".device.fixed .photo img")?.complete && document.querySelector(".device.fixed .photo img").naturalWidth > 0', '--timeout', '20000');
	expect(read(tablet, 'window.__once') === true, 'XRF just recorded did not play its motion once');
	tablet('wait', '--fn', '!document.querySelector(".strip svg.motion.once")', '--timeout', '5000');
	// Nothing under way: the middle panel names the next check, the water test, drawn at rest.
	expect(JSON.stringify(middle()) === JSON.stringify({ text: 'Berikutnya: Timbangan air. Petugas akan memeriksanya untuk barang ini.', motion: 'motion scene water still' }), `Middle panel wrong after XRF: ${JSON.stringify(middle())}`);
	expect(read(tablet, 'getComputedStyle(document.querySelectorAll(".work .device")[0].querySelector(".surface")).animationName') === 'none', 'Next check drawn moving');
	shot(tablet, 'transparency-tablet-screen-photo-1280.png');

	// The water test: started (waiting without a reason) it is under way and drawn at work; recorded with a photo of the
	// scale's screen, it plays once and every check of the item is done.
	setForm(itemId, 'water', 'pending');
	saveForm();
	tablet('wait', '.strip li.active svg.motion.water', '--timeout', '20000');
	expect(read(tablet, 'getComputedStyle(document.querySelector(".strip svg.motion.water .surface")).animationName') !== 'none', 'Water test under way does not move');
	expect(middle().text === 'Timbangan air sedang berjalan. Hasilnya dicatat petugas.', `Middle panel wrong for the water test: ${JSON.stringify(middle())}`);
	shot(tablet, 'transparency-tablet-water-1280.png');
	watchOnce('water');
	cs('upload', 'input[aria-label="Foto layar alat Timbangan air (uji air) untuk Cincin transparansi"]', screenImage);
	cs('wait', '--fn', `${row(0, 4)}.querySelector(".screen-state")?.textContent === "Foto siap"`);
	cs('eval', 'document.querySelector(\'button[aria-label="Centang Timbangan air (uji air) untuk Cincin transparansi"]\').click()');
	cs('wait', '--fn', 'document.querySelectorAll(".evidence a").length === 3 && !document.querySelector(".evidence-add.disabled")', '--timeout', '20000');
	tablet('wait', '--fn', 'document.querySelectorAll(".strip li.done").length === 4', '--timeout', '20000');
	expect(read(tablet, 'window.__once') === true, 'Water test just recorded did not play its motion once');
	tablet('wait', '--fn', '!document.querySelector(".strip svg.motion.once")', '--timeout', '5000');
	expect(middle().text === 'Semua pemeriksaan barang ini selesai.', `Middle panel wrong when done: ${JSON.stringify(middle())}`);
	expect(JSON.stringify(nextRows()) === '[-1,0]', `Next rows wrong after the first item: ${JSON.stringify(nextRows())}`);

	// The second item: its magnet put off with a reason shows "Ditunda" (no motion, the reason never shown) and counts as
	// done, so the next check is the weight; started again without a reason it is drawn at work, and ticked it plays once.
	setForm(secondItem, 'magnet', 'pending');
	cs('eval', 'document.querySelector(".inspection details.folded:has(form)").open = true; true');
	cs('fill', '.inspection details.folded form textarea', 'Magnet dipakai meja lain');
	saveForm();
	tablet('wait', '--fn', 'document.querySelector(".strip")?.getAttribute("aria-label") === "Pemeriksaan Gelang transparansi"', '--timeout', '20000');
	expect(JSON.stringify(strip()) === JSON.stringify(['deferred:Magnet:Ditunda', 'waiting:Berat:', 'waiting:XRF:', 'waiting:Timbangan air:']), `Deferred strip wrong: ${JSON.stringify(strip())}`);
	expect(motions() === 'dot,dot,dot,dot', 'Deferred magnet drawn at work');
	expect(!read(tablet, 'document.body.innerText.includes("Magnet dipakai meja lain")'), 'Internal reason shown on the tablet');
	expect(JSON.stringify(middle()) === JSON.stringify({ text: 'Berikutnya: Berat. Petugas akan memeriksanya untuk barang ini.', motion: 'motion scene weight still' }), `Middle panel wrong for the deferred magnet: ${JSON.stringify(middle())}`);
	cs('wait', '--fn', `${row(1, 2)}.querySelector(".next")?.textContent === "Berikutnya"`, '--timeout', '10000');
	shot(tablet, 'transparency-tablet-deferred-1280.png');
	setForm(secondItem, 'magnet', 'pending');
	saveForm();
	tablet('wait', '.strip li.active svg.motion.magnet', '--timeout', '20000');
	expect(read(tablet, 'getComputedStyle(document.querySelector(".strip svg.motion.magnet .magnet-body")).animationName') !== 'none', 'Magnet under way does not move');
	expect(motions() === 'motion magnet,dot,dot,dot', `Magnet under way not drawn in order: ${motions()}`);
	tablet('eval', 'document.querySelector(".strip").scrollIntoView({ block: "center" })');
	tablet('wait', '300');
	shot(tablet, 'transparency-tablet-magnet-1280.png');
	watchOnce('magnet');
	cs('eval', 'document.querySelector(\'button[aria-label="Centang Magnet untuk Gelang transparansi"]\').click()');
	tablet('wait', '.strip li.done:first-child', '--timeout', '20000');
	expect(read(tablet, 'window.__once') === true, 'Magnet just ticked did not play its motion once');

	// Released desk: the tablet no longer opens the photos.
	await pool.query('UPDATE service_desk_assignments SET released_at = now() WHERE id = $1', [assignmentId]);
	const status = Number(tablet('eval', `fetch("/pelanggan/foto/${evidence[0].id}").then((r) => r.status)`).trim());
	expect(status === 404, `Photo still served after the desk was released: ${status}`);
	console.log('Inspection transparency UI passed: the item photo is shrunk to a JPEG within 1 MiB and the photo of the scale screen is linked to the weighing; the tablet shows the check strip in the desk order with XRF under way in the strip and the middle panel, the last fixed result with its photo and a large view, and fits 390px; the CS checklist marks the next row; XRF and the water test need a photo of the device screen without a device camera, are shown fixed and play their motion once, the middle panel then names the next check and finally says all checks are done; a magnet put off with a reason shows Ditunda without the reason and counts as done, started again it is drawn at work and ticked it plays once; photos stop being served once the desk is released.');
} finally {
	for (const runner of [cs, tablet]) { try { runner('close'); } catch { /* already closed */ } }
	rmSync(folder, { recursive: true, force: true });
	if (created) {
		const items = [itemId, secondItem];
		await pool.query('DELETE FROM item_photos WHERE item_id = ANY($1::uuid[])', [items]);
		await pool.query('DELETE FROM photo_request_cancellations WHERE item_id = ANY($1::uuid[])', [items]);
		await pool.query('DELETE FROM inspection_notes WHERE item_id = ANY($1::uuid[])', [items]);
		await pool.query('DELETE FROM service_stage_events WHERE ticket_id = $1', [ticketId]);
		await pool.query('DELETE FROM service_items WHERE id = ANY($1::uuid[]) AND ticket_id = $2', [items, ticketId]);
		await pool.query('DELETE FROM customer_pairings WHERE desk_assignment_id = $1', [assignmentId]);
		await pool.query('DELETE FROM service_desk_assignments WHERE ticket_id = $1', [ticketId]);
		await pool.query('DELETE FROM service_sessions WHERE ticket_id = $1', [ticketId]);
		await pool.query('DELETE FROM queue_tickets WHERE id = $1 AND service_date = $2', [ticketId, '1900-01-01']);
	}
	await pool.end();
}
