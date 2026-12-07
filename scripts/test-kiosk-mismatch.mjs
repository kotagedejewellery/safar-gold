import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { waitForLoginHydration } from './ui-login-hydration.mjs';
const base = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4181');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(base.hostname)) throw new Error('Loopback server required');
const { SAFAR_UI_KIOSK_EMAIL: email, SAFAR_UI_KIOSK_PASSWORD: password } = process.env;
if (!email?.endsWith('@example.test') || !password) throw new Error('Synthetic kiosk account required');
const session = `safar-mismatch-${randomUUID()}`;
function run(...args) { const r = spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, ...args], { encoding: 'utf8', windowsHide: true }); if (r.error || r.status) throw Error(`${args[0]}: ${r.error ?? r.stderr ?? r.stdout}`); return r.stdout; }
function ref(s, text) { const match = s.split('\n').find(line => line.includes(text))?.match(/\bref=(e\d+)\]/); if (!match) throw Error(`Missing ${text}`); return `@${match[1]}`; }
try {
 run('open', new URL('/login', base).href); waitForLoginHydration(run); let snap = run('snapshot', '-i');
 run('fill', ref(snap, 'textbox "Email"'), email); run('fill', ref(snap, 'textbox "Kata sandi"'), password); run('click', ref(snap, 'button "Masuk"'));
 run('wait', '--url', '**/kios'); run('wait', '--text', 'Ambil nomor antrean'); run('snapshot', '-i');
 const local = { id: randomUUID(), lane: 'lm' };
 const server = { id: randomUUID(), lane: 'perhiasan', number: 7, service_date: '2026-12-04', previous_day: false };
 run('network', 'route', '**/kios/state', '--body', JSON.stringify({active:true,pending:server}));
 run('eval', `localStorage.setItem('safar-kiosk-ticket-pending', ${JSON.stringify(JSON.stringify(local))})`);
 run('reload'); run('wait', '--text', 'Permintaan kios tidak sesuai'); run('snapshot', '-i');
 if (!run('eval', `localStorage.getItem('safar-kiosk-ticket-pending') === ${JSON.stringify(JSON.stringify(local))}`).includes('true')) throw Error('Local request was changed');
 console.log('Mismatch reproduced: distinct local and server requests leave the kiosk blocked, with the local request preserved.');
} finally { try { run('close'); } catch {} }
