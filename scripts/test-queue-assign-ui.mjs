// Browser check of the automatic queue (owner, 2026-12-25): four CS at four desks, each with their own dashboard open.
// Numbers go by themselves to the CS who are ready, one each, and the fifth waits; a CS who cancels a service returns to
// the dashboard, stays there after a reload, and gets the waiting number once ready again. The administrator sees all
// desks. Uses the fixed CS 1-4 and admin accounts and four desks of the local database. It issues today's numbers and
// leaves none waiting or on their way; the CS are left on a break with the desks they had before.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const origin = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(origin.hostname)) throw new Error('Loopback test server required');
const env = process.env, shots = env.SAFAR_UI_SCREENSHOT_DIR;
const accounts = { admin: ['ADMIN'], cs1: ['CS'], cs2: ['CS2'], cs3: ['CS3'], cs4: ['CS4'] };
for (const [who, [key]] of Object.entries(accounts)) {
	accounts[who] = [env[`SAFAR_UI_${key}_EMAIL`], env[`SAFAR_UI_${key}_PASSWORD`]];
	if (!accounts[who][0] || !accounts[who][1]) throw new Error(`Provide SAFAR_UI_${key}_EMAIL and SAFAR_UI_${key}_PASSWORD`);
}
const run = randomUUID();
const as = (who) => (...args) => {
	const result = spawnSync(env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', `safar-assign-${who}-${run}`, ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error) throw result.error;
	if (result.status !== 0) throw new Error(`Browser command failed (${who}): ${args.join(' ').slice(0, 160)}: ${(result.stdout ?? '') + (result.stderr ?? '')}`);
	return result.stdout ?? '';
};
const admin = as('admin'), team = ['cs1', 'cs2', 'cs3', 'cs4'].map(as);
const read = (runner, js) => { const value = JSON.parse(runner('eval', `JSON.stringify(${js})`).trim()); return typeof value === 'string' && /^[\[{"]/.test(value) ? JSON.parse(value) : value; };
const until = (runner, js, ms = '20000') => runner('wait', '--fn', js, '--timeout', ms);
const expect = (condition, message) => { if (!condition) throw new Error(message); };
const shot = (runner, name) => { if (shots) runner('screenshot', join(shots, name)); };
function login(runner, [email, password]) {
	runner('open', new URL('/login', origin).href);
	waitForLoginHydration(runner);
	const snapshot = runner('snapshot', '-i'), ref = (label) => `@${snapshot.split('\n').find((line) => line.includes(label)).match(/\bref=(e\d+)\]/)[1]}`;
	runner('fill', ref('textbox "Email"'), email);
	runner('fill', ref('textbox "Kata sandi"'), password);
	runner('click', ref('button "Masuk"'));
	runner('wait', '--url', '**/admin');
}
function graphql(runner, query, variables = {}) {
	const body = JSON.parse(JSON.parse(runner('eval', `fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(${JSON.stringify({ query, variables })}) }).then((r) => r.json()).then((r) => JSON.stringify(r))`).trim()));
	if (body.errors) throw new Error(JSON.stringify(body.errors));
	return body.data;
}
const button = (text) => `[...document.querySelectorAll('.ready button, .service button')].find((b) => b.textContent.trim() === ${JSON.stringify(text)} && !b.disabled)`;
const press = (runner, text) => { until(runner, `Boolean(${button(text)})`); runner('eval', `${button(text)}.click()`); };
const status = 'document.querySelector(".ready strong")?.textContent';
const issued = [], before = [];
const label = ({ lane, number }) => `${lane === 'lm' ? 'LM' : 'P'}-${String(number).padStart(3, '0')}`;
const issue = (lane) => { const id = randomUUID(); issued.push(id); return label({ lane, ...graphql(admin, `mutation($id: ID!) { issueTicket(id: $id, lane: ${lane}) { number } }`, { id }).issueTicket }); };

try {
	login(admin, accounts.admin);
	expect(graphql(admin, '{ adminTodayQueueSummary { lanes { waiting } } }').adminTodayQueueSummary.lanes.every((lane) => lane.waiting === 0), 'Numbers are waiting today; clear them before this check');
	const desks = [];
	for (const [index, runner] of team.entries()) {
		runner('wait', '11000'); // sign-ins from one address closer than 10 s apart are limited
		login(runner, accounts[`cs${index + 1}`]);
		const mine = graphql(runner, '{ myDesk { desk { id label } desks { id label held_by } } }').myDesk;
		before.push(mine.desk?.id ?? null);
		const desk = mine.desk ?? mine.desks.find((entry) => !entry.held_by);
		expect(desk, `No free desk for CS ${index + 1}`);
		if (!mine.desk) graphql(runner, 'mutation($deskId: ID) { selectMyDesk(deskId: $deskId) { desk { id } } }', { deskId: desk.id });
		desks.push(desk.label);
		runner('set', 'viewport', '1440', '1000');
		runner('open', new URL('/admin', origin).href);
		until(runner, `${status} === 'Jeda'`);
	}
	shot(team[0], 'queue-paused-1440.png');
	for (const runner of team) { press(runner, 'Siap menerima antrean'); until(runner, `${status} === 'Siap menerima antrean'`); }
	shot(team[0], 'queue-ready-1440.png');

	// Five numbers: the first four reach four different desks by themselves, the fifth keeps waiting.
	const numbers = [issue('perhiasan'), issue('lm'), issue('perhiasan'), issue('lm'), issue('perhiasan')];
	const got = team.map((runner, index) => {
		until(runner, `document.querySelector('.toast')?.textContent.includes(${JSON.stringify(`dipanggil ke ${desks[index]}`)})`);
		return read(runner, 'document.querySelector(".toast strong").textContent.split(" ")[0]').replaceAll('"', '');
	});
	expect([...got].sort().join() === numbers.slice(0, 4).sort().join(), `Numbers not shared one each: ${got}`);
	const fifth = label({ lane: 'perhiasan', number: graphql(admin, '{ todayTickets { id number status } }').todayTickets.find((row) => row.id === issued[4]).number });
	expect(graphql(admin, '{ todayTickets { id status } }').todayTickets.find((row) => row.id === issued[4]).status === 'waiting', 'The fifth number was given to a busy CS');
	shot(team[0], 'queue-called-1440.png');
	team[0]('set', 'viewport', '390', '844'); team[0]('wait', '400');
	expect(Number(team[0]('eval', 'document.documentElement.scrollWidth').trim()) <= 390, 'CS dashboard overflows at 390px');
	shot(team[0], 'queue-called-390.png');

	admin('set', 'viewport', '1440', '1000');
	admin('open', new URL('/admin', origin).href);
	until(admin, 'document.querySelectorAll(".desks .awaiting").length === 4');
	admin('eval', 'document.querySelector(".desks").scrollIntoView({ block: "center" })'); admin('wait', '300');
	shot(admin, 'queue-admin-1440.png');

	// CS 3 starts the service and cancels it: back to the dashboard, no reopening, then the fifth number.
	const third = team[2];
	press(third, 'Mulai sesi');
	third('wait', '--url', '**/admin/antrean?sesi=*');
	until(third, 'Boolean(document.querySelector(".session-head"))');
	const open = '[...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Batalkan pelayanan ini")';
	until(third, `Boolean(${open})`); third('eval', `${open}.click()`);
	third('wait', '.cancel-panel');
	third('eval', 'document.querySelector(".cancel-panel input[type=radio]").click()');
	third('eval', '[...document.querySelectorAll(".cancel-panel button")].find((b) => b.textContent.trim() === "Batalkan pelayanan").click()');
	until(third, '[...document.querySelectorAll("button")].some((b) => b.textContent.trim() === "Lanjutkan")');
	third('eval', '[...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Lanjutkan").click()');
	until(third, `location.pathname === '/admin' && document.querySelector('.toast')?.textContent.includes(${JSON.stringify(`Pelayanan ${got[2]} dibatalkan`)})`);
	until(third, `${status}?.startsWith('Nomor berikutnya dalam')`);
	shot(third, 'queue-closed-1440.png');
	third('reload');
	until(third, `${status}?.startsWith('Nomor berikutnya dalam')`);
	expect(read(third, 'location.pathname === "/admin" && !document.querySelector(".session-head")'), 'A reload opened the closed session again');
	press(third, 'Siap sekarang');
	until(third, `document.querySelector('.toast')?.textContent.includes(${JSON.stringify(`${fifth} dipanggil ke ${desks[2]}`)})`);
	console.log(`Queue assignment UI passed: ${got.join(', ')} went to ${desks.join(', ')} by themselves, ${fifth} waited while all four were busy, a cancelled service returned the CS to the dashboard (also after a reload) and ${fifth} then went to ${desks[2]}; the administrator saw every desk.`);
} finally {
	for (const [index, runner] of team.entries()) {
		try {
			graphql(runner, 'mutation { setQueueAvailability(accepting: false) { state } }');
			for (const service of graphql(runner, '{ myQueueDesk { active { ticket_id session_started } } }').myQueueDesk.active.filter((row) => issued.includes(row.ticket_id))) {
				if (service.session_started) graphql(runner, 'mutation($ticketId: ID!, $reason: String!) { cancelServiceSession(ticketId: $ticketId, reason: $reason) { cancelled_at } }', { ticketId: service.ticket_id, reason: 'Uji otomatis antrean' });
				else graphql(runner, 'mutation($ticketId: ID!, $requestId: ID!) { setAbsence(ticketId: $ticketId, requestId: $requestId, action: absent) { id } }', { ticketId: service.ticket_id, requestId: randomUUID() });
			}
			if (index in before) graphql(runner, 'mutation($deskId: ID) { selectMyDesk(deskId: $deskId) { desk { id } } }', { deskId: before[index] });
		} catch (error) { console.error(`Clean-up of CS ${index + 1} incomplete: ${error.message}`); }
		try { runner('close'); } catch { /* already closed */ }
	}
	try { for (const row of graphql(admin, '{ todayTickets { id status } }').todayTickets.filter((row) => issued.includes(row.id) && row.status === 'waiting')) graphql(admin, 'mutation($ticketId: ID!, $requestId: ID!) { setCancellation(ticketId: $ticketId, requestId: $requestId, action: cancel) { id } }', { ticketId: row.id, requestId: randomUUID() }); }
	catch (error) { console.error(`Waiting test numbers not cancelled: ${error.message}`); }
	try { admin('close'); } catch { /* already closed */ }
}
