// Admin dashboard check with two synthetic accounts: "Pelayanan berjalan" lists a CS's new service with the CS name,
// refreshes on its own, prefills the transfer card from a row, and the transfer card refuses a cancelled service.
// The CS account issues, calls and opens two new queue numbers of its own; run it on a local or disposable database.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const origin = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(origin.hostname)) throw new Error('Loopback test server required');
const { SAFAR_UI_CS_EMAIL: csEmail, SAFAR_UI_CS_PASSWORD: csPassword, SAFAR_UI_ADMIN_EMAIL: adminEmail, SAFAR_UI_ADMIN_PASSWORD: adminPassword } = process.env;
if (!csEmail || !csPassword || !adminEmail || !adminPassword) throw new Error('Provide synthetic CS and admin accounts via SAFAR_UI_CS_EMAIL/PASSWORD and SAFAR_UI_ADMIN_EMAIL/PASSWORD');
const sessions = { cs: `safar-running-cs-${randomUUID()}`, admin: `safar-running-admin-${randomUUID()}` };

function browser(who, ...args) {
	const result = spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', sessions[who], ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error) throw result.error;
	return { status: result.status, output: (result.stdout ?? '') + (result.stderr ?? '') };
}
function run(who, ...args) {
	const result = browser(who, ...args);
	if (result.status !== 0) throw new Error(`Browser command failed: ${args.join(' ').slice(0, 120)}: ${result.output}`);
	return result.output;
}
const value = (who, script) => JSON.parse(run(who, 'eval', script).trim());
function ref(snapshot, label) {
	const match = snapshot.split('\n').find((line) => line.includes(label))?.match(/\bref=(e\d+)\]/);
	if (!match) throw new Error(`Element not found: ${label}`);
	return `@${match[1]}`;
}
function graphql(query, variables = {}, who = 'cs') {
	const body = JSON.parse(value(who, `fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(${JSON.stringify({ query, variables })}) }).then((r) => r.json()).then((r) => JSON.stringify(r))`));
	if (body.errors) throw new Error(`GraphQL failed: ${JSON.stringify(body.errors)}`);
	return body.data;
}
function signIn(who, email, password) {
	run(who, 'open', new URL('/login', origin).href);
	waitForLoginHydration((...args) => run(who, ...args));
	const snapshot = run(who, 'snapshot', '-i');
	run(who, 'fill', ref(snapshot, 'textbox "Email"'), email);
	run(who, 'fill', ref(snapshot, 'textbox "Kata sandi"'), password);
	run(who, 'click', ref(snapshot, 'button "Masuk"'));
	run(who, 'wait', '--url', '**/admin');
}
function newService() {
	const id = randomUUID();
	const ticket = graphql('mutation($id: ID!) { issueTicket(id: $id, lane: perhiasan) { number service_date } }', { id }).issueTicket;
	// A CS calls only from a desk, one customer at a time: the desk this CS had before is put back at the end.
	const desks = graphql('{ myDesk { desk { id } desks { id held_by } } }').myDesk;
	if (!desks.desk) { graphql('mutation($deskId: ID) { selectMyDesk(deskId: $deskId) { desk { id } } }', { deskId: desks.desks.find((desk) => !desk.held_by).id }); leaveDesk = true; }
	graphql('mutation($id: ID!) { callTicket(id: $id) { id } }', { id });
	graphql('mutation($ticketId: ID!) { openServiceSession(ticketId: $ticketId) { ticket_id } }', { ticketId: id });
	return { id, number: ticket.number, date: ticket.service_date, label: `P-${String(ticket.number).padStart(3, '0')}` };
}
const rowText = (label) => `[...document.querySelectorAll('.running li')].find((row) => row.querySelector('.num strong')?.textContent === '${label}')?.textContent ?? ''`;

let leaveDesk = false, calledId = null;
try {
	signIn('cs', csEmail, csPassword);
	const csName = JSON.parse(value('cs', `fetch('/api/auth/get-session').then((r) => r.json()).then((r) => JSON.stringify(r.user.name))`));
	const cancelled = newService();
	graphql('mutation($ticketId: ID!, $reason: String!) { cancelServiceSession(ticketId: $ticketId, reason: $reason) { cancel_reason } }', { ticketId: cancelled.id, reason: 'Uji admin: pelanggan pulang' });
	const running = newService();

	signIn('admin', adminEmail, adminPassword);
	run('admin', 'set', 'viewport', '1440', '1000');
	run('admin', 'wait', '--fn', `(${rowText(running.label)}).length > 0`);
	const row = value('admin', rowText(running.label));
	if (!row.includes(csName) || !row.includes('Tahap: Sambutan') || !row.includes('Berjalan')) throw new Error(`Unexpected running row: ${row}`);
	if (value('admin', rowText(cancelled.label))) throw new Error('A cancelled service is listed as running');
	if (!value('admin', 'document.querySelector(".totals").textContent').includes('pelayanan dibatalkan')) throw new Error('Summary does not show cancelled services');

	// Auto refresh: a number called now (by the administrator, the CS being busy) appears without reloading the page.
	const waiting = randomUUID();
	const called = { label: `P-${String(graphql('mutation($id: ID!) { issueTicket(id: $id, lane: perhiasan) { number } }', { id: waiting }, 'admin').issueTicket.number).padStart(3, '0')}` };
	graphql('mutation($id: ID!) { callTicket(id: $id) { id } }', { id: waiting }, 'admin');
	calledId = waiting;
	run('admin', 'wait', '--fn', `(${rowText(called.label)}).includes('Dipanggil, sesi belum dimulai')`);

	// "Alihkan" opens the Pengalihan sesi page with that session already looked up.
	run('admin', 'eval', `[...document.querySelectorAll('.running li')].find((row) => row.querySelector('.num strong')?.textContent === '${running.label}').querySelector('button').click()`);
	run('admin', 'wait', '--fn', `document.querySelector('.session-card')?.innerText.includes('${running.label}') && document.querySelector('.session-card').innerText.includes('Berjalan')`);
	if (!value('admin', 'location.pathname').endsWith('/admin/pengalihan-sesi')) throw new Error('Alihkan did not open the transfer page');
	if (value('admin', 'Number(document.querySelector(".transfer input[type=number]").value)') !== running.number) throw new Error('Transfer form was not prefilled');

	// A cancelled service is shown as such and cannot be transferred.
	run('admin', 'fill', '.transfer input[type="number"]', String(cancelled.number));
	run('admin', 'select', '.transfer select', 'perhiasan');
	let snapshot = run('admin', 'snapshot', '-i');
	run('admin', 'click', ref(snapshot, 'button "Cari sesi"'));
	run('admin', 'wait', '--text', 'sudah dibatalkan CS');
	if (value('admin', 'Boolean([...document.querySelectorAll(".transfer button")].find((b) => b.textContent.trim() === "Alihkan sesi") || document.querySelector("#transfer-recipient"))') !== false) throw new Error('Transfer of a cancelled service is not blocked');

	run('admin', 'set', 'viewport', '390', '844');
	run('admin', 'wait', '500');
	if (value('admin', 'document.documentElement.scrollWidth') > 390) throw new Error('Admin dashboard overflows at 390px');
	console.log('Admin running UI passed: running services with CS name, cancelled services excluded and counted, auto refresh, transfer prefill, cancelled transfer blocked, 390px layout.');
} finally {
	try { if (calledId) graphql('mutation($t: ID!, $r: ID!) { setAbsence(ticketId: $t, requestId: $r, action: absent) { id } }', { t: calledId, r: randomUUID() }, 'admin'); } catch { /* the admin may not be signed in */ }
	try { if (leaveDesk) graphql('mutation { selectMyDesk(deskId: null) { desk { id } } }'); } catch { /* the CS may not be signed in */ }
	browser('cs', 'close');
	browser('admin', 'close');
}
