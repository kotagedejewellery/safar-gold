import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const base = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(base.hostname)) throw new Error('UI test requires a loopback-only test server');
const { SAFAR_UI_CS_EMAIL: email, SAFAR_UI_CS_PASSWORD: password, SAFAR_UI_CS_TICKET: ticket } = process.env;
if (!email || !password || !ticket) throw new Error('Provide a synthetic CS account and its open ticket via SAFAR_UI_CS_EMAIL, SAFAR_UI_CS_PASSWORD and SAFAR_UI_CS_TICKET');
const session = `safar-cs-stage-${randomUUID()}`;
function browser(...args) {
	const result = spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error) throw result.error;
	return { status: result.status, output: (result.stdout ?? '') + (result.stderr ?? '') };
}
function run(...args) {
	const result = browser(...args);
	if (result.status !== 0) throw new Error(`Browser command failed: ${args[0]}: ${result.output}`);
	return result.output;
}
function ref(snapshot, label) {
	const match = snapshot.split('\n').find((line) => line.includes(label))?.match(/\bref=(e\d+)\]/);
	if (!match) throw new Error(`Element not found: ${label}`);
	return `@${match[1]}`;
}
try {
	run('open', new URL('/login', base).href);
	waitForLoginHydration(run);
	let snapshot = run('snapshot', '-i');
	run('fill', ref(snapshot, 'textbox "Email"'), email);
	run('fill', ref(snapshot, 'textbox "Kata sandi"'), password);
	run('click', ref(snapshot, 'button "Masuk"'));
	run('wait', '--url', '**/admin');
	run('open', new URL('/admin/antrean', base).href);
	run('wait', `button[aria-label^="Buka sesi ${ticket} tanggal "]`);
	snapshot = run('snapshot', '-i');
	run('click', ref(snapshot, `button "Buka sesi ${ticket} tanggal `));
	// The stage strip is a read-only stepper that runs by itself; "Koreksi" opens a correction panel,
	// saving it with a reason closes it again. There is no manual reload while the stage loads fine.
	run('wait', '--fn', 'Boolean(document.querySelector(".stage .link:not(:disabled)"))');
	snapshot = run('snapshot', '-i');
	if (snapshot.includes('button "Sambutan"')) throw new Error('Stage buttons shown without opening the correction');
	const text = (js) => { const value = JSON.parse(run('eval', `JSON.stringify(${js})`).trim()); return value.startsWith('"') ? JSON.parse(value) : value; };
	const active = () => text('document.querySelector(".stage [aria-current=\\"step\\"] .name")?.textContent ?? ""');
	const source = () => text('document.querySelector(".stage .source")?.textContent ?? ""');
	// The correction is a panel: pick the target step, write the required reason, save with "Simpan koreksi".
	const pick = (label) => run('eval', `[...document.querySelectorAll('.stage form.fix .option')].find((o) => o.querySelector('strong').textContent === '${label}').querySelector('input').click()`);
	const correct = (label, checkReason = false) => {
		let snap = run('snapshot', '-i');
		run('click', ref(snap, 'button "Koreksi"'));
		run('wait', '--fn', 'Boolean(document.querySelector(".stage form.fix"))');
		pick(label);
		snap = run('snapshot', '-i');
		if (checkReason) {
			run('click', ref(snap, 'button "Simpan koreksi"'));
			run('wait', '--text', 'Tulis alasan koreksi');
			if (active() === label) throw new Error('Correction saved without a reason');
			snap = run('snapshot', '-i');
		}
		run('fill', ref(snap, 'textbox "Alasan koreksi"'), 'Uji koreksi tahap');
		run('click', ref(snap, 'button "Simpan koreksi"'));
		run('wait', '--text', 'Koreksi tersimpan');
	};
	if (snapshot.includes('button "Muat ulang tahap"')) throw new Error('Manual stage reload shown while the stage loaded');
	const label = active() === 'Sambutan' ? 'Cek emas' : 'Sambutan';
	correct(label, true);
	if (active() !== label) throw new Error('Corrected stage is not marked current');
	if (text('String(Boolean(document.querySelector(".stage form.fix")))') === 'true') throw new Error('Correction stays open after saving');
	run('reload');
	run('wait', '--fn', 'Boolean(document.querySelector(".stage .source"))');
	if (active() !== label || source() !== 'manual') throw new Error('Corrected stage did not survive a reload as manual');
	// Recording an item moves a Sambutan stage to Cek emas, and the stepper shows it at once (its own poll is 10 s).
	if (label !== 'Sambutan') correct('Sambutan');
	run('click', '#tab-items');
	// A jewellery item is named from the Jenis barang list plus an optional note, saved as one plain name.
	const itemNote = `uji tahap ${Date.now()}`;
	run('wait', '#panel-items select');
	run('eval', `(() => { const select = [...document.querySelectorAll('#panel-items label')].find((l) => l.textContent.startsWith('Jenis barang')).querySelector('select'); select.value = 'Cincin'; select.dispatchEvent(new Event('change', { bubbles: true })); })()`);
	snapshot = run('snapshot', '-i');
	run('fill', ref(snapshot, 'textbox "Keterangan (opsional)"'), itemNote);
	run('wait', '--text', `Tercatat sebagai Cincin · ${itemNote}.`);
	// The sticky session header may cover the form button at this viewport, so it is pressed from the DOM.
	run('eval', '[...document.querySelectorAll("#panel-items button")].find((b) => b.textContent.trim() === "Tambah barang").click()');
	run('wait', '--text', 'Barang berhasil ditambahkan.');
	run('wait', '--text', `Cincin · ${itemNote}`);
	const started = Date.now();
	while (active() !== 'Cek emas') { if (Date.now() - started > 4000) throw new Error('Stepper did not follow the recorded item at once'); run('wait', '300'); }
	if (source() !== 'otomatis') throw new Error('Automatic stage is not marked');
	// Setup outside the form under test: every item gets its four validation checks and Kadar final, so the review becomes ready
	// (the stepper picks that up with its 10 s poll).
	const setup = run('eval', `(async () => {
		const call = async (query, variables) => { const r = await (await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) })).json(); if (r.errors) throw new Error(JSON.stringify(r.errors)); return r.data; };
		const ticketId = document.querySelector('.stage [id^="stage-title-"]').id.slice('stage-title-'.length);
		const { serviceItems } = await call('query($ticketId: ID!) { serviceItems(ticketId: $ticketId) { id } }', { ticketId });
		for (const item of serviceItems) {
			for (const kind of ['magnet', 'weight', 'xrf', 'water']) await call('mutation($ticketId: ID!, $input: InspectionInput!) { addInspectionNote(ticketId: $ticketId, input: $input) { id } }', { ticketId, input: { id: crypto.randomUUID(), itemId: item.id, phase: 'validation', kind, status: 'recorded', note: 'Uji tahap', ...(kind === 'weight' ? { weight_grams: '1.10' } : {}) } });
			await call('mutation($ticketId: ID!, $input: ItemPurityInput!) { saveItemPurity(ticketId: $ticketId, input: $input) { status } }', { ticketId, input: { id: crypto.randomUUID(), itemId: item.id, phase: 'validation', karat: 'K18' } });
		}
		return serviceItems.length;
	})()`).trim();
	const itemTotal = Number(JSON.parse(setup));
	if (!Number.isInteger(itemTotal) || itemTotal < 1) throw new Error(`Validation setup failed: ${setup}`);
	const waitFor = (stage, ms, reason) => { const from = Date.now(); while (active() !== stage) { if (Date.now() - from > ms) throw new Error(reason); run('wait', '300'); } };
	waitFor('Tinjau & akad', 14000, 'Stage did not reach Tinjau & akad after every item was validated');
	if (source() !== 'otomatis') throw new Error('Automatic Tinjau & akad is not marked');
	// Declaring one more item than recorded steps the automatic review back at once, without waiting for the poll.
	run('click', '#tab-customer');
	run('eval', `(() => { const input = [...document.querySelectorAll('#panel-customer form.intake label')].find((l) => l.textContent.includes('Jumlah barang yang dibawa')).querySelector('input'); input.value = '${itemTotal + 1}'; input.dispatchEvent(new Event('input', { bubbles: true })); })()`);
	run('eval', `[...document.querySelectorAll('.save-bar button')].find((b) => b.textContent.trim() === 'Simpan perubahan').click()`);
	run('wait', '--fn', `document.querySelector('.save-bar p')?.textContent.startsWith('Tersimpan:') && document.querySelector('.save-bar p').textContent.includes('pertanyaan awal')`);
	waitFor('Validasi emas', 4000, 'Stepper did not follow the changed "Barang dibawa" at once');
	console.log(`CS stage UI passed: read-only stepper, correction to ${label} saved and kept as manual after a reload; a recorded item moved the stage to Cek emas at once, marked otomatis; validated items reached Tinjau & akad and a higher "Barang dibawa" stepped it back to Validasi emas at once.`);
} finally {
	browser('close');
}
