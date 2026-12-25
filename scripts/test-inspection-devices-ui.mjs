// Browser check of the shared inspection devices with a camera (Tahap 3). The script starts its own disposable camera
// server: go2rtc playing a generated 1080p test picture and Caddy in front of it asking this app (/api/camera-auth,
// through a small relay because the dev server listens on localhost only) whether the reservation token may open the
// camera, exactly as on the store's mini PC. Requires Docker. Then:
// - the fixed CS sees one device held by another desk and reserves the free scale for an item; the camera check passes,
//   the CS sees the preview and the desk tablet the live picture, with the dry weighing under way (the weight is read
//   from the water scale before XRF; there is no separate digital scale);
// - the camera refuses requests without a valid token; saving the result takes the camera's still frame as the evidence
//   photo, frees the scale and the token stops working; the tablet shows the fixed result with that photo;
// - with the camera server frozen the check fails within 3 seconds and the CS continues without a camera, which the
//   tablet states; the CS releases the scale without a result;
// - an administrator frees the device held by the other desk with a reason, and then the scale the CS is using: the CS
//   screen says the administrator released it and why.
// Uses the fixed local accounts, desk and tablet from `npm run seed:local-accounts`. Everything it creates (1900-01-01
// tickets, two devices) is removed by id afterwards, and the containers, network and relay are stopped.
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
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
const run = randomUUID(), short = run.slice(0, 8);
const sessions = { admin: `safar-devices-admin-${short}`, cs: `safar-devices-cs-${short}`, tablet: `safar-devices-tablet-${short}` };
const names = { network: `safar-camera-test-net-${short}`, go2rtc: `safar-camera-test-go2rtc-${short}`, caddy: `safar-camera-test-caddy-${short}` };
const cameraPort = Number(env.SAFAR_UI_CAMERA_PORT ?? 8090), relayPort = Number(env.SAFAR_UI_CAMERA_RELAY_PORT ?? 55470);
const camera = `http://127.0.0.1:${cameraPort}`;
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
const admin = as('admin'), cs = as('cs'), tablet = as('tablet');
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
const shot = (runner, name, full = false) => { if (shots) runner('screenshot', ...(full ? ['--full'] : []), join(shots, name)); };
function expect(condition, message) { if (!condition) throw new Error(message); }
function docker(...args) {
	const result = spawnSync('docker', args, { encoding: 'utf8', windowsHide: true });
	if (result.status !== 0) throw new Error(`docker ${args.slice(0, 3).join(' ')}: ${result.stderr}`);
	return result.stdout.trim();
}
const quiet = (...args) => spawnSync('docker', args, { encoding: 'utf8', windowsHide: true });
// The manual form with the per-unit buttons is folded until the CS opens it.
const openNotes = () => cs('eval', 'document.querySelector(".inspection details.folded:has(form)").open = true; true');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const clickText = (runner, scope, text) => runner('eval', `(() => { const b = [...document.querySelectorAll(${JSON.stringify(scope)})].find((x) => x.textContent.trim() === ${JSON.stringify(text)} && !x.disabled); if (!b) throw new Error('Button not found: ${text}'); b.click(); return true; })()`);

// Camera server: go2rtc keeps the test picture warm (preload) and Caddy checks each request with the app, as on the mini PC.
const folder = mkdtempSync(join(tmpdir(), 'safar-camera-test-'));
writeFileSync(join(folder, 'go2rtc.yaml'), `api:\n  listen: ":1984"\nrtsp:\n  listen: "127.0.0.1:8554"\nwebrtc:\n  listen: ":8555"\n  candidates:\n    - 127.0.0.1:8555\nstreams:\n  uji: ffmpeg:virtual?video=testsrc2&size=1080#video=h264\npreload:\n  uji: "video"\n`);
writeFileSync(join(folder, 'Caddyfile'), `{\n\tauto_https off\n\tadmin off\n}\n:8090 {\n\t@camera path /api/webrtc /api/frame.jpeg\n\thandle @camera {\n\t\tforward_auth host.docker.internal:${relayPort} {\n\t\t\turi /api/camera-auth\n\t\t\theader_up Host {upstream_hostport}\n\t\t}\n\t\theader Access-Control-Allow-Origin "${origin.origin}"\n\t\theader Vary Origin\n\t\theader Cache-Control "no-store"\n\t\treverse_proxy ${names.go2rtc}:1984\n\t}\n\thandle {\n\t\trespond 404\n\t}\n}\n`);
// The relay passes only the camera check to the dev server and prints each answer. It runs as its own process because
// the browser commands below block this one while they wait.
const relayCode = `
	const http = require('node:http');
	http.createServer(async (request, response) => {
		if (!request.url.startsWith('/api/camera-auth')) { response.writeHead(404).end(); return; }
		try {
			const answer = await fetch(new URL('/api/camera-auth', process.env.RELAY_ORIGIN), { headers: { 'x-forwarded-uri': String(request.headers['x-forwarded-uri'] ?? '') } });
			console.log(answer.status === 204 ? 'allowed' : 'refused');
			response.writeHead(answer.status).end();
		} catch { response.writeHead(502).end(); }
	}).listen(Number(process.env.RELAY_PORT), '0.0.0.0', () => console.log('ready'));`;
const asked = { allowed: 0, refused: 0 };
let relay = null;

const ticketId = randomUUID(), otherTicket = randomUUID(), assignmentId = randomUUID(), itemId = randomUUID(), otherItem = randomUUID();
const scaleId = randomUUID(), xrfId = randomUUID(), heldId = randomUUID();
const scaleLabel = `Timbangan air uji ${short}`, xrfLabel = `XRF uji ${short}`;
let created = false, paused = false;
try {
	relay = spawn(process.execPath, ['-e', relayCode], { env: { ...process.env, RELAY_ORIGIN: origin.origin, RELAY_PORT: String(relayPort) }, stdio: ['ignore', 'pipe', 'inherit'] });
	await new Promise((resolve, reject) => {
		relay.stdout.on('data', (chunk) => { for (const line of String(chunk).split(/\r?\n/)) { if (line === 'ready') resolve(); else if (line in asked) asked[line]++; } });
		relay.on('exit', () => reject(new Error('Relay stopped')));
	});
	docker('network', 'create', names.network);
	docker('run', '-d', '--rm', '--name', names.go2rtc, '--network', names.network, '-p', '8555:8555/tcp', '-p', '8555:8555/udp', '-v', `${folder}:/config`, 'alexxit/go2rtc:latest');
	docker('run', '-d', '--rm', '--name', names.caddy, '--network', names.network, '-p', `127.0.0.1:${cameraPort}:8090`, '-v', `${join(folder, 'Caddyfile')}:/etc/caddy/Caddyfile`, 'caddy:2-alpine');
	for (let tries = 0; ; tries++) {
		const status = await fetch(`${camera}/api/frame.jpeg?src=uji`).then((r) => r.status).catch(() => 0);
		if (status === 403) break;
		if (tries > 30) throw new Error(`Camera server not ready: ${status}`);
		await sleep(1000);
	}

	const user = async (email) => (await pool.query('SELECT id, name FROM "user" WHERE lower(email) = lower($1)', [email])).rows[0];
	const [csUser, tabletUser, adminUser] = [await user(accounts.cs[0]), await user(accounts.tablet[0]), await user(accounts.admin[0])];
	expect(csUser && tabletUser && adminUser, 'Fixed accounts missing; run npm run seed:local-accounts');
	if ((await pool.query('SELECT 1 FROM service_desk_assignments WHERE lower(btrim(desk_label)) = lower(btrim($1)) AND released_at IS NULL', [desk])).rowCount) throw new Error(`${desk} is in use; free it before this check`);
	if ((await pool.query('SELECT 1 FROM device_reservations WHERE cs_id = $1 AND released_at IS NULL', [csUser.id])).rowCount) throw new Error('The fixed CS holds a device; release it before this check');
	const token = createHash('sha256').update(`safar-customer-tablet:${tabletUser.id}`).digest('base64url');
	const hash = createHash('sha256').update(token).digest('hex');
	const number = 900000000 + Math.floor(Math.random() * 99999999);
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await client.query("INSERT INTO queue_tickets (id, service_date, lane, number) VALUES ($1, '1900-01-01', 'perhiasan', $2), ($3, '1900-01-01', 'perhiasan', $4)", [ticketId, number, otherTicket, number + 1]);
		await client.query("INSERT INTO service_sessions (ticket_id, owner_id, transaction_intent, item_count, service_stage) VALUES ($1, $2, 'customer_sells', 1, 'inspection'), ($3, $4, 'customer_sells', 1, 'inspection')", [ticketId, csUser.id, otherTicket, adminUser.id]);
		await client.query("INSERT INTO service_items (id, ticket_id, description) VALUES ($1, $2, 'Cincin alat'), ($3, $4, 'Gelang meja lain')", [itemId, ticketId, otherItem, otherTicket]);
		await client.query('INSERT INTO inspection_devices (id, label, kind, camera_url, camera_stream, created_by) VALUES ($1, $2, $3, $4, $5, $6), ($7, $8, $9, NULL, NULL, $6)', [scaleId, scaleLabel, 'water', camera, 'uji', adminUser.id, xrfId, xrfLabel, 'xrf']);
		// The XRF is held by another desk (the administrator's own session stands in for another CS).
		await client.query("INSERT INTO device_reservations (id, device_id, ticket_id, item_id, phase, cs_id, desk_label, camera) VALUES ($1, $2, $3, $4, 'initial', $5, 'Meja 9', 'off')", [heldId, xrfId, otherTicket, otherItem, adminUser.id]);
		await client.query('INSERT INTO service_desk_assignments (id, ticket_id, desk_label, assigned_by) VALUES ($1, $2, $3, $4)', [assignmentId, ticketId, desk, csUser.id]);
		await client.query('UPDATE customer_pairings SET device_hash = NULL, device_expires_at = NULL WHERE device_hash = $1', [hash]);
		await client.query("INSERT INTO customer_pairings (desk_assignment_id, device_hash, device_expires_at, created_by) VALUES ($1, $2, 'infinity', $3)", [assignmentId, hash, csUser.id]);
		await client.query('COMMIT');
		created = true;
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }

	// CS: the device list shows who holds the XRF; the CS reserves the free scale for the item.
	login(tablet, accounts.tablet, '/pelanggan');
	tablet('set', 'viewport', '1280', '800');
	login(cs, accounts.cs, '/admin');
	cs('set', 'viewport', '1440', '1000');
	cs('open', new URL(`/admin/antrean?sesi=${ticketId}`, origin).href);
	cs('wait', '#tab-items');
	cs('click', '#tab-items');
	cs('wait', '.devices li');
	const list = read(cs, 'document.querySelector(".devices").innerText');
	expect(list.includes(`${xrfLabel}`) && list.includes(`Dipakai Meja 9 · ${adminUser.name}`), `Holder of the XRF not shown: ${list}`);
	expect(!read(cs, `Boolean([...document.querySelectorAll('.device-units li, .device-units button')].find((el) => el.textContent.includes(${JSON.stringify(xrfLabel)}) && (el.matches('button') || el.querySelector('button'))))`), 'A held device offers Pakai alat');
	openNotes();
	cs('select', '.inspection details.folded form select', itemId);
	cs('click', `.device-units button[aria-label^="Pakai ${scaleLabel}"]`);
	try { cs('wait', '--text', `Anda memakai ${scaleLabel}`, '--timeout', '15000'); }
	catch { throw new Error(`Scale not reserved: ${read(cs, 'document.querySelector(".devices").innerText')}`); }
	// The camera check may need a second try while the test picture starts.
	for (let tries = 0; !read(cs, 'Boolean(document.querySelector(".held .camera-stream"))'); tries++) {
		if (tries > 3) throw new Error(`Camera check did not pass: ${read(cs, 'document.querySelector(".held").innerText')}`);
		if (read(cs, '[...document.querySelectorAll(".held button")].some((b) => b.textContent.trim() === "Coba lagi")')) clickText(cs, '.held button', 'Coba lagi');
		await sleep(2500);
	}
	cs('wait', '.held .camera-stream[data-status=playing]', '--timeout', '20000');
	expect(read(cs, 'document.querySelector(".inspection details.folded form select").value') === itemId && read(cs, '[...document.querySelectorAll(".inspection details.folded form select")][1].value') === 'weight', 'The form does not follow the reserved device');
	const reservation = (await pool.query('SELECT id, camera FROM device_reservations WHERE ticket_id = $1 AND released_at IS NULL', [ticketId])).rows[0];
	expect(reservation?.camera === 'ready', `Camera not marked ready: ${JSON.stringify(reservation)}`);
	if (shots) { cs('eval', 'document.querySelector(".devices").scrollIntoView({ block: "start" })'); cs('wait', '400'); shot(cs, 'alat-cs-1440.png'); }

	// Tablet: the live picture of the scale in the device panel, the weighing (Berat, on the water scale) under way in the strip.
	tablet('wait', '.device.live .camera-stream[data-status=playing]', '--timeout', '30000');
	const live = read(tablet, '({ title: document.querySelector(".device.live h3").textContent.trim(), badge: document.querySelector(".device.live .badge")?.textContent, note: document.querySelector(".device.live .note")?.textContent, active: [...document.querySelectorAll(".strip li.active .label")].map((l) => l.firstChild.textContent.trim()) })');
	expect(live.title === scaleLabel && live.badge === 'Siaran langsung' && live.note === 'Berat · Cincin alat', `Live panel wrong: ${JSON.stringify(live)}`);
	expect(JSON.stringify(live.active) === '["Berat"]', `Check under way not shown: ${JSON.stringify(live.active)}`);
	expect(read(tablet, 'Boolean(document.querySelector(".strip li.active svg.motion.weight"))'), 'Weighing under way not drawn at work');
	shot(tablet, 'alat-tablet-1280.png');
	tablet('set', 'viewport', '390', '844');
	tablet('wait', '400');
	expect(Number(tablet('eval', 'document.documentElement.scrollWidth').trim()) <= 390, 'Tablet live panel overflows at 390px');
	shot(tablet, 'alat-tablet-390.png');
	tablet('set', 'viewport', '1280', '800');

	// The camera answers only with the token of a reservation in force.
	const frame = (t) => fetch(`${camera}/api/frame.jpeg?src=uji${t ? `&t=${encodeURIComponent(t)}` : ''}`).then((r) => r.status);
	expect(await frame('') === 403, 'Camera answered without a token');
	expect(await frame(`${reservation.id}.${'A'.repeat(43)}`) === 403, 'Camera answered a forged token');
	const validToken = read(cs, '(() => { const v = performance.getEntriesByType("resource").map((e) => e.name).find((n) => n.includes("/api/frame.jpeg") && n.includes("&t=")); return v ? new URL(v).searchParams.get("t") : ""; })()');
	expect(validToken, 'No camera request with a token from the CS screen');
	expect(await frame(validToken) === 200, 'Camera refused the valid token');

	// Saving the result takes the camera's still frame as evidence and frees the scale; the token stops working.
	cs('fill', '.inspection details.folded form input[inputmode=decimal]', '1,23');
	cs('fill', '.inspection details.folded form textarea', 'Ditimbang dengan kamera');
	cs('click', '.inspection details.folded form .actions button:not(.secondary)');
	try { cs('wait', '--text', 'Foto kamera alat tersimpan sebagai foto bukti', '--timeout', '20000'); }
	catch { throw new Error(`Result not saved with the camera photo: ${read(cs, '[...document.querySelectorAll(".inspection [role=status], .inspection [role=alert], .inspection .error, .inspection .notice")].map((e) => e.textContent.trim()).join(" | ")')}`); }
	// The photo belongs to the weight note, read from the water scale; the scale is released by recording the weight.
	const saved = (await pool.query(`SELECT p.source, p.content_type, n.kind FROM item_photos p JOIN inspection_notes n ON n.id = p.note_id WHERE n.item_id = $1`, [itemId])).rows;
	expect(saved.length === 1 && saved[0].source === 'camera' && saved[0].content_type === 'image/jpeg' && saved[0].kind === 'weight', `Camera evidence not stored: ${JSON.stringify(saved)}`);
	const weighed = (await pool.query(`SELECT weight_grams::text AS grams FROM inspection_notes WHERE item_id = $1 AND kind = 'weight' AND status = 'recorded'`, [itemId])).rows;
	expect(weighed.length === 1 && weighed[0].grams === '1.23', `Weight from the water scale not stored: ${JSON.stringify(weighed)}`);
	expect((await pool.query('SELECT release_reason FROM device_reservations WHERE id = $1', [reservation.id])).rows[0].release_reason === 'recorded', 'Scale not released on record');
	expect(await frame(validToken) === 403, 'Token still opens the camera after the scale was released');
	tablet('wait', '--fn', '!document.querySelector(".device.live")', '--timeout', '15000');
	tablet('wait', '.device.fixed .photo img', '--timeout', '15000');
	const fixed = read(tablet, '({ title: document.querySelector(".device.fixed h3").firstChild.textContent.trim(), badge: document.querySelector(".device.fixed .badge")?.textContent, value: document.querySelector(".device.fixed .result-tag strong")?.textContent, photo: document.querySelector(".device.fixed .photo img").getAttribute("src") })');
	// The fixed panel carries the photo and the weight read from the water scale; so does the strip's Berat card.
	expect(fixed.title === 'Hasil pemeriksaan awal · Berat' && fixed.badge === 'Tercatat' && fixed.value === '1,23 gram' && fixed.photo?.startsWith('/pelanggan/foto/'), `Fixed result on the tablet wrong: ${JSON.stringify(fixed)}`);
	const stripWater = read(tablet, '[...document.querySelectorAll(".strip li")].map((li) => [li.className, li.querySelector(".label").firstChild.textContent.trim(), li.querySelector("strong")?.textContent ?? null]).find(([, label]) => label === "Berat")');
	expect(stripWater?.[0].split(' ').includes('done') && stripWater[2]?.includes('1,23'), `Weight not on the strip: ${JSON.stringify(stripWater)}`);
	shot(tablet, 'alat-tablet-recorded-1280.png');

	// Camera server frozen: the check fails within 3 seconds and the CS continues without a camera.
	docker('pause', names.go2rtc);
	paused = true;
	openNotes();
	cs('select', '.inspection details.folded form select', itemId);
	cs('click', `.device-units button[aria-label^="Pakai ${scaleLabel}"]`);
	const started = Date.now();
	cs('wait', '--text', 'Kamera tidak menjawab dalam 3 detik.', '--timeout', '15000');
	const failedAfter = (Date.now() - started) / 1000;
	expect(failedAfter < 8, `Camera failure reported after ${failedAfter} s`);
	cs('select', '.no-camera select', 'network');
	clickText(cs, '.no-camera button', 'Lanjut tanpa kamera');
	cs('wait', '--text', 'Tanpa kamera: Jaringan bermasalah');
	tablet('wait', '--text', 'Pemeriksaan ini berjalan tanpa kamera.', '--timeout', '15000');
	shot(tablet, 'alat-tablet-tanpa-kamera-1280.png');
	const none = (await pool.query("SELECT camera, no_camera_reason FROM device_reservations WHERE ticket_id = $1 AND released_at IS NULL", [ticketId])).rows[0];
	expect(none?.camera === 'none' && none.no_camera_reason === 'network', `No-camera choice not stored: ${JSON.stringify(none)}`);
	docker('unpause', names.go2rtc);
	paused = false;
	clickText(cs, '.held button', 'Lepas alat tanpa hasil');
	cs('wait', '--text', `${scaleLabel} dilepas.`);
	tablet('wait', '--fn', '!document.querySelector(".device.live")', '--timeout', '15000');

	// Administrator frees the XRF held by the other desk, with a reason.
	login(admin, accounts.admin, '/admin');
	admin('set', 'viewport', '1440', '1000');
	admin('wait', `button[aria-label="Lepaskan ${xrfLabel}"]`, '--timeout', '20000');
	admin('click', `button[aria-label="Lepaskan ${xrfLabel}"]`);
	admin('fill', '.devices .release input', 'Uji otomatis melepas alat');
	clickText(admin, '.devices .release button', 'Lepaskan alat');
	admin('wait', '--text', `${xrfLabel} dilepas.`);
	if (shots) { admin('eval', 'document.querySelector(".devices").scrollIntoView({ block: "center" })'); admin('wait', '300'); shot(admin, 'alat-admin-1440.png'); }
	const freed = (await pool.query('SELECT release_reason, release_note FROM device_reservations WHERE id = $1', [heldId])).rows[0];
	expect(freed.release_reason === 'admin' && freed.release_note === 'Uji otomatis melepas alat', `Admin release not stored: ${JSON.stringify(freed)}`);
	// The administrator frees the scale the CS is using; the CS screen says so, with the reason.
	openNotes();
	cs('select', '.inspection details.folded form select', itemId);
	cs('click', `.device-units button[aria-label^="Pakai ${scaleLabel}"]`);
	cs('wait', '--text', `Anda memakai ${scaleLabel}`, '--timeout', '15000');
	admin('wait', `button[aria-label="Lepaskan ${scaleLabel}"]`, '--timeout', '30000');
	admin('click', `button[aria-label="Lepaskan ${scaleLabel}"]`);
	admin('fill', '.devices .release input', 'Alat dipindahkan (uji otomatis)');
	clickText(admin, '.devices .release button', 'Lepaskan alat');
	admin('wait', '--text', `${scaleLabel} dilepas.`);
	cs('wait', '--text', `${scaleLabel} dilepas admin. Alasan: Alat dipindahkan (uji otomatis). Pakai alat lagi bila masih diperlukan.`, '--timeout', '30000');
	shot(cs, 'alat-cs-dilepas-admin-1440.png');
	expect(asked.allowed > 0 && asked.refused > 0, `The camera server did not consult the app: ${JSON.stringify(asked)}`);
	console.log(`Inspection devices UI passed: the CS sees who holds a device and reserves the free scale; the camera check passes and the CS preview and the tablet live picture play, with the weighing on the water scale under way and 390px fitting; the camera refuses requests without a valid token; saving the result stores the camera still as evidence, frees the scale and voids the token, and the tablet shows the fixed result with its photo; a frozen camera fails the check after ${failedAfter.toFixed(1)} s and the CS continues without a camera, shown on the tablet; the CS releases the scale; an administrator frees the other desk's device with a reason, and the CS is told when the administrator frees the scale in use. Camera server asked the app ${asked.allowed + asked.refused} times.`);
} finally {
	if (paused) quiet('unpause', names.go2rtc);
	for (const runner of [admin, cs, tablet]) { try { runner('close'); } catch { /* already closed */ } }
	quiet('stop', names.caddy); quiet('stop', names.go2rtc); quiet('network', 'rm', names.network);
	relay?.kill();
	rmSync(folder, { recursive: true, force: true });
	if (created) {
		const tickets = [ticketId, otherTicket], items = [itemId, otherItem];
		await pool.query('DELETE FROM device_reservations WHERE ticket_id = ANY($1::uuid[])', [tickets]);
		await pool.query('DELETE FROM inspection_devices WHERE id = ANY($1::uuid[])', [[scaleId, xrfId]]);
		await pool.query('DELETE FROM item_photos WHERE item_id = ANY($1::uuid[])', [items]);
		await pool.query('DELETE FROM photo_request_cancellations WHERE item_id = ANY($1::uuid[])', [items]);
		await pool.query('DELETE FROM inspection_notes WHERE item_id = ANY($1::uuid[])', [items]);
		await pool.query('DELETE FROM service_stage_events WHERE ticket_id = ANY($1::uuid[])', [tickets]);
		await pool.query('DELETE FROM service_items WHERE id = ANY($1::uuid[])', [items]);
		await pool.query('DELETE FROM customer_pairings WHERE desk_assignment_id = $1', [assignmentId]);
		await pool.query('DELETE FROM service_desk_assignments WHERE ticket_id = ANY($1::uuid[])', [tickets]);
		await pool.query('DELETE FROM service_sessions WHERE ticket_id = ANY($1::uuid[])', [tickets]);
		await pool.query("DELETE FROM queue_tickets WHERE id = ANY($1::uuid[]) AND service_date = '1900-01-01'", [tickets]);
	}
	await pool.end();
}
