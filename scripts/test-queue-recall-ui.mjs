// Browser test of recalling a called number. CS dashboard: Pelayanan aktif shows how often and how long ago a number
// was called, a "Panggil ulang" button, an amber reminder after two minutes, "Tandai tidak hadir" after two recalls
// and today's absent numbers with "Pulihkan". TV: a recall is highlighted again as "Panggilan ulang", and the voice
// plays a chime and reads each call twice, opening a recall with "Panggilan ulang".
// Every GraphQL and TV feed answer comes from the browser, so no number is called, recalled or marked absent.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const base = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(base.hostname)) throw new Error('Loopback test server required');
const { SAFAR_UI_CS_EMAIL: email, SAFAR_UI_CS_PASSWORD: password } = process.env;
if (!email?.endsWith('@example.test') || !password) throw new Error('Synthetic CS account required');
const session = `safar-queue-recall-${randomUUID()}`;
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
const route = (glob, body) => { try { run('network', 'unroute', glob); } catch { /* none yet */ } run('network', 'route', glob, '--body', JSON.stringify(body)); };
const text = (selector) => `(document.querySelector(${JSON.stringify(selector)})?.textContent ?? '')`;

const ticket = randomUUID(), absentTicket = randomUUID();
// One answer serves every dashboard query and mutation: each reads only its own fields.
function desk({ recalls, seconds, absent = [] }) {
	return { data: {
		myQueueDesk: { lanes: [{ lane: 'lm', waiting: 0, next_id: null, next_number: null }, { lane: 'perhiasan', waiting: 0, next_id: null, next_number: null }],
			active: [{ ticket_id: ticket, lane: 'perhiasan', number: 14, service_date: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date()), session_started: false, desk_label: null, called_desk: 'Meja 1', tablet_connected: false, service_stage: null, agreed: false, identity_complete: false, recall_count: recalls, called_seconds_ago: seconds }],
			absent },
		myServiceSessions: { sessions: [], nextCursor: null }, myPendingInspections: { inspections: [], nextCursor: null },
		myDesk: { desk: null, desks: [] }, inspectionDevices: [], recallTicket: { id: ticket }, setAbsence: { status: 'absent' }
	} };
}
// Counts the dashboard's mutations in the page.
const countMutations = () => run('eval', `window.__mutations = []; { const original = window.fetch; window.fetch = function (input, init) { if (String(input).endsWith('/api/graphql') && init?.body) { const body = JSON.parse(init.body); if (/recallTicket|setAbsence/.test(body.query)) window.__mutations.push(body.variables); } return original.apply(this, arguments); }; } true`);
function confirm() {
	run('wait', '--fn', '!!document.querySelector("dialog[open]")');
	run('click', ref(run('snapshot', '-i'), 'button "Lanjutkan"'));
}
try {
	run('open', 'about:blank');
	run('set', 'viewport', '1280', '800');
	route('**/api/graphql', desk({ recalls: 0, seconds: 30 }));
	run('open', new URL('/login', base).href); waitForLoginHydration(run);
	const login = run('snapshot', '-i');
	run('fill', ref(login, 'textbox "Email"'), email); run('fill', ref(login, 'textbox "Kata sandi"'), password);
	run('click', ref(login, 'button "Masuk"')); run('wait', '--url', '**/admin');
	run('wait', '--text', 'P-014'); countMutations();

	// Just called: one call, no reminder, no absence yet.
	check(`${text('.service .chips')}.includes('Dipanggil 1×, baru saja') && ${text('.service .chips')}.includes('Dipanggil ke Meja 1')`, 'Call count and time missing');
	check('!document.querySelector(".service.late") && !document.querySelector(".late-hint")', 'Reminder shown too early');
	check('![...document.querySelectorAll(".service button")].some((b) => b.textContent === "Tandai tidak hadir")', 'Absence offered before two recalls');
	run('click', ref(run('snapshot', '-i'), 'button "Panggil ulang P-014"'));
	run('wait', '--text', 'P-014 dipanggil ulang ke Meja 1 dan dibacakan lagi di TV.');
	check(`window.__mutations.length === 1 && window.__mutations[0].ticketId === ${JSON.stringify(ticket)} && /^[0-9a-f-]{36}$/.test(window.__mutations[0].requestId)`, 'Recall not sent once with a request id');
	check('sessionStorage.getItem("safar-queue-recall-pending") === null', 'Recall request id left in the tab after success');

	// Two recalls, last one two and a half minutes ago: amber reminder and "Tandai tidak hadir".
	route('**/api/graphql', desk({ recalls: 2, seconds: 150 }));
	run('reload'); run('wait', '--text', 'P-014'); countMutations();
	check(`document.querySelector(".service.late") && ${text('.service .chips')}.includes('Dipanggil 3×, terakhir 2 menit lalu') && ${text('.late-hint')} === 'Belum datang? Panggil ulang agar dibacakan lagi di TV.'`, 'Late reminder missing');
	check('document.querySelector(".recall.urgent")', 'Recall button does not step forward when late');
	run('click', ref(run('snapshot', '-i'), 'button "Tandai tidak hadir"')); confirm();
	run('wait', '--text', 'P-014 ditandai tidak hadir.');
	check(`window.__mutations.length === 1 && window.__mutations[0].action === 'absent' && window.__mutations[0].ticketId === ${JSON.stringify(ticket)}`, 'Absence not sent');

	// Today's absent numbers can be restored.
	route('**/api/graphql', desk({ recalls: 0, seconds: 30, absent: [{ ticket_id: absentTicket, lane: 'lm', number: 9 }] }));
	run('reload'); run('wait', '--text', 'Tidak hadir hari ini'); countMutations();
	run('click', ref(run('snapshot', '-i'), 'button "Pulihkan LM-009"')); confirm();
	run('wait', '--text', 'LM-009 kembali ke Pelayanan aktif.');
	check(`window.__mutations.length === 1 && window.__mutations[0].action === 'restore' && window.__mutations[0].ticketId === ${JSON.stringify(absentTicket)}`, 'Restore not sent');
	for (const width of ['1280', '768', '390']) {
		run('set', 'viewport', width, '900'); run('wait', '300');
		check(`document.documentElement.scrollWidth <= ${width}`, `Dashboard overflows at ${width}px`);
	}
	run('set', 'viewport', '1280', '800');

	// TV: a recall is highlighted again and labelled; the voice chimes and reads it twice.
	route('**/api/queue-display', [{ lane: 'lm', number: 14, status: 'called', desk: 'Meja 1' }]);
	route('**/api/reference-prices', { published_at: '2026-12-14T02:00:00Z', entries: [] });
	route('**/api/queue-audio*', { cursor: '5', calls: [] });
	run('open', new URL('/tv', base).href); run('wait', '--text', 'LM-014'); run('wait', '600');
	check('!document.querySelector(".lane-lm.fresh")', 'First snapshot must not be highlighted');
	route('**/api/queue-display', [{ lane: 'lm', number: 14, status: 'called', desk: 'Meja 1', recalls: 1 }]);
	run('wait', '--fn', '!!document.querySelector(".lane-lm.fresh")');
	check(`${text('.lane-lm .call .label')} === 'Panggilan ulang'`, 'Recall not labelled on the TV');
	route('**/api/queue-display', [{ lane: 'lm', number: 14, status: 'called', desk: 'Meja 1', recalls: 2 }]);
	run('wait', '9000');
	check(`document.querySelector(".lane-lm.fresh") && ${text('.lane-lm .call .label')} === 'Panggilan ulang'`, 'A second recall is not highlighted again');

	// A stand-in voice and audio context record what the TV would play.
	run('eval', `window.__spoken = []; window.__tones = 0;
		window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
		Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices: () => [{ lang: 'id-ID', localService: true }], cancel() {},
			speak(utterance) { window.__spoken.push({ text: utterance.text, tones: window.__tones }); setTimeout(() => utterance.onstart?.(), 10); setTimeout(() => utterance.onend?.(), 60); } } });
		window.AudioContext = class { currentTime = 0; destination = {}; resume() { return Promise.resolve(); }
			createGain() { return { gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: (target) => target }; }
			createOscillator() { window.__tones++; return { type: '', frequency: {}, connect: (target) => target, start() {}, stop() {} }; } }; true`);
	run('click', ref(run('snapshot', '-i'), 'button "Aktifkan suara panggilan"'));
	run('wait', '--text', 'Suara aktif'); run('wait', '800');
	route('**/api/queue-audio*', { cursor: '6', calls: [{ id: '6', lane: 'lm', number: 14, desk: 'Meja 1', recall: true }] });
	run('wait', '--fn', 'window.__spoken.length >= 3');
	route('**/api/queue-audio*', { cursor: '6', calls: [] });
	const spoken = read('window.__spoken');
	const line = 'Panggilan ulang. Nomor antrean L M 0 1 4, silakan menuju Meja 1.';
	if (spoken[0].text !== 'Suara panggilan siap.' || spoken[1].text !== line || spoken[2].text !== line) throw new Error(`Recall not read twice: ${JSON.stringify(spoken)}`);
	if (!(spoken[1].tones >= 2)) throw new Error('No chime before the call');
	console.log('Queue recall UI passed: dashboard shows call count and time, recalls once with a request id, amber reminder after two minutes, absence after two recalls with confirmation, restore of absent numbers, no overflow at 1280/768/390px; TV highlights each recall as "Panggilan ulang", chimes and reads the recall twice.');
} finally {
	spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, 'close'], { windowsHide: true });
}
