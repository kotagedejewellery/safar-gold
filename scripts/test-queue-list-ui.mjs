// Browser test of the Antrean list ("Nomor hari ini" and "Sesi saya"): "Sedang dilayani" apart from "Dipanggil",
// "Lanjutkan sesi" for a started session, the CS's own called number with its call count, an amber reminder and
// "Panggil ulang" in view, "Ditangani CS lain", "Berikutnya" on the next waiting number, the lane filter, Indonesian
// times, five sessions at first and no sideways scrolling. Every GraphQL answer comes from the browser: nothing changes.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const base = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(base.hostname)) throw new Error('Loopback test server required');
const { SAFAR_UI_CS_EMAIL: email, SAFAR_UI_CS_PASSWORD: password } = process.env;
if (!email?.endsWith('@example.test') || !password) throw new Error('Synthetic CS account required');
const session = `safar-queue-list-${randomUUID()}`;
function run(...args) {
	const result = spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error || result.status) throw new Error(`${args[0]}: ${result.error ?? result.stderr ?? result.stdout}`);
	return result.stdout;
}
function ref(snapshot, label) {
	const match = snapshot.split('\n').find((line) => line.includes(label))?.match(/\bref=(e\d+)\]/);
	if (!match) throw new Error(`Missing ${label}`);
	return `@${match[1]}`;
}
const read = (expression) => JSON.parse(JSON.parse(run('eval', `JSON.stringify(${expression})`).trim()));
const check = (expression, message) => { if (read(`Boolean(${expression})`) !== true) throw new Error(message); };
const row = (label) => `[...document.querySelectorAll('.today-table tbody tr')].find((r) => r.querySelector('strong')?.textContent === ${JSON.stringify(label)})`;
// Clicks a button by its text after bringing it to the middle of the screen, clear of the sticky top bar.
const press = (text) => { run('eval', `{ const button = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === ${JSON.stringify(text)}); button.scrollIntoView({ block: 'center' }); } true`); run('wait', '200'); run('click', ref(run('snapshot', '-i'), `button "${text}"`)); };
const rowText = (label) => `(${row(label)}?.innerText.replace(/\\s+/g, ' ') ?? '')`;

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
const base_ = { service_date: today, service_cancelled: false, service_completed: false, can_open_service: false, can_start_service: false, can_change_absence: false, session_started: false, recall_count: null, called_seconds_ago: null, is_next: false };
const tickets = [
	{ ...base_, id: randomUUID(), lane: 'perhiasan', number: 22, status: 'waiting', issued_time: '10:40' },
	{ ...base_, id: randomUUID(), lane: 'perhiasan', number: 21, status: 'waiting', issued_time: '10:38', is_next: true },
	{ ...base_, id: randomUUID(), lane: 'perhiasan', number: 17, status: 'called', issued_time: '10:26', can_open_service: true, can_start_service: true, can_change_absence: true, recall_count: 0, called_seconds_ago: 150 },
	{ ...base_, id: randomUUID(), lane: 'perhiasan', number: 16, status: 'called', issued_time: '10:20', can_open_service: true, can_start_service: true, session_started: true },
	{ ...base_, id: randomUUID(), lane: 'lm', number: 7, status: 'called', issued_time: '10:12' },
	{ ...base_, id: randomUUID(), lane: 'lm', number: 5, status: 'called', issued_time: '09:58', can_open_service: true, can_start_service: true, session_started: true, service_completed: true }
];
const sessions = Array.from({ length: 7 }, (_, index) => ({ ticket_id: randomUUID(), lane: 'perhiasan', number: 16 - index, service_date: today, cancelled: false, completed: index > 1 }));
// One answer serves every query and mutation of the page: each reads only its own fields.
const answer = { data: {
	todayTicketPage: { tickets, nextCursor: null }, myServiceSessions: { sessions, nextCursor: null }, myPendingInspections: { inspections: [], nextCursor: null },
	myDesk: { desk: null, desks: [] }, inspectionDevices: [], recallTicket: { lane: 'perhiasan', number: 17 }
} };
try {
	run('open', 'about:blank');
	run('set', 'viewport', '1280', '800');
	run('network', 'route', '**/api/graphql', '--body', JSON.stringify(answer));
	run('open', new URL('/login', base).href); waitForLoginHydration(run);
	const login = run('snapshot', '-i');
	run('fill', ref(login, 'textbox "Email"'), email); run('fill', ref(login, 'textbox "Kata sandi"'), password);
	run('click', ref(login, 'button "Masuk"')); run('wait', '--url', '**/admin');
	run('open', new URL('/admin/antrean', base).href); run('wait', '--text', 'P-021');
	run('eval', `window.__recalls = []; { const original = window.fetch; window.fetch = function (input, init) { if (String(input).endsWith('/api/graphql') && init?.body && JSON.parse(init.body).query.includes('recallTicket')) window.__recalls.push(JSON.parse(init.body).variables); return original.apply(this, arguments); }; } true`);

	check(`${rowText('P-021')}.includes('Berikutnya') && !${rowText('P-022')}.includes('Berikutnya')`, '"Berikutnya" not only on the next waiting number');
	check(`${rowText('P-022')}.includes('10.40')`, 'Issue time not in Indonesian format');
	check(`${rowText('P-016')}.includes('Sedang dilayani') && ${row('P-016')}.querySelector('button[aria-label="Lanjutkan sesi P-016"]')`, 'Started session not shown as Sedang dilayani with Lanjutkan sesi');
	check(`${row('LM-005')}.querySelector('button[aria-label="Lihat sesi LM-005"]') && ${rowText('LM-005')}.includes('Selesai')`, 'Completed session changed');
	check(`${rowText('LM-007')}.includes('Ditangani CS lain')`, 'Number of another CS lacks its note');
	check(`${row('P-017')}.classList.contains('late') && ${rowText('P-017')}.includes('Dipanggil 1×, terakhir 2 menit lalu. Belum datang? Panggil ulang.')`, 'Late own call lacks its reminder');
	check(`${row('P-017')}.querySelector('button[aria-label="Panggil ulang P-017"].urgent') && ${row('P-017')}.querySelector('button[aria-label="Mulai sesi P-017"]')`, 'Recall not in view beside Mulai sesi');
	check(`[...document.querySelectorAll('.filters button')].some((b) => b.textContent.replace(/\\s+/g, ' ').trim() === 'Sedang dilayani 1') && [...document.querySelectorAll('.filters button')].some((b) => b.textContent.replace(/\\s+/g, ' ').trim() === 'Dipanggil 2')`, 'Status counts wrong');

	// The started session keeps "Panggil ulang" in Lainnya; the not-started one shows it in the row instead.
	run('click', 'button[aria-label="Tindakan lain P-016"]');
	check('[...document.querySelectorAll(".more-menu [role=menuitem]")].some((item) => item.textContent === "Panggil ulang")', 'Recall missing from the menu of a started session');
	run('press', 'Escape');
	run('click', 'button[aria-label="Tindakan lain P-017"]');
	check('![...document.querySelectorAll(".more-menu [role=menuitem]")].some((item) => item.textContent === "Panggil ulang") && [...document.querySelectorAll(".more-menu [role=menuitem]")].some((item) => item.textContent === "Tandai tidak hadir")', 'Menu of a not-started number wrong');
	run('press', 'Escape');

	run('click', 'button[aria-label="Panggil ulang P-017"]');
	run('wait', '--text', 'P-017 berhasil dipanggil ulang dan dibacakan lagi di TV.');
	check(`window.__recalls.length === 1 && window.__recalls[0].ticketId === ${JSON.stringify(tickets[2].id)}`, 'Recall not sent once');

	// Lane filter, then back.
	press('Logam mulia');
	check(`[...document.querySelectorAll('.today-table tbody tr strong')].map((s) => s.textContent).join() === 'LM-007,LM-005'`, 'Lane filter does not keep only Logam mulia');
	press('Semua jalur');

	// Sesi saya: five newest first, all on request.
	check('document.querySelectorAll(".session-list li").length === 5', 'Sesi saya does not start with five');
	press('Tampilkan semua (7)');
	check('document.querySelectorAll(".session-list li").length === 7', 'Tampilkan semua does not show every session');

	for (const width of ['1280', '1024', '768', '390']) {
		run('set', 'viewport', width, '900'); run('wait', '400');
		check(`document.documentElement.scrollWidth <= ${width} && [...document.querySelectorAll('.table-wrap')].every((wrap) => wrap.scrollWidth <= wrap.clientWidth + 1)`, `Antrean scrolls sideways at ${width}px`);
	}
	console.log('Queue list UI passed: Sedang dilayani with Lanjutkan sesi, Ditangani CS lain, Berikutnya, Indonesian times, own late call with count, reminder and Panggil ulang in view (sent once), recall kept in Lainnya after the start, lane filter, five sessions then all, no sideways scrolling at 1280/1024/768/390px.');
} finally {
	spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, 'close'], { windowsHide: true });
}
