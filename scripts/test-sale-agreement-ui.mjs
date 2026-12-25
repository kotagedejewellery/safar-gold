// Browser check of the customer's signatures on the desk tablet. First the cutting consent: the CS asks about one item
// and the customer can only agree after signing. Then the agreement: an administrator publishes an akad and a declaration
// on Naskah persetujuan; the CS sends the saved transaction to the tablet; the customer first declines, the CS sends
// it again, the customer ticks the declaration and agrees with the signature already drawn for the consent (one signature
// per session; signing again opens the pad and can be undone); the CS then sees the signature and may
// submit to Finance (not pressed, so no invoice number is used). Uses the fixed local accounts, desk and tablet from
// `npm run seed:local-accounts`, issues one queue number and cancels that session at the end. The texts it
// publishes and the agreement rows of its own session are removed by id afterwards.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const origin = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(origin.hostname)) throw new Error('Loopback test server required');
const env = process.env;
const accounts = { admin: [env.SAFAR_UI_ADMIN_EMAIL, env.SAFAR_UI_ADMIN_PASSWORD], cs: [env.SAFAR_UI_CS_EMAIL, env.SAFAR_UI_CS_PASSWORD], tablet: [env.SAFAR_UI_TABLET_EMAIL, env.SAFAR_UI_TABLET_PASSWORD] };
if (Object.values(accounts).flat().some((value) => !value) || !env.DATABASE_URL) throw new Error('Provide the fixed local accounts (SAFAR_UI_{ADMIN,CS,TABLET}_{EMAIL,PASSWORD}) and DATABASE_URL (npm run seed:local-accounts)');
const desk = env.SAFAR_UI_DESK_LABEL ?? 'Meja 1';
const shots = env.SAFAR_UI_SCREENSHOT_DIR;
const run = randomUUID();
const marker = `uji otomatis ${run}`;
const sessions = { admin: `safar-akad-admin-${run}`, cs: `safar-akad-cs-${run}`, tablet: `safar-akad-tablet-${run}` };
const pool = new pg.Pool({ connectionString: env.DATABASE_URL });

function browser(session, ...args) {
	const result = spawnSync(env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error) throw result.error;
	return { status: result.status, output: (result.stdout ?? '') + (result.stderr ?? '') };
}
const as = (who) => (...args) => {
	const result = browser(sessions[who], ...args);
	if (result.status !== 0) throw new Error(`Browser command failed (${who}): ${args.join(' ').slice(0, 120)}: ${result.output}`);
	return result.output;
};
const admin = as('admin'), cs = as('cs'), tablet = as('tablet');
const read = (runner, js) => { let value = JSON.parse(runner('eval', `JSON.stringify(${js})`).trim()); if (typeof value === 'string') { try { value = JSON.parse(value); } catch { /* plain text */ } } return value; };
function ref(snapshot, label) {
	const match = snapshot.split('\n').find((line) => line.includes(label))?.match(/\bref=(e\d+)\]/);
	if (!match) throw new Error(`Element not found: ${label}`);
	return `@${match[1]}`;
}
function login(runner, [email, password], landing) {
	runner('open', new URL('/login', origin).href);
	waitForLoginHydration(runner);
	const snapshot = runner('snapshot', '-i');
	runner('fill', ref(snapshot, 'textbox "Email"'), email);
	runner('fill', ref(snapshot, 'textbox "Kata sandi"'), password);
	runner('click', ref(snapshot, 'button "Masuk"'));
	runner('wait', '--url', `**${landing}`);
}
function graphql(query, variables = {}) {
	const output = cs('eval', `fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(${JSON.stringify({ query, variables })}) }).then((r) => r.json()).then((r) => JSON.stringify(r))`);
	const first = JSON.parse(output.trim()), body = typeof first === 'string' ? JSON.parse(first) : first;
	if (body.errors) throw new Error(`GraphQL failed: ${JSON.stringify(body.errors)}`);
	return body.data;
}
// The agreement needs the identity the customer confirmed on the tablet: the CS saves a name and phone number and
// asks for the confirmation; the customer answers "Data saya sudah benar" and the WhatsApp question.
function confirmIdentity(ticket) {
	const post = (path, body) => { const output = cs('eval', `fetch(${JSON.stringify(path)}, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(${JSON.stringify(body)}) }).then(async (r) => JSON.stringify({ status: r.status, body: await r.json() }))`); const first = JSON.parse(output.trim()), result = typeof first === 'string' ? JSON.parse(first) : first; if (result.status !== 200) throw new Error(`${path} answered ${result.status}: ${JSON.stringify(result.body)}`); return result.body; };
	const current = JSON.parse(JSON.parse(cs('eval', `fetch('/api/customer-identity?ticketId=${ticket}').then((r) => r.json()).then((r) => JSON.stringify(r))`).trim()));
	const saved = post(`/api/customer-identity?ticketId=${ticket}`, { name: 'Pelanggan Uji', phone: '0812 0000 3131', nik: '', version: current.version });
	post(`/api/customer-identity/confirmation?ticketId=${ticket}`, { id: randomUUID(), version: saved.version });
	tablet('wait', '--text', 'Periksa data Anda');
	tablet('click', ref(tablet('snapshot', '-i'), 'radio "Data saya sudah benar"'));
	tablet('click', ref(tablet('snapshot', '-i'), 'radio "Tidak bersedia"'));
	tablet('click', ref(tablet('snapshot', '-i'), 'button "Kirim jawaban"'));
	// The answer closes the identity check on the tablet.
	tablet('wait', '--fn', '!document.querySelector(".ask")');
}
// Clicks a button by its text inside the admin section of one kind of text.
const inSection = (kind, text) => admin('eval', `(() => { const tool = document.querySelector('#consent-draft-${kind}').closest('.dashboard-tool'); const button = [...tool.querySelectorAll('button')].find((b) => b.textContent.trim() === ${JSON.stringify(text)} && !b.disabled); if (!button) throw new Error('Button not found: ${text}'); button.click(); return true; })()`);
function publish(kind, body) {
	admin('fill', `#consent-draft-${kind}`, body);
	inSection(kind, 'Simpan draf');
	admin('wait', '--text', 'Draf tersimpan untuk peninjauan.');
	admin('eval', `(() => { const tool = document.querySelector('#consent-draft-${kind}').closest('.dashboard-tool'); const article = [...tool.querySelectorAll('article')].find((a) => a.textContent.includes(${JSON.stringify(body)})); article.querySelector('button').click(); return true; })()`);
	inSection(kind, 'Saya sudah meninjau, tetapkan naskah');
	admin('wait', '--fn', `document.querySelector('#consent-draft-${kind}').closest('.dashboard-tool').textContent.includes('Naskah ditetapkan.')`);
}
const openDraft = () => { cs('reload'); cs('wait', '#tab-draft'); cs('click', '#tab-draft'); cs('wait', '--text', 'Persetujuan pelanggan'); };
const csAgreement = () => read(cs, 'document.querySelector(".detail .agreement")?.innerText ?? ""');
// "Bacakan akad" opens the akad as the tablet shows it in a dialog; returns its text and closes it again.
function readAkad(screenshot) {
	cs('eval', '[...document.querySelectorAll(".agreement button")].find((b) => b.textContent.trim() === "Bacakan akad").click()');
	cs('wait', '--fn', 'document.querySelector(".akad-dialog")?.open && document.querySelector(".akad-dialog .basmalah")');
	const shown = read(cs, 'document.querySelector(".akad-dialog").innerText');
	if (screenshot && shots) cs('screenshot', join(shots, screenshot));
	cs('eval', 'document.querySelector(".akad-dialog .akad-close").click()');
	cs('wait', '--fn', '!document.querySelector(".akad-dialog").open');
	return shown;
}
const tabletText = () => read(tablet, 'document.querySelector("main").innerText');
// Draws a short signature with the mouse inside one of the tablet's signature pads.
function sign(pad = '.signature svg') {
	tablet('eval', `document.querySelector(${JSON.stringify(pad)}).scrollIntoView({ block: 'center' })`);
	tablet('wait', '300');
	const box = read(tablet, `(() => { const r = document.querySelector(${JSON.stringify(pad)}).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
	const at = (fx, fy) => [String(Math.round(box.x + box.w * fx)), String(Math.round(box.y + box.h * fy))];
	tablet('mouse', 'move', ...at(0.15, 0.6));
	tablet('mouse', 'down');
	for (const [fx, fy] of [[0.25, 0.35], [0.35, 0.7], [0.45, 0.4], [0.55, 0.65], [0.7, 0.45], [0.85, 0.55]]) tablet('mouse', 'move', ...at(fx, fy));
	tablet('mouse', 'up');
}
let ticketId = null;

try {
	// Administrator: three texts, each with its own section; publishes an akad and a declaration.
	login(admin, accounts.admin, '/admin');
	admin('open', new URL('/admin/naskah-persetujuan', origin).href);
	admin('wait', '#consent-draft-declaration');
	const headings = read(admin, '[...document.querySelectorAll("main h2")].map((h) => h.textContent.trim())');
	if (JSON.stringify(headings) !== JSON.stringify(['Persetujuan pemeriksaan barang', 'Akad pelanggan menjual', 'Akad pelanggan membeli', 'Pernyataan asal barang'])) throw new Error(`Unexpected sections: ${JSON.stringify(headings)}`);
	admin('wait', '--fn', '[...document.querySelectorAll(".dashboard-tool")].every((t) => !t.textContent.includes("Memuat draf"))');
	publish('inspection', `Persetujuan pemeriksaan ${marker}. Bukan redaksi resmi Safar.`);
	// The akad names the customer: {sapaan} reads the salutation and the full name saved in the Pelanggan tab.
	publish('akad', `Akad ${marker}. {sapaan} menjual {barang}. Bukan redaksi resmi Safar.`);
	publish('declaration', `Pernyataan ${marker}. Bukan redaksi resmi Safar.`);
	if (shots) admin('screenshot', '--full', join(shots, 'naskah-persetujuan-1440.png'));

	// Tablet waits at the desk; CS works at that desk and starts a service where the customer sells a ring.
	login(tablet, accounts.tablet, '/pelanggan');
	tablet('set', 'viewport', '1280', '800');
	// A cancelled service leaves a goodbye of two minutes before the idle screen.
	tablet('wait', '.idle', '--timeout', '150000');
	login(cs, accounts.cs, '/admin');
	cs('set', 'viewport', '1440', '1000');
	cs('wait', '#my-desk');
	cs('eval', `(() => { const s = document.querySelector('#my-desk'); const o = [...s.options].find((x) => x.textContent.trim().startsWith(${JSON.stringify(desk)})); s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
	// The desk may still be the CS's from an earlier service; Simpan meja is then already done.
	if (read(cs, 'document.querySelector(".mydesk button").disabled') !== true) { cs('click', '.mydesk button'); cs('wait', '--text', `Anda bekerja di ${desk}.`); }
	ticketId = randomUUID();
	const number = graphql('mutation($id: ID!) { issueTicket(id: $id, lane: perhiasan) { number } }', { id: ticketId }).issueTicket.number;
	const label = `P-${String(number).padStart(3, '0')}`;
	graphql('mutation($id: ID!) { callTicket(id: $id) { id } }', { id: ticketId });
	graphql('mutation($ticketId: ID!) { openServiceSession(ticketId: $ticketId) { ticket_id } }', { ticketId });
	const intake = graphql('query($ticketId: ID!) { serviceIntake(ticketId: $ticketId) { intake_version } }', { ticketId }).serviceIntake;
	graphql('mutation($ticketId: ID!, $intent: TransactionIntent, $version: Int!) { saveTransactionIntent(ticketId: $ticketId, intent: $intent, version: $version) { intake_version } }', { ticketId, intent: 'customer_sells', version: intake.intake_version });
	const itemId = randomUUID();
	graphql('mutation($ticketId: ID!, $id: ID!, $description: String!) { addServiceItem(ticketId: $ticketId, id: $id, description: $description) { id } }', { ticketId, id: itemId, description: 'Cincin uji akad' });
	graphql('mutation($ticketId: ID!) { openDraftOrder(ticketId: $ticketId) { id } }', { ticketId });
	for (const kind of ['magnet', 'weight', 'xrf', 'water']) graphql('mutation($ticketId: ID!, $input: InspectionInput!) { addInspectionNote(ticketId: $ticketId, input: $input) { id } }', { ticketId, input: { id: randomUUID(), itemId, phase: 'validation', kind, status: 'recorded', note: 'Uji akad', ...(kind === 'weight' ? { weight_grams: '2.48' } : {}) } });
	graphql('mutation($ticketId: ID!, $input: ItemPurityInput!) { saveItemPurity(ticketId: $ticketId, input: $input) { status } }', { ticketId, input: { id: randomUUID(), itemId, phase: 'validation', karat: 'K18' } });
	const saved = graphql('mutation($ticketId: ID!, $id: ID!, $amounts: [TransactionAmountInput!]!) { saveTransactionVersion(ticketId: $ticketId, id: $id, expectedVersion: 0, amounts: $amounts) { status } }', { ticketId, id: randomUUID(), amounts: [{ itemId, amount: '3125000', note: 'Uji akad' }] });
	if (saved.saveTransactionVersion.status !== 'saved') throw new Error(`Version not saved: ${saved.saveTransactionVersion.status}`);
	tablet('wait', '--text', label);

	// Cutting consent: the customer can only agree after signing; the CS sees the signature.
	const consentText = graphql('query($ticketId: ID!) { inspectionConsentContext(ticketId: $ticketId) { publication { id body } } }', { ticketId }).inspectionConsentContext.publication;
	if (!consentText?.body.includes(marker)) throw new Error('The published inspection text is not the current one');
	graphql('mutation($id: ID!, $ticketId: ID!, $itemId: ID!, $publicationId: ID!, $action: String!) { createInspectionConsentRequest(id: $id, ticketId: $ticketId, itemId: $itemId, publicationId: $publicationId, action: $action) { id } }',
		{ id: randomUUID(), ticketId, itemId, publicationId: consentText.id, action: 'Pemotongan kecil untuk uji kadar' });
	// V3: a jewellery sale asks "Persetujuan potong"; the customer can only agree after signing.
	tablet('wait', '--text', 'Persetujuan potong');
	tablet('wait', 'form[action="?/decide"]');
	const consentAgree = 'document.querySelector(\'form[action="?/decide"] button[value="agree"]\')';
	if (!read(tablet, `${consentAgree}.disabled`)) throw new Error('Consent agree enabled before signing');
	sign('form[action="?/decide"] .signature svg');
	tablet('wait', '--fn', `!${consentAgree}.disabled`);
	if (shots) tablet('screenshot', join(shots, 'tablet-consent-signed-1280.png'));
	tablet('eval', `${consentAgree}.click()`);
	// The answered consent leaves the screen.
	tablet('wait', '--fn', '!document.querySelector(\'form[action="?/decide"]\')');
	const consent = graphql('query($ticketId: ID!) { inspectionConsentContext(ticketId: $ticketId) { request { decision signature } } }', { ticketId }).inspectionConsentContext.request;
	if (consent.decision !== 'agree' || !consent.signature || JSON.parse(consent.signature).length < 1) throw new Error(`Consent signature not stored: ${JSON.stringify(consent)}`);

	// The payout account is set before sending, so the request carries it and the tablet shows it in full until signed.
	await pool.query("UPDATE service_sessions SET payout_bank = 'BCA', payout_account_number = '1234567890', payout_account_name = 'Pelanggan Uji' WHERE ticket_id = $1", [ticketId]);

	// CS: reads the akad, cannot submit to Finance yet, and cannot send before the customer confirmed the identity
	// and a payment method is chosen; then sends the version to the tablet, paid by transfer.
	cs('open', new URL(`/admin/antrean?sesi=${ticketId}`, origin).href);
	openDraft();
	const sendDisabled = () => read(cs, '[...document.querySelectorAll(".agreement button")].find((b) => b.textContent.startsWith("Kirim ke tablet"))?.disabled');
	if (!sendDisabled() || !csAgreement().includes('Minta pelanggan mengonfirmasi datanya di tablet')) throw new Error('Sending offered before the identity was confirmed');
	confirmIdentity(ticketId);
	openDraft();
	if (!sendDisabled() || !csAgreement().includes('Pilih cara pembayaran terlebih dahulu.')) throw new Error('Sending offered before a payment method was chosen');
	cs('click', '.agreement input[value="transfer"]');
	cs('wait', '--fn', '![...document.querySelectorAll(".agreement button")].find((b) => b.textContent.startsWith("Kirim ke tablet")).disabled');
	let panel = csAgreement();
	const preview = readAkad('cs-akad-preview-1440.png');
	if (!preview.includes(`Akad ${marker}. Bapak/Ibu Pelanggan Uji menjual Cincin uji akad.`) || !preview.includes(`Pernyataan ${marker}`) || !preview.includes('Pratinjau · belum dikirim ke tablet')) throw new Error(`CS does not see the texts to read: ${preview}`);
	if (!read(cs, 'document.querySelector(".payment button.submit")?.disabled')) throw new Error('Finance submission offered before the customer signed');
	if (!read(cs, 'document.querySelector(".payment").innerText').includes('Dapat diajukan setelah pelanggan menyetujui dan menandatangani versi 1')) throw new Error('Submission hint missing');
	cs('eval', '[...document.querySelectorAll(".agreement button")].find((b) => b.textContent.startsWith("Kirim ke tablet")).click()');
	cs('wait', '--text', 'Menunggu jawaban pelanggan di tablet');
	if (shots) cs('screenshot', join(shots, 'cs-agreement-waiting-1440.png'));

	// Tablet (V3), in three steps: Rincian transaksi (lines, total, account in full, method, declaration), the akad read by
	// the CS, then the signature. Moving on needs the declaration ticked; the customer declines first.
	const agreementButton = (label) => `[...document.querySelectorAll(".agreement button")].find((b) => b.textContent.trim() === ${JSON.stringify(label)})`;
	tablet('wait', '--text', 'Rincian transaksi');
	let text = tabletText();
	for (const expected of ['Anda menjual barang berikut kepada Safar Gold.', 'Cincin uji akad', 'Total dibayarkan ke Anda', 'Rp 3.125.000', 'BCA', '1234567890', 'Pelanggan Uji', 'Cara pembayaran', 'Transfer ke rekening Anda', `Pernyataan ${marker}`]) if (!text.toLowerCase().includes(expected.toLowerCase())) throw new Error(`Tablet misses "${expected}": ${text}`);
	if (!read(tablet, `${agreementButton('Lanjut ke akad')}.disabled`) || !text.includes('Centang pernyataan untuk melanjutkan.')) throw new Error('Moving on offered before the declaration was ticked');
	// Declining asks once more; "Kembali" keeps the agreement open.
	if (read(tablet, 'Boolean(document.querySelector(\'.agreement button[value="decline"]\'))')) throw new Error('Decline sent without a second confirmation');
	const notAgree = `${agreementButton('Tidak setuju')}.click()`;
	tablet('eval', notAgree);
	tablet('wait', '--text', 'Yakin tidak setuju?');
	tablet('eval', `${agreementButton('Kembali')}.click()`);
	tablet('wait', '--fn', '!document.querySelector(".confirm-decline")');
	tablet('eval', notAgree);
	tablet('wait', '.agreement button[value="decline"]');
	if (shots) tablet('screenshot', join(shots, 'tablet-agreement-decline-confirm-1280.png'));
	tablet('click', '.agreement button[value="decline"]');
	tablet('wait', '--fn', '!document.querySelector(".agreement")');
	cs('wait', '--text', 'Pelanggan tidak setuju');

	// CS sends again; the customer ticks the declaration, hears the akad, signs and agrees.
	cs('eval', '[...document.querySelectorAll(".agreement button")].find((b) => b.textContent.startsWith("Kirim ulang ke tablet")).click()');
	cs('wait', '--text', 'Menunggu jawaban pelanggan di tablet');
	tablet('wait', '--text', 'Rincian transaksi');
	tablet('eval', 'document.querySelector(".declare").scrollIntoView({ block: "center" })');
	tablet('wait', '300');
	// The statement reads in full first, the one tick below it (owner, 2026-12-24).
	const declaration = read(tablet, '(() => { const s = document.querySelector(".declaration"); return { text: s.querySelector("p").textContent, tick: s.querySelector(".declare").textContent.trim(), below: s.querySelector("p").getBoundingClientRect().bottom <= s.querySelector(".declare").getBoundingClientRect().top }; })()');
	if (!declaration.text.includes(`Pernyataan ${marker}`) || declaration.tick !== 'Saya menyatakan pernyataan di atas benar.' || !declaration.below) throw new Error(`Declaration layout wrong: ${JSON.stringify(declaration)}`);
	if (shots) tablet('screenshot', join(shots, 'tablet-declaration-1280.png'));
	tablet('check', '.declare input');
	tablet('wait', '--fn', `!${agreementButton('Lanjut ke akad')}.disabled`);
	tablet('eval', `${agreementButton('Lanjut ke akad')}.click()`);
	tablet('wait', '--text', 'Petugas sedang membacakan akad');
	const tabletAkad = read(tablet, 'document.querySelector(".agreement .akad").innerText.trim()');
	if (!tabletAkad.includes(`Akad ${marker}. Bapak/Ibu Pelanggan Uji menjual Cincin uji akad.`)) throw new Error(`The akad step misses the published akad with the full name: ${tabletAkad}`);
	// The CS reads exactly what the tablet shows.
	const sentAkad = readAkad('cs-akad-sent-1440.png');
	const flat = (value) => value.replace(/\s+/g, ' ').trim();
	if (!flat(sentAkad).includes(flat(tabletAkad)) || !sentAkad.includes('sama dengan tampilan tablet pelanggan')) throw new Error(`CS akad differs from the tablet: ${sentAkad}`);
	if (shots) tablet('screenshot', join(shots, 'tablet-akad-1280.png'));
	tablet('eval', `${agreementButton('Saya setuju, lanjut tanda tangan')}.click()`);
	tablet('wait', '.agreement .sign');
	// One signature per session: the consent signature drawn on this tablet is offered; signing again opens the pad.
	tablet('wait', '.agreement .earlier svg path');
	if (read(tablet, `${agreementButton('Setuju dengan tanda tangan ini')}.disabled`)) throw new Error('Agree with the session signature not offered');
	if (shots) tablet('screenshot', '--full', join(shots, 'tablet-agreement-reuse-1280.png'));
	tablet('eval', `${agreementButton('Tanda tangan ulang')}.click()`);
	tablet('wait', '.agreement .signature svg');
	if (!read(tablet, `${agreementButton('Setuju dan tanda tangani')}.disabled`)) throw new Error('Agree enabled before signing again');
	sign('.agreement .signature svg');
	tablet('wait', '--text', 'Tanda tangan siap dikirim.');
	tablet('wait', '--fn', `!${agreementButton('Setuju dan tanda tangani')}.disabled`);
	if (shots) tablet('screenshot', '--full', join(shots, 'tablet-agreement-1280.png'));
	tablet('eval', `${agreementButton('Pakai tanda tangan sebelumnya')}.click()`);
	tablet('wait', '.agreement .earlier svg path');
	tablet('set', 'viewport', '390', '844');
	tablet('wait', '400');
	const narrow = Number(tablet('eval', 'document.documentElement.scrollWidth').trim());
	if (narrow > 390) throw new Error(`Tablet agreement overflows at 390px: ${narrow}`);
	if (shots) tablet('screenshot', '--full', join(shots, 'tablet-agreement-390.png'));
	tablet('set', 'viewport', '1280', '800');
	tablet('wait', '300');
	tablet('eval', `${agreementButton('Setuju dengan tanda tangan ini')}.click()`);
	tablet('wait', '--text', 'Rincian disetujui dan ditandatangani');
	if (read(tablet, 'Boolean(document.querySelector(".agreement"))')) throw new Error('The answered agreement still asks the customer');
	// The header steps move to Tinjau & akad, and the screen says who pays whom, how much and how.
	const tabletStep = () => read(tablet, 'document.querySelector(".tablet-header [aria-current=step] .name")?.textContent ?? ""');
	tablet('wait', '--fn', 'document.querySelector(".tablet-header [aria-current=step] .name")?.textContent === "Tinjau & akad"');
	if (read(tablet, 'document.querySelectorAll(".tablet-header nav li").length') !== 6) throw new Error('The tablet steps do not show six steps');
	tablet('wait', '--text', 'Safar sedang memproses pembayaran Rp 3.125.000 kepada Anda.');
	text = tabletText();
	for (const expected of ['Transfer ke rekening Anda', 'Safar sedang memproses pembayaran kepada Anda', 'Akan ditransfer ke rekening Anda', '•••• 7890']) if (!text.includes(expected)) throw new Error(`Payment progress misses "${expected}" (step ${tabletStep()}): ${text}`);
	if (shots) tablet('screenshot', join(shots, 'tablet-stage-agreement-1280.png'));
	tablet('set', 'viewport', '390', '844');
	tablet('wait', '400');
	const narrowStages = Number(tablet('eval', 'document.documentElement.scrollWidth').trim());
	if (narrowStages > 390) throw new Error(`Tablet steps overflow at 390px: ${narrowStages}`);
	if (shots) tablet('screenshot', join(shots, 'tablet-stage-agreement-390.png'));
	tablet('set', 'viewport', '900', '700');
	tablet('wait', '400');
	if (shots) tablet('screenshot', join(shots, 'tablet-stage-agreement-900.png'));
	if (Number(tablet('eval', 'document.documentElement.scrollWidth').trim()) > 900) throw new Error('Tablet steps overflow at 900px');
	tablet('set', 'viewport', '1280', '800');

	// CS: the signature is shown and Finance submission is open.
	cs('wait', '--text', 'Disetujui dan ditandatangani');
	panel = csAgreement();
	if (!panel.includes('pernyataan asal barang dicentang')) throw new Error(`Declaration not reported to CS: ${panel}`);
	if (!panel.includes('Rekening yang disetujui: BCA 1234567890 a.n. Pelanggan Uji')) throw new Error(`Agreed account not shown to CS: ${panel}`);
	if (!panel.includes('Cara pembayaran yang disetujui')) throw new Error(`Agreed payment method not shown to CS: ${panel}`);
	if (panel.includes('tunggu pelanggan menandatangani')) throw new Error('The waiting message stays after the customer signed');
	if (!read(cs, 'Boolean(document.querySelector(".agreement svg path")?.getAttribute("d")?.length > 10)')) throw new Error('Signature not shown to CS');
	if (read(cs, 'document.querySelector(".payment button.submit")?.disabled')) throw new Error('Finance submission still blocked after signing');
	// The session header shows Persetujuan from the signature (the strip reads the stage every 10 seconds) and no Koreksi.
	cs('wait', '--fn', 'document.querySelector(".stage .track [aria-current=step] .name")?.textContent === "Tanda tangan"', '--timeout', '15000');
	if (read(cs, '[...document.querySelectorAll(".stage button")].some((b) => b.textContent.trim() === "Koreksi")')) throw new Error('Koreksi offered while the agreement holds');
	if (shots) { cs('eval', 'document.querySelector(".stage").scrollIntoView({ block: "center" })'); cs('wait', '300'); cs('screenshot', join(shots, 'cs-stage-agreement-1440.png')); }
	for (const [width, height] of [['1024', '768'], ['390', '844']]) {
		cs('set', 'viewport', width, height);
		cs('wait', '400');
		const csWidth = Number(cs('eval', 'document.documentElement.scrollWidth').trim());
		if (csWidth > Number(width)) throw new Error(`CS session header overflows at ${width}px: ${csWidth}`);
		if (shots) { cs('eval', 'document.querySelector(".stage").scrollIntoView({ block: "center" })'); cs('wait', '300'); cs('screenshot', join(shots, `cs-stage-agreement-${width}.png`)); }
	}
	cs('set', 'viewport', '1440', '1000');
	cs('wait', '300');
	cs('eval', 'document.querySelector(".detail .agreement").scrollIntoView({ block: "center" })');
	cs('wait', '300');
	if (shots) cs('screenshot', join(shots, 'cs-agreement-signed-1440.png'));
	// The signed agreement opens as a PDF from the CS page; another visitor without a session gets nothing.
	const link = read(cs, 'document.querySelector(".agreement a.doc")?.getAttribute("href") ?? ""');
	if (!/^\/api\/documents\/agreement\/[0-9a-f-]{36}$/.test(link)) throw new Error(`No PDF link for the signed agreement: ${link}`);
	const fetched = JSON.parse(cs('eval', `fetch(${JSON.stringify(link)}).then(async (r) => JSON.stringify({ status: r.status, type: r.headers.get('content-type'), base64: btoa(Array.from(new Uint8Array(await r.arrayBuffer()), (c) => String.fromCharCode(c)).join('')) }))`).trim());
	const pdf = typeof fetched === 'string' ? JSON.parse(fetched) : fetched;
	if (pdf.status !== 200 || pdf.type !== 'application/pdf' || !Buffer.from(pdf.base64, 'base64').subarray(0, 5).equals(Buffer.from('%PDF-'))) throw new Error(`Agreement PDF not served: ${pdf.status} ${pdf.type}`);
	if (shots) writeFileSync(join(shots, 'persetujuan.pdf'), Buffer.from(pdf.base64, 'base64'));
	const anonymous = await fetch(new URL(link, origin));
	if (anonymous.status !== 401) throw new Error(`Agreement PDF without a session answered ${anonymous.status}`);
	// The session's test report opens as a PDF from the same page; without a session it is refused as well.
	const reportLink = read(cs, '[...document.querySelectorAll(".detail .report a.doc")].find((a) => a.textContent.trim() === "Buka laporan hasil uji (PDF)")?.getAttribute("href") ?? ""');
	if (reportLink !== `/api/documents/report/${ticketId}`) throw new Error(`No report link: ${reportLink}`);
	const reportFetched = JSON.parse(cs('eval', `fetch(${JSON.stringify(reportLink)}).then(async (r) => JSON.stringify({ status: r.status, type: r.headers.get('content-type'), base64: btoa(Array.from(new Uint8Array(await r.arrayBuffer()), (c) => String.fromCharCode(c)).join('')) }))`).trim());
	const report = typeof reportFetched === 'string' ? JSON.parse(reportFetched) : reportFetched;
	if (report.status !== 200 || report.type !== 'application/pdf' || !Buffer.from(report.base64, 'base64').subarray(0, 5).equals(Buffer.from('%PDF-'))) throw new Error(`Report PDF not served: ${report.status} ${report.type}`);
	if (shots) writeFileSync(join(shots, 'laporan-hasil-uji.pdf'), Buffer.from(report.base64, 'base64'));
	if ((await fetch(new URL(reportLink, origin))).status !== 401) throw new Error('Report PDF served without a session');

	// WhatsApp: without the customer's consent there is no button; with it, the CS opens wa.me with a private link.
	if (!csAgreement().includes('belum mengizinkan dihubungi lewat WhatsApp')) throw new Error('Missing note when WhatsApp is not allowed');
	await pool.query("UPDATE service_sessions SET customer_name = 'Pelanggan Uji', customer_phone = '0812-0000-1111', whatsapp_consent = true, whatsapp_consent_at = now(), whatsapp_consent_by = owner_id WHERE ticket_id = $1", [ticketId]);
	openDraft();
	cs('wait', '--text', 'Kirim lewat WhatsApp');
	// The page's new tab is replaced by a stand-in that records the address, so the test never leaves this machine.
	cs('eval', 'window.__opened = []; window.open = () => { const tab = { opener: 1, close() {}, location: {} }; window.__opened.push(tab); return tab; }; true');
	cs('eval', '[...document.querySelectorAll(".agreement .share button")].find((b) => b.textContent.trim() === "Kirim lewat WhatsApp").click()');
	cs('wait', '--text', 'WhatsApp dibuka oleh');
	const wa = read(cs, 'window.__opened[0]?.location.href ?? ""');
	if (!wa.startsWith('https://wa.me/6281200001111?text=')) throw new Error(`Unexpected WhatsApp address: ${wa}`);
	const message = decodeURIComponent(wa.split('?text=')[1]);
	const shareUrl = message.match(/https?:\/\/\S+\/dokumen\/[A-Za-z0-9_-]{43}/)?.[0];
	if (!message.startsWith('Halo Pelanggan Uji, berikut persetujuan transaksi Safar Gold') || !shareUrl) throw new Error(`Unexpected message: ${message}`);
	const shared = await fetch(shareUrl);
	if (shared.status !== 200 || shared.headers.get('content-type') !== 'application/pdf') throw new Error(`Shared link answered ${shared.status}`);
	openDraft();
	cs('wait', '--text', 'Tautan diakses 1 kali');
	if (!csAgreement().includes('Pastikan pesan terkirim di WhatsApp')) throw new Error('The CS is not reminded that sending is not confirmed');
	cs('eval', 'document.querySelector(".detail .agreement .share").scrollIntoView({ block: "center" })');
	cs('wait', '300');
	if (shots) cs('screenshot', join(shots, 'cs-agreement-whatsapp-1440.png'));
	if ((await fetch(shareUrl.replace(/[A-Za-z0-9_-]{43}$/, 'x'.repeat(43)))).status !== 404) throw new Error('An unknown link is served');
	const stored = (await pool.query(`SELECT d.decision, d.declared, jsonb_array_length(d.signature) AS strokes FROM sale_agreement_requests r JOIN sale_agreement_decisions d ON d.request_id = r.id
		WHERE r.ticket_id = $1 ORDER BY r.sequence`, [ticketId])).rows;
	if (JSON.stringify(stored) !== JSON.stringify([{ decision: 'decline', declared: false, strokes: null }, { decision: 'agree', declared: true, strokes: 1 }])) throw new Error(`Unexpected stored answers: ${JSON.stringify(stored)}`);
	// The agreement was signed with the consent signature: the same strokes are kept on both decisions.
	const same = (await pool.query(`SELECT (SELECT d.signature FROM sale_agreement_requests r JOIN sale_agreement_decisions d ON d.request_id = r.id WHERE r.ticket_id = $1 AND d.decision = 'agree')
		= (SELECT d.signature FROM inspection_consent_requests r JOIN inspection_consent_decisions d ON d.request_id = r.id WHERE r.ticket_id = $1 AND d.decision = 'agree') AS same`, [ticketId])).rows[0].same;
	if (same !== true) throw new Error('The agreement does not carry the consent signature');
	console.log('Sale agreement UI passed: the cutting consent is agreed only after a drawn signature and the CS sees it stored, admin publishes akad and declaration in their own sections, CS reads them and cannot submit before signing, tablet shows lines, total, akad and declaration, decline is reported, a resent request needs the tick and a drawn signature, 390px fits, CS sees the signature and the agreed account, opens the test report PDF and the agreement PDF (refused without a session), sends it on WhatsApp only with consent through a private link that opens without signing in and may submit to Finance.');
} finally {
	try { if (ticketId) graphql('mutation($ticketId: ID!, $reason: String!) { cancelServiceSession(ticketId: $ticketId, reason: $reason) { cancelled_at } }', { ticketId, reason: 'Uji otomatis persetujuan transaksi' }); } catch { /* the session may not exist */ }
	try { graphql('mutation { selectMyDesk(deskId: null) { desk { id } } }'); } catch { /* the CS may not be signed in */ }
	if (ticketId) {
		await pool.query('DELETE FROM document_share_links WHERE ticket_id = $1', [ticketId]);
		await pool.query('DELETE FROM inspection_consent_decisions WHERE request_id IN (SELECT id FROM inspection_consent_requests WHERE ticket_id = $1)', [ticketId]);
		await pool.query('DELETE FROM inspection_consent_requests WHERE ticket_id = $1', [ticketId]);
		await pool.query('DELETE FROM sale_agreement_decisions WHERE request_id IN (SELECT id FROM sale_agreement_requests WHERE ticket_id = $1)', [ticketId]);
		await pool.query('DELETE FROM sale_agreement_requests WHERE ticket_id = $1', [ticketId]);
	}
	// Only the texts this run published, newest first, and only while no other request refers to them.
	await pool.query(`DELETE FROM inspection_consent_publications p WHERE p.body LIKE $1 AND p.kind IN ('inspection', 'akad', 'declaration')
		AND NOT EXISTS (SELECT 1 FROM sale_agreement_requests r WHERE r.akad_publication_id = p.id OR r.declaration_publication_id = p.id)
		AND NOT EXISTS (SELECT 1 FROM inspection_consent_requests r WHERE r.publication_id = p.id)
		AND NOT EXISTS (SELECT 1 FROM inspection_consent_publications n WHERE n.previous_id = p.id)`, [`%${marker}%`]);
	await pool.query(`DELETE FROM inspection_consent_drafts d WHERE d.body LIKE $1 AND d.kind IN ('inspection', 'akad', 'declaration')
		AND NOT EXISTS (SELECT 1 FROM inspection_consent_publications p WHERE p.draft_id = d.id)`, [`%${marker}%`]);
	await pool.end();
	for (const session of Object.values(sessions)) browser(session, 'close');
}
