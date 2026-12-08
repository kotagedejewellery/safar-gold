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
	// The stage strip sits in the session header: one tap saves, the active stage is pressed and
	// there is no manual reload while the stage loads fine.
	run('wait', '--fn', 'Boolean(document.querySelector(".stage .steps button:not(:disabled)"))');
	snapshot = run('snapshot', '-i');
	const active = () => { const value = JSON.parse(run('eval', 'JSON.stringify([...document.querySelector(".stage .steps button[aria-pressed=\\"true\\"]")?.childNodes ?? []].find((node) => node.nodeType === 3)?.textContent ?? "")').trim()); return value.startsWith('"') ? JSON.parse(value) : value; };
	const label = active() === 'Sambutan' ? 'Pemeriksaan' : 'Sambutan';
	if (snapshot.includes('button "Muat ulang tahap"')) throw new Error('Manual stage reload shown while the stage loaded');
	run('click', ref(snapshot, `button "${label}"`));
	run('wait', '--text', 'Tersimpan');
	if (active() !== label) throw new Error('Tapped stage is not marked active');
	run('reload');
	run('wait', '--fn', 'Boolean(document.querySelector(".stage .steps button:not(:disabled)"))');
	if (active() !== label) throw new Error('Saved stage did not survive a reload');
	// Recording an item moves a Sambutan stage to Pemeriksaan, and the strip shows it at once (its own poll is 10 s).
	if (label !== 'Sambutan') {
		snapshot = run('snapshot', '-i');
		run('click', ref(snapshot, 'button "Sambutan"'));
		run('wait', '--text', 'Tersimpan');
	}
	run('click', '#tab-items');
	snapshot = run('snapshot', '-i');
	run('fill', ref(snapshot, 'textbox "Nama atau keterangan barang"'), `Barang uji tahap ${Date.now()}`);
	// The sticky session header may cover the form button at this viewport, so it is pressed from the DOM.
	run('eval', '[...document.querySelectorAll("#panel-items button")].find((b) => b.textContent.trim() === "Tambah barang").click()');
	run('wait', '--text', 'Barang berhasil ditambahkan.');
	const started = Date.now();
	while (active() !== 'Pemeriksaan') { if (Date.now() - started > 4000) throw new Error('Stage strip did not follow the recorded item at once'); run('wait', '300'); }
	if (!run('eval', 'document.querySelector(".stage .steps button[aria-pressed=\\"true\\"] .auto")?.textContent ?? ""').includes('otomatis')) throw new Error('Automatic stage is not marked');
	console.log(`CS stage UI passed: one tap saved ${label} and it stays active after a reload; a recorded item moved the stage to Pemeriksaan at once, marked otomatis.`);
} finally {
	browser('close');
}
