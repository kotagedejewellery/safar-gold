import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const base = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(base.hostname)) throw new Error('Loopback test server required');
const { SAFAR_UI_KIOSK_EMAIL: email, SAFAR_UI_KIOSK_PASSWORD: password } = process.env;
if (!email || !password) throw new Error('Synthetic kiosk account required');
const session = `safar-kiosk-ui-${randomUUID()}`;
function run(...args) {
	const result = spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error || result.status) throw new Error(`${args[0]}: ${result.error ?? result.stderr ?? result.stdout}`);
	return result.stdout;
}
function ref(snapshot, label) {
	const match = snapshot.split('\n').find(line => line.includes(label))?.match(/\bref=(e\d+)\]/);
	if (!match) throw new Error(`Missing ${label}`);
	return `@${match[1]}`;
}
try {
	run('open', new URL('/login', base).href);
	waitForLoginHydration(run);
	let snapshot = run('snapshot', '-i');
	run('fill', ref(snapshot, 'textbox "Email"'), email);
	run('fill', ref(snapshot, 'textbox "Kata sandi"'), password);
	run('click', ref(snapshot, 'button "Masuk"'));
	try { run('wait', '--url', '**/kios'); }
	catch (error) {
		let state = 'unavailable';
		try { state = run('eval', 'JSON.stringify({path:location.pathname, message:document.querySelector("form [role=alert]")?.textContent ?? null})').trim(); } catch {}
		throw new Error(`Kiosk login did not reach /kios; page state: ${state}`, { cause: error });
	}
	run('wait', '--text', 'Logam Mulia');
	if (process.env.SAFAR_UI_WELCOME_SCREENSHOT) { run('set', 'viewport', '1366', '800'); run('screenshot', process.env.SAFAR_UI_WELCOME_SCREENSHOT); }
	run('press', 'Tab');
	if (!run('eval', 'document.activeElement?.textContent?.includes("Petugas")').includes('true')) throw new Error('Staff control is not reachable by keyboard');
	run('press', 'Tab');
	if (!run('eval', 'document.activeElement?.textContent?.includes("Logam Mulia")').includes('true')) throw new Error('First kiosk choice is not reachable by keyboard');
	snapshot = run('snapshot', '-i');
	run('click', ref(snapshot, 'button "Petugas"'));
	snapshot = run('snapshot', '-i');
	if (!snapshot.includes('Kata sandi kios')) throw new Error('Staff password prompt is missing');
	run('press', 'Escape');
	if (!run('eval', 'document.querySelector("dialog").open === false').includes('true')) throw new Error('Escape did not close staff dialog');
	for (const [width, height] of [[1440, 900], [768, 1024], [320, 640], [1024, 600]]) {
		run('set', 'viewport', String(width), String(height));
		const state = JSON.parse(run('eval', 'JSON.stringify({overflow:document.documentElement.scrollWidth > innerWidth,buttons:[...document.querySelectorAll(".choices button")].map(b => ({width:b.offsetWidth,height:b.offsetHeight}))})'));
		const geometry = typeof state === 'string' ? JSON.parse(state) : state;
		if (geometry.overflow || geometry.buttons.length !== 2 || geometry.buttons.some(b => b.width < 44 || b.height < 44)) throw new Error(`Kiosk choice layout failed at ${width}x${height}`);
	}
	run('network', 'route', '**/api/graphql', '--body', JSON.stringify({ data: { issueKioskTicket: { lane: 'lm', number: 12, service_date: '2026-12-03', status: 'waiting' } } }));
	snapshot = run('snapshot', '-i');
	run('click', ref(snapshot, 'button "Ambil nomor Jual Beli Logam Mulia"')); run('wait', '#call-name'); run('fill', '#call-name', 'Bu Uji'); run('press', 'Enter');
	run('wait', '--text', 'LM-012');
	snapshot = run('snapshot', '-i');
	run('click', ref(snapshot, 'button "Petugas"'));
	snapshot = run('snapshot', '-i');
	if (!run('eval', 'document.querySelector("dialog").textContent.includes("selesaikan atau pulihkan permintaan antrean") && !document.querySelector("#kiosk-password")').includes('true')) throw new Error('Staff logout was not blocked while ticket is active');
	run('press', 'Escape');
	run('wait', '--text', '3 Desember 2026');
	if (!run('eval', 'Boolean(document.querySelector(".print-help").compareDocumentPosition(document.querySelector(".actions")) & Node.DOCUMENT_POSITION_FOLLOWING)').includes('true')) throw new Error('Print guidance must precede ticket actions');
	for (const [width, height] of [[1366, 800], [1024, 600], [768, 1024]]) {
		run('set', 'viewport', String(width), String(height));
		const result = JSON.parse(run('eval', 'JSON.stringify({overflow:document.documentElement.scrollHeight > innerHeight || document.documentElement.scrollWidth > innerWidth,help:document.querySelector(".print-help").getBoundingClientRect().bottom,top:document.querySelector(".ticket-view").getBoundingClientRect().top - document.querySelector("header").getBoundingClientRect().bottom,bottom:innerHeight - document.querySelector(".ticket-view").getBoundingClientRect().bottom,buttons:[...document.querySelectorAll(".actions button")].map(b => ({height:b.offsetHeight,bottom:b.getBoundingClientRect().bottom}))})'));
		const geometry = typeof result === 'string' ? JSON.parse(result) : result;
		if (geometry.overflow || geometry.help > height || geometry.buttons.some(b => b.height < 44 || b.bottom > height)) throw new Error(`Ticket does not fit at ${width}x${height}`);
		if (Math.abs(geometry.top - geometry.bottom) > 2) throw new Error(`Ticket spacing is unbalanced at ${width}x${height}`);
	}
	run('set', 'viewport', '320', '400');
	run('eval', 'window.__originalInstruction = document.querySelector(".ticket-instruction span").textContent; document.querySelector(".ticket-instruction span").textContent = "Pesan pemeriksaan panjang. ".repeat(30)');
	if (!run('eval', 'document.documentElement.scrollHeight > innerHeight').includes('true')) throw new Error('Long content should remain scrollable on small screens');
	run('eval', 'document.querySelector(".ticket-instruction span").textContent = window.__originalInstruction');
	run('set', 'viewport', '1366', '800');
	if (process.env.SAFAR_UI_SCREENSHOT) run('screenshot', process.env.SAFAR_UI_SCREENSHOT);
	if (process.env.SAFAR_UI_PRINT_PDF) run('pdf', process.env.SAFAR_UI_PRINT_PDF);
	snapshot = run('snapshot', '-i');
	if (!snapshot.includes('button "Cetak nomor"') || !snapshot.includes('button "Selesai"')) throw new Error('Ticket actions missing');
	run('eval', 'window.print = () => { window.__safarPrintCalled = true; }');
	run('click', ref(snapshot, 'button "Cetak nomor"'));
	if (!run('eval', 'window.__safarPrintCalled === true').includes('true')) throw new Error('Print action did not invoke browser printing');
	snapshot = run('snapshot', '-i');
	run('network', 'route', '**/kios/request', '--abort');
	run('click', ref(snapshot, 'button "Selesai"'));
	run('wait', '--text', 'Penyelesaian belum dapat dipastikan');
	if (!run('eval', 'JSON.parse(localStorage.getItem("safar-kiosk-ticket-pending")).finishing === true').includes('true')) throw new Error('Uncertain completion was not saved');
	run('network', 'unroute', '**/kios/request');
	run('reload'); run('wait', '--text', 'Logam Mulia');
	if (!run('eval', 'localStorage.getItem("safar-kiosk-ticket-pending") === null').includes('true')) throw new Error('Uncertain completion was not recovered');
	run('network', 'unroute', '**/api/graphql');
	run('network', 'route', '**/api/graphql', '--abort');
	run('eval', 'window.__safarRequests = []; { const original = window.fetch; window.fetch = function(input, init) { if (String(input).endsWith("/api/graphql")) window.__safarRequests.push(JSON.parse(init.body).variables); return original.apply(this, arguments); }; }');
	snapshot = run('snapshot', '-i');
	run('click', ref(snapshot, 'button "Ambil nomor Perhiasan Buyback"')); run('wait', '#call-name'); run('fill', '#call-name', 'Bu Uji'); run('press', 'Enter');
	run('wait', '--text', 'Nomor belum dapat dipastikan');
	snapshot = run('snapshot', '-i');
	if (!snapshot.includes('Coba lagi · Perhiasan Buyback') || !snapshot.includes('button "Ambil nomor Jual Beli Logam Mulia" [disabled')) throw new Error('Retry or disabled alternate lane missing');
	if (!run('eval', 'document.querySelectorAll(".choice-action")[1].textContent.includes("Coba lagi")').includes('true')) throw new Error('Retry action does not say Coba lagi');
	const pendingBefore = run('eval', 'localStorage.getItem("safar-kiosk-ticket-pending")');
	snapshot = run('snapshot', '-i'); run('click', ref(snapshot, 'button "Petugas"'));
	if (!run('eval', 'document.querySelector("dialog").textContent.includes("selesaikan atau pulihkan permintaan antrean") && !document.querySelector("#kiosk-password")').includes('true')) throw new Error('Staff logout was not blocked while request is uncertain');
	run('press', 'Escape');
	if (run('eval', 'localStorage.getItem("safar-kiosk-ticket-pending")') !== pendingBefore) throw new Error('Staff dialog changed pending request');
	snapshot = run('snapshot', '-i');
	run('network', 'unroute', '**/api/graphql');
	run('network', 'route', '**/api/graphql', '--body', JSON.stringify({ data: { issueKioskTicket: { lane: 'perhiasan', number: 7, service_date: '2026-12-03', status: 'called' } } }));
	run('click', ref(snapshot, 'button "Coba lagi · Perhiasan Buyback"'));
	run('wait', '--text', 'P-007');
	run('wait', '--text', 'Nomor ini sudah dipanggil.');
	if (run('eval', 'localStorage.getItem("safar-kiosk-ticket-pending")') !== pendingBefore) throw new Error('Retry changed the pending request');
	const sent = JSON.parse(run('eval', 'JSON.stringify(window.__safarRequests)')); const requests = typeof sent === 'string' ? JSON.parse(sent) : sent;
	if (requests.length !== 2 || requests[0].id !== requests[1].id || requests[0].lane !== 'perhiasan' || requests[1].lane !== 'perhiasan') throw new Error('Retry did not reuse the original request');
	run('eval', '{ const original = window.fetch; window.fetch = async function(input, init) { if (String(input).endsWith("/kios/request")) await new Promise(resolve => setTimeout(resolve, 1000)); return original.apply(this, arguments); }; }');
	snapshot = run('snapshot', '-i'); run('click', ref(snapshot, 'button "Selesai"')); run('wait', '--text', 'Ambil nomor antrean');
	for (const status of ['absent', 'cancelled']) {
		run('network', 'unroute', '**/api/graphql');
		run('network', 'route', '**/api/graphql', '--body', JSON.stringify({ data: { issueKioskTicket: { lane: 'lm', number: 12, service_date: '2026-12-03', status } } }));
		snapshot = run('snapshot', '-i'); run('click', ref(snapshot, 'button "Ambil nomor Jual Beli Logam Mulia"')); run('wait', '#call-name'); run('fill', '#call-name', 'Bu Uji'); run('press', 'Enter');
		run('wait', '--text', 'Nomor ini tidak lagi aktif.'); snapshot = run('snapshot', '-i');
		if (!snapshot.includes('button "Cetak nomor" [disabled')) throw new Error(`${status} ticket can be printed`);
		if (!run('eval', 'document.querySelector(".ticket-instruction svg") === null').includes('true')) throw new Error(`${status} ticket displays a printer icon`);
		if (run('eval', 'document.querySelector(".print-help").textContent.includes("cetak lagi")').includes('true')) throw new Error(`${status} ticket suggests reprinting`);
		run('click', ref(snapshot, 'button "Selesai"')); run('wait', '--text', 'Ambil nomor antrean');
	}
	run('network', 'route', '**/kios/state', '--abort'); run('wait', '--text', 'Koneksi terputus');
	run('network', 'unroute', '**/kios/state'); run('network', 'route', '**/kios/state', '--body', JSON.stringify({ active: false })); run('wait', '--text', 'Kios tidak aktif');
	run('network', 'unroute', '**/kios/state'); run('wait', '--text', 'Logam Mulia');
	snapshot = run('snapshot', '-i'); run('click', ref(snapshot, 'button "Petugas"'));
	run('network', 'route', '**/api/auth/kiosk-sign-out', '--abort');
	snapshot = run('snapshot', '-i'); run('fill', ref(snapshot, 'textbox "Kata sandi kios"'), password);
	snapshot = run('snapshot', '-i'); run('click', ref(snapshot, 'button "Keluar dari kios"'));
	run('wait', '--text', 'Koneksi belum dapat dipastikan');
	if (!run('eval', 'document.querySelector("#kiosk-password").value === ""').includes('true')) throw new Error('Password retained after failed logout');
	run('network', 'unroute', '**/api/auth/kiosk-sign-out');
	snapshot = run('snapshot', '-i'); run('fill', ref(snapshot, 'textbox "Kata sandi kios"'), 'incorrect-password');
	snapshot = run('snapshot', '-i'); run('click', ref(snapshot, 'button "Keluar dari kios"'));
	run('wait', '--text', 'Kata sandi tidak sesuai');
	snapshot = run('snapshot', '-i'); run('fill', ref(snapshot, 'textbox "Kata sandi kios"'), password);
	snapshot = run('snapshot', '-i'); run('click', ref(snapshot, 'button "Keluar dari kios"'));
	run('wait', '--url', '**/login');
	waitForLoginHydration(run);
	snapshot = run('snapshot', '-i'); run('fill', ref(snapshot, 'textbox "Email"'), email); run('fill', ref(snapshot, 'textbox "Kata sandi"'), password);
	run('click', ref(snapshot, 'button "Masuk"')); run('wait', '--url', '**/kios'); run('wait', '--text', 'Logam Mulia');
	run('network', 'route', '**/kios/state', '--body', JSON.stringify({ active: true, pending: { id: randomUUID(), lane: 'lm', number: 42, service_date: '2000-01-01', previous_day: true } }));
	run('reload'); run('wait', '--text', 'Nomor ini dari hari sebelumnya');
	snapshot = run('snapshot', '-i');
	if (!snapshot.includes('button "Cetak nomor" [disabled')) throw new Error('Previous-day ticket should not be printable');
	if (run('eval', 'document.querySelector(".print-help").textContent.includes("cetak lagi")').includes('true')) throw new Error('Previous-day ticket suggests reprinting');
	run('click', ref(snapshot, 'button "Selesai"')); run('wait', '--text', 'Ambil nomor antrean');
	run('network', 'unroute', '**/kios/state');
	run('network', 'unroute', '**/api/graphql'); run('network', 'route', '**/api/graphql', '--abort');
	snapshot = run('snapshot', '-i'); run('click', ref(snapshot, 'button "Ambil nomor Jual Beli Logam Mulia"')); run('wait', '#call-name'); run('fill', '#call-name', 'Bu Uji'); run('press', 'Enter');
	run('wait', '--text', 'Nomor belum dapat dipastikan');
	const stored = JSON.parse(run('eval', 'localStorage.getItem("safar-kiosk-ticket-pending")'));
	const request = typeof stored === 'string' ? JSON.parse(stored) : stored;
	run('network', 'route', '**/kios/state', '--body', JSON.stringify({ active: true, pending: { id: request.id, lane: 'lm', number: 43, service_date: '2000-01-01', previous_day: true } }));
	run('wait', '--text', 'Nomor ini dari hari sebelumnya');
	snapshot = run('snapshot', '-i'); run('click', ref(snapshot, 'button "Selesai"')); run('wait', '--text', 'Ambil nomor antrean');
	run('network', 'unroute', '**/kios/state'); run('network', 'unroute', '**/api/graphql');
	console.log('Kiosk UI passed: responsive choices, two lanes, ticket states, retry, connection recovery and print action.');
} finally { try { run('close'); } catch {} }
