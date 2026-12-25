// Browser check for a synthetic CS account: the payout account form for a customer who sells, and cancelling a
// session with a reason, after which the session is read-only and marked in the session lists.
// It issues, calls and opens one new queue number of its own; run it on a local or disposable database.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const origin = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(origin.hostname)) throw new Error('Loopback test server required');
const { SAFAR_UI_CS_EMAIL: email, SAFAR_UI_CS_PASSWORD: password } = process.env;
if (!email || !password) throw new Error('Provide a synthetic CS account via SAFAR_UI_CS_EMAIL and SAFAR_UI_CS_PASSWORD');
const session = `safar-cs-cancel-${randomUUID()}`;

function browser(...args) {
	const result = spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error) throw result.error;
	return { status: result.status, output: (result.stdout ?? '') + (result.stderr ?? '') };
}
function run(...args) {
	const result = browser(...args);
	if (result.status !== 0) throw new Error(`Browser command failed: ${args.join(' ').slice(0, 120)}: ${result.output}`);
	return result.output;
}
const value = (script) => JSON.parse(run('eval', script).trim());
function ref(snapshot, label) {
	const match = snapshot.split('\n').find((line) => line.includes(label))?.match(/\bref=(e\d+)\]/);
	if (!match) throw new Error(`Element not found: ${label}`);
	return `@${match[1]}`;
}
function graphql(query, variables = {}) {
	const body = JSON.parse(value(`fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(${JSON.stringify({ query, variables })}) }).then((r) => r.json()).then((r) => JSON.stringify(r))`));
	if (body.errors) throw new Error(`GraphQL failed: ${JSON.stringify(body.errors)}`);
	return body.data;
}

let leaveDesk = false;
try {
	run('open', new URL('/login', origin).href);
	waitForLoginHydration(run);
	let snapshot = run('snapshot', '-i');
	run('fill', ref(snapshot, 'textbox "Email"'), email);
	run('fill', ref(snapshot, 'textbox "Kata sandi"'), password);
	run('click', ref(snapshot, 'button "Masuk"'));
	run('wait', '--url', '**/admin');
	run('set', 'viewport', '1440', '1000');
	const id = randomUUID();
	const number = graphql('mutation($id: ID!) { issueTicket(id: $id, lane: perhiasan) { number } }', { id }).issueTicket.number;
	const label = `P-${String(number).padStart(3, '0')}`;
	// A CS calls only from a desk; the desk this CS had before is put back at the end.
	const desks = graphql('{ myDesk { desk { id } desks { id held_by } } }').myDesk;
	if (!desks.desk) { graphql('mutation($deskId: ID) { selectMyDesk(deskId: $deskId) { desk { id } } }', { deskId: desks.desks.find((desk) => !desk.held_by).id }); leaveDesk = true; }
	graphql('mutation($id: ID!) { callTicket(id: $id) { id } }', { id });
	graphql('mutation($ticketId: ID!) { openServiceSession(ticketId: $ticketId) { ticket_id } }', { ticketId: id });
	const version = graphql('query($ticketId: ID!) { serviceIntake(ticketId: $ticketId) { intake_version } }', { ticketId: id }).serviceIntake.intake_version;
	graphql('mutation($ticketId: ID!, $version: Int!) { saveTransactionIntent(ticketId: $ticketId, intent: customer_sells, version: $version) { intake_version } }', { ticketId: id, version });

	// Payout account: shown for a customer who sells; partial input is refused, a full account is saved as digits.
	run('open', new URL(`/admin/antrean?sesi=${id}`, origin).href);
	run('wait', '.payout form');
	run('select', '.payout select', 'BCA');
	run('fill', '.payout input[inputmode="numeric"]', '1234 5678-90');
	run('eval', `[...document.querySelectorAll('.save-bar button')].find((b) => b.textContent.trim() === 'Simpan perubahan').click()`);
	run('wait', '--text', 'atau kosongkan ketiganya');
	run('fill', '.payout input[maxlength="200"]', 'Pelanggan Batal Uji');
	run('eval', `[...document.querySelectorAll('.save-bar button')].find((b) => b.textContent.trim() === 'Simpan perubahan').click()`);
	run('wait', '--fn', `document.querySelector('.save-bar p')?.textContent.startsWith('Tersimpan:') && document.querySelector('.save-bar p').textContent.includes('rekening')`);
	if (value('document.querySelector(".payout input[inputmode=\\"numeric\\"]").value') !== '1234567890') throw new Error('Account number was not normalised to digits');
	run('set', 'viewport', '390', '844');
	run('wait', '500');
	if (value('document.documentElement.scrollWidth') > 390) throw new Error('Session page overflows at 390px');
	run('set', 'viewport', '1440', '1000');
	// Changing the intent away from "menjual" (to "Belum ditentukan": a jewellery number offers no "membeli") keeps the stored account visible with a note, so it can be cleared.
	run('eval', `(() => { const form = [...document.querySelectorAll('form.intake')].find((f) => f.querySelector('h2')?.textContent.startsWith('Jenis transaksi')); const select = form.querySelector('select'); select.value = ''; select.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
	run('eval', `[...document.querySelectorAll('.save-bar button')].find((b) => b.textContent.trim() === 'Simpan perubahan').click()`);
	run('wait', '--fn', `document.querySelector('.save-bar p')?.textContent.startsWith('Tersimpan:') && document.querySelector('.save-bar p').textContent.includes('jenis transaksi')`);
	run('wait', '--text', 'bukan pelanggan menjual');
	if (value('document.querySelector(".payout select").value') !== 'BCA') throw new Error('Stored account hidden after intent change');

	// Cancellation: a reason is required, then a confirmation; the session becomes read-only.
	snapshot = run('snapshot', '-i');
	run('click', ref(snapshot, 'button "Batalkan pelayanan ini"'));
	run('wait', '.cancel-panel');
	// The fixed reasons come first, then "Lainnya", which asks for its own text.
	const reasons = value(`JSON.stringify([...document.querySelectorAll('.cancel-panel input[type=radio]')].map((r) => r.parentElement.textContent.trim()))`);
	const expectedReasons = ['Harga kurang sesuai', 'Tidak berkenan perhiasan dipotong', 'Hanya cek saja', 'Barang bukan emas', 'Kadar di bawah K6', 'Lainnya'];
	if (JSON.stringify(JSON.parse(reasons)) !== JSON.stringify(expectedReasons)) throw new Error(`Unexpected cancel reasons: ${reasons}`);
	snapshot = run('snapshot', '-i');
	run('click', ref(snapshot, 'button "Batalkan pelayanan"'));
	run('wait', '--text', 'Pilih alasan pembatalan.');
	run('eval', `(() => { const radios = document.querySelectorAll('.cancel-panel input[type=radio]'); radios[radios.length - 1].click(); return true; })()`);
	run('wait', '.cancel-panel input:not([type=radio])');
	// An empty "Lainnya" is held by the browser's required check, before any confirmation.
	snapshot = run('snapshot', '-i');
	run('click', ref(snapshot, 'button "Batalkan pelayanan"'));
	run('wait', '500');
	if (!value(`document.querySelector('.cancel-panel input:not([type=radio])').validity.valueMissing`) || run('snapshot', '-i').includes('Lanjutkan')) throw new Error('Empty other reason was not held');
	run('fill', '.cancel-panel input:not([type=radio])', 'Pelanggan tidak jadi menjual (uji)');
	snapshot = run('snapshot', '-i');
	run('click', ref(snapshot, 'button "Batalkan pelayanan"'));
	snapshot = run('snapshot', '-i');
	if (!snapshot.includes('Lanjutkan')) throw new Error('Cancellation confirmation did not open');
	run('click', ref(snapshot, 'button "Lanjutkan"'));
	// The CS is back on the dashboard with a short note; Back and a reload do not open the closed session again.
	run('wait', '--fn', 'location.pathname === "/admin" && location.search === "" && document.querySelector(".toast")?.textContent.includes("dibatalkan")', '--timeout', '15000');
	const closedHref = value('document.querySelector(".toast a").getAttribute("href")');
	run('reload');
	run('wait', '[aria-labelledby="desk-sessions-title"]');
	if (value('location.pathname + location.search') !== '/admin' || value('Boolean(document.querySelector(".session-head"))')) throw new Error('A reload opened the cancelled session again');
	run('open', new URL(closedHref, origin).href);
	run('wait', '.cancelled-banner');
	run('wait', '--fn', 'Boolean(document.querySelector(".identity input[maxlength]"))');
	const banner = value('document.querySelector(".cancelled-banner").textContent');
	if (!banner.includes('Pelayanan dibatalkan') || !banner.includes('Pelanggan tidak jadi menjual (uji)')) throw new Error(`Unexpected banner: ${banner}`);
	// Saving controls are gone or disabled; moving on to the next tab stays usable.
	const controls = value(`JSON.stringify({ name: document.querySelector('.identity input[maxlength="200"]').disabled, save: ![...document.querySelectorAll('.save-bar button')].some((b) => b.textContent.trim() === 'Simpan perubahan'), next: [...document.querySelectorAll('.save-bar button')].find((b) => b.textContent.startsWith('Lanjut ke ')).disabled, item: [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Tambah barang').disabled, itemReload: [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Muat ulang barang')).disabled })`);
	if (JSON.stringify(JSON.parse(controls)) !== JSON.stringify({ name: true, save: true, next: false, item: true, itemReload: false })) throw new Error(`Unexpected read-only controls: ${controls}`);
	// The ticket of a cancelled service is marked and cannot be called again.
	run('wait', '--fn', `[...document.querySelectorAll('#nomor-hari-ini tr')].some((row) => row.textContent.includes('${label}') && row.textContent.includes('Pelayanan dibatalkan'))`);
	if (value(`[...document.querySelectorAll('#nomor-hari-ini tr')].find((row) => row.textContent.includes('${label}'))?.textContent.includes('Panggil ulang') ?? true`)) throw new Error('Recall still offered for a cancelled service');
	if (value('Boolean(document.querySelector(".cancel-session"))')) throw new Error('Cancel action still shown');
	run('wait', '--fn', `[...document.querySelectorAll('.session-list li')].some((row) => row.textContent.includes('${label}') && row.textContent.includes('Dibatalkan'))`);
	// The server refuses writes too: the item form is disabled in the page, so try the API directly.
	const refused = JSON.parse(value(`fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: 'mutation($ticketId: ID!, $id: ID!) { addServiceItem(ticketId: $ticketId, id: $id, description: "Cincin") { id } }', variables: { ticketId: '${id}', id: '${randomUUID()}' } }) }).then((r) => r.json()).then((r) => JSON.stringify(Boolean(r.errors)))`));
	if (refused !== true) throw new Error('Server accepted an item on a cancelled session');

	// Dashboard: the session leaves active services and is marked in "Sesi saya".
	run('open', new URL('/admin', origin).href);
	run('wait', '[aria-labelledby="desk-sessions-title"]');
	run('wait', '1500');
	const sessions = value('document.querySelector("[aria-labelledby=\\"desk-sessions-title\\"]").textContent');
	if (!sessions.includes(label) || !sessions.includes('Dibatalkan')) throw new Error(`Dashboard session list does not mark ${label} as cancelled: ${sessions}`);
	if (value(`[...document.querySelectorAll('[aria-labelledby="desk-active-title"] li')].some((row) => row.textContent.includes('${label}'))`)) throw new Error(`Cancelled ${label} is still an active service`);
	console.log('CS cancel UI passed: payout account for a selling customer, account kept visible after the intent changes, cancellation with reason and confirmation, only saving controls disabled, ticket marked and not recallable, server refusal, session list and dashboard markers, 390px layout.');
} finally {
	try { if (leaveDesk) graphql('mutation { selectMyDesk(deskId: null) { desk { id } } }'); } catch { /* the CS may not be signed in */ }
	browser('close');
}
