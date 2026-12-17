import { spawn, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const base = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(base.hostname)) throw Error('Loopback server required');
const { SAFAR_UI_KIOSK_EMAIL: email, SAFAR_UI_KIOSK_PASSWORD: password, SAFAR_CHROME_BIN: chrome } = process.env;
if (!email?.endsWith('@example.test') || !password || !chrome) throw Error('Synthetic kiosk account and SAFAR_CHROME_BIN required');
const session = `safar-print-${randomUUID()}`;
const profile = await mkdtemp(join(tmpdir(), 'safar-print-'));
// Ubuntu 24.04+ runners restrict unprivileged user namespaces (AppArmor), so Chrome's sandbox cannot start
// there; this throwaway headless browser only opens the loopback test server with a temporary profile.
const ciLinux = process.platform === 'linux' && !!process.env.CI;
const browser = spawn(chrome, ['--headless=new', ...(ciLinux ? ['--no-sandbox', '--disable-dev-shm-usage'] : []), '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', 'about:blank'], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
let browserLog = '';
browser.stderr.on('data', (chunk) => { browserLog = (browserLog + chunk).slice(-4000); });
let port;
function run(...args) {
	const result = spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, '--cdp', String(port), ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error || result.status) throw Error(`${args[0]}: ${result.error ?? result.stderr ?? result.stdout}`);
	return result.stdout;
}
function ref(snapshot, label) {
	const match = snapshot.split('\n').find(line => line.includes(label))?.match(/\bref=(e\d+)\]/);
	if (!match) throw Error(`Missing ${label}`);
	return `@${match[1]}`;
}
try {
	for (let attempt = 0; attempt < 300 && !port && browser.exitCode === null; attempt++) {
		try { port = Number((await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]); }
		catch { await new Promise(resolve => setTimeout(resolve, 100)); }
	}
	if (!port || browser.exitCode !== null) throw Error(`Chrome DevTools did not start (exit code ${browser.exitCode ?? 'none'}, binary ${chrome}): ${browserLog.trim().slice(-1500) || 'no Chrome output'}`);
	run('open', new URL('/login', base).href);
	waitForLoginHydration(run);
	let snapshot = run('snapshot', '-i');
	run('fill', ref(snapshot, 'textbox "Email"'), email);
	run('fill', ref(snapshot, 'textbox "Kata sandi"'), password);
	run('click', ref(snapshot, 'button "Masuk"'));
	run('wait', '--url', '**/kios'); run('wait', '--text', 'Ambil nomor antrean');
	run('network', 'route', '**/api/graphql', '--body', JSON.stringify({ data: { issueKioskTicket: { lane: 'lm', number: 12, service_date: '2026-12-04', status: 'waiting' } } }));
	snapshot = run('snapshot', '-i'); run('click', ref(snapshot, 'button "Ambil nomor Jual Beli Logam Mulia"')); run('wait', '#call-name'); run('fill', '#call-name', 'Bu Uji'); run('press', 'Enter');
	run('wait', '--text', 'LM-012'); run('snapshot', '-i');
	const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
	const page = pages.find(item => item.type === 'page' && new URL(item.url).pathname === '/kios');
	if (!page) throw Error('Kiosk browser page not found');
	const socket = new WebSocket(page.webSocketDebuggerUrl);
	await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
	let nextId = 0;
	const pending = new Map();
	socket.onmessage = event => {
		const message = JSON.parse(event.data), request = pending.get(message.id);
		if (!request) return;
		pending.delete(message.id);
		if (message.error) request.reject(Error(message.error.message)); else request.resolve(message.result);
	};
	const send = (method, params = {}) => new Promise((resolve, reject) => {
		const id = ++nextId; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params }));
	});
	await send('Page.enable');
	await send('Emulation.setEmulatedMedia', { media: 'print' });
	for (const width of [58, 80, 210]) {
		await send('Emulation.setDeviceMetricsOverride', { width: Math.round(width / 25.4 * 96), height: 1000, deviceScaleFactor: 1, mobile: false });
		const result = await send('Runtime.evaluate', { returnByValue: true, expression: `(() => {
			const ticket = document.querySelector('.ticket-view').getBoundingClientRect();
			const number = document.querySelector('.number').getBoundingClientRect();
			return { width: ticket.width, page: document.documentElement.clientWidth,
				numberFits: number.left >= ticket.left && number.right <= ticket.right,
				logo: getComputedStyle(document.querySelector('.ticket-brand img')).display,
				header: getComputedStyle(document.querySelector('header')).display,
				actions: getComputedStyle(document.querySelector('.actions')).display };
		})()` });
		const layout = result.result.value;
		if (!layout || !layout.numberFits || layout.width > layout.page || layout.logo === 'none' || layout.header !== 'none' || layout.actions !== 'none') throw Error(`${width} mm print layout: ${JSON.stringify(layout)}`);
		const pdf = await send('Page.printToPDF', { paperWidth: width / 25.4, paperHeight: (width === 210 ? 297 : 150) / 25.4, marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0, printBackground: true, preferCSSPageSize: false });
		const bytes = Buffer.from(pdf.data, 'base64');
		const text = bytes.toString('latin1');
		const box = text.match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/);
		const pages = text.match(/\/Type\s*\/Page\b/g) ?? [];
		if (bytes.length < 1000 || !box || Math.abs(Number(box[1]) - width / 25.4 * 72) > 2 || pages.length !== 1) throw Error(`${width} mm PDF has unexpected page size or count`);
	}
	socket.close();
	console.log('Kiosk print passed: 58 mm, 80 mm and A4 page layout and single-page PDF.');
} finally {
	if (port) { try { run('close'); } catch {} }
	browser.kill();
	await new Promise(resolve => { if (browser.exitCode !== null) resolve(); else { browser.once('exit', resolve); setTimeout(resolve, 3000).unref(); } });
	if (dirname(resolve(profile)) !== resolve(tmpdir())) throw Error('Unexpected temporary browser profile path');
	await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
}
