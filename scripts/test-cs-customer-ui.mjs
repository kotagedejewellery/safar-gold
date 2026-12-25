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
	// A CS calls only from a desk; the desk this CS had before is put back at the end.
	const desks = graphql('{ myDesk { desk { id } desks { id held_by } } }').myDesk;
	if (!desks.desk) { graphql('mutation($deskId: ID) { selectMyDesk(deskId: $deskId) { desk { id } } }', { deskId: desks.desks.find((desk) => !desk.held_by).id }); leaveDesk = true; }
	// The earlier visit leaves the desk first: a CS serves one customer at a time.
	for (const { ticket_id } of graphql('{ myQueueDesk { active { ticket_id session_started } } }').myQueueDesk.active.filter((service) => service.session_started)) {
		const placed = graphql('query($t: ID!) { activeDesk(ticketId: $t) { id } }', { t: ticket_id }).activeDesk;
		if (placed) graphql('mutation($t: ID!, $id: ID!) { releaseDesk(ticketId: $t, id: $id) { id } }', { t: ticket_id, id: placed.id });
	}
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
	const first = newSession(), second = newSession(), third = newSession();

	// First visit: name and phone are mandatory, then consent and intake options are saved.
	openSession(first.id);
	// Regression: Svelte once rendered pattern="[0-9]{16}" as "[0-9]16", so no NIK could be saved.
	if (value('document.querySelector(".identity input[inputmode=\\"numeric\\"]").getAttribute("pattern")') !== '[1-9][0-9]{15}') throw new Error('NIK pattern attribute is wrong');
	run('fill', '.identity input[maxlength="200"]', '');
	run('fill', '.identity input[type="tel"]', local);
	// Saving without a name is refused in the profile section; the server rejects it too (unit tests).
	run('eval', `[...document.querySelectorAll('.save-bar button')].find((b) => b.textContent.trim() === 'Simpan perubahan').click()`);
	run('wait', '--text', 'Nama wajib diisi.');
	if (value('document.querySelector(".save-bar p").textContent') !== 'Belum tersimpan: identitas pelanggan. Nama wajib diisi.') throw new Error('Save bar must name why the profile was not saved');
	if (!value('document.activeElement === document.querySelector(".identity input[maxlength=\\"200\\"]") && document.activeElement.getAttribute("aria-invalid") === "true"')) throw new Error('The empty name must be marked and focused');
	if (!value('document.querySelector(".tablet-confirm").textContent.includes("Simpan identitas pelanggan (nama dan nomor HP) dulu")')) throw new Error('The tablet request must say why it is unavailable');
	run('fill', '.identity input[maxlength="200"]', 'Pelanggan CRM Uji');
	// A short NIK and one starting with 0 are refused at the field, with the reason under it and in the save bar.
	if (value('Boolean(document.querySelector("#name-error"))')) throw new Error('A fixed field must clear its error');
	run('fill', '.identity input[inputmode="numeric"]', '032135468484');
	run('eval', `[...document.querySelectorAll('.save-bar button')].find((b) => b.textContent.trim() === 'Simpan perubahan').click()`);
	run('wait', '--text', 'NIK harus 16 digit; yang diisi 12 digit.');
	if (!value('document.activeElement?.getAttribute("inputmode") === "numeric" && document.activeElement.getAttribute("aria-invalid") === "true" && document.querySelector(".save-bar p").textContent.endsWith("NIK harus 16 digit; yang diisi 12 digit.")')) throw new Error('Short NIK must be marked, focused and named in the save bar');
	run('fill', '.identity input[inputmode="numeric"]', '0321354684840001');
	run('wait', '--text', 'NIK tidak diawali angka 0. Periksa kembali dari KTP.');
	if (!value('document.querySelector(".identity .step-heading").textContent.includes("Belum disimpan")')) throw new Error('Filled but unsaved identity must say so');
	run('fill', '.identity input[inputmode="numeric"]', nik);
	if (!value('document.querySelector(".consent blockquote")?.textContent ?? ""').startsWith('Apakah Bapak/Ibu bersedia dihubungi Safar Gold')) throw new Error('Standard WhatsApp wording missing');
	// The spoken WhatsApp answer is a folded fallback in the last step (Konfirmasi di tablet).
	run('click', '.consent-fallback summary');
	// Centred first: the sticky save bar may cover it.
	run('eval', 'document.querySelector(".consent input[value=yes]").scrollIntoView({ block: "center" })');
	run('click', '.consent input[value="yes"]');
	run('eval', `[...document.querySelectorAll('.save-bar button')].find((b) => b.textContent.trim() === 'Simpan perubahan').click()`);
	run('wait', '--fn', `document.querySelector('.save-bar p')?.textContent.startsWith('Tersimpan:') && document.querySelector('.save-bar p').textContent.includes('identitas pelanggan')`);
	if (value('document.querySelector(".session-title .customer")?.textContent ?? ""') !== 'Pelanggan CRM Uji') throw new Error('Saved customer name must show in the session header');
	if (!value('document.querySelector(".consent").textContent').includes('Dicatat')) throw new Error('Consent not recorded: ' + value('JSON.stringify([...document.querySelectorAll(".identity input")].map((i) => [i.type, i.value, i.checked, i.validity.valid]))'));
	run('eval', `(() => { const form = [...document.querySelectorAll('form.intake')].find((f) => f.querySelector('h2')?.textContent.startsWith('Pertanyaan awal')); const [source, ownership] = form.querySelectorAll('select'); source.value = 'Lainnya'; source.dispatchEvent(new Event('change', { bubbles: true })); ownership.value = 'Warisan'; ownership.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
	run('wait', 'input[placeholder^="Contoh: pameran"]');
	run('fill', 'input[placeholder^="Contoh: pameran"]', 'Pameran uji');
	run('eval', `[...document.querySelectorAll('.save-bar button')].find((b) => b.textContent.trim() === 'Simpan perubahan').click()`);
	run('wait', '--fn', `document.querySelector('.save-bar p')?.textContent.startsWith('Tersimpan:') && document.querySelector('.save-bar p').textContent.includes('pertanyaan awal')`);
	const intake = graphql('query($t: ID!) { serviceIntake(ticketId: $t) { discovery_source gold_ownership } }', { t: first.id }).serviceIntake;
	if (intake.discovery_source !== 'Lainnya: Pameran uji' || intake.gold_ownership !== 'Warisan') throw new Error(`Unexpected intake ${JSON.stringify(intake)}`);

	// Second visit with the same number in another format: returning customer with the earlier answer.
	openSession(second.id);
	run('fill', '.identity input[maxlength="200"]', 'Pelanggan CRM Uji');
	run('fill', '.identity input[type="tel"]', international);
	run('eval', `[...document.querySelectorAll('.save-bar button')].find((b) => b.textContent.trim() === 'Simpan perubahan').click()`);
	run('wait', '--text', 'Kunjungan sebelumnya');
	// The earlier WhatsApp answer helps the CS ask aloud, so it sits in the folded spoken-answer fallback.
	run('click', '.consent-fallback summary');
	run('wait', '--text', 'Jawaban pada kunjungan sebelumnya');
	if (!value('document.querySelector(".identity .step-heading").textContent').includes('Pelanggan kembali')) throw new Error('Returning customer badge missing');
	if (!value('document.querySelector(".visits").textContent').includes(first.label)) throw new Error('Earlier visit missing from the profile');
	// The customer name in the session header opens the read-only detail sheet with both visits.
	run('click', '.session-title button.customer-open');
	run('wait', '--fn', `document.querySelector('dialog.customer-sheet')?.open && document.querySelector('dialog.customer-sheet').textContent.includes('Riwayat kunjungan')`);
	const headerSheet = value('document.querySelector("dialog.customer-sheet").textContent');
	if (!headerSheet.includes(first.label) || !headerSheet.includes(second.label) || !headerSheet.includes('Lainnya: Pameran uji') || headerSheet.includes(nik)) throw new Error(`Unexpected detail sheet: ${headerSheet}`);
	if (value('document.querySelector("dialog.customer-sheet").textContent.includes("Hapus identitas")')) throw new Error('Erasure must not be offered inside a session');
	run('press', 'Escape');
	run('wait', '--fn', `!document.querySelector('dialog.customer-sheet')?.open`);

	// Dashboard marks the session whose identity is still empty; the earlier visit left the desk and is no longer active.
	run('open', new URL('/admin', origin).href);
	run('wait', '.service');
	const rows = value('JSON.stringify([...document.querySelectorAll(".service")].map((e) => [e.querySelector("strong")?.textContent, e.textContent.includes("Identitas belum lengkap")]))');
	const marks = Object.fromEntries(JSON.parse(rows));
	if (marks[third.label] !== true || second.label in marks) throw new Error(`Identity markers wrong: ${rows}`);

	// Pelanggan page: one customer, two visits, masked NIK that can be revealed and hidden again.
	run('open', new URL('/admin/pelanggan', origin).href);
	// Wait for the first list load to finish; the field is briefly disabled while it runs.
	run('wait', 'input[type="tel"]:not([disabled])');
	run('wait', '.customers > li');
	if (value('document.querySelectorAll(".customers details").length') !== 0) throw new Error('Rows must not repeat the visit list; it lives in the detail sheet');
	if (!value('document.querySelector(".customers > li .last").textContent').startsWith('Terakhir ')) throw new Error('Row must show the last visit');
	// A search the server would refuse is caught in place: the hint turns into the reason and the list stays.
	const listed = value('document.querySelectorAll(".customers > li").length');
	run('fill', 'input[type="tel"]', '0899');
	snapshot = run('snapshot', '-i');
	run('click', ref(snapshot, 'button "Cari pelanggan"'));
	run('wait', '--fn', `document.querySelector('#search-help')?.textContent === 'Nomor HP minimal 6 angka.'`);
	if (value('document.querySelector(\'input[type="tel"]\').getAttribute("aria-invalid")') !== 'true' || value('document.querySelectorAll(".customers > li").length') !== listed) throw new Error('Refused search must keep the list and mark the field');
	run('eval', `(() => { const select = document.querySelector('.search select'); select.value = 'name'; select.dispatchEvent(new Event('change', { bubbles: true })); })()`);
	run('wait', '--fn', `document.querySelector('#search-help')?.textContent.startsWith('Minimal 3 huruf')`);
	run('eval', `(() => { const select = document.querySelector('.search select'); select.value = 'phone'; select.dispatchEvent(new Event('change', { bubbles: true })); })()`);
	run('wait', 'input[type="tel"]');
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
	// Detail sheet from the list: masked NIK that can be revealed, readable at 390px.
	run('set', 'viewport', '1440', '1000');
	snapshot = run('snapshot', '-i');
	run('click', ref(snapshot, 'button "Lihat detail'));
	run('wait', '--fn', `document.querySelector('dialog.customer-sheet')?.open && document.querySelector('dialog.customer-sheet').textContent.includes('Riwayat kunjungan')`);
	const sheetText = value('document.querySelector("dialog.customer-sheet").textContent');
	if (!sheetText.includes('Pelanggan kembali') || !sheetText.includes('Warisan') || !sheetText.includes('Bersedia dihubungi') || sheetText.includes(nik)) throw new Error(`Unexpected detail sheet: ${sheetText}`);
	run('click', 'dialog.customer-sheet dd button.link');
	run('wait', '--fn', `document.querySelector('dialog.customer-sheet').textContent.includes('${nik}')`);
	run('set', 'viewport', '390', '844');
	run('wait', '500');
	if (value('document.querySelector("dialog.customer-sheet").scrollWidth') > 390) throw new Error('Detail sheet overflows at 390px');
	// While a visit is still running the identity stays: no erase button, a note says why, and the visit can be continued.
	run('set', 'viewport', '1440', '1000');
	const runningSheet = value('document.querySelector("dialog.customer-sheet").textContent');
	if (!runningSheet.includes('tersedia setelah sesi yang berjalan') || !runningSheet.includes('Lanjutkan sesi') || value('Boolean(document.querySelector("dialog.customer-sheet button.erase-start"))')) throw new Error(`Erasure offered while a visit runs: ${runningSheet}`);
	// Both visits are cancelled; a cancelled visit is then read in place with its reason instead of being reopened.
	for (const visit of [first, second]) graphql('mutation($t: ID!) { cancelServiceSession(ticketId: $t, reason: "Uji hapus identitas") { cancelled_at } }', { t: visit.id });
	run('press', 'Escape');
	run('wait', '--fn', `!document.querySelector('dialog.customer-sheet')?.open`);
	snapshot = run('snapshot', '-i');
	run('click', ref(snapshot, 'button "Lihat detail'));
	run('wait', '--fn', `document.querySelector('dialog.customer-sheet')?.open && document.querySelector('dialog.customer-sheet').textContent.includes('Lihat rincian')`);
	if (value('document.querySelector("dialog.customer-sheet").textContent').includes('Lanjutkan sesi')) throw new Error('A cancelled visit can still be continued');
	run('click', 'dialog.customer-sheet .visits button.link');
	run('wait', '--fn', `document.querySelector('dialog.customer-sheet .visit-detail')?.textContent.includes('Alasan: Uji hapus identitas')`);
	// Erase on request from the sheet: needs a reason and an explicit second button, then the customer is gone.
	run('click', 'dialog.customer-sheet button.erase-start');
	run('wait', 'dialog.customer-sheet .erase');
	run('fill', 'dialog.customer-sheet .erase input', 'Permintaan pelanggan (uji)');
	snapshot = run('snapshot', '-i');
	run('click', ref(snapshot, 'button "Hapus identitas permanen"'));
	run('wait', '--text', 'Identitas pelanggan dihapus dari 2 sesi');
	if (value('document.querySelector("dialog.customer-sheet").open')) throw new Error('Sheet must close after erasure');
	if (value('document.querySelectorAll(".customers > li").length') !== 0) throw new Error('Erased customer is still listed');
	console.log('CS customer UI passed: mandatory identity, consent, intake options, returning profile, detail sheet from the session and the list, dashboard marker, Pelanggan search, NIK reveal, no erasure while a visit runs, cancelled visit read in place, and erasure on request.');
} finally {
	try { if (leaveDesk) graphql('mutation { selectMyDesk(deskId: null) { desk { id } } }'); } catch { /* the CS may not be signed in */ }
	browser('close');
}
