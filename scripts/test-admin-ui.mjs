import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

const base = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(base.hostname)) throw new Error('UI test requires a loopback-only test server');
const email = process.env.SAFAR_UI_TEST_EMAIL;
const password = process.env.SAFAR_UI_TEST_PASSWORD;
if (!email || !password) throw new Error('Provide SAFAR_UI_TEST_EMAIL and SAFAR_UI_TEST_PASSWORD for a synthetic admin account');
const executable = process.env.AGENT_BROWSER_BIN ?? 'agent-browser';
const session = `safar-ui-${randomUUID()}`;
function browser(...args) {
	const result = spawnSync(executable, ['--session', session, ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error) throw result.error;
	return { status: result.status, output: (result.stdout ?? '') + (result.stderr ?? '') };
}
function run(...args) {
	const result = browser(...args);
	if (result.status !== 0) throw new Error(`Browser command failed: ${args[0]}: ${result.output}`);
	return result.output;
}
function ref(snapshot, label) {
	const line = snapshot.split('\n').find((row) => row.includes(label));
	const match = line?.match(/\bref=(e\d+)\]/);
	if (!match) throw new Error(`Element not found: ${label}`);
	return `@${match[1]}`;
}
try {
	const options = process.env.SAFAR_UI_BROWSER_PATH ? ['--executable-path', process.env.SAFAR_UI_BROWSER_PATH] : [];
	run(...options, 'open', new URL('/login', base).href);
	let snapshot = run('snapshot', '-i');
	run('fill', ref(snapshot, 'textbox "Email"'), email);
	run('fill', ref(snapshot, 'textbox "Kata sandi"'), password);
	run('click', ref(snapshot, 'button "Masuk"'));
	run('wait', '--url', '**/admin');
	snapshot = run('snapshot', '-i');
	run('click', ref(snapshot, 'link "Harga acuan"'));
	snapshot = run('snapshot', '-i');
	run('fill', ref(snapshot, 'textbox "Nama"'), 'Harga uji belum disimpan');
	run('click', ref(snapshot, 'link "Dashboard"'));
	const blocked = browser('snapshot', '-i');
	if (!blocked.output.includes('Ada isian yang belum disimpan')) throw new Error('Unsaved price did not trigger a confirmation');
	run('dialog', 'dismiss');
	snapshot = run('snapshot', '-i');
	if (!snapshot.includes('Harga uji belum disimpan')) throw new Error('Unsaved price was lost after cancelling navigation');
	run('fill', ref(snapshot, 'textbox "Nama"'), '');
	run('set', 'viewport', '768', '1024');
	snapshot = run('snapshot', '-i');
	run('click', ref(snapshot, 'button "Buka menu"'));
	snapshot = run('snapshot', '-i');
	if (!snapshot.includes('button "Tutup menu"')) throw new Error('Tablet menu did not open');
	run('press', 'Escape');
	snapshot = run('snapshot', '-i');
	if (!snapshot.includes('button "Buka menu" [expanded=false')) throw new Error('Escape did not close tablet menu');
	run('click', ref(snapshot, 'button "Keluar"'));
	snapshot = run('snapshot', '-i');
	if (!snapshot.includes('heading "Keluar dari Safar Gold?"')) throw new Error('Logout confirmation did not open');
	run('click', ref(snapshot, 'button "Batal"'));
	snapshot = run('snapshot', '-i');
	if (!snapshot.includes('heading "Harga acuan"')) throw new Error('Cancelling logout did not preserve the page');
	console.log('Admin UI passed: unsaved price, tablet menu, and cancelled logout.');
} finally {
	browser('close');
}
