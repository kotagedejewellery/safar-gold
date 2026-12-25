import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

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
	waitForLoginHydration(run);
	let snapshot = run('snapshot', '-i');
	run('fill', ref(snapshot, 'textbox "Email"'), email);
	run('fill', ref(snapshot, 'textbox "Kata sandi"'), password);
	run('click', ref(snapshot, 'button "Masuk"'));
	run('wait', '--url', '**/admin');
	run('set', 'viewport', '1200', '900');
	run('open', new URL('/admin/antrean', base).href);
	run('wait', '#pemeriksaan-tertunda button:not(:disabled)');
	// Antrean opens its Pelayanan group (Antrean, Pengalihan sesi) in the full menu; the group button folds it and keeps focus.
	snapshot = run('snapshot', '-i');
	if (!snapshot.includes('link "Pengalihan sesi"')) throw new Error('Pelayanan submenu should list Pengalihan sesi');
	const evalJson = (code) => { const value = JSON.parse(run('eval', `JSON.stringify(${code})`)); return typeof value === 'string' ? JSON.parse(value) : value; };
	if (evalJson('document.querySelector("aside").getBoundingClientRect().width') !== 264) throw new Error('Full menu should be 264px wide');
	run('click', ref(snapshot, 'button "Pelayanan"'));
	snapshot = run('snapshot', '-i');
	if (snapshot.includes('link "Pengalihan sesi"')) throw new Error('Pelayanan group did not fold');
	if (run('eval', 'document.activeElement.dataset.group').trim().replaceAll('"', '') !== 'Pelayanan') throw new Error('Folding a group should keep focus on its button');
	// Icon mode: a 76px card, the queue gets its two columns back, and a group opens as a flyout beside the card.
	run('click', ref(snapshot, 'button "Ciutkan menu"'));
	if (evalJson('document.querySelector("aside").getBoundingClientRect().width') !== 76) throw new Error('Icon mode should be 76px wide');
	let layout = run('eval', 'getComputedStyle(document.querySelector(\'.page-grid\')).gridTemplateColumns');
	if (layout.trim().replaceAll('"', '').split(/\s+/).length !== 2) throw new Error('Queue should have two columns in icon mode');
	snapshot = run('snapshot', '-i');
	if (snapshot.includes('link "Pengalihan sesi"')) throw new Error('Icon mode should not open a flyout by itself');
	run('click', ref(snapshot, 'button "Barang & harga"'));
	snapshot = run('snapshot', '-i');
	if (!snapshot.includes('link "Harga acuan"')) throw new Error('Icon mode flyout did not open');
	run('hover', ref(snapshot, 'link "Dashboard"'));
	const flyout = evalJson('(() => { const card = document.querySelector(".rail").getBoundingClientRect(), panel = document.querySelector(".subpanel").getBoundingClientRect(); return { gap: panel.left - card.right, right: panel.right, inner: innerWidth, active: document.querySelectorAll(".sub-link[aria-current=page]").length, tooltip: getComputedStyle(document.querySelector("a[aria-label=Dashboard] .nav-label")).visibility, row: document.querySelector(".sub-link").offsetHeight }; })()');
	if (flyout.gap < 4 || flyout.right > flyout.inner || flyout.active !== 0 || flyout.tooltip !== 'visible' || flyout.row < 40) throw new Error(`Icon mode flyout or tooltip failed: ${JSON.stringify(flyout)}`);
	run('press', 'Escape');
	snapshot = run('snapshot', '-i');
	if (snapshot.includes('link "Harga acuan"')) throw new Error('Escape did not close the flyout');
	if (run('eval', 'document.activeElement.dataset.group').trim().replaceAll('"', '') !== 'Barang & harga') throw new Error('Closing the flyout should return focus to its group button');
	// The choice is kept on this device.
	run('open', new URL('/admin/antrean', base).href);
	run('wait', '#pemeriksaan-tertunda button:not(:disabled)');
	if (evalJson('document.querySelector("aside").getBoundingClientRect().width') !== 76) throw new Error('Icon mode was not kept after reload');
	snapshot = run('snapshot', '-i');
	run('click', ref(snapshot, 'button "Lebarkan menu"'));
	if (evalJson('document.querySelector("aside").getBoundingClientRect().width') !== 264) throw new Error('Lebarkan menu did not restore the full menu');
	layout = run('eval', 'getComputedStyle(document.querySelector(\'.page-grid\')).gridTemplateColumns');
	if (layout.trim().replaceAll('"', '').split(/\s+/).length !== 1) throw new Error('Queue should use one column beside the full menu at 1200px');
	run('open', new URL('/admin', base).href);
	run('set', 'viewport', '1000', '900');
	snapshot = run('snapshot');
	if (snapshot.includes('Tindakan admin') || snapshot.includes('Ubah kata sandi')) throw new Error('Dashboard should no longer hold admin tools or the password form');
	run('set', 'viewport', '1440', '900');
	snapshot = run('snapshot', '-i');
	run('click', ref(snapshot, 'button "Barang & harga"'));
	snapshot = run('snapshot', '-i');
	run('click', ref(snapshot, 'link "Harga acuan"'));
	run('wait', '--url', '**/admin/harga');
	snapshot = run('snapshot', '-i');
	if (!snapshot.includes('link "Stok"')) throw new Error('Submenu did not persist after navigation');
	run('open', new URL('/admin/stok', base).href);
	snapshot = run('snapshot', '-i');
	if (!snapshot.includes('link "Harga acuan"')) throw new Error('Direct route did not expand its submenu');
	run('click', ref(snapshot, 'link "Harga acuan"'));
	run('wait', '--url', '**/admin/harga');
	run('open', new URL('/admin', base).href);
	run('snapshot', '-i');
	run('scroll', 'down', '600');
	// After scrolling: the header stays 12px from the top, the sticky rail still covers the screen (up to the shell's
	// 12px margin), and its first menu button is still on screen.
	const sticky = JSON.parse(run('eval', 'JSON.stringify({scroll: scrollY, top: document.querySelector(".topbar").getBoundingClientRect().top, railTop: document.querySelector(".rail").getBoundingClientRect().top, railBottom: document.querySelector(".rail").getBoundingClientRect().bottom, button: document.querySelector(".rail-control").getBoundingClientRect().top, inner: innerHeight, overflow: document.documentElement.scrollWidth > innerWidth})'));
	const geometry = typeof sticky === 'string' ? JSON.parse(sticky) : sticky;
	if (geometry.scroll < 100 || Math.abs(geometry.top - 12) > 1 || geometry.railTop > 12 || geometry.railBottom < geometry.inner - 13 || geometry.button < 0 || geometry.button > geometry.inner || geometry.overflow) throw new Error(`Sticky header or full-height sidebar geometry failed: ${JSON.stringify(geometry)}`);
	run('open', new URL('/admin/harga', base).href);
	run('wait', '.input-cell input[required]');
	// The first "Harga baru" field (the jewelry buyback base) holds the last published base price, or the sheet's example before the first publication.
	const original = JSON.parse(run('eval', `document.querySelector('.input-cell input[required]').value`).trim());
	snapshot = run('snapshot', '-i');
	run('fill', ref(snapshot, 'textbox "Harga baru"'), '1234567');
	run('click', ref(snapshot, 'link "Dashboard"'));
	const blocked = browser('snapshot', '-i');
	if (!blocked.output.includes('Ada isian yang belum disimpan')) throw new Error('Unsaved price did not trigger a confirmation');
	run('dialog', 'dismiss');
	snapshot = run('snapshot', '-i');
	// The field shows the amount grouped by thousands once typed.
	if (!snapshot.includes('1.234.567')) throw new Error('Unsaved price was lost after cancelling navigation');
	run('fill', ref(snapshot, 'textbox "Harga baru"'), original);
	run('set', 'viewport', '768', '1024');
	snapshot = run('snapshot', '-i');
	run('click', ref(snapshot, 'button "Buka menu"'));
	snapshot = run('snapshot', '-i');
	if (!snapshot.includes('button "Tutup menu"')) throw new Error('Tablet menu did not open');
	run('click', ref(snapshot, 'button "Barang & harga"'));
	snapshot = run('snapshot', '-i');
	if (snapshot.includes('link "Stok"')) throw new Error('Tablet submenu did not collapse');
	run('click', ref(snapshot, 'button "Barang & harga"'));
	snapshot = run('snapshot', '-i');
	if (!snapshot.includes('link "Stok"')) throw new Error('Tablet submenu did not expand');
	run('press', 'Escape');
	snapshot = run('snapshot', '-i');
	if (!snapshot.includes('button "Buka menu" [expanded=false')) throw new Error('Escape did not close tablet menu');
	run('click', ref(snapshot, 'DisclosureTriangle "Menu akun'));
	snapshot = run('snapshot', '-i');
	run('click', ref(snapshot, 'button "Keluar"'));
	snapshot = run('snapshot', '-i');
	if (!snapshot.includes('heading "Keluar dari Safar Gold?"')) throw new Error('Logout confirmation did not open');
	run('click', ref(snapshot, 'button "Batal"'));
	snapshot = run('snapshot', '-i');
	if (!snapshot.includes('heading "Harga acuan"')) throw new Error('Cancelling logout did not preserve the page');
	run('click', ref(snapshot, 'DisclosureTriangle "Menu akun'));
	snapshot = run('snapshot', '-i');
	run('click', ref(snapshot, 'link "Akun saya"'));
	run('wait', '--url', '**/admin/akun');
	snapshot = run('snapshot', '-i');
	if (!snapshot.includes('textbox "Kata sandi saat ini"')) throw new Error('Password form did not open from account menu');
	run('open', new URL('/admin#keamanan', base).href);
	run('wait', '--url', '**/admin/akun');
	snapshot = run('snapshot', '-i');
	if (!snapshot.includes('textbox "Kata sandi saat ini"')) throw new Error('Old password link did not redirect to Akun saya');
	run('set', 'viewport', '1024', '600');
	snapshot = run('snapshot', '-i');
	run('click', ref(snapshot, 'button "Buka menu"'));
	snapshot = run('snapshot', '-i');
	run('click', ref(snapshot, 'button "Barang & harga"'));
	snapshot = run('snapshot', '-i');
	if (!snapshot.includes('link "Harga acuan"')) throw new Error('Short viewport navigation is inaccessible');
	run('press', 'Escape');
	snapshot = run('snapshot', '-i');
	if (!snapshot.includes('button "Buka menu" [expanded=false')) throw new Error('Short viewport drawer did not close');
	for (const [width, height] of [[1440, 900], [768, 1024]]) {
		run('set', 'viewport', String(width), String(height));
		for (const path of ['/admin/antrean', '/admin/users', '/admin/meja', '/admin/pengalihan-sesi', '/admin/naskah-persetujuan', '/admin/akun', '/admin/harga', '/admin/stok', '/admin/video']) {
			run('open', new URL(path, base).href);
			run('wait', '.admin-workspace h1');
			const raw = JSON.parse(run('eval', 'JSON.stringify({panel:!!document.querySelector(".admin-workspace :is(.page-panel, .dashboard-tool, .table-wrap)"),overflow:document.documentElement.scrollWidth > innerWidth,heading:getComputedStyle(document.querySelector(".admin-workspace h1")).color})'));
			const result = typeof raw === 'string' ? JSON.parse(raw) : raw;
			if (!result.panel || result.overflow || result.heading !== 'rgb(24, 35, 50)') throw new Error(`Admin workspace layout failed at ${path} (${width}px)`);
		}
	}
	console.log('Admin UI passed: full menu with tree submenus, icon mode with flyout, kept menu choice, direct route, sticky header, full-height menu card, unsaved price, tablet accordion, Escape, cancelled logout, account page and moved admin pages.');
} finally {
	browser('close');
}
