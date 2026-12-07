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
	run('wait', '--text', 'Tahap saat ini:');
	snapshot = run('snapshot', '-i');
	const selected = snapshot.split('\n').find((line) => line.includes('combobox "Tahap yang ditampilkan"')) ?? '';
	const choice = selected.includes('Sambutan') ? 'inspection' : 'welcome';
	const label = choice === 'welcome' ? 'Sambutan' : 'Pemeriksaan';
	run('select', ref(snapshot, 'combobox "Tahap yang ditampilkan"'), choice);
	snapshot = run('snapshot', '-i');
	run('click', ref(snapshot, 'button "Muat ulang tahap"'));
	snapshot = run('snapshot', '-i');
	if (!snapshot.includes('button "Batal"')) throw new Error('Reload did not ask before discarding the selected stage');
	run('click', ref(snapshot, 'button "Batal"'));
	snapshot = run('snapshot', '-i');
	if (!snapshot.split('\n').some((line) => line.includes('combobox "Tahap yang ditampilkan"') && line.includes(label))) throw new Error('Cancelling reload lost the selected stage');
	run('click', ref(snapshot, 'link "Dashboard"'));
	if (!browser('snapshot', '-i').output.includes('Ada isian yang belum disimpan')) throw new Error('Navigation did not warn about the selected stage');
	run('dialog', 'dismiss');
	snapshot = run('snapshot', '-i');
	if (!snapshot.split('\n').some((line) => line.includes('combobox "Tahap yang ditampilkan"') && line.includes(label))) throw new Error('Cancelling navigation lost the selected stage');
	console.log('CS stage UI passed: cancelled reload and navigation preserve the unsaved selection.');
} finally {
	browser('close');
}
