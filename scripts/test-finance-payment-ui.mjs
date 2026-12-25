import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import pg from 'pg';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

// CS submits the saved transaction to Finance; Finance sees the waiting count in the menu, finds the invoice by search,
// rejects a transfer without a reference, confirms it, cancels the confirmation with a reason and confirms again in
// cash; CS sees the amounts locked and completes the service, after which Finance can no longer cancel; Finance sees
// the day in Tutup kas; admin can only read. Closing a day is permanent, so it is only exercised when
// SAFAR_UI_CLOSE_DATE names a date (YYYY-MM-DD, not today) that may be closed in this database.
const base = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(base.hostname)) throw new Error('UI test requires a loopback-only test server');
const env = process.env;
const accounts = { cs: [env.SAFAR_UI_CS_EMAIL, env.SAFAR_UI_CS_PASSWORD], finance: [env.SAFAR_UI_FINANCE_EMAIL, env.SAFAR_UI_FINANCE_PASSWORD], admin: [env.SAFAR_UI_ADMIN_EMAIL, env.SAFAR_UI_ADMIN_PASSWORD] };
const ticket = env.SAFAR_UI_CS_TICKET;
if (!ticket || Object.values(accounts).flat().some((value) => !value)) throw new Error('Provide synthetic CS, Finance and admin accounts (SAFAR_UI_{CS,FINANCE,ADMIN}_{EMAIL,PASSWORD}) and an open CS ticket with no items via SAFAR_UI_CS_TICKET');
const shots = env.SAFAR_UI_SCREENSHOT_DIR;
const closeDate = env.SAFAR_UI_CLOSE_DATE;
if (closeDate && (!/^\d{4}-\d{2}-\d{2}$/.test(closeDate) || closeDate === new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }))) throw new Error('SAFAR_UI_CLOSE_DATE must be a past date, never today');
const id = randomUUID();
const sessions = { cs: `safar-finance-cs-${id}`, finance: `safar-finance-fin-${id}`, admin: `safar-finance-adm-${id}` };
if (!env.DATABASE_URL) throw new Error('Provide DATABASE_URL for the customer agreement set up below');
const pool = new pg.Pool({ connectionString: env.DATABASE_URL });
// The customer's signed agreement is set up directly: the tablet flow itself is checked by test-sale-agreement-ui.mjs.
const agreement = { draft: randomUUID(), publication: randomUUID(), assignment: randomUUID(), request: randomUUID() };
// The customer buys from manual stock: one unit of a test stock item is put in first (completing the service takes it out).
const stockName = 'LM uji pembayaran 1 gram';
async function stockForSale(actor) {
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		let item = (await client.query('SELECT id FROM stock_items WHERE name = $1 FOR UPDATE', [stockName])).rows[0];
		if (!item) item = (await client.query("INSERT INTO stock_items (id, name, unit, created_by) VALUES ($1, $2, 'keping', $3) RETURNING id", [randomUUID(), stockName, actor])).rows[0];
		const updated = (await client.query('UPDATE stock_items SET balance = balance + 1, version = version + 1 WHERE id = $1 RETURNING balance::text AS balance', [item.id])).rows[0];
		await client.query("INSERT INTO stock_movements (id, item_id, actor_id, direction, quantity, reason, resulting_balance, sequence) VALUES ($1, $2, $3, 'in', 1, 'Uji otomatis pembayaran', $4::numeric, (SELECT coalesce(max(sequence), 0) + 1 FROM stock_movements WHERE item_id = $2))", [randomUUID(), item.id, actor, updated.balance]);
		await client.query('COMMIT');
		return item.id;
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

function browser(who, ...args) {
	const result = spawnSync(env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', sessions[who], ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error) throw result.error;
	return { status: result.status, output: (result.stdout ?? '') + (result.stderr ?? '') };
}
const as = (who) => (...args) => {
	const result = browser(who, ...args);
	if (result.status !== 0) throw new Error(`Browser command failed (${who}): ${args[0]}: ${result.output}`);
	return result.output;
};
const cs = as('cs'), finance = as('finance'), admin = as('admin');
function ref(snapshot, label) {
	const match = snapshot.split('\n').find((line) => line.includes(label))?.match(/\bref=(e\d+)\]/);
	if (!match) throw new Error(`Element not found: ${label}`);
	return `@${match[1]}`;
}
// eval prints the JSON text, sometimes quoted once more; unwrap until the value itself remains.
const read = (run, js) => { let value = JSON.parse(run('eval', `JSON.stringify(${js})`).trim()); if (typeof value === 'string') { try { value = JSON.parse(value); } catch { /* plain text */ } } return value; };
const click = (run, label) => run('click', ref(run('snapshot', '-i'), label));
function login(run, [email, password]) {
	run('open', new URL('/login', base).href);
	waitForLoginHydration(run);
	const snapshot = run('snapshot', '-i');
	run('fill', ref(snapshot, 'textbox "Email"'), email);
	run('fill', ref(snapshot, 'textbox "Kata sandi"'), password);
	run('click', ref(snapshot, 'button "Masuk"'));
	run('wait', '--url', '**/admin');
}
const confirmDialog = (run) => { run('wait', '--text', 'Lanjutkan'); click(run, 'button "Lanjutkan"'); };
const sheetText = (run) => read(run, 'document.querySelector("dialog.sheet")?.innerText ?? ""');
const openDraft = () => { cs('reload'); cs('wait', '#tab-draft'); cs('click', '#tab-draft'); cs('wait', '--text', 'Rincian transaksi'); };
// Data the test needs but does not exercise (intent, item, check, saved amounts) is recorded through the CS page's own GraphQL session.
const call = (body) => cs('eval', `(async () => {
	const call = async (query, variables) => { const r = await (await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) })).json(); if (r.errors) throw new Error(JSON.stringify(r.errors)); return r.data; };
	const ticketId = document.querySelector('.stage [id^="stage-title-"]').id.slice('stage-title-'.length);
	${body}
})()`);

try {
	login(cs, accounts.cs);
	cs('open', new URL('/admin/antrean', base).href);
	cs('wait', `button[aria-label^="Buka sesi ${ticket} tanggal "]`);
	click(cs, `button "Buka sesi ${ticket} tanggal `);
	cs('wait', '.stage [id^="stage-title-"]');
	const owner = (await pool.query('SELECT s.owner_id FROM queue_tickets t JOIN service_sessions s ON s.ticket_id = t.id WHERE t.service_date = (now() AT TIME ZONE \'Asia/Jakarta\')::date AND t.lane = $1 AND t.number = $2',
		[ticket.startsWith('LM') ? 'lm' : 'perhiasan', Number(ticket.replace(/\D/g, ''))])).rows[0];
	if (!owner) throw new Error(`No open session today for ${ticket}`);
	const stockItemId = await stockForSale(owner.owner_id);
	call(`const { serviceIntake } = await call('query($ticketId: ID!) { serviceIntake(ticketId: $ticketId) { intake_version } }', { ticketId });
		await call('mutation($ticketId: ID!, $intent: TransactionIntent, $version: Int!) { saveTransactionIntent(ticketId: $ticketId, intent: $intent, version: $version) { intake_version } }', { ticketId, intent: 'customer_buys', version: serviceIntake.intake_version });
		const itemId = '${randomUUID()}';
		await call('mutation($ticketId: ID!, $id: ID!, $stockItemId: ID!) { addServiceItem(ticketId: $ticketId, id: $id, description: "", stockItemId: $stockItemId, quantity: "1") { id } }', { ticketId, id: itemId, stockItemId: '${stockItemId}' });
		await call('mutation($ticketId: ID!) { openDraftOrder(ticketId: $ticketId) { id } }', { ticketId });
		const saved = await call('mutation($ticketId: ID!, $id: ID!, $amounts: [TransactionAmountInput!]!) { saveTransactionVersion(ticketId: $ticketId, id: $id, expectedVersion: 0, amounts: $amounts) { status } }', { ticketId, id: crypto.randomUUID(), amounts: [{ itemId, amount: '4250000' }] });
		if (saved.saveTransactionVersion.status !== 'saved') throw new Error('Version not saved: ' + saved.saveTransactionVersion.status);`);

	// The customer agreed to version 1 on the tablet (set up), so CS submits it and waits for Finance.
	const setup = (await pool.query(`SELECT s.ticket_id, s.owner_id, v.id AS version_id FROM queue_tickets t JOIN service_sessions s ON s.ticket_id = t.id
		JOIN transaction_versions v ON v.ticket_id = s.ticket_id WHERE t.service_date = (now() AT TIME ZONE 'Asia/Jakarta')::date AND t.lane = $1 AND t.number = $2 ORDER BY v.version DESC LIMIT 1`,
		[ticket.startsWith('LM') ? 'lm' : 'perhiasan', Number(ticket.replace(/\D/g, ''))])).rows[0];
	if (!setup) throw new Error(`No saved version found for ${ticket}`);
	await pool.query("INSERT INTO inspection_consent_drafts (id,body,created_by,kind) VALUES ($1,'Akad uji otomatis pembayaran',$2,'akad')", [agreement.draft, setup.owner_id]);
	await pool.query("INSERT INTO inspection_consent_publications (id,draft_id,body,published_by,kind) VALUES ($1,$2,'Akad uji otomatis pembayaran',$3,'akad')", [agreement.publication, agreement.draft, setup.owner_id]);
	await pool.query("INSERT INTO service_desk_assignments (id,ticket_id,desk_label,assigned_by,released_at) VALUES ($1,$2,'Uji pembayaran',$3,now())", [agreement.assignment, setup.ticket_id, setup.owner_id]);
	await pool.query("INSERT INTO sale_agreement_requests (id,ticket_id,version_id,akad_publication_id,assignment_id,device_hash,created_by) VALUES ($1,$2,$3,$4,$5,'uji',$6)", [agreement.request, setup.ticket_id, setup.version_id, agreement.publication, agreement.assignment, setup.owner_id]);
	await pool.query(`INSERT INTO sale_agreement_decisions (request_id,decision,signature) VALUES ($1,'agree','[[[100,200],[500,200]]]')`, [agreement.request]);
	openDraft();
	cs('wait', '--text', 'Ajukan ke Finance (versi 1)');
	// The sticky session header may cover the button at this viewport, so it is pressed from the DOM.
	cs('eval', 'document.querySelector(".payment button.submit").click()');
	cs('wait', '--text', 'Menunggu Finance');
	const invoice = read(cs, 'document.querySelector(".payment .pay-status.waiting")?.textContent ?? ""').match(/J-\d{8}-\d{3,}/)?.[0];
	if (!invoice) throw new Error('No J invoice number shown to CS after submitting');

	// Finance: the pending request is in the list; a transfer needs a reference.
	login(finance, accounts.finance);
	if (!read(finance, 'document.body.innerText').includes('Pembayaran hari ini')) throw new Error('Finance dashboard summary missing');
	// Dashboard: the request waits in the list with its age; today's cash is shown; Konfirmasi opens its sheet directly.
	finance('wait', `a[aria-label="Konfirmasi ${invoice}"]`);
	const board = read(finance, 'document.querySelector(".finance").innerText');
	if (!/baru saja|menunggu \d+ (j \d+ )?mnt/.test(board) || !board.includes('Kas hari ini') || !board.includes('Selisih tunai')) throw new Error(`Dashboard incomplete: ${board}`);
	// Same words as Pembayaran and Tutup kas: Diterima/Dibayarkan, commas instead of middle dots, and a gold Konfirmasi.
	if (board.includes('·') || board.includes('Transfer masuk') || !/Diterima|Dibayarkan/.test(read(finance, `[...document.querySelectorAll('.waiting .direction')].map((pill) => pill.textContent).join(' ')`))) throw new Error(`Dashboard wording differs from Pembayaran: ${board}`);
	if (read(finance, `getComputedStyle(document.querySelector('a[aria-label="Konfirmasi ${invoice}"]')).backgroundColor`) !== 'rgb(200, 145, 22)') throw new Error('Konfirmasi on the dashboard must be gold');
	if (read(finance, 'Boolean(document.querySelector(".intro .role"))') === true) throw new Error('The role pill repeats the header');
	if (shots) finance('screenshot', '--full', join(shots, 'finance-dashboard-1440.png'));
	finance('set', 'viewport', '390', '844');
	finance('wait', '400');
	const narrow = Number(finance('eval', 'document.documentElement.scrollWidth').trim());
	if (narrow > 390) throw new Error(`Horizontal overflow on the dashboard at 390px: ${narrow}`);
	if (shots) finance('screenshot', '--full', join(shots, 'finance-dashboard-390.png'));
	finance('set', 'viewport', '1280', '800');
	finance('click', `a[aria-label="Konfirmasi ${invoice}"]`);
	finance('wait', '--text', 'Konfirmasi Rp 4.250.000');
	if (read(finance, 'location.search').includes('buka=')) throw new Error('The direct link stays in the address');
	finance('press', 'Escape');
	// The Keuangan group holds several pages for Finance, so the badge sits on the group button rather than a link.
	finance('wait', '.rail-control .nav-badge');
	if (!read(finance, 'document.querySelector(".nav-badge").closest(".rail-control").getAttribute("aria-label")').includes('menunggu konfirmasi')) throw new Error('Pending count not announced in the menu');
	finance('open', new URL('/admin/pembayaran', base).href);
	finance('wait', `button[aria-label="Konfirmasi ${invoice}"]`);
	finance('fill', ref(finance('snapshot', '-i'), 'searchbox "Cari invoice atau nomor antrean"'), invoice);
	click(finance, 'button "Cari"');
	finance('wait', '--text', `Hasil pencarian "${invoice}"`);
	finance('wait', '--fn', 'document.querySelectorAll("table.pay-table tbody tr").length === 1');
	if (shots) finance('screenshot', join(shots, 'finance-list-1440.png'));
	if (read(finance, 'getComputedStyle(document.querySelector("table.pay-table td.amount")).textAlign') !== 'right') throw new Error('Totals must be right-aligned');
	if (read(finance, `document.querySelector('button[aria-label="Konfirmasi ${invoice}"]').classList.contains('secondary')`)) throw new Error('Konfirmasi must be the gold row action');
	finance('click', `button[aria-label="Konfirmasi ${invoice}"]`);
	finance('wait', '--text', 'Konfirmasi Rp 4.250.000');
	if (!sheetText(finance).includes(stockName)) throw new Error('Item missing in the payment sheet');
	// A receipt from the customer starts on cash; the amount column is right-aligned and the row action is gold.
	if (read(finance, 'document.querySelector("dialog.sheet input[value=\\"cash\\"]").checked') !== true) throw new Error('A receipt must default to cash');
	finance('click', 'dialog.sheet input[value="transfer"]');
	click(finance, 'button "Konfirmasi Rp 4.250.000"');
	finance('wait', '--text', 'Isi nomor referensi atau keterangan transfer.');
	finance('fill', ref(finance('snapshot', '-i'), 'textbox "Nomor referensi transfer"'), 'TRF-UJI-001');
	click(finance, 'button "Konfirmasi Rp 4.250.000"');
	confirmDialog(finance);
	finance('wait', '--text', 'Pembayaran dikonfirmasi.');
	if (!sheetText(finance).includes('Ref. TRF-UJI-001')) throw new Error('Transfer reference not shown after confirming');
	if (shots) finance('screenshot', join(shots, 'finance-sheet-paid-1440.png'));

	// CS: paid, amounts locked.
	openDraft();
	cs('wait', '--text', 'Dibayar transfer');
	if (read(cs, '[...document.querySelectorAll(".detail button")].some((b) => b.textContent.startsWith("Simpan rincian"))')) throw new Error('Save still offered after payment');
	if (!read(cs, '[...document.querySelectorAll(".detail .lines input")].every((input) => input.disabled)')) throw new Error('Amounts still editable after payment');

	// Finance cancels the confirmation with a reason, then confirms in cash. History keeps all three events.
	click(finance, 'button "Batalkan konfirmasi…"');
	finance('fill', ref(finance('snapshot', '-i'), 'textbox "Alasan pembatalan konfirmasi"'), 'Salah metode, pelanggan bayar tunai');
	click(finance, 'button "Batalkan konfirmasi"');
	confirmDialog(finance);
	finance('wait', '--text', 'Konfirmasi dibatalkan. Pengajuan kembali menunggu.');
	openDraft();
	cs('wait', '--text', 'Konfirmasi sebelumnya dibatalkan');
	finance('click', 'dialog.sheet input[value="cash"]');
	click(finance, 'button "Konfirmasi Rp 4.250.000"');
	confirmDialog(finance);
	finance('wait', '--text', 'Pembayaran dikonfirmasi.');
	const history = read(finance, '[...document.querySelectorAll("dialog.sheet .events li strong")].map((s) => s.textContent)');
	if (history.length !== 3 || !history.includes('Konfirmasi dibatalkan')) throw new Error(`Unexpected history: ${JSON.stringify(history)}`);
	finance('press', 'Escape');
	finance('open', new URL('/admin', base).href);
	finance('wait', '--text', 'Aktivitas hari ini');
	finance('wait', '--text', 'Dikonfirmasi tunai');
	if (!read(finance, 'document.querySelector(".finance").innerText').includes('Konfirmasi dibatalkan')) throw new Error("Cancellation missing from today's activity");
	finance('open', new URL('/admin/pembayaran', base).href);
	finance('wait', '--text', 'Muat ulang');

	// CS completes the paid service: read-only, no cancellation; Finance can no longer cancel the confirmation.
	openDraft();
	cs('wait', '--text', 'Selesaikan pelayanan');
	cs('eval', '[...document.querySelectorAll(".payment button")].find((b) => b.textContent.trim() === "Selesaikan pelayanan").click()');
	confirmDialog(cs);
	// The CS is back on the dashboard with a short note; a reload stays there and does not open the closed session again.
	cs('wait', '--fn', 'location.pathname === "/admin" && location.search === "" && document.querySelector(".toast")?.textContent.includes("selesai")', '--timeout', '15000');
	cs('click', '.toast a');
	cs('wait', '--fn', 'location.search.includes("sesi=") && location.search.includes("tab=draft") && document.querySelector("#tab-draft")?.getAttribute("aria-selected") === "true"');
	cs('wait', '.done-banner');
	if (read(cs, 'document.body.innerText').includes('Batalkan pelayanan ini')) throw new Error('A completed service can still be cancelled');
	finance('reload');
	finance('wait', '--text', 'Muat ulang');
	click(finance, 'button "Semua"');
	finance('wait', `button[aria-label="Lihat ${invoice}"]`);
	finance('click', `button[aria-label="Lihat ${invoice}"]`);
	finance('wait', '--text', 'Pelayanan diselesaikan CS');
	if (sheetText(finance).includes('Batalkan konfirmasi')) throw new Error('Finance can still cancel after completion');
	finance('press', 'Escape');

	// Tutup kas: today's confirmation is listed; a closing is only made for SAFAR_UI_CLOSE_DATE.
	finance('open', new URL('/admin/tutup-kas', base).href);
	finance('wait', '--text', 'Belum ditutup');
	finance('wait', '--text', invoice);
	if (!read(finance, 'document.body.innerText').includes('Tutup kas tanggal ini')) throw new Error('Finance is not offered the closing');
	// Cash first with Selisih tunai as the key figure; the close form names the day and the cash to match.
	if (read(finance, '[...document.querySelectorAll(".group h3")].map((h) => h.textContent).join(",")') !== 'Tunai,Transfer') throw new Error('Figures must be grouped by cash and transfer');
	if (!read(finance, 'document.querySelector(".group.cash .figure.key")?.textContent ?? ""').startsWith('Selisih tunai')) throw new Error('Selisih tunai must close the cash group');
	if (!read(finance, 'document.querySelector("#close-title")?.textContent ?? ""').startsWith('Tutup kas ')) throw new Error('The close form must name the day');
	if (read(finance, 'getComputedStyle(document.querySelector("table.cash-table td.amount")).textAlign') !== 'right') throw new Error('Cash totals must be right-aligned');
	// A request still waiting is flagged with a link to Pembayaran.
	if (read(finance, 'document.querySelector(".pending a")?.getAttribute("href") ?? ""') !== '/admin/pembayaran' && read(finance, 'document.body.innerText').includes('masih menunggu konfirmasi')) throw new Error('Pending payments must link to Pembayaran');
	if (shots) finance('screenshot', '--full', join(shots, 'cash-open-1440.png'));
	if (closeDate) {
		finance('eval', `(() => { const input = document.querySelector('input[type="date"]'); input.value = '${closeDate}'; input.dispatchEvent(new Event('change', { bubbles: true })); })()`);
		finance('wait', '--text', 'Tidak ada pembayaran yang dikonfirmasi pada tanggal ini.');
		click(finance, 'button "Tutup kas tanggal ini"');
		confirmDialog(finance);
		finance('wait', '--text', 'Kas ditutup. Rekap ini tidak dapat diubah lagi.');
		if (read(finance, 'document.body.innerText').includes('Tutup kas tanggal ini')) throw new Error('A closed day can be closed again');
		finance('wait', `button[aria-label="Lihat tutup kas ${closeDate}"]`);
		// Lihat in the history brings the recap into view and moves focus to its heading.
		finance('eval', `(() => { const input = document.querySelector('input[type="date"]'); input.value = '${new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })}'; input.dispatchEvent(new Event('change', { bubbles: true })); })()`);
		finance('wait', '--text', 'Belum ditutup');
		finance('eval', `document.querySelector('button[aria-label="Lihat tutup kas ${closeDate}"]').click()`);
		finance('wait', '--fn', `document.activeElement?.tagName === 'H2' && document.querySelector('.state.closed') !== null`);
		if (shots) finance('screenshot', '--full', join(shots, 'cash-closed-1440.png'));
	}

	// Admin: read-only, no customer name, no confirm or cancel.
	login(admin, accounts.admin);
	admin('open', new URL('/admin/pembayaran', base).href);
	admin('wait', '--text', 'Hanya Finance yang dapat mengonfirmasi');
	click(admin, 'button "Semua"');
	admin('wait', `button[aria-label="Lihat ${invoice}"]`);
	if (read(admin, 'document.querySelectorAll("button[aria-label^=\\"Konfirmasi \\"]").length') !== 0) throw new Error('Admin is offered a confirm button');
	admin('click', `button[aria-label="Lihat ${invoice}"]`);
	admin('wait', '--text', 'Dibayar tunai');
	const adminSheet = sheetText(admin);
	if (/Pelanggan\n|Batalkan konfirmasi|Konfirmasi pembayaran/.test(adminSheet)) throw new Error('Admin sees customer data or Finance actions');
	admin('open', new URL('/admin/tutup-kas', base).href);
	admin('wait', '--text', 'Hanya Finance yang dapat menutup kas');
	if (read(admin, 'document.body.innerText').includes('Tutup kas tanggal ini')) throw new Error('Admin is offered the closing');

	// Layout at each width, on both pages: nothing wider than the screen.
	for (const page of ['pembayaran', 'tutup-kas']) {
		finance('open', new URL(`/admin/${page}`, base).href);
		finance('wait', '--text', 'Muat ulang');
		for (const [width, height] of [[1440, 900], [1180, 820], [820, 1180], [390, 844]]) {
			finance('set', 'viewport', String(width), String(height));
			finance('wait', '400');
			const scroll = Number(finance('eval', 'document.documentElement.scrollWidth').trim());
			if (scroll > width) throw new Error(`Horizontal overflow on ${page} at ${width}px: ${scroll}`);
			if (shots) finance('screenshot', '--full', join(shots, `${page}-${width}.png`));
		}
	}
	console.log(`Finance payment UI passed: CS submitted ${invoice}; Finance saw the waiting count, the dashboard list with its age and today's cash, opened it straight from the dashboard, found it by search, was asked for a transfer reference, confirmed by transfer, cancelled with a reason and confirmed in cash with all three events in the history and today's activity; CS saw the amounts locked and the cancellation, then completed the service and Finance could no longer cancel; Tutup kas listed the day${closeDate ? ` and closed ${closeDate} once` : ''}; admin saw payments and closings read-only without customer data or Finance actions; no overflow at 1440/1180/820/390.`);
} catch (error) {
	console.error(browser('cs', 'eval', 'document.querySelector(".detail")?.innerText ?? "(no transaction detail)"').output);
	console.error(browser('finance', 'eval', 'document.querySelector("dialog.sheet")?.innerText ?? document.body.innerText').output);
	throw error;
} finally {
	for (const who of Object.keys(sessions)) browser(who, 'close');
	await pool.query('DELETE FROM sale_agreement_decisions WHERE request_id = $1', [agreement.request]);
	await pool.query('DELETE FROM sale_agreement_requests WHERE id = $1', [agreement.request]);
	await pool.query('DELETE FROM service_desk_assignments WHERE id = $1', [agreement.assignment]);
	await pool.query('DELETE FROM inspection_consent_publications WHERE id = $1', [agreement.publication]);
	await pool.query('DELETE FROM inspection_consent_drafts WHERE id = $1', [agreement.draft]);
	await pool.end();
}
