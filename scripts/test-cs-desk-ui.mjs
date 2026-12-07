// CS dashboard ("meja kerja") browser check.
// Uses a synthetic CS account plus a synthetic admin account (to play "another CS").
// It issues new queue numbers and calls the lowest waiting numbers of today, so run it
// against a local or disposable test database, never against shared data.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const origin = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(origin.hostname)) throw new Error('Loopback test server required');
const { SAFAR_UI_CS_EMAIL: csEmail, SAFAR_UI_CS_PASSWORD: csPassword, SAFAR_UI_ADMIN_EMAIL: adminEmail, SAFAR_UI_ADMIN_PASSWORD: adminPassword } = process.env;
if (!csEmail || !csPassword || !adminEmail || !adminPassword) throw new Error('Provide synthetic accounts via SAFAR_UI_CS_EMAIL, SAFAR_UI_CS_PASSWORD, SAFAR_UI_ADMIN_EMAIL and SAFAR_UI_ADMIN_PASSWORD');
const cs = `safar-cs-desk-${randomUUID()}`, admin = `safar-cs-desk-admin-${randomUUID()}`;

function browser(session, ...args) {
	const result = spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error) throw result.error;
	return { status: result.status, output: (result.stdout ?? '') + (result.stderr ?? '') };
}
const runner = (session) => (...args) => {
	const result = browser(session, ...args);
	if (result.status !== 0) throw new Error(`Browser command failed: ${args[0]}: ${result.output}`);
	return result.output;
};
const runCs = runner(cs), runAdmin = runner(admin);
function ref(snapshot, label) {
	const match = snapshot.split('\n').find((line) => line.includes(label))?.match(/\bref=(e\d+)\]/);
	if (!match) throw new Error(`Element not found: ${label}`);
	return `@${match[1]}`;
}
function login(run, email, password) {
	run('open', new URL('/login', origin).href);
	waitForLoginHydration(run);
	const snapshot = run('snapshot', '-i');
	run('fill', ref(snapshot, 'textbox "Email"'), email);
	run('fill', ref(snapshot, 'textbox "Kata sandi"'), password);
	run('click', ref(snapshot, 'button "Masuk"'));
	run('wait', '--url', '**/admin');
}
// Runs a GraphQL request inside the admin's signed-in page and returns the parsed data.
function adminGraphql(query, variables = {}) {
	const output = runAdmin('eval', `fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(${JSON.stringify({ query, variables })}) }).then((r) => r.json()).then((r) => JSON.stringify(r))`);
	const body = JSON.parse(JSON.parse(output.trim()));
	if (body.errors) throw new Error(`Admin GraphQL failed: ${JSON.stringify(body.errors)}`);
	return body.data;
}
const issued = [];
const issueLm = () => { const id = randomUUID(); issued.push(id); return adminGraphql('mutation($id: ID!) { issueTicket(id: $id, lane: lm) { number } }', { id }); };
// Numbers this script issued and left waiting are cancelled, so they do not pile up in front of real numbers on the TV.
function cancelLeftovers() {
	if (!issued.length) return;
	const today = adminGraphql('{ todayTickets { id status } }').todayTickets;
	for (const ticket of today.filter((row) => issued.includes(row.id) && row.status === 'waiting'))
		adminGraphql('mutation($ticketId: ID!, $requestId: ID!) { setCancellation(ticketId: $ticketId, requestId: $requestId, action: cancel) { id } }', { ticketId: ticket.id, requestId: randomUUID() });
}
const lmButton = () => runCs('eval', 'document.querySelector(".lane-lm .call")?.textContent ?? ""').trim().replace(/^"|"$/g, '');

try {
	login(runAdmin, adminEmail, adminPassword);
	issueLm(); issueLm();
	login(runCs, csEmail, csPassword);
	runCs('set', 'viewport', '1440', '1000');
	runCs('wait', '--text', 'Panggil berikutnya');
	runCs('wait', '.lane-lm .call:not([disabled])');

	// Another CS calls the number shown on this dashboard first.
	let conflict = false;
	for (let attempt = 0; attempt < 3 && !conflict; attempt++) {
		const label = lmButton();
		const shown = label.replace('Panggil ', '');
		const desk = adminGraphql('{ myQueueDesk { lanes { lane next_id next_number } } }').myQueueDesk.lanes.find((lane) => lane.lane === 'lm');
		if (`LM-${String(desk.next_number).padStart(3, '0')}` !== shown) { runCs('wait', '1000'); continue; }
		adminGraphql('mutation($id: ID!) { callTicket(id: $id) { id } }', { id: desk.next_id });
		if (lmButton() !== label) { issueLm(); continue; } // the dashboard refreshed in between; try again
		runCs('click', '.lane-lm .call');
		runCs('wait', '--text', `${shown} sudah dipanggil petugas lain`);
		conflict = true;
	}
	if (!conflict) throw new Error('Could not reproduce a number called by another CS');
	if (runCs('eval', 'Boolean(document.querySelector(".toast"))').includes('true')) throw new Error('Conflict must not show the called toast');

	// Normal call, then start the session from the toast.
	issueLm();
	runCs('wait', '1000');
	const label = lmButton(), shown = label.replace('Panggil ', '');
	runCs('click', '.lane-lm .call');
	runCs('wait', '--text', `${shown} dipanggil`);
	let snapshot = runCs('snapshot', '-i');
	if (!snapshot.includes(`button "Mulai sesi ${shown}"`)) throw new Error('Toast must offer to start the session');
	if (!runCs('eval', '[...document.querySelectorAll(".service strong")].map((e) => e.textContent).join(",")').includes(shown)) throw new Error('Called number must appear in active services');
	runCs('click', ref(snapshot, `button "Mulai sesi ${shown}"`));
	runCs('wait', '--url', '**/admin/antrean?sesi=*');
	runCs('wait', '#pelayanan-aktif');

	// The session is its own workspace: queue lists hidden, three steps as tabs (arrow keys too), back to the list.
	runCs('wait', '--fn', 'Boolean(document.querySelector("#tab-customer"))');
	const opened = runCs('eval', 'JSON.stringify([document.querySelector("#nomor-hari-ini").checkVisibility() ? "shown" : "none", document.querySelector("#tab-customer").getAttribute("aria-selected")])'); if (!opened.includes('none') || !opened.includes('true')) throw new Error(`Session must open on Pelanggan with the queue lists hidden: ${opened}`);
	runCs('focus', '#tab-customer');
	runCs('press', 'ArrowRight');
	runCs('wait', '--fn', 'document.querySelector("#tab-items").getAttribute("aria-selected") === "true" && document.activeElement?.id === "tab-items" && getComputedStyle(document.querySelector("#panel-items")).display !== "none" && getComputedStyle(document.querySelector("#panel-customer")).display === "none"');
	snapshot = runCs('snapshot', '-i');
	runCs('click', ref(snapshot, 'button "Daftar antrean"'));
	runCs('wait', '--fn', '!document.querySelector(".session-head") && location.search === "" && document.querySelector("#nomor-hari-ini").checkVisibility()');
	// Browser Back and Forward move between the list and a session opened from it.
	runCs('wait', `button[aria-label^="Buka sesi ${shown} tanggal "]`);
	runCs('click', `button[aria-label^="Buka sesi ${shown} tanggal "]`);
	runCs('wait', '--fn', 'Boolean(document.querySelector(".session-head")) && location.search.startsWith("?sesi=")');
	runCs('back');
	runCs('wait', '--fn', '!document.querySelector(".session-head") && location.search === "" && document.querySelector("#nomor-hari-ini").checkVisibility()');
	runCs('forward');
	runCs('wait', '--fn', 'Boolean(document.querySelector(".session-head")) && location.search.startsWith("?sesi=")');

	// Back on the dashboard the session continues from the active list.
	runCs('open', new URL('/admin', origin).href);
	runCs('wait', '.service');
	const href = runCs('eval', `[...document.querySelectorAll(".service")].find((e) => e.querySelector("strong")?.textContent === ${JSON.stringify(shown)})?.querySelector("a.go")?.getAttribute("href") ?? ""`);
	if (!/\/admin\/antrean\?sesi=[0-9a-f-]{36}/.test(href)) throw new Error(`Started session must link to the session, got ${href}`);

	// Small screens do not scroll sideways.
	runCs('set', 'viewport', '390', '844');
	runCs('wait', '500');
	if (Number(runCs('eval', 'document.documentElement.scrollWidth').trim()) > 390) throw new Error('Dashboard overflows at 390px');

	// A failed refresh hides queue numbers instead of keeping stale ones.
	runCs('set', 'viewport', '1440', '1000');
	runCs('network', 'route', '**/api/graphql', '--abort');
	runCs('open', new URL('/admin', origin).href);
	runCs('wait', '--text', 'Antrean belum dapat dimuat');
	if (runCs('eval', 'document.querySelectorAll(".lane .call").length').trim() !== '0') throw new Error('Queue numbers must be hidden after a load error');
	runCs('network', 'unroute', '**/api/graphql');
	snapshot = runCs('snapshot', '-i');
	runCs('click', ref(snapshot, 'button "Coba lagi"'));
	runCs('wait', '.lane-lm .call');
	console.log('CS desk UI passed: call conflict, call and start session, deep link, active service link, 390px layout, and load error.');
} finally {
	try { cancelLeftovers(); } catch (error) { console.error(`Could not cancel leftover test numbers: ${error.message}`); }
	browser(cs, 'close');
	browser(admin, 'close');
}
