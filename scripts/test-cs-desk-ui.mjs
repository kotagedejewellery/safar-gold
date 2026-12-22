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
// Runs a GraphQL request inside a signed-in page and returns the parsed response.
function pageGraphql(run, query, variables = {}) {
	const output = run('eval', `fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(${JSON.stringify({ query, variables })}) }).then((r) => r.json()).then((r) => JSON.stringify(r))`);
	return JSON.parse(JSON.parse(output.trim()));
}
function adminGraphql(query, variables = {}) {
	const body = pageGraphql(runAdmin, query, variables);
	if (body.errors) throw new Error(`Admin GraphQL failed: ${JSON.stringify(body.errors)}`);
	return body.data;
}
const selectDesk = (run, deskId) => pageGraphql(run, 'mutation($deskId: ID) { selectMyDesk(deskId: $deskId) { desk { id label } } }', { deskId });
const issued = [];
const issueLm = () => { const id = randomUUID(); issued.push(id); return adminGraphql('mutation($id: ID!) { issueTicket(id: $id, lane: lm) { number } }', { id }); };
// Numbers this script issued and left waiting are cancelled, so they do not pile up in front of real numbers on the TV.
function cancelLeftovers() {
	if (!issued.length) return;
	const today = adminGraphql('{ todayTickets { id status } }').todayTickets;
	for (const ticket of today.filter((row) => issued.includes(row.id) && row.status === 'waiting'))
		adminGraphql('mutation($ticketId: ID!, $requestId: ID!) { setCancellation(ticketId: $ticketId, requestId: $requestId, action: cancel) { id } }', { ticketId: ticket.id, requestId: randomUUID() });
}
let csDeskBefore; // the CS's desk selection before this script, restored at the end
const lmButton = () => runCs('eval', 'document.querySelector(".lane-lm .call")?.textContent ?? ""').trim().replace(/^"|"$/g, '');

try {
	login(runAdmin, adminEmail, adminPassword);
	issueLm(); issueLm();
	login(runCs, csEmail, csPassword);
	// The CS works at a desk, so calls name it.
	const deskState = pageGraphql(runCs, '{ myDesk { desk { id } desks { id label held_by } } }').data.myDesk;
	csDeskBefore = deskState.desk?.id ?? null;
	const desk = deskState.desk ?? deskState.desks.find((entry) => !entry.held_by);
	if (!desk) throw new Error('A free service desk is needed for this check');
	if (!deskState.desk && selectDesk(runCs, desk.id).errors) throw new Error('CS could not select a desk');
	const deskLabel = deskState.desks.find((entry) => entry.id === desk.id).label;
	runCs('open', new URL('/admin', origin).href);
	runCs('set', 'viewport', '1440', '1000');
	runCs('wait', '--text', 'Panggil berikutnya');
	runCs('wait', '.lane-lm .call:not([disabled])');
	// With a desk chosen, the desk card is not highlighted and no separate desk reminder follows the lanes; lane text uses commas.
	const deskView = JSON.parse(JSON.parse(runCs('eval', 'JSON.stringify({ needs: Boolean(document.querySelector(".mydesk.needs")), lanes: document.querySelector(".lanes")?.textContent ?? "", note: document.body.innerText.includes("Pilih meja Anda di atas"), role: Boolean(document.querySelector(".intro .role")) })')));
	if (deskView.needs || deskView.note || deskView.lanes.includes('·') || deskView.role) throw new Error(`Desk card or lane text wrong: ${JSON.stringify(deskView)}`);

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

	// Normal call: the toast only reports it; the session starts from the number's row in Pelayanan aktif.
	issueLm();
	runCs('wait', '1000');
	const label = lmButton(), shown = label.replace('Panggil ', '');
	runCs('click', '.lane-lm .call');
	runCs('wait', '--text', `${shown} dipanggil`);
	let snapshot = runCs('snapshot', '-i');
	if (runCs('eval', 'document.querySelectorAll(".toast button").length').trim() !== '0') throw new Error('The called toast must not offer a second start button');
	if (!runCs('eval', '[...document.querySelectorAll(".service strong")].map((e) => e.textContent).join(",")').includes(shown)) throw new Error('Called number must appear in active services');
	// The row of a number not yet started says where it was called, also after a reload.
	runCs('open', new URL('/admin', origin).href);
	runCs('wait', '--fn', `[...document.querySelectorAll('.service')].some((row) => row.querySelector('strong')?.textContent === ${JSON.stringify(shown)} && row.textContent.includes(${JSON.stringify(`Dipanggil ke ${deskLabel}`)}))`);
	// Another CS cannot take the desk while the called customer is on the way.
	const takeover = selectDesk(runAdmin, desk.id);
	if (takeover.errors?.[0]?.extensions?.code !== 'DESK_AWAITING_CUSTOMER' || takeover.errors[0].message !== 'Meja ini masih menunggu pelanggan yang dipanggil CS lain.') throw new Error(`Desk takeover must be refused while a called number waits: ${JSON.stringify(takeover)}`);
	runCs('eval', `[...document.querySelectorAll('.service')].find((row) => row.querySelector('strong')?.textContent === ${JSON.stringify(shown)}).querySelector('button.go').click()`);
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

	// A CS still serving at the desk cannot call another number: "Selesai di meja" frees the desk first.
	const startedId = href.match(/sesi=([0-9a-f-]{36})/)[1];
	const assignment = pageGraphql(runCs, 'query($ticketId: ID!) { activeDesk(ticketId: $ticketId) { id } }', { ticketId: startedId }).data?.activeDesk;
	if (!assignment || pageGraphql(runCs, 'mutation($ticketId: ID!, $id: ID!) { releaseDesk(ticketId: $ticketId, id: $id) { id } }', { ticketId: startedId, id: assignment.id }).errors) throw new Error('Could not release the desk of the started session');
	// Calling from the Antrean page says where the TV sends the customer, as the dashboard does.
	const extra = `LM-${String(issueLm().issueTicket.number).padStart(3, '0')}`;
	runCs('open', new URL('/admin/antrean', origin).href);
	runCs('wait', `button[aria-label="Panggil ${extra}"]:not([disabled])`);
	runCs('click', `button[aria-label="Panggil ${extra}"]`);
	// A number issued earlier in this test is still waiting, so calling this one out of order asks first.
	runCs('wait', '--text', `${extra} bukan nomor berikutnya`);
	runCs('click', ref(runCs('snapshot', '-i'), 'button "Lanjutkan"'));
	runCs('wait', '--text', `${extra} dipanggil ke ${deskLabel} dan tampil di TV.`);
	// Marked absent so this number does not keep holding the CS's desk for the rest of the day.
	const extraId = issued[issued.length - 1];
	if (pageGraphql(runCs, 'mutation($ticketId: ID!, $requestId: ID!) { setAbsence(ticketId: $ticketId, requestId: $requestId, action: absent) { id } }', { ticketId: extraId, requestId: randomUUID() }).errors) throw new Error('Could not mark the extra number absent');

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
	console.log('CS desk UI passed: call conflict, call to the desk and start session, desk kept while called, Antrean call notice, deep link, active service link, 390px layout, and load error.');
} finally {
	if (csDeskBefore !== undefined) try { selectDesk(runCs, csDeskBefore); } catch (error) { console.error(`Could not restore the CS desk: ${error.message}`); }
	try { cancelLeftovers(); } catch (error) { console.error(`Could not cancel leftover test numbers: ${error.message}`); }
	browser(cs, 'close');
	browser(admin, 'close');
}
