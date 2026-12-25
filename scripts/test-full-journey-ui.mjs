// One customer's whole visit through the real screens, in order: the kiosk issues a jewellery number; the TV lists it;
// the CS calls it from the queue list at the fixed desk and the TV shows it with the desk; the CS starts the session and
// the desk tablet welcomes the customer for that service; the CS records the customer, the sale and the payout account
// on the Pelanggan tab (and sees the WhatsApp answer in the session history); the item, its validation and the amount
// are recorded through the CS page's own GraphQL session (their screens are covered by the other UI checks); the CS
// sends the agreement, the customer signs on the tablet; the CS submits to Finance; Finance confirms the transfer to
// the customer; the CS completes the service, the session header shows Selesai and the handover record opens as a PDF; the tablet asks for a review and the
// administrator finds it on Penilaian CS.
//
// Uses the fixed local accounts, desk and tablet from `npm run seed:local-accounts`. Like test-finance-payment-ui.mjs it
// leaves today's number, the completed session, its confirmed BB- payment (an invoice number is never reused) and its
// review in this local database; removing the review would make the desk tablet ask for it again for 15 minutes. The
// akad and declaration it publishes and the agreement rows and share links of its own session are removed by id
// afterwards, so the published texts in use before the run are current again.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import pg from 'pg';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const origin = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(origin.hostname)) throw new Error('Loopback test server required');
const env = process.env;
const roles = ['kiosk', 'cs', 'tablet', 'finance', 'admin'];
const accounts = Object.fromEntries(roles.map((role) => [role, [env[`SAFAR_UI_${role.toUpperCase()}_EMAIL`], env[`SAFAR_UI_${role.toUpperCase()}_PASSWORD`]]]));
if (Object.values(accounts).flat().some((value) => !value) || !env.DATABASE_URL) throw new Error('Provide the fixed local accounts (SAFAR_UI_{KIOSK,CS,TABLET,FINANCE,ADMIN}_{EMAIL,PASSWORD}) and DATABASE_URL (npm run seed:local-accounts)');
const desk = env.SAFAR_UI_DESK_LABEL ?? 'Meja 1';
const shots = env.SAFAR_UI_SCREENSHOT_DIR;
const run = randomUUID();
const marker = `uji perjalanan ${run}`;
const comment = `Pelayanan lengkap, ${marker}`;
const sessions = Object.fromEntries([...roles, 'tv'].map((who) => [who, `safar-journey-${who}-${run}`]));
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
const kiosk = as('kiosk'), cs = as('cs'), tablet = as('tablet'), finance = as('finance'), admin = as('admin'), tv = as('tv');
const read = (runner, js) => { let value = JSON.parse(runner('eval', `JSON.stringify(${js})`).trim()); if (typeof value === 'string') { try { value = JSON.parse(value); } catch { /* plain text */ } } return value; };
function ref(snapshot, label) {
	const match = snapshot.split('\n').find((line) => line.includes(label))?.match(/\bref=(e\d+)\]/);
	if (!match) throw new Error(`Element not found: ${label}`);
	return `@${match[1]}`;
}
// Five accounts sign in from one address; sign-ins are spaced so the server's sign-in rate limit is not reached.
let lastLogin = 0;
function login(runner, [email, password], landing) {
	const wait = lastLogin + 4000 - Date.now();
	if (wait > 0) runner('wait', String(wait));
	lastLogin = Date.now();
	runner('open', new URL('/login', origin).href);
	// The development server sometimes fails to serve a module to a fresh page; one reload recovers it.
	try { waitForLoginHydration(runner); } catch { runner('reload'); waitForLoginHydration(runner); }
	const snapshot = runner('snapshot', '-i');
	runner('fill', ref(snapshot, 'textbox "Email"'), email);
	runner('fill', ref(snapshot, 'textbox "Kata sandi"'), password);
	runner('click', ref(snapshot, 'button "Masuk"'));
	runner('wait', '--url', `**${landing}`);
}
function expect(condition, message) { if (!condition) throw new Error(message); }
const shot = (runner, name) => { if (shots) runner('screenshot', join(shots, name)); };
const text = (runner, selector = 'main') => read(runner, `document.querySelector(${JSON.stringify(selector)})?.innerText ?? ""`);
// Sets a form control found by its label text, the way a person would change it (input or change event).
const setField = (runner, label, value) => runner('eval', `(() => { const l = [...document.querySelectorAll('label')].find((x) => x.textContent.trim().startsWith(${JSON.stringify(label)})); const c = l?.querySelector('input, select'); if (!c) throw new Error('Field not found: ${label}'); c.value = ${JSON.stringify(value)}; c.dispatchEvent(new Event(c.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); return true; })()`);
const pressText = (runner, scope, label) => runner('eval', `(() => { const b = [...document.querySelectorAll(${JSON.stringify(`${scope} button`)})].find((x) => x.textContent.trim().startsWith(${JSON.stringify(label)}) && !x.disabled); if (!b) throw new Error('Button not found: ${label}'); b.click(); return true; })()`);
const confirmDialog = (runner) => { runner('wait', '--text', 'Lanjutkan'); runner('click', ref(runner('snapshot', '-i'), 'button "Lanjutkan"')); };
function graphql(query, variables = {}) {
	const output = cs('eval', `fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(${JSON.stringify({ query, variables })}) }).then((r) => r.json()).then((r) => JSON.stringify(r))`);
	const first = JSON.parse(output.trim()), body = typeof first === 'string' ? JSON.parse(first) : first;
	if (body.errors) throw new Error(`GraphQL failed: ${JSON.stringify(body.errors)}`);
	return body.data;
}
function sign() {
	tablet('eval', 'document.querySelector(".signature svg").scrollIntoView({ block: "center" })');
	tablet('wait', '300');
	const box = read(tablet, '(() => { const r = document.querySelector(".signature svg").getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()');
	const at = (fx, fy) => [String(Math.round(box.x + box.w * fx)), String(Math.round(box.y + box.h * fy))];
	tablet('mouse', 'move', ...at(0.15, 0.6));
	tablet('mouse', 'down');
	for (const [fx, fy] of [[0.25, 0.35], [0.35, 0.7], [0.45, 0.4], [0.55, 0.65], [0.7, 0.45], [0.85, 0.55]]) tablet('mouse', 'move', ...at(fx, fy));
	tablet('mouse', 'up');
}
const openTab = (tab, waitFor) => { cs('wait', `#tab-${tab}`); cs('click', `#tab-${tab}`); cs('wait', '--text', waitFor); };

let ticketId = null;
const texts = { drafts: [], publications: [] };
try {
	const user = async (email) => (await pool.query('SELECT id FROM "user" WHERE lower(email) = lower($1)', [email])).rows[0]?.id;
	const csId = await user(accounts.cs[0]);
	expect(csId && await user(accounts.tablet[0]), 'Fixed accounts missing; run npm run seed:local-accounts');
	expect(!(await pool.query('SELECT 1 FROM service_desk_assignments WHERE lower(btrim(desk_label)) = lower(btrim($1)) AND released_at IS NULL AND (assigned_at AT TIME ZONE \'Asia/Jakarta\')::date = (now() AT TIME ZONE \'Asia/Jakarta\')::date', [desk])).rowCount, `${desk} is showing a service; free it before this check`);
	// The akad and declaration the CS reads, published as an administrator would (their screen is checked elsewhere).
	for (const kind of ['akad', 'declaration']) {
		const draft = randomUUID(), publication = randomUUID(), body = `${kind === 'akad' ? 'Akad' : 'Pernyataan'} ${marker}. Bukan redaksi resmi Safar.`;
		await pool.query('INSERT INTO inspection_consent_drafts (id, body, created_by, kind) VALUES ($1, $2, $3, $4)', [draft, body, csId, kind]);
		await pool.query('INSERT INTO inspection_consent_publications (id, draft_id, body, published_by, kind, previous_id) VALUES ($1, $2, $3, $4, $5, (SELECT id FROM inspection_consent_publications WHERE kind = $5 ORDER BY published_at DESC, id DESC LIMIT 1))', [publication, draft, body, csId, kind]);
		texts.drafts.push(draft); texts.publications.push(publication);
	}

	// 1. Kiosk: the customer takes a jewellery number.
	login(kiosk, accounts.kiosk, '/kios');
	kiosk('wait', '--text', 'Ambil nomor antrean');
	kiosk('click', ref(kiosk('snapshot', '-i'), 'button "Ambil nomor Perhiasan Buyback"')); kiosk('wait', '#call-name'); kiosk('fill', '#call-name', 'Bu Uji'); kiosk('press', 'Enter');
	kiosk('wait', '--text', 'Cetak nomor');
	const label = read(kiosk, 'document.querySelector("main").innerText').match(/P-\d{3,}/)?.[0];
	expect(label, 'The kiosk shows no jewellery number');
	shot(kiosk, 'journey-kiosk.png');
	pressText(kiosk, '.actions', 'Selesai');
	kiosk('wait', '--text', 'Ambil nomor antrean');
	const number = Number(label.slice(2));
	ticketId = (await pool.query("SELECT id FROM queue_tickets WHERE service_date = (now() AT TIME ZONE 'Asia/Jakarta')::date AND lane = 'perhiasan' AND number = $1", [number])).rows[0]?.id;
	expect(ticketId, `${label} not stored`);

	// 2. TV lists the number while it waits.
	tv('open', new URL('/tv', origin).href);
	tv('set', 'viewport', '1920', '1080');
	tv('wait', '--fn', `[...document.querySelectorAll(".lane-perhiasan .waiting")].some((e) => e.innerText.includes(${JSON.stringify(label)}))`, '--timeout', '15000');

	// 3. CS works at the desk and calls this number from the queue list; the TV shows it called with the desk.
	login(tablet, accounts.tablet, '/pelanggan');
	tablet('set', 'viewport', '1280', '800');
	// After a review the tablet thanks the customer for 2 minutes before returning to the welcome screen.
	tablet('wait', '--fn', 'Boolean(document.querySelector(".idle") || document.querySelector("#review-comment"))', '--timeout', '150000');
	expect(!read(tablet, 'Boolean(document.querySelector("#review-comment"))'), `The ${desk} tablet still asks for a review of an earlier service; answer or skip it first`);
	login(cs, accounts.cs, '/admin');
	cs('set', 'viewport', '1440', '1000');
	cs('wait', '#my-desk');
	cs('eval', `(() => { const s = document.querySelector('#my-desk'); const o = [...s.options].find((x) => x.textContent.trim().startsWith(${JSON.stringify(desk)})); s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
	// The desk may still be the CS's from an earlier service; Simpan meja is then already done.
	if (read(cs, 'document.querySelector(".mydesk button").disabled') !== true) { cs('click', '.mydesk button'); cs('wait', '--text', `Anda bekerja di ${desk}.`); }
	cs('open', new URL('/admin/antrean', origin).href);
	cs('wait', `button[aria-label="Panggil ${label}"]`);
	cs('click', `button[aria-label="Panggil ${label}"]`);
	cs('wait', `button[aria-label="Mulai sesi ${label}"]`);
	tv('wait', '--fn', `document.querySelector(".lane-perhiasan .number")?.innerText.includes(${JSON.stringify(label)})`, '--timeout', '15000');
	// The call itself names the CS's desk on the TV, before any session is started.
	tv('wait', '--fn', `document.querySelector(".lane-perhiasan .desk")?.innerText.includes(${JSON.stringify(desk)})`, '--timeout', '15000');
	shot(tv, 'journey-tv-called.png');

	// 4. CS starts the session; it shows at the desk and the tablet welcomes the customer for the jewellery service.
	cs('click', `button[aria-label="Mulai sesi ${label}"]`);
	cs('wait', '--url', '**/admin/antrean?sesi=*');
	// The session is placed at the same desk, so the TV keeps showing it (and announces nothing new).
	tv('wait', '--fn', `document.querySelector(".lane-perhiasan .desk")?.innerText.includes(${JSON.stringify(desk)})`, '--timeout', '15000');
	shot(tv, 'journey-tv-desk.png');
	tablet('wait', '--text', label);
	// V3: a new service opens on the welcome with what will happen; the header names the CS.
	tablet('wait', '--text', 'Yang akan kita lakukan');
	tablet('wait', '--text', 'Dilayani ');
	shot(tablet, 'journey-tablet-welcome.png');

	// 5. Pelanggan tab: the customer sells; identity with WhatsApp consent; the payout account; one save bar.
	cs('wait', '.identity form');
	setField(cs, 'Keperluan pelanggan', 'customer_sells');
	cs('fill', '.identity input[maxlength="200"]', 'Pelanggan Perjalanan Uji');
	cs('fill', '.identity input[type="tel"]', '0812-0000-2222');
	cs('click', '.consent-fallback summary');
	// The sticky save bar may cover the choice where the click scrolls it to; centre it first.
	cs('eval', 'document.querySelector(".consent input[value=yes]").scrollIntoView({ block: "center" })');
	cs('click', '.consent input[value="yes"]');
	cs('wait', '.payout');
	setField(cs, 'Nama bank', 'BCA');
	setField(cs, 'Nomor rekening', '9876543210');
	setField(cs, 'Nama pemilik rekening', 'Pelanggan Perjalanan Uji');
	pressText(cs, '.save-bar', 'Simpan perubahan');
	cs('wait', '--fn', `document.querySelector('.save-bar p')?.textContent.startsWith('Tersimpan:')`, '--timeout', '15000');
	// A selling customer's items tab is "Cek emas" (it is "Barang" when the customer buys).
	pressText(cs, '.save-bar', 'Lanjut ke Cek emas');
	cs('wait', '--fn', 'document.querySelector("#tab-items")?.getAttribute("aria-selected") === "true"', '--timeout', '15000');
	openTab('customer', 'Identitas pelanggan');
	cs('wait', '.history summary');
	cs('click', '.history summary');
	cs('wait', '--text', 'Riwayat jawaban sesi ini (1)');
	const history = text(cs, '.history');
	expect(history.includes('Bersedia') && history.includes('Dicatat') && history.includes('kalimat versi'), `Consent history incomplete: ${history}`);
	if (shots) { cs('eval', 'document.querySelector(".consent").scrollIntoView({ block: "center" })'); cs('wait', '300'); shot(cs, 'journey-cs-consent-history.png'); }
	// The customer confirms the saved identity on the tablet; the agreement cannot be sent without it.
	pressText(cs, 'body', 'Minta konfirmasi di tablet');
	tablet('wait', '--text', 'Periksa data Anda');
	tablet('click', ref(tablet('snapshot', '-i'), 'radio "Data saya sudah benar"'));
	tablet('click', ref(tablet('snapshot', '-i'), 'radio "Bersedia"'));
	tablet('click', ref(tablet('snapshot', '-i'), 'button "Kirim jawaban"'));
	// The answer closes the identity check on the tablet.
	tablet('wait', '--fn', '!document.querySelector(".ask")');
	cs('wait', '--text', 'Dikonfirmasi pelanggan');

	// 6. Item, validation and amount, through the CS page's own session.
	const itemId = randomUUID();
	graphql('mutation($ticketId: ID!, $id: ID!, $description: String!) { addServiceItem(ticketId: $ticketId, id: $id, description: $description) { id } }', { ticketId, id: itemId, description: 'Gelang perjalanan uji' });
	graphql('mutation($ticketId: ID!) { openDraftOrder(ticketId: $ticketId) { id } }', { ticketId });
	// P13: the weight is read from the water scale, typed with two decimals, and kept as the item's weight check.
	for (const phase of ['initial', 'validation']) graphql('mutation($ticketId: ID!, $input: InspectionInput!) { addInspectionNote(ticketId: $ticketId, input: $input) { id } }', { ticketId, input: { id: randomUUID(), itemId, phase, kind: 'water', status: 'recorded', weight_grams: '5.13', note: marker, customer_result: 'Berat 5,13 gram' } });
	for (const kind of ['magnet', 'weight', 'xrf']) graphql('mutation($ticketId: ID!, $input: InspectionInput!) { addInspectionNote(ticketId: $ticketId, input: $input) { id } }', { ticketId, input: { id: randomUUID(), itemId, phase: 'validation', kind, status: 'recorded', note: marker, ...(kind === 'weight' ? { weight_grams: '5.13' } : {}) } });
	graphql('mutation($ticketId: ID!, $input: ItemPurityInput!) { saveItemPurity(ticketId: $ticketId, input: $input) { status } }', { ticketId, input: { id: randomUUID(), itemId, phase: 'validation', karat: 'K18' } });
	const saved = graphql('mutation($ticketId: ID!, $id: ID!, $amounts: [TransactionAmountInput!]!) { saveTransactionVersion(ticketId: $ticketId, id: $id, expectedVersion: 0, amounts: $amounts) { status } }', { ticketId, id: randomUUID(), amounts: [{ itemId, amount: '6250000', note: marker }] });
	expect(saved.saveTransactionVersion.status === 'saved', `Version not saved: ${saved.saveTransactionVersion.status}`);

	// 7. CS sends the agreement; the customer ticks the declaration, signs and agrees on the tablet.
	cs('reload');
	// Every tab ends in a bottom bar with the work's state and one "Lanjut ke …"; an unfinished checklist warns but never locks.
	openTab('items', 'Pemeriksaan awal');
	cs('wait', '--fn', `/^\\d dari 1 barang selesai dicek\\./.test(document.querySelector('.tab-panel.active .step-bar p')?.textContent ?? '')`, '--timeout', '15000');
	expect(read(cs, `document.querySelector('.tab-panel.active .step-bar').classList.contains('warn')`), 'An unfinished checklist must warn in the bar');
	pressText(cs, '.tab-panel.active .step-bar', 'Lanjut ke Validasi');
	cs('wait', '--fn', 'document.querySelector("#tab-validation")?.getAttribute("aria-selected") === "true"', '--timeout', '15000');
	cs('wait', '--fn', `/selesai divalidasi/.test(document.querySelector('.tab-panel.active .step-bar p')?.textContent ?? '')`, '--timeout', '15000');
	pressText(cs, '.tab-panel.active .step-bar', 'Lanjut ke Tinjau & akad');
	cs('wait', '--fn', 'document.querySelector("#tab-draft")?.getAttribute("aria-selected") === "true"', '--timeout', '15000');
	cs('wait', '--text', 'Persetujuan pelanggan');
	cs('wait', '--fn', `(document.querySelector('.tab-panel.active .step-bar p')?.textContent ?? '').startsWith('Bacakan akad')`, '--timeout', '15000');
	expect(!read(cs, `Boolean(document.querySelector('.tab-panel.active .step-bar button'))`), 'Tinjau & akad is the last tab and has no next button');
	// The CS reads the akad in the "Bacakan akad" dialog, as the tablet shows it.
	pressText(cs, '.agreement', 'Bacakan akad');
	cs('wait', '--fn', `document.querySelector('.akad-dialog')?.open && document.querySelector('.akad-dialog').innerText.includes(${JSON.stringify(`Akad ${marker}`)})`, '--timeout', '15000');
	cs('eval', 'document.querySelector(".akad-dialog .akad-close").click()');
	cs('wait', '--fn', '!document.querySelector(".akad-dialog").open');
	// The CS chooses how Safar pays: transfer to the recorded account.
	cs('click', '.agreement input[value="transfer"]');
	pressText(cs, '.agreement', 'Kirim ke tablet');
	cs('wait', '--text', 'Menunggu jawaban pelanggan di tablet');
	// V3, in three steps: the details with the declaration, the akad read by the CS, then the signature.
	tablet('wait', '--text', 'Rincian transaksi');
	const offer = text(tablet);
	for (const expected of ['Gelang perjalanan uji', 'Rp 6.250.000', 'BCA', '9876543210', 'Transfer ke rekening Anda']) expect(offer.includes(expected), `Tablet misses "${expected}": ${offer}`);
	tablet('eval', 'document.querySelector(".declare").scrollIntoView({ block: "center" })');
	tablet('wait', '300');
	tablet('check', '.declare input');
	pressText(tablet, '.agreement', 'Lanjut ke akad');
	tablet('wait', '--text', 'Petugas sedang membacakan akad');
	pressText(tablet, '.agreement', 'Saya setuju, lanjut tanda tangan');
	tablet('wait', '.agreement .sign');
	sign();
	tablet('wait', '--text', 'Tanda tangan siap dikirim.');
	pressText(tablet, '.agreement', 'Setuju dan tanda tangani');
	tablet('wait', '--text', 'Rincian disetujui dan ditandatangani');

	// 8. CS submits to Finance; Finance pays the customer by transfer.
	cs('wait', '--text', 'Disetujui dan ditandatangani');
	cs('wait', '.payment button.submit:not([disabled])');
	cs('eval', 'document.querySelector(".payment button.submit").click()');
	cs('wait', '--text', 'Menunggu Finance');
	const invoice = read(cs, 'document.querySelector(".payment .pay-status.waiting")?.textContent ?? ""').match(/BB-\d{8}-\d{3,}/)?.[0];
	expect(invoice, 'No BB invoice number shown to CS after submitting');
	login(finance, accounts.finance, '/admin');
	finance('wait', `a[aria-label="Konfirmasi ${invoice}"]`);
	finance('click', `a[aria-label="Konfirmasi ${invoice}"]`);
	finance('wait', '--text', 'Konfirmasi Rp 6.250.000');
	const sheet = text(finance, 'dialog.sheet');
	expect(sheet.includes('Gelang perjalanan uji') && sheet.includes('9876543210'), `Payment sheet misses the item or account: ${sheet}`);
	// The method the customer agreed to (transfer) is chosen and the others are locked.
	expect(read(finance, 'document.querySelector("dialog.sheet input[value=\\"transfer\\"]").checked') === true, 'The agreed transfer must be chosen');
	expect(read(finance, 'document.querySelector("dialog.sheet input[value=\\"cash\\"]").disabled') === true, 'Cash must be locked when the customer agreed to a transfer');
	expect(text(finance, 'dialog.sheet').includes('Disetujui pelanggan'), 'The agreed method note is missing');
	finance('click', 'dialog.sheet input[value="transfer"]');
	finance('fill', ref(finance('snapshot', '-i'), 'textbox "Nomor referensi transfer"'), `TRF-${run.slice(0, 8)}`);
	finance('click', ref(finance('snapshot', '-i'), 'button "Konfirmasi Rp 6.250.000"'));
	confirmDialog(finance);
	finance('wait', '--text', 'Pembayaran dikonfirmasi.');
	// The tablet follows the payment: who paid whom and how much.
	tablet('wait', '--text', 'Pembayaran Rp 6.250.000 kepada Anda sudah dilakukan.');

	// 9. CS completes the service: the header shows Selesai and the tablet asks for a review.
	cs('reload');
	openTab('draft', 'Rincian transaksi');
	cs('wait', '--text', 'Dibayar transfer');
	pressText(cs, '.payment', 'Selesaikan pelayanan');
	confirmDialog(cs);
	// The CS is back on the dashboard with a short note; a reload stays there and does not open the closed session again.
	cs('wait', '--fn', 'location.pathname === "/admin" && location.search === "" && document.querySelector(".toast")?.textContent.includes("selesai")', '--timeout', '15000');
	cs('click', '.toast a');
	cs('wait', '--fn', 'location.search.includes("sesi=") && location.search.includes("tab=draft") && document.querySelector("#tab-draft")?.getAttribute("aria-selected") === "true"');
	cs('wait', '.done-banner');
	cs('wait', '--fn', 'document.querySelector(".stage .track [aria-current=step] .name")?.textContent === "Selesai"', '--timeout', '15000');
	const header = text(cs, '.stage');
	expect(header.includes('pelayanan diselesaikan'), `The header does not say the service was completed: ${header}`);
	// The paid sale offers the handover record (BAST) as a PDF next to the invoice.
	const bast = read(cs, '[...document.querySelectorAll(".payment a.doc")].find((a) => a.textContent.trim() === "Buka berita acara serah terima (PDF)")?.getAttribute("href") ?? ""');
	expect(/^\/api\/documents\/bast\/[0-9a-f-]{36}$/.test(bast), `No handover record link: ${bast}`);
	const served = JSON.parse(cs('eval', `fetch(${JSON.stringify(bast)}).then((r) => JSON.stringify([r.status, r.headers.get('content-type')]))`).trim());
	expect(JSON.stringify(typeof served === 'string' ? JSON.parse(served) : served) === '[200,"application/pdf"]', `Handover record not served: ${served}`);
	if (shots) { cs('eval', 'document.querySelector(".stage").scrollIntoView({ block: "center" })'); cs('wait', '300'); shot(cs, 'journey-cs-done.png'); }
	expect(!read(cs, 'document.body.innerText').includes('Batalkan pelayanan ini'), 'A completed service can still be cancelled');

	// 10. The customer reviews the service on the tablet; the administrator reads it.
	tablet('wait', '--text', 'Bagaimana pelayanan kami hari ini?');
	expect(text(tablet).includes(label), 'Ticket number missing on the review card');
	for (const aspect of ['rating', 'speed', 'appearance']) tablet('click', `label:has(input[name="${aspect}"][value="5"])`);
	tablet('fill', '#review-comment', comment);
	pressText(tablet, 'main', 'Kirim penilaian');
	tablet('wait', '--text', 'Penilaian Anda sudah kami terima');
	// Only the invoice goes by WhatsApp; the handover record is signed at the desk.
	expect(text(tablet).includes('Invoice akan dikirim CS ke WhatsApp Anda; bila belum masuk, beri tahu CS. Berita acara serah terima dicetak di meja.'), 'The thank-you screen does not say how the documents reach the customer');
	shot(tablet, 'journey-tablet-thanks.png');
	login(admin, accounts.admin, '/admin');
	admin('open', new URL('/admin/penilaian-cs', origin).href);
	admin('wait', '--text', comment);

	const stored = (await pool.query(`SELECT s.completed_at IS NOT NULL AS completed, p.invoice_number, r.rating, r.speed_rating, r.appearance_rating FROM service_sessions s
		JOIN payment_requests p ON p.ticket_id = s.ticket_id JOIN service_reviews r ON r.ticket_id = s.ticket_id WHERE s.ticket_id = $1`, [ticketId])).rows;
	expect(stored.length === 1 && stored[0].completed && stored[0].invoice_number === invoice && stored[0].rating === 5 && stored[0].speed_rating === 5 && stored[0].appearance_rating === 5, `Unexpected stored journey: ${JSON.stringify(stored)}`);
	console.log(`Full journey UI passed: the kiosk issued ${label}, the TV listed it waiting, the CS called it at ${desk} and the TV showed it called to that desk at once and kept it when the session started, the tablet showed what the CS was doing and who served the customer, the CS saved the customer, sale, WhatsApp consent (shown in the session history) and payout account with one save bar, the customer signed the agreement on the tablet, Finance confirmed ${invoice} by transfer, the CS completed the service, the header showed Selesai and the handover record (BAST) opened as a PDF, and the customer's review reached the administrator.`);
} catch (error) {
	for (const who of ['cs', 'tablet', 'finance']) console.error(`${who}:`, browser(sessions[who], 'eval', 'document.querySelector("main")?.innerText.slice(0, 1500) ?? ""').output);
	throw error;
} finally {
	// A session the run did not finish is cancelled (a completed one refuses this), and the CS leaves the desk.
	try { if (ticketId) graphql('mutation($ticketId: ID!, $reason: String!) { cancelServiceSession(ticketId: $ticketId, reason: $reason) { cancelled_at } }', { ticketId, reason: 'Uji otomatis perjalanan pelanggan' }); } catch { /* completed, never started, or the CS is not signed in */ }
	// A number that was never called is cancelled with its history, so it does not wait on the TV in front of real numbers.
	if (ticketId && !(await pool.query('SELECT 1 FROM queue_call_events WHERE ticket_id = $1', [ticketId])).rowCount) {
		const cancel = () => graphql('mutation($ticketId: ID!, $requestId: ID!) { setCancellation(ticketId: $ticketId, requestId: $requestId, action: cancel) { id } }', { ticketId, requestId: randomUUID() });
		try { cancel(); }
		catch {
			try { login(cs, accounts.cs, '/admin'); cancel(); }
			catch { console.error(`Could not cancel the test number ${ticketId}; cancel it from Antrean.`); }
		}
	}
	try { graphql('mutation { selectMyDesk(deskId: null) { desk { id } } }'); } catch { /* the CS may not be signed in */ }
	for (const session of Object.values(sessions)) browser(session, 'close');
	try {
		if (ticketId) {
			await pool.query('DELETE FROM document_share_links WHERE ticket_id = $1', [ticketId]);
			await pool.query('DELETE FROM sale_agreement_decisions WHERE request_id IN (SELECT id FROM sale_agreement_requests WHERE ticket_id = $1)', [ticketId]);
			await pool.query('DELETE FROM sale_agreement_requests WHERE ticket_id = $1', [ticketId]);
		}
		await pool.query('DELETE FROM inspection_consent_publications WHERE id = ANY($1::uuid[]) AND NOT EXISTS (SELECT 1 FROM sale_agreement_requests r WHERE r.akad_publication_id = inspection_consent_publications.id OR r.declaration_publication_id = inspection_consent_publications.id)', [texts.publications]);
		await pool.query('DELETE FROM inspection_consent_drafts WHERE id = ANY($1::uuid[]) AND NOT EXISTS (SELECT 1 FROM inspection_consent_publications p WHERE p.draft_id = inspection_consent_drafts.id)', [texts.drafts]);
	} finally { await pool.end(); }
}
