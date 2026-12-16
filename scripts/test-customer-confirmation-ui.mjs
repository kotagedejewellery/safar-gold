// Browser check of the customer confirmation on the desk tablet: the CS saves the identity and sends a request,
// the tablet shows the identity with a masked NIK, the customer confirms it and answers the WhatsApp question,
// the identity leaves the tablet, and the CS form shows the confirmation with the tablet answer.
// It uses the fixed local desk and its tablet account from `npm run seed:local-accounts`, issues one queue number of its own and cancels it afterwards; run it on a local or disposable database.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const origin = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(origin.hostname)) throw new Error('Loopback test server required');
const { SAFAR_UI_CS_EMAIL: csEmail, SAFAR_UI_CS_PASSWORD: csPassword } = process.env;
if (!csEmail || !csPassword || !process.env.SAFAR_UI_TABLET_EMAIL || !process.env.SAFAR_UI_TABLET_PASSWORD) throw new Error('Provide the fixed CS and tablet accounts via SAFAR_UI_CS_* and SAFAR_UI_TABLET_* (npm run seed:local-accounts)');
const cs = `safar-confirm-cs-${randomUUID()}`, tb = `safar-confirm-tablet-${randomUUID()}`;
const runner = (s) => (...a) => { const r = spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', s, ...a], { encoding: 'utf8', windowsHide: true }); if (r.error) throw r.error; if (r.status) throw new Error(`Browser command failed: ${a.join(' ').slice(0, 120)}: ${r.stdout}${r.stderr}`); return r.stdout; };
const runCs = runner(cs), runTb = runner(tb);
const ref = (snap, l) => { const line = snap.split('\n').find((x) => x.includes(l)); if (!line) throw new Error('missing ' + l); return '@' + line.match(/ref=(e\d+)/)[1]; };
const parse = (o) => { const f = JSON.parse(o.trim()); return typeof f === 'string' ? JSON.parse(f) : f; };
const gql = (query, variables = {}) => { const b = parse(runCs('eval', `fetch('/api/graphql',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(${JSON.stringify({ query, variables })})}).then(r=>r.json()).then(r=>JSON.stringify(r))`)); if (b.errors) throw new Error(JSON.stringify(b.errors)); return b.data; };
const login = (run, email, pw, landing) => { run('open', new URL('/login', origin).href); waitForLoginHydration(run); const snap = run('snapshot', '-i'); run('fill', ref(snap, 'textbox "Email"'), email); run('fill', ref(snap, 'textbox "Kata sandi"'), pw); run('click', ref(snap, 'button "Masuk"')); run('wait', '--url', `**${landing}`); };
const check = (cond, msg) => { if (!cond) throw new Error(msg); console.log('ok', msg); };
let id, original;
try {
	login(runCs, csEmail, csPassword, '/admin');
	const my = gql('{ myDesk { desk { id } desks { id label } } }').myDesk; original = my.desk?.id ?? null;
	gql('mutation($d: ID) { selectMyDesk(deskId: $d) { desk { label } } }', { d: my.desks.find((d) => d.label === (process.env.SAFAR_UI_DESK_LABEL ?? 'Meja 1')).id });
	login(runTb, process.env.SAFAR_UI_TABLET_EMAIL, process.env.SAFAR_UI_TABLET_PASSWORD, '/pelanggan');
	id = randomUUID();
	gql('mutation($id: ID!) { issueTicket(id: $id, lane: lm) { number } }', { id }); gql('mutation($id: ID!) { callTicket(id: $id) { id } }', { id }); gql('mutation($t: ID!) { openServiceSession(ticketId: $t) { ticket_id } }', { t: id });
	gql('mutation($t: ID!, $i: ID!) { placeSessionAtMyDesk(ticketId: $t, id: $i) { desk_label } }', { t: id, i: randomUUID() });
	runCs('set', 'viewport', '1280', '900');
	runCs('open', new URL(`/admin/antrean?sesi=${id}`, origin).href); runCs('wait', '--text', 'Konfirmasi pelanggan di tablet');
	let snap = runCs('snapshot', '-i');
	check(snap.split('\n').some((x) => x.includes('button "Minta konfirmasi di tablet"') && x.includes('disabled')), 'request disabled before identity is saved');
	runCs('fill', ref(snap, 'textbox "Nama'), 'Budi Pelanggan Uji'); runCs('fill', ref(snap, 'textbox "Nomor HP'), '0812 3456 7890'); runCs('fill', ref(snap, 'textbox "NIK"'), '3401234567890012');
	runCs('click', ref(runCs('snapshot', '-i'), 'button "Simpan perubahan"')); runCs('wait', '--fn', `document.querySelector('.save-bar p')?.textContent.startsWith('Tersimpan: profil pelanggan')`);
	snap = runCs('snapshot', '-i'); runCs('click', ref(snap, 'button "Minta konfirmasi di tablet"')); runCs('wait', '--text', 'Menunggu jawaban pelanggan di tablet.');
	check(true, 'CS sent the request');
	runTb('set', 'viewport', '1280', '800'); runTb('wait', '--text', 'Periksa data Anda');
	const text = parse(runTb('eval', 'JSON.stringify(document.querySelector("section").textContent)'));
	check(text.includes('Budi Pelanggan Uji') && !text.includes('3401234567890012'), 'tablet shows identity with masked NIK');
	snap = runTb('snapshot', '-i'); runTb('click', ref(snap, 'radio "Data saya sudah benar"'));
	snap = runTb('snapshot', '-i'); check(snap.includes('radio "Bersedia"'), 'WhatsApp question appears after confirming');
	runTb('click', ref(snap, 'radio "Bersedia"'));
	runTb('set', 'viewport', '390', '844'); runTb('wait', '500');
	check(Number(runTb('eval', 'document.documentElement.scrollWidth').trim()) <= 390, 'identity card fits 390px');
	runTb('set', 'viewport', '1280', '800');
	snap = runTb('snapshot', '-i'); runTb('click', ref(snap, 'button "Kirim jawaban"')); runTb('wait', '--text', 'Data Anda sudah dikonfirmasi');
	check(!parse(runTb('eval', 'JSON.stringify(document.querySelector("section").textContent)')).includes('Budi Pelanggan Uji'), 'identity leaves the tablet after the answer');
	runCs('wait', '--text', 'Dikonfirmasi pelanggan');
	check(parse(runCs('eval', 'JSON.stringify(document.querySelector("input[type=radio][value=yes]").checked)')) === true, 'CS form reloaded with the tablet WhatsApp answer');
	check(!parse(runTb('eval', 'JSON.stringify(document.querySelector(".asks")?.textContent ?? "")')).includes('Terima kasih') && parse(runTb('eval', 'JSON.stringify(document.querySelector(".answers")?.textContent ?? "")')).includes('WhatsApp: Bersedia'), 'answer shown as a compact line, not a card at the top');
	// The CS changes the phone number: the tablet stops claiming the old confirmation.
	snap = runCs('snapshot', '-i'); runCs('fill', ref(snap, 'textbox "Nomor HP'), '0812 9999 0000');
	runCs('click', ref(runCs('snapshot', '-i'), 'button "Simpan perubahan"')); runCs('wait', '--fn', `document.querySelector('.save-bar p')?.textContent.startsWith('Tersimpan: profil pelanggan')`);
	runTb('wait', '--fn', '!document.querySelector(".answers")', '--timeout', '15000');
	check(!parse(runTb('eval', 'JSON.stringify(document.querySelector("section").textContent)')).includes('sudah dikonfirmasi'), 'tablet drops the confirmation after the CS changes the data');
	// The CS asks again; the customer says the name and NIK need fixing, which the tablet requires before sending and the CS reads back.
	snap = runCs('snapshot', '-i'); runCs('click', ref(snap, 'button "Minta konfirmasi di tablet"')); runCs('wait', '--text', 'Menunggu jawaban pelanggan di tablet.');
	runTb('wait', '--text', 'Periksa data Anda');
	runTb('click', ref(runTb('snapshot', '-i'), 'radio "Perlu diperbaiki"'));
	snap = runTb('snapshot', '-i'); check(snap.includes('checkbox "Nama"') && snap.includes('checkbox "Nomor HP"') && snap.includes('checkbox "NIK"'), 'tablet offers the parts of the data to fix');
	check(snap.split('\n').some((x) => x.includes('button "Kirim jawaban"') && x.includes('disabled')) || parse(runTb('eval', 'JSON.stringify(document.querySelector("section").textContent)')).includes('Pilih bagian data'), 'sending needs a chosen part');
	runTb('click', ref(snap, 'checkbox "Nama"')); runTb('click', ref(runTb('snapshot', '-i'), 'checkbox "NIK"'));
	runTb('click', ref(runTb('snapshot', '-i'), 'button "Kirim jawaban"'));
	runCs('wait', '--text', 'Pelanggan meminta perbaikan nama, NIK.');
	check(true, 'CS reads which parts the customer wants fixed');
	console.log('Customer confirmation UI passed: request needs a saved identity, tablet shows it with a masked NIK, confirmation and WhatsApp answer, identity cleared from the tablet, CS form updated, answer dropped from the tablet after the CS changes the data, the customer named the parts to fix (nama, NIK) and the CS read them, 390px layout.');
} finally {
	try { if (id) gql('mutation($t: ID!, $r: String!) { cancelServiceSession(ticketId: $t, reason: $r) { cancelled_at } }', { t: id, r: 'Uji konfirmasi tablet' }); } catch (e) { console.log('cancel', e.message.slice(0, 200)); }
	try { gql('mutation($d: ID) { selectMyDesk(deskId: $d) { desk { label } } }', { d: original }); } catch (e) { console.log('restore', e.message.slice(0, 200)); }
	for (const session of [cs, tb]) spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, 'close'], { windowsHide: true });
}
