// CRM browser check for a synthetic CS account: mandatory identity, WhatsApp consent, intake options,
// returning-customer profile, dashboard identity marker, and the Pelanggan page with NIK reveal.
// It issues, calls and opens three new queue numbers of its own; run it on a local or disposable database.
import { spawnSync } from 'node:child_process';
import { randomInt, randomUUID } from 'node:crypto';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const origin = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(origin.hostname)) throw new Error('Loopback test server required');
const { SAFAR_UI_CS_EMAIL: email, SAFAR_UI_CS_PASSWORD: password } = process.env;
if (!email || !password) throw new Error('Provide a synthetic CS account via SAFAR_UI_CS_EMAIL and SAFAR_UI_CS_PASSWORD');
const session = `safar-cs-customer-${randomUUID()}`;

function browser(...args) {
	const result = spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error) throw result.error;
	return { status: result.status, output: (result.stdout ?? '') + (result.stderr ?? '') };
}
function run(...args) {
	const result = browser(...args);
	if (result.status !== 0) throw new Error(`Browser command failed: ${args.join(" ").slice(0, 120)}: ${result.output}`);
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
function newSession() {
	const id = randomUUID();
	const ticket = graphql('mutation($id: ID!) { issueTicket(id: $id, lane: perhiasan) { number } }', { id }).issueTicket;
	graphql('mutation($id: ID!) { callTicket(id: $id) { id } }', { id });
	graphql('mutation($ticketId: ID!) { openServiceSession(ticketId: $ticketId) { ticket_id } }', { ticketId: id });
	return { id, label: `P-${String(ticket.number).padStart(3, '0')}` };
}
function openSession(id) {
	run('open', new URL(`/admin/antrean?sesi=${id}`, origin).href);
	run('wait', '.identity form');
}
const local = `0857${String(randomInt(10_000_000, 99_999_999))}`;
const international = `+62 ${local.slice(1, 4)} ${local.slice(4, 8)} ${local.slice(8)}`;
const nik = `33${String(randomInt(10_000_000, 99_999_999))}${String(randomInt(100_000, 999_999))}`;

try {
	run('open', new URL('/login', origin).href);
	waitForLoginHydration(run);
	let snapshot = run('snapshot', '-i');
	run('fill', ref(snapshot, 'textbox "Email"'), email);
	run('fill', ref(snapshot, 'textbox "Kata sandi"'), password);
	run('click', ref(snapshot, 'button "Masuk"'));
	run('wait', '--url', '**/admin');
	run('set', 'viewport', '1440', '1000');
	const first = newSession(), second = newSession(), third = newSession();

	// First visit: name and phone are mandatory, then consent and intake options are saved.
	openSession(first.id);
	// Regression: Svelte once rendered pattern="[0-9]{16}" as "[0-9]16", so no NIK could be saved.
	if (value('document.querySelector(".identity input[inputmode=\\"numeric\\"]").getAttribute("pattern")') !== '[0-9]{16}') throw new Error('NIK pattern attribute is wrong');
	run('fill', '.identity input[maxlength="200"]', '');
	run('fill', '.identity input[type="tel"]', local);
	// Saving without a name is refused in the profile section; the server rejects it too (unit tests).
	run('eval', `[...document.querySelectorAll('.save-bar button')].find((b) => b.textContent.trim() === 'Simpan').click()`);
	run('wait', '--text', 'Nama dan nomor HP wajib diisi.');
	if (!value('document.querySelector(".save-bar p").textContent').startsWith('Belum tersimpan: profil pelanggan')) throw new Error('Save bar must report the unsaved profile');
	run('fill', '.identity input[maxlength="200"]', 'Pelanggan CRM Uji');
	run('fill', '.identity input[inputmode="numeric"]', nik);
	if (!value('document.querySelector(".consent blockquote")?.textContent ?? ""').startsWith('Apakah Bapak/Ibu bersedia dihubungi Safar Gold')) throw new Error('Standard WhatsApp wording missing');
	run('click', '.consent input[value="yes"]');
	run('eval', `[...document.querySelectorAll('.save-bar button')].find((b) => b.textContent.trim() === 'Simpan').click()`);
	run('wait', '--fn', `document.querySelector('.save-bar p')?.textContent.startsWith('Tersimpan:') && document.querySelector('.save-bar p').textContent.includes('profil pelanggan')`);
	if (value('document.querySelector(".session-title .customer")?.textContent ?? ""') !== 'Pelanggan CRM Uji') throw new Error('Saved customer name must show in the session header');
	if (!value('document.querySelector(".consent").textContent').includes('Dicatat')) throw new Error('Consent not recorded: ' + value('JSON.stringify([...document.querySelectorAll(".identity input")].map((i) => [i.type, i.value, i.checked, i.validity.valid]))'));
	run('eval', `(() => { const form = [...document.querySelectorAll('form.intake')].find((f) => f.querySelector('h2')?.textContent.startsWith('Data awal')); const [source, ownership] = form.querySelectorAll('select'); source.value = 'Lainnya'; source.dispatchEvent(new Event('change', { bubbles: true })); ownership.value = 'Warisan'; ownership.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
	run('wait', 'input[placeholder^="Contoh: pameran"]');
	run('fill', 'input[placeholder^="Contoh: pameran"]', 'Pameran uji');
	run('eval', `[...document.querySelectorAll('.save-bar button')].find((b) => b.textContent.trim() === 'Simpan').click()`);
	run('wait', '--fn', `document.querySelector('.save-bar p')?.textContent.startsWith('Tersimpan:') && document.querySelector('.save-bar p').textContent.includes('data awal')`);
	const intake = graphql('query($t: ID!) { serviceIntake(ticketId: $t) { discovery_source gold_ownership } }', { t: first.id }).serviceIntake;
	if (intake.discovery_source !== 'Lainnya: Pameran uji' || intake.gold_ownership !== 'Warisan') throw new Error(`Unexpected intake ${JSON.stringify(intake)}`);

	// Second visit with the same number in another format: returning customer with the earlier answer.
	openSession(second.id);
	run('fill', '.identity input[maxlength="200"]', 'Pelanggan CRM Uji');
	run('fill', '.identity input[type="tel"]', international);
	run('eval', `[...document.querySelectorAll('.save-bar button')].find((b) => b.textContent.trim() === 'Simpan').click()`);
	run('wait', '--text', 'Kunjungan sebelumnya');
	run('wait', '--text', 'Jawaban pada kunjungan sebelumnya');
	if (!value('document.querySelector(".profile-heading").textContent').includes('Pelanggan kembali')) throw new Error('Returning customer badge missing');
	if (!value('document.querySelector(".visits").textContent').includes(first.label)) throw new Error('Earlier visit missing from the profile');

	// Dashboard marks the session whose identity is still empty.
	run('open', new URL('/admin', origin).href);
	run('wait', '.service');
	const rows = value('JSON.stringify([...document.querySelectorAll(".service")].map((e) => [e.querySelector("strong")?.textContent, e.textContent.includes("Identitas belum lengkap")]))');
	const marks = Object.fromEntries(JSON.parse(rows));
	if (marks[third.label] !== true || marks[second.label] !== false) throw new Error(`Identity markers wrong: ${rows}`);

	// Pelanggan page: one customer, two visits, masked NIK that can be revealed and hidden again.
	run('open', new URL('/admin/pelanggan', origin).href);
	// Wait for the first list load to finish; the field is briefly disabled while it runs.
	run('wait', 'input[type="tel"]:not([disabled])');
	run('fill', 'input[type="tel"]', local.replace(/^0/, '62'));
	snapshot = run('snapshot', '-i');
	run('click', ref(snapshot, 'button "Cari pelanggan"'));
	run('wait', '--text', 'Hasil pencarian');
	run('wait', '.customers > li');
	if (value('document.querySelectorAll(".customers > li").length') !== 1) throw new Error('Expected one customer');
	const row = value('document.querySelector(".customers > li").textContent');
	if (!row.includes('2 kunjungan') && !/2\s*kunjungan/.test(row)) throw new Error(`Expected two visits: ${row}`);
	if (!row.includes('bersedia dihubungi') || row.includes(nik) || !row.includes(nik.slice(12))) throw new Error(`Unexpected customer row: ${row}`);
	run('click', '.customers button.link');
	run('wait', '--text', nik);
	run('click', '.customers button.link');
	run('wait', '--fn', `!document.querySelector('.customers').textContent.includes('${nik}')`);
	run('set', 'viewport', '390', '844');
	run('wait', '500');
	if (value('document.documentElement.scrollWidth') > 390) throw new Error('Pelanggan page overflows at 390px');
	// Erase on request: needs a reason and an explicit second button, then the customer is gone.
	run('set', 'viewport', '1440', '1000');
	run('eval', 'document.querySelector(".customers details").open = true');
	run('click', '.customers button.erase-start');
	run('wait', '.erase');
	run('fill', '.erase input', 'Permintaan pelanggan (uji)');
	snapshot = run('snapshot', '-i');
	run('click', ref(snapshot, 'button "Hapus identitas permanen"'));
	run('wait', '--text', 'Identitas pelanggan dihapus dari 2 sesi');
	if (value('document.querySelectorAll(".customers > li").length') !== 0) throw new Error('Erased customer is still listed');
	console.log('CS customer UI passed: mandatory identity, consent, intake options, returning profile, dashboard marker, Pelanggan search, NIK reveal and erasure on request.');
} finally {
	browser('close');
}
