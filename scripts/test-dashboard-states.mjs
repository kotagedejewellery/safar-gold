import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { waitForLoginHydration } from './ui-login-hydration.mjs';
const origin = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(origin.hostname)) throw Error('Loopback test server required');
const email = process.env.SAFAR_UI_TEST_EMAIL, password = process.env.SAFAR_UI_TEST_PASSWORD;
if (!email || !password) throw Error('Synthetic account required');
const session = `safar-dashboard-states-${randomUUID()}`;
function run(...args) { const r = spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, ...args], {encoding: 'utf8', windowsHide:true}); if (r.error || r.status) throw Error(`${args[0]}: ${r.error ?? r.stderr ?? r.stdout}`); return r.stdout; }
function ref(s,label) { const x=s.split('\n').find(l=>l.includes(label))?.match(/\bref=(e\d+)\]/); if(!x) throw Error(`Missing ${label}`); return `@${x[1]}`; }
try {
 run('open',new URL('/login',origin).href); waitForLoginHydration(run); let s=run('snapshot','-i');
 run('fill',ref(s,'textbox "Email"'),email); run('fill',ref(s,'textbox "Kata sandi"'),password); run('click',ref(s,'button "Masuk"')); run('wait','--url','**/admin');
 const mock={data:{adminActiveServices:{services:[],truncated:false},adminTransferSession:{ticket_id:'11111111-1111-4111-8111-111111111111',owner_id:'old',intake_version:1,owner_name:'CS contoh nama panjang',service_date:'2026-12-02',lane:'lm',number:42},adminTransferHistory:[{id:'1',actor_name:'Admin contoh',previous_owner_name:'Petugas lama',new_owner_name:'CS contoh nama panjang',created_at:'2026-12-02T08:00:00Z'}],adminTransferRecipient:{id:'new',name:'CS penerima contoh',email:'cs-contoh@example.test'},adminTodayQueueSummary:{service_date:'2026-12-03',captured_at:'2026-12-03T08:00:00Z',lanes:[{lane:'lm',total:9,waiting:2,called:4,absent:2,cancelled:1,sessions_opened:3},{lane:'perhiasan',total:12,waiting:8,called:3,absent:1,cancelled:0,sessions_opened:1}]},adminPendingInspectionSummary:{captured_at:'2026-12-03T08:00:00Z',lanes:[{lane:'lm',pending_notes:3,affected_sessions:2},{lane:'perhiasan',pending_notes:1,affected_sessions:1}]},adminInspectionConsentDrafts:[{id:'draft-test',body:'Redaksi sintetis panjang '.repeat(250),created_at:'2026-12-02T08:00:00Z',author:'Admin contoh'}],adminInspectionConsentPublication:null}};
 run('network','route','**/api/graphql','--body',JSON.stringify(mock));
 run('open',new URL('/admin',origin).href); run('wait','--text','Menunggu per jalur'); s=run('snapshot','-i');
 const bars=JSON.parse(run('eval', 'JSON.stringify(Array.from(document.querySelectorAll(".bar-track span"), e => e.style.width))')); const actual=typeof bars === 'string' ? JSON.parse(bars) : bars; if(actual.join(',') !== '25%,100%') throw Error('Nonzero lane bars are incorrect');
 const active=JSON.parse(run('eval', 'JSON.stringify({waiting:document.querySelector(".totals .attention strong")?.textContent,pending:document.querySelector(".pending-total.has-pending strong")?.textContent})')); const activeState=typeof active === 'string' ? JSON.parse(active) : active; if(activeState.waiting !== '10' || activeState.pending !== '4') throw Error('Nonzero dashboard totals or attention states are incorrect');
 run('wait','--text','Tidak ada pelayanan yang sedang berjalan.'); s=run('snapshot','-i');
 if(s.includes('Alihkan sesi CS') || s.includes('Naskah persetujuan')) throw Error('Dashboard should not hold admin tools');
 run('open',new URL('/admin/pengalihan-sesi',origin).href); run('wait','.transfer'); run('fill','.transfer input[type=date]','2026-12-02'); run('fill','.transfer input[type=number]','42'); s=run('snapshot','-i');
 run('click',ref(s,'button "Cari sesi"')); run('wait','--text','CS contoh nama panjang'); s=run('snapshot','-i');
 run('fill',ref(s,'textbox "Email CS penerima"'),'cs-contoh@example.test'); run('click',ref(s,'button "Cari CS"')); run('wait','--text','CS penerima contoh'); s=run('snapshot','-i');
 if (s.includes('button "Alihkan sesi" [disabled')) throw Error('Transfer should be enabled with distinct CS');
 run('click',ref(s,'button "Alihkan sesi"')); s=run('snapshot','-i'); if(!s.includes('heading "Konfirmasi tindakan"')) throw Error('Missing transfer confirmation');
 run('click',ref(s,'button "Batal"')); run('wait','--text','CS penerima contoh'); s=run('snapshot','-i');
 run('open',new URL('/admin/naskah-persetujuan',origin).href); run('wait','--text','Naskah yang ditetapkan'); s=run('snapshot','-i'); if(!s.includes('textbox "Naskah draf"')) throw Error('Draft form not found'); run('wait','--text','Redaksi sintetis panjang');
 mock.data.adminTodayQueueSummary.lanes.forEach(lane => { lane.waiting = 0; }); mock.data.adminPendingInspectionSummary.lanes.forEach(lane => { lane.pending_notes = 0; });
 run('network','unroute','**/api/graphql'); run('network','route','**/api/graphql','--body',JSON.stringify(mock)); run('open',new URL('/admin',origin).href); run('wait','--text','Tidak ada catatan tertunda.');
 const empty=JSON.parse(run('eval', 'JSON.stringify({waiting:document.querySelector(".totals .attention") !== null,pending:document.querySelector(".pending-total.has-pending") !== null,total:document.querySelector(".pending-total strong")?.textContent})')); const emptyState=typeof empty === 'string' ? JSON.parse(empty) : empty; if(emptyState.waiting || emptyState.pending || emptyState.total !== '0') throw Error('Empty dashboard attention states are incorrect'); s=run('snapshot','-i');
 run('network','unroute','**/api/graphql'); run('network','route','**/api/graphql','--abort');
 // With the connection gone, the 10-second refresh hides every panel's figures and offers a retry.
 run('wait','--text','Ringkasan pemeriksaan tidak dapat dimuat'); run('wait','--text','Ringkasan tidak dapat dimuat'); run('wait','--text','Pelayanan berjalan tidak dapat dimuat'); s=run('snapshot','-i'); if(!s.includes('button "Coba lagi"')) throw Error('Retry missing');
 const hidden=JSON.parse(run('eval','JSON.stringify(document.querySelector(".totals") === null && document.querySelector(".pending-total") === null)')); if ((typeof hidden === 'string' ? JSON.parse(hidden) : hidden) !== true) throw Error('Figures stay visible after a failed refresh');
 run('eval', `sessionStorage.setItem('safar-session-transfer-pending', JSON.stringify({id:'22222222-2222-4222-8222-222222222222',ticketId:'11111111-1111-4111-8111-111111111111',previousOwnerId:'old',newOwnerId:'new',expectedVersion:1}))`); run('open',new URL('/admin/pengalihan-sesi',origin).href); run('wait','--text','Hasil permintaan sebelumnya belum dipastikan'); s=run('snapshot','-i'); if(!s.includes('button "Periksa dan hentikan"')) throw Error('Pending transfer recovery missing');
 run('eval', `sessionStorage.setItem('safar-inspection-consent-draft-pending', JSON.stringify({id:'33333333-3333-4333-8333-333333333333',body:'Draf sintetis tertunda'}))`); run('open',new URL('/admin/naskah-persetujuan',origin).href); run('wait','--text','Hasil sebelumnya belum dipastikan. Coba simpan kembali'); s=run('snapshot','-i'); if(!s.includes('button "Coba simpan lagi"')) throw Error('Pending draft card should open itself'); run('eval', `sessionStorage.removeItem('safar-inspection-consent-draft-pending'); sessionStorage.removeItem('safar-session-transfer-pending')`);
 console.log('Dashboard states passed: synthetic queue, transfer search and cancel, draft page, error and retry, pending work shows on its page.');
} finally {try {run('close')} catch {}}
