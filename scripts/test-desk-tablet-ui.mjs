// Browser check of the desk tablet flow without a pairing code: an administrator registers a desk and its
// customer tablet account, the CS selects that desk on the dashboard, a started service appears on the tablet
// by itself, releasing the desk returns the tablet to its welcome screen, and staff sign it out with its password.
// It reuses one fixed synthetic desk and tablet account and issues one queue number of its own; run it on a
// local or disposable database.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const origin = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(origin.hostname)) throw new Error('Loopback test server required');
const { SAFAR_UI_CS_EMAIL: csEmail, SAFAR_UI_CS_PASSWORD: csPassword, SAFAR_UI_ADMIN_EMAIL: adminEmail, SAFAR_UI_ADMIN_PASSWORD: adminPassword } = process.env;
if (!csEmail || !csPassword || !adminEmail || !adminPassword) throw new Error('Provide synthetic accounts via SAFAR_UI_CS_EMAIL, SAFAR_UI_CS_PASSWORD, SAFAR_UI_ADMIN_EMAIL and SAFAR_UI_ADMIN_PASSWORD');
const desk = 'Meja Uji Tablet';
const tablet = { email: 'desk-tablet-ui@example.test', password: 'synthetic-tablet-ui-2026' };
const sessions = { admin: `safar-desk-admin-${randomUUID()}`, cs: `safar-desk-cs-${randomUUID()}`, tablet: `safar-desk-tablet-${randomUUID()}` };

function browser(session, ...args) {
	const result = spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error) throw result.error;
	return { status: result.status, output: (result.stdout ?? '') + (result.stderr ?? '') };
}
const runner = (session) => (...args) => {
	const result = browser(session, ...args);
	if (result.status !== 0) throw new Error(`Browser command failed: ${args.join(' ').slice(0, 120)}: ${result.output}`);
	return result.output;
};
const runAdmin = runner(sessions.admin), runCs = runner(sessions.cs), runTablet = runner(sessions.tablet);
const parse = (output) => { const first = JSON.parse(output.trim()); return typeof first === 'string' ? JSON.parse(first) : first; };
function ref(snapshot, label) {
	const match = snapshot.split('\n').find((line) => line.includes(label))?.match(/\bref=(e\d+)\]/);
	if (!match) throw new Error(`Element not found: ${label}`);
	return `@${match[1]}`;
}
function login(run, email, password, landing) {
	run('open', new URL('/login', origin).href);
	waitForLoginHydration(run);
	const snapshot = run('snapshot', '-i');
	run('fill', ref(snapshot, 'textbox "Email"'), email);
	run('fill', ref(snapshot, 'textbox "Kata sandi"'), password);
	run('click', ref(snapshot, 'button "Masuk"'));
	run('wait', '--url', `**${landing}`);
}
function graphql(query, variables = {}) {
	const body = parse(runCs('eval', `fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(${JSON.stringify({ query, variables })}) }).then((r) => r.json()).then((r) => JSON.stringify(r))`));
	if (body.errors) throw new Error(`GraphQL failed: ${JSON.stringify(body.errors)}`);
	return body.data;
}
// Sets a select bound with Svelte and lets the component react.
const choose = (run, selector, text) => run('eval', `(() => { const s = document.querySelector(${JSON.stringify(selector)}); const o = [...s.options].find((x) => x.textContent.trim().startsWith(${JSON.stringify(text)})); if (!o) throw new Error('Option not found'); s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
const tabletText = () => parse(runTablet('eval', 'JSON.stringify(document.querySelector("main").textContent)'));

try {
	// Administrator: one desk and one tablet account for it (kept between runs).
	login(runAdmin, adminEmail, adminPassword, '/admin');
	runAdmin('open', new URL('/admin/users', origin).href);
	runAdmin('wait', '.desks');
	if (!parse(runAdmin('eval', `JSON.stringify([...document.querySelectorAll('.desks td:first-child')].some((cell) => cell.textContent.trim() === ${JSON.stringify(desk)}))`))) {
		runAdmin('fill', '.desk-form input[name="label"]', desk);
		runAdmin('click', '.desk-form button');
		runAdmin('wait', '--text', `${desk} ditambahkan.`);
	}
	const hasTablet = parse(runAdmin('eval', `JSON.stringify([...document.querySelectorAll('.desks tr')].some((row) => row.cells[0]?.textContent.trim() === ${JSON.stringify(desk)} && row.cells[1]?.textContent.trim() !== 'Belum ada'))`));
	if (!hasTablet) {
		runAdmin('fill', 'input[name="name"]', 'Tablet Meja Uji');
		runAdmin('fill', 'input[name="email"]', tablet.email);
		runAdmin('fill', 'input[name="password"]', tablet.password);
		choose(runAdmin, 'select[name="role"]', 'Tablet pelanggan');
		runAdmin('wait', 'select[name="deskId"]');
		choose(runAdmin, 'select[name="deskId"]', desk);
		runAdmin('click', 'form button[type="submit"]');
		runAdmin('wait', '--text', 'Akun berhasil dibuat.');
	}
	// Each desk row offers renaming and taking its tablet off the desk.
	if (!parse(runAdmin('eval', `JSON.stringify([...document.querySelectorAll('.desks tr')].some((row) => row.cells[0]?.textContent.trim() === ${JSON.stringify(desk)} && row.textContent.includes('Ubah nama') && row.textContent.includes('Lepas tablet')))`))) throw new Error('Desk row actions missing');

	// Tablet: signs in once and waits at the desk's welcome screen; there is no code to enter.
	login(runTablet, tablet.email, tablet.password, '/pelanggan');
	runTablet('set', 'viewport', '1280', '800');
	runTablet('wait', '.idle');
	let text = tabletText();
	if (!text.includes('Selamat datang di Safar Gold') || !text.includes(desk) || /kode/i.test(text)) throw new Error(`Unexpected idle tablet: ${text}`);

	// CS: selects the desk on the dashboard.
	login(runCs, csEmail, csPassword, '/admin');
	runCs('set', 'viewport', '1440', '1000');
	runCs('wait', '#my-desk');
	choose(runCs, '#my-desk', desk);
	runCs('click', '.mydesk button');
	runCs('wait', '--text', `Anda bekerja di ${desk}.`);

	// A started service shows on the tablet by itself.
	const id = randomUUID();
	const number = graphql('mutation($id: ID!) { issueTicket(id: $id, lane: perhiasan) { number } }', { id }).issueTicket.number;
	const label = `P-${String(number).padStart(3, '0')}`;
	graphql('mutation($id: ID!) { callTicket(id: $id) { id } }', { id });
	graphql('mutation($ticketId: ID!) { openServiceSession(ticketId: $ticketId) { ticket_id } }', { ticketId: id });
	runTablet('wait', '--text', label);
	text = tabletText();
	if (!text.includes(desk) || !text.includes('Tahap pelayanan')) throw new Error(`Tablet does not show the service: ${text}`);
	// The service is the first thing the customer reads: the stage sentence for a fresh session.
	if (!text.includes('CS sedang menyambut Anda')) throw new Error(`Tablet stage sentence missing: ${text}`);

	// A short network drop keeps the service with a reconnecting mark; a long one hides it; it comes back by itself.
	runTablet('set', 'offline', 'on');
	runTablet('wait', '--text', 'Menyambung ulang');
	if (!tabletText().includes(label)) throw new Error('Service hidden during a short drop');
	runTablet('wait', '--text', 'Koneksi terputus');
	if (tabletText().includes(label)) throw new Error('Service still shown after the reconnect grace');
	runTablet('set', 'offline', 'off');
	runTablet('wait', '--text', label);
	if (tabletText().includes('Menyambung ulang')) throw new Error('Reconnecting mark stays after recovery');

	// The session shows its desk and tablet; releasing the desk returns the tablet to its welcome screen.
	runCs('open', new URL(`/admin/antrean?sesi=${id}`, origin).href);
	runCs('wait', '--text', 'Tablet pelanggan menampilkan sesi ini');
	let snapshot = runCs('snapshot', '-i');
	if (snapshot.includes('Buat kode tablet') || snapshot.includes('Tempatkan meja')) throw new Error('The old pairing controls are still shown');
	// The desk strip sits in the session header and names the customer only when identity was saved (none here).
	if (!parse(runCs('eval', 'JSON.stringify(Boolean(document.querySelector(".session-head .desk")))'))) throw new Error('Desk status must be in the session header');
	runCs('click', ref(snapshot, 'button "Selesai di meja"'));
	snapshot = runCs('snapshot', '-i');
	runCs('click', ref(snapshot, 'button "Lanjutkan"'));
	runCs('wait', '--text', `Tampilkan di ${desk}`);
	runTablet('wait', '.idle');

	// Placing it again from the session brings it back.
	snapshot = runCs('snapshot', '-i');
	runCs('click', ref(snapshot, `button "Tampilkan di ${desk}"`));
	runCs('wait', '--text', 'Tablet pelanggan menampilkan sesi ini');
	runTablet('wait', '--text', label);

	// The idle tablet screen fits a phone-sized width too.
	snapshot = runCs('snapshot', '-i');
	runCs('click', ref(snapshot, 'button "Selesai di meja"'));
	snapshot = runCs('snapshot', '-i');
	runCs('click', ref(snapshot, 'button "Lanjutkan"'));
	runTablet('wait', '.idle');
	runTablet('set', 'viewport', '390', '844');
	runTablet('wait', '300');
	if (Number(runTablet('eval', 'document.documentElement.scrollWidth').trim()) > 390) throw new Error('Tablet idle screen overflows at 390px');
	// Staff sign the tablet out on the device; a wrong password keeps it signed in.
	snapshot = runTablet('snapshot', '-i');
	runTablet('click', ref(snapshot, 'button "Petugas"'));
	runTablet('wait', '--text', 'Keluar dari tablet');
	snapshot = runTablet('snapshot', '-i');
	runTablet('fill', ref(snapshot, 'textbox "Kata sandi tablet"'), 'bukan-kata-sandi-tablet');
	runTablet('click', ref(snapshot, 'button "Keluar dari tablet"'));
	runTablet('wait', '--text', 'Kata sandi tidak sesuai');
	snapshot = runTablet('snapshot', '-i');
	runTablet('fill', ref(snapshot, 'textbox "Kata sandi tablet"'), tablet.password);
	runTablet('click', ref(snapshot, 'button "Keluar dari tablet"'));
	runTablet('wait', '--url', '**/login');
	runTablet('open', new URL('/pelanggan', origin).href);
	runTablet('wait', '--url', '**/login');
	console.log('Desk tablet UI passed: admin registers a desk and its tablet account, tablet signs in once and waits at its desk, CS selects the desk, a started service appears on the tablet without a code, short network drop keeps the service with a reconnecting mark and a long one hides it until it recovers, release and placement follow the desk, 390px layout, staff sign-out with the tablet password.');
} finally {
	try { graphql('mutation { selectMyDesk(deskId: null) { desk { id } } }'); } catch { /* the CS may not be signed in */ }
	for (const session of Object.values(sessions)) browser(session, 'close');
}
