// Browser test of Pengalihan sesi: running services listed on the page (without device status), "Alihkan" filling the
// session card, today's date by default, Indonesian validation, the not-found explanation, a finished session stopping
// the steps, CS recipients chosen from a list without the current CS, the reason on a disabled button, the summary
// before confirming, a named success message and no sideways scrolling. Every GraphQL answer comes from the browser.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const base = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(base.hostname)) throw new Error('Loopback test server required');
const { SAFAR_UI_ADMIN_EMAIL: email, SAFAR_UI_ADMIN_PASSWORD: password } = process.env;
if (!email?.endsWith('@example.test') || !password) throw new Error('Synthetic admin account required');
const session = `safar-session-transfer-${randomUUID()}`;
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
// Clicks a button by its accessible text after bringing it to the middle of the screen, clear of the sticky top bar.
const press = (text) => { run('eval', `{ const button = [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent.trim()) === ${JSON.stringify(text)}); button.scrollIntoView({ block: 'center' }); button.click(); }`); };
const card = `(document.querySelector('.session-card')?.innerText.replace(/\\s+/g, ' ') ?? '')`;

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
const dayLabel = new Intl.DateTimeFormat('id-ID', { timeZone: 'UTC', dateStyle: 'medium' }).format(new Date(`${today}T00:00:00Z`));
const ticketId = randomUUID();
const found = { ticket_id: ticketId, owner_id: 'cs-rina', intake_version: 3, cancelled_at: null, cancel_reason: null, completed_at: null, owner_name: 'Rina Kusuma', service_date: today, lane: 'perhiasan', number: 17 };
const service = { service_date: today, desk_label: 'Meja 1', tablet_connected: true, service_stage: null, agreed: false, since: new Date(Date.now() - 600e3).toISOString() };
const data = {
	inspectionDevices: [],
	adminActiveServices: { truncated: false, services: [
		{ ...service, ticket_id: ticketId, lane: 'perhiasan', number: 17, cs_name: 'Rina Kusuma', session_started: true },
		{ ...service, ticket_id: randomUUID(), lane: 'lm', number: 7, cs_name: 'Sari Dewi', session_started: false, desk_label: null }
	] },
	adminTransferSession: found,
	adminTransferHistory: [{ id: randomUUID(), actor_name: 'Admin Safar', previous_owner_name: 'Dewi Lestari', new_owner_name: 'Rina Kusuma', created_at: '2026-12-14T07:52:42Z' }],
	adminTransferRecipients: [{ id: 'cs-budi', name: 'Budi Santoso', email: 'budi@example.test' }, { id: 'cs-rina', name: 'Rina Kusuma', email: 'rina@example.test' }, { id: 'cs-sari', name: 'Sari Dewi', email: 'sari@example.test' }],
	transferServiceSession: { id: randomUUID() }
};
const answer = (changes = {}) => JSON.stringify({ data: { ...data, ...changes } });
const route = (changes) => { run('network', 'unroute', '**/api/graphql'); run('network', 'route', '**/api/graphql', '--body', answer(changes)); };
const search = (number) => { run('fill', '#transfer-number', String(number)); press('Cari sesi'); };
try {
	run('open', 'about:blank');
	run('set', 'viewport', '1280', '800');
	run('network', 'route', '**/api/graphql', '--body', answer());
	run('open', new URL('/login', base).href); waitForLoginHydration(run);
	const login = run('snapshot', '-i');
	run('fill', ref(login, 'textbox "Email"'), email); run('fill', ref(login, 'textbox "Kata sandi"'), password);
	run('click', ref(login, 'button "Masuk"')); run('wait', '--url', '**/admin');
	run('open', new URL('/admin/pengalihan-sesi', base).href); run('wait', '--text', 'Pelayanan berjalan'); run('wait', '.running li');

	check(`!document.querySelector('.devices')`, 'Device status should not show on Pengalihan sesi');
	check(`document.querySelector('#transfer-date').value === ${JSON.stringify(today)}`, 'Date does not start on today');
	check(`!document.querySelector('.session-card') && !document.querySelector('#transfer-recipient')`, 'Steps shown before a session is chosen');

	press('Alihkan sesi P-017 dari Rina Kusuma'); run('wait', '.session-card');
	check(`${card}.includes('P-017') && ${card}.includes(${JSON.stringify(`Perhiasan · ${dayLabel}`)}) && ${card}.includes('Berjalan') && ${card}.includes('CS saat ini: Rina Kusuma')`, `Session card incomplete: ${read(card)}`);
	check(`${card}.includes('Dewi Lestari → Rina Kusuma, oleh Admin Safar') && ${card}.includes('14 Des 2026, 14.52 WIB')`, `History line wrong: ${read(card)}`);
	check(`document.activeElement?.classList.contains('session-card')`, 'Focus did not move to the session card');
	const options = read(`[...document.querySelectorAll('#transfer-recipient option:not([disabled])')].map((o) => o.textContent)`);
	if (options.join('|') !== 'Budi Santoso · budi@example.test|Sari Dewi · sari@example.test') throw new Error(`Recipients wrong: ${options}`);
	check(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Alihkan sesi')?.disabled && document.body.innerText.includes('Pilih CS penerima dulu.')`, 'Disabled transfer without its reason');

	run('select', '#transfer-recipient', 'cs-budi'); run('wait', '--text', 'Tablet pelanggan akan terputus; Budi Santoso');
	// The arrow is shown; screen readers hear "kepada" from hidden text instead.
	check(`(() => { const copy = document.querySelector('.summary').cloneNode(true); copy.querySelectorAll('.visually-hidden').forEach((e) => e.remove()); return copy.textContent.replace(/\\s+/g, ' ').includes('P-017: Rina Kusuma → Budi Santoso') && document.querySelector('.summary .visually-hidden')?.textContent === 'kepada'; })()`, 'Transfer summary missing');
	check(`document.body.innerText.split('Tablet pelanggan akan terputus').length === 2`, 'Tablet warning repeated');
	press('Alihkan sesi'); run('wait', '--text', 'Konfirmasi tindakan');
	let s = run('snapshot', '-i'); run('click', ref(s, 'button "Lanjutkan"'));
	run('wait', '--text', 'P-017 kini ditangani Budi Santoso');
	check(`document.querySelector('.box.done a')?.getAttribute('href') === '/admin' && !document.querySelector('.session-card')`, 'Success without dashboard link or with the old card');

	run('fill', '#transfer-number', ''); press('Cari sesi'); run('wait', '--text', 'Isi nomor antrean dengan angka 1 atau lebih.');
	check(`document.activeElement?.id === 'transfer-number' && document.querySelector('#transfer-number').getAttribute('aria-invalid') === 'true'`, 'Validation did not focus the number field');

	route({ adminTransferSession: null }); search(99); run('wait', '--text', 'Belum ada sesi untuk P-099');
	check(`document.body.innerText.includes('Hanya nomor yang sesinya sudah dimulai yang dapat dialihkan.')`, 'Not-found explanation missing');

	route({ adminTransferSession: { ...found, completed_at: '2026-12-14 10:00:00+07' } }); search(17); run('wait', '.session-card');
	check(`${card}.includes('Selesai') && ${card}.includes('sudah selesai dan tidak dapat dialihkan') && !document.querySelector('#transfer-recipient') && !document.body.innerText.includes('Konfirmasi pengalihan')`, 'Finished session still offers the steps');

	route(); search(17); run('wait', '#transfer-recipient');
	for (const [width, height] of [[1280, 800], [1024, 768], [768, 1024], [390, 844]]) {
		run('set', 'viewport', String(width), String(height));
		check(`document.documentElement.scrollWidth <= window.innerWidth`, `Sideways scrolling at ${width}px`);
		if (process.env.SAFAR_UI_SCREENSHOT_DIR) run('screenshot', '--full', `${process.env.SAFAR_UI_SCREENSHOT_DIR}/transfer-${width}.png`);
	}
	console.log('Session transfer UI passed: running list, card from Alihkan, history, recipient list, reason, summary, success, validation, not found, finished session, no overflow.');
} catch (error) { try { console.error(read(`document.querySelector('main')?.innerText.slice(-1200)`)); } catch {} throw error; }
finally { try { run('close'); } catch {} }
