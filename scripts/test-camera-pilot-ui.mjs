// Browser check of the camera pilot page /uji-kamera against a go2rtc server. Locally, start a disposable go2rtc with a
// generated test picture (see deploy/kamera/README.md, "Uji di komputer pengembang") and pass its address in
// SAFAR_UI_CAMERA_URL (default http://127.0.0.1:1984) and the stream in SAFAR_UI_CAMERA_STREAM (default uji).
// When SAFAR_UI_CAMERA_CONTAINER names that container, the script also pauses it to prove a frozen picture is noticed
// within a few seconds and the page reconnects by itself. Uses the fixed local accounts; stores nothing.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const origin = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(origin.hostname)) throw new Error('Loopback test server required');
const env = process.env;
const accounts = { tablet: [env.SAFAR_UI_TABLET_EMAIL, env.SAFAR_UI_TABLET_PASSWORD], cs: [env.SAFAR_UI_CS_EMAIL, env.SAFAR_UI_CS_PASSWORD], finance: [env.SAFAR_UI_FINANCE_EMAIL, env.SAFAR_UI_FINANCE_PASSWORD] };
if (Object.values(accounts).flat().some((value) => !value)) throw new Error('Provide SAFAR_UI_{TABLET,CS,FINANCE}_{EMAIL,PASSWORD} (npm run seed:local-accounts)');
const camera = env.SAFAR_UI_CAMERA_URL ?? 'http://127.0.0.1:1984';
const stream = env.SAFAR_UI_CAMERA_STREAM ?? 'uji';
const container = env.SAFAR_UI_CAMERA_CONTAINER;
const shots = env.SAFAR_UI_SCREENSHOT_DIR;
const run = Date.now().toString(36);
const sessions = { tablet: `safar-kamera-tablet-${run}`, cs: `safar-kamera-cs-${run}`, finance: `safar-kamera-finance-${run}` };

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
const tablet = as('tablet'), cs = as('cs'), finance = as('finance');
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
const docker = (...args) => { const r = spawnSync('docker', args, { encoding: 'utf8', windowsHide: true }); if (r.status !== 0) throw new Error(`docker ${args.join(' ')}: ${r.stderr}`); };
const status = () => read(tablet, 'document.querySelector(".status strong")?.textContent ?? ""');
const pilot = new URL('/uji-kamera', origin).href;
let paused = false;

try {
	// Only admin, CS and the desk tablet may open the page.
	login(finance, accounts.finance, '/admin');
	finance('open', pilot);
	if (!read(finance, 'document.body.innerText').includes('Halaman uji kamera tidak tersedia untuk akun ini.')) throw new Error('Finance can open the camera pilot');
	login(cs, accounts.cs, '/admin');
	cs('open', pilot);
	cs('wait', '--text', 'Uji kamera alat');

	// The desk tablet: a bad address is refused before anything is requested.
	login(tablet, accounts.tablet, '/pelanggan');
	tablet('set', 'viewport', '1280', '800');
	tablet('open', pilot);
	tablet('wait', '--text', 'Uji kamera alat');
	tablet('wait', '--fn', 'document.querySelector("form.address input[type=url]") && !document.querySelector("form.address input[type=url]").disabled');
	tablet('wait', '500');
	tablet('fill', 'form.address input[type=url]', 'http://192.168.1.20:1984');
	tablet('click', 'form.address button[type=submit]');
	tablet('wait', '--text', 'Alamat server harus diawali https://');

	// It plays the stream over WebRTC and reports the picture size and the time to the first picture.
	tablet('fill', 'form.address input[type=url]', camera);
	tablet('fill', 'form.address label:nth-of-type(2) input', stream);
	tablet('click', 'form.address button[type=submit]');
	tablet('wait', '--fn', 'document.querySelector(".status strong")?.textContent === "Tayangan berjalan"', '--timeout', '20000');
	tablet('wait', '--fn', 'document.querySelector("video").videoWidth > 0');
	const size = read(tablet, '[document.querySelector("video").videoWidth, document.querySelector("video").videoHeight]');
	if (size[0] < 1280) throw new Error(`Unexpected picture size: ${size}`);
	const line = read(tablet, 'document.querySelector(".status").innerText');
	if (!line.includes(`${size[0]} × ${size[1]}`) || !/gambar pertama \d+,\d detik/.test(line)) throw new Error(`Status line misses size or start time: ${line}`);
	const saved = read(tablet, `JSON.parse(localStorage.getItem('safar-camera-pilot'))`);
	if (saved.server !== camera || saved.name !== stream) throw new Error(`Address not remembered: ${JSON.stringify(saved)}`);

	// Still frame: shown with its size and offered for download.
	tablet('click', '.tools button');
	tablet('wait', '.tools img', '--timeout', '20000');
	const still = read(tablet, 'document.querySelector(".tools img").closest("section").innerText');
	if (!/\d+ × \d+, \d+ KB, diambil \d\d:\d\d:\d\d\.\d{3}/.test(still)) throw new Error(`Still frame details missing: ${still}`);
	if (!read(tablet, 'document.querySelector(".tools a.download")?.getAttribute("href")?.startsWith("blob:")')) throw new Error('No download link for the still frame');
	if (shots) tablet('screenshot', join(shots, 'uji-kamera-1280.png'));

	// A frozen camera server is noticed, and the page reconnects by itself when it returns.
	if (container) {
		docker('pause', container);
		paused = true;
		const frozenAt = Date.now();
		tablet('wait', '--fn', 'document.querySelector(".status strong")?.textContent !== "Tayangan berjalan"', '--timeout', '15000');
		const noticed = (Date.now() - frozenAt) / 1000;
		if (noticed > 6) throw new Error(`Frozen picture noticed after ${noticed} s`);
		docker('unpause', container);
		paused = false;
		tablet('wait', '--fn', 'document.querySelector(".status strong")?.textContent === "Tayangan berjalan"', '--timeout', '30000');
		console.log(`ok frozen picture noticed after ${noticed.toFixed(1)} s and the stream returned by itself`);
	}

	// Narrow screens: the page fits and the controls stack.
	for (const [width, height] of [['900', '700'], ['390', '844']]) {
		tablet('set', 'viewport', width, height);
		tablet('wait', '400');
		const scroll = Number(tablet('eval', 'document.documentElement.scrollWidth').trim());
		if (scroll > Number(width)) throw new Error(`Camera pilot overflows at ${width}px: ${scroll}`);
		if (shots) tablet('screenshot', '--full', join(shots, `uji-kamera-${width}.png`));
	}

	// Disconnecting stops the stream.
	tablet('set', 'viewport', '1280', '800');
	tablet('eval', '[...document.querySelectorAll("form.address button")].find((b) => b.textContent.trim() === "Putuskan").click()');
	tablet('wait', '--fn', 'document.querySelector(".status strong")?.textContent === "Belum tersambung"');
	if (read(tablet, 'document.querySelector("video").srcObject !== null')) throw new Error('The stream keeps playing after disconnecting');
	console.log(`Camera pilot UI passed: finance is refused, CS and the desk tablet open the page, a non-HTTPS LAN address is refused, the stream plays (${size[0]} × ${size[1]}) with its start time, the address is remembered, a still frame is shown and offered for download, ${container ? 'a frozen server is noticed and the stream returns by itself, ' : ''}900 and 390px fit, and disconnecting stops the stream.`);
} finally {
	if (paused) docker('unpause', container);
	for (const session of Object.values(sessions)) browser(session, 'close');
}
