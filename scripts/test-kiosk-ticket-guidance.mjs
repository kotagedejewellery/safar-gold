import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { waitForLoginHydration } from './ui-login-hydration.mjs';
const base = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4181');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(base.hostname)) throw Error('Loopback server required');
const { SAFAR_UI_KIOSK_EMAIL: email, SAFAR_UI_KIOSK_PASSWORD: password } = process.env;
if (!email?.endsWith('@example.test') || !password) throw Error('Synthetic kiosk account required');
const session = `safar-kiosk-layout-${randomUUID()}`;
function run(...args) { const r = spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, ...args], { encoding: 'utf8', windowsHide: true }); if (r.error || r.status) throw Error(`${args[0]}: ${r.error ?? r.stderr ?? r.stdout}`); return r.stdout; }
function ref(snapshot, label) { const m = snapshot.split('\n').find(line => line.includes(label))?.match(/\bref=(e\d+)\]/); if (!m) throw Error(`Missing ${label}`); return `@${m[1]}`; }
function check(expr, message) { if (!run('eval', expr).includes('true')) throw Error(message); }
try {
 run('open', new URL('/login', base).href); waitForLoginHydration(run); let snap = run('snapshot', '-i');
 run('fill', ref(snap, 'textbox "Email"'), email); run('fill', ref(snap, 'textbox "Kata sandi"'), password); run('click', ref(snap, 'button "Masuk"'));
 run('wait', '--url', '**/kios'); run('wait', '--text', 'Ambil nomor antrean'); run('snapshot', '-i');
 check('!!document.querySelector(".staff-button svg[aria-hidden=true]") && document.querySelectorAll(".choice-action svg[aria-hidden=true]").length === 2', 'Accessible service icons missing');
 check('Array.from(document.querySelectorAll(".choice-image img")).length === 2 && Array.from(document.querySelectorAll(".choice-image img")).every(img => img.complete && img.naturalWidth > 0)', 'Service images did not load');
 check('Array.from(document.querySelectorAll(".choice-image img")).every(img => { const r = img.getBoundingClientRect(), p = img.parentElement.getBoundingClientRect(); return r.left >= p.left && r.right <= p.right && r.top >= p.top && r.bottom <= p.bottom; })', 'Service image overlaps its card content');
 for (const [w,h] of [[1366,800],[768,1024],[320,640]]) { run('set', 'viewport', String(w), String(h)); check('Array.from(document.querySelectorAll(".choice-image img")).every(img => { const r = img.getBoundingClientRect(), p = img.parentElement.getBoundingClientRect(); return r.left >= p.left && r.right <= p.right && r.top >= p.top && r.bottom <= p.bottom && img.naturalWidth > 0; }) && document.documentElement.scrollWidth <= innerWidth', `Service image layout failed at ${w}x${h}`); }
 if (process.env.SAFAR_UI_SCREENSHOT_DIR) { run('set', 'viewport', '1366', '800'); run('screenshot', `${process.env.SAFAR_UI_SCREENSHOT_DIR}/safar-kiosk-choice.png`); }
 run('network', 'route', '**/api/graphql', '--body', JSON.stringify({data:{issueKioskTicket:{lane:'lm',number:12,service_date:'2026-12-04',status:'waiting'}}}));
 run('network', 'route', '**/kios/request', '--body', '{}');
 snap = run('snapshot', '-i'); run('click', ref(snap, 'button "Ambil nomor Jual Beli Logam Mulia"')); run('wait', '#call-name'); run('fill', '#call-name', 'Bu Uji'); run('press', 'Enter'); run('wait', '--text', 'LM-012'); snap = run('snapshot', '-i');
 if (process.env.SAFAR_UI_SCREENSHOT_DIR) run('screenshot', `${process.env.SAFAR_UI_SCREENSHOT_DIR}/safar-kiosk-ticket.png`);
 check('document.querySelectorAll(".actions button svg[aria-hidden=true]").length === 2', 'Ticket action icons missing');
 check('document.querySelector(".print-help")?.textContent.includes("Tekan Selesai untuk kembali ke layar awal")', 'Missing explanation of Selesai');
 check('document.querySelector(".print-help")?.textContent.includes("cetak lagi")', 'Print recovery guidance is missing');
 for (const [w,h] of [[1366,800],[768,1024],[1024,600]]) { run('set','viewport',String(w),String(h)); check('document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight && document.querySelector(".print-help").getBoundingClientRect().bottom <= innerHeight', `Ticket overflow at ${w}x${h}`); }
 run('eval', 'window.print = () => { window.__printCalls = (window.__printCalls || 0) + 1; }'); snap = run('snapshot', '-i'); run('click',ref(snap,'button "Cetak nomor"')); snap = run('snapshot', '-i'); run('click',ref(snap,'button "Cetak nomor"'));
 check('window.__printCalls === 2 && document.querySelector(".number").textContent === "LM-012"', 'Reprinting changed the ticket');
 snap = run('snapshot', '-i'); run('click',ref(snap,'button "Selesai"')); run('wait','--text','Ambil nomor antrean'); run('snapshot','-i');
 run('network', 'unroute', '**/api/graphql'); run('network', 'route', '**/api/graphql', '--body', JSON.stringify({data:{issueKioskTicket:{lane:'perhiasan',number:7,service_date:'2026-12-04',status:'waiting'}}}));
 snap = run('snapshot', '-i'); run('click', ref(snap, 'button "Ambil nomor Perhiasan Buyback"')); run('wait', '#call-name'); run('fill', '#call-name', 'Bu Uji'); run('press', 'Enter'); run('wait', '--text', 'P-007'); run('snapshot', '-i');
 check('document.querySelector(".ticket-lane").textContent === "Perhiasan Buyback"', 'Wrong lane on second ticket');
 console.log('Kiosk ticket passed: guidance, responsive layout, reprint and return to start.');
} finally { try { run('close'); } catch {} }
