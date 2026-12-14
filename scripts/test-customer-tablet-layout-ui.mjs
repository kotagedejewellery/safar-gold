// Browser test of the desk tablet's layout: a tighter header on short screens, questions first with the summary and
// items folded behind one button, a split signing card with a scroll box for long texts, hints under unavailable
// buttons, values kept with their units, the step caption on portrait tablets and the offline screen's last update.
// The tablet's state poll is answered by the browser, so no service is read or changed; no form is sent.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const base = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(base.hostname)) throw new Error('Loopback test server required');
const { SAFAR_UI_TABLET_EMAIL: email, SAFAR_UI_TABLET_PASSWORD: password } = process.env;
if (!email?.endsWith('@example.test') || !password) throw new Error('Synthetic tablet account required');
const session = `safar-customer-layout-${randomUUID()}`;
function run(...args) {
	const result = spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error || result.status) throw new Error(`${args[0]}: ${result.error ?? result.stderr ?? result.stdout}`);
	return result.stdout;
}
function ref(snapshot, label) {
	const match = snapshot.split('\n').find((line) => line.includes(label))?.match(/\bref=(e\d+)\]/);
	if (!match) throw new Error(`Missing ${label}`);
	return `@${match[1]}`;
}
const read = (expression) => JSON.parse(JSON.parse(run('eval', `JSON.stringify(${expression})`).trim()));
const check = (expression, message) => { if (read(`Boolean(${expression})`) !== true) throw new Error(message); };
const unroute = () => { try { run('network', 'unroute', '**/pelanggan/state'); } catch { /* none yet */ } };
// Answers the next polls with this state and waits for the page to show it.
function show(state, text) {
	unroute(); run('network', 'route', '**/pelanggan/state', '--body', JSON.stringify(state));
	run('wait', '--text', text); run('wait', '400');
}
const recorded = (phase, kind, extra = {}) => ({ phase, kind, status: 'recorded', weight_grams: null, purity_percent: null, customer_result: null, ...extra });
const items = [
	{ description: 'Kalung uji tata letak', photos: [], inspections: [recorded('initial', 'magnet', { customer_result: 'Tidak menempel' }), recorded('initial', 'weight', { weight_grams: '12.45' }), recorded('initial', 'xrf', { purity_percent: '91.6' }), recorded('validation', 'weight', { weight_grams: '12.44' })] },
	{ description: 'Cincin uji tata letak', photos: [], inspections: [] }
];
const service = { desk_label: 'Meja 1', cs_name: 'CS Uji', lane: 'perhiasan', number: 14, service_date: '2026-12-14', service_stage: 'inspection', agreed: false, transaction_intent: 'customer_sells', item_count: 2, items, draft_order: null, inspection_consent_request: null, customer_confirmation: null, sale_agreement: null, device: null };
const akad = Array(8).fill('Dengan ini saya menjual barang tersebut kepada Safar Gold dengan harga yang tercantum dan menerima pembayaran ke rekening di atas.').join('\n\n');
const agreement = { id: 'layout-agreement', intent: 'customer_sells', version: 1, total_rupiah: '20150000', items: [{ description: 'Kalung uji tata letak', amount_rupiah: '19350000', inspections: items[0].inspections }, { description: 'Cincin uji tata letak', amount_rupiah: '800000', inspections: [] }], akad, declaration: 'Saya menyatakan barang ini milik saya sendiri.', decision: null, payout: { bank: 'BCA', account: '1234567890', name: 'Pelanggan Uji' } };
try {
	run('open', 'about:blank');
	run('set', 'viewport', '1280', '800');
	// The poll is answered by the browser from the start, so the tablet never reads a real service.
	unroute(); run('network', 'route', '**/pelanggan/state', '--body', 'null');
	run('open', new URL('/login', base).href); waitForLoginHydration(run);
	const snapshot = run('snapshot', '-i');
	run('fill', ref(snapshot, 'textbox "Email"'), email); run('fill', ref(snapshot, 'textbox "Kata sandi"'), password);
	run('click', ref(snapshot, 'button "Masuk"')); run('wait', '--url', '**/pelanggan');

	// A question: the header stays under 200px on a 1280x800 tablet, the summary and items fold behind one button.
	show({ ...service, customer_confirmation: { id: 'layout-confirm', status: 'open', name: 'Pelanggan Uji', phone: '0812-0000-0000', nik_masked: null, wording: 'Saya bersedia dihubungi melalui WhatsApp.' } }, 'Periksa data Anda');
	check('document.querySelector("header").getBoundingClientRect().height <= 200', `Header too tall at 1280x800: ${read('document.querySelector("header").getBoundingClientRect().height')}`);
	check('document.querySelector("#confirm-hint")?.textContent === "Pilih salah satu jawaban di atas untuk mengirim." && document.querySelector(".send").getAttribute("aria-describedby") === "confirm-hint"', 'Unavailable send button not explained');
	check('document.querySelector("#service-context").hidden && document.querySelector(".context-toggle").getAttribute("aria-expanded") === "false"', 'Summary and items not folded while a question waits');
	run('click', '.context-toggle');
	check('!document.querySelector("#service-context").hidden && document.querySelector(".context-toggle").getAttribute("aria-expanded") === "true" && document.querySelector(".items").getBoundingClientRect().height > 0', 'Fold button does not open the summary and items');
	run('set', 'viewport', '1024', '600'); run('wait', '400');
	check('document.querySelector("header").getBoundingClientRect().height <= 190', `Header too tall at 1024x600: ${read('document.querySelector("header").getBoundingClientRect().height')}`);
	check('document.documentElement.scrollWidth <= 1024', 'Horizontal overflow at 1024x600');
	run('set', 'viewport', '1280', '800');

	// The agreement: text and signing side by side, the long akad in a scroll box, the decision in view while scrolling.
	show({ ...service, service_stage: 'review', sale_agreement: agreement }, 'Persetujuan transaksi');
	check('getComputedStyle(document.querySelector(".agreement")).display === "grid" && getComputedStyle(document.querySelector(".agreement .ask-act")).position === "sticky"', 'Agreement not split with a sticky signing column');
	check('document.querySelector(".agreement .reading").dataset.overflow === "more" && document.querySelector(".agreement .reading").tabIndex === 0 && getComputedStyle(document.querySelector(".agreement .read-more")).display === "block"', 'Long akad not in a scroll box with its note');
	run('eval', 'const box = document.querySelector(".agreement .reading"); box.scrollTop = box.scrollHeight; true'); run('wait', '300');
	check('getComputedStyle(document.querySelector(".agreement .read-more")).display === "none"', 'Scroll note stays after reading to the end');
	check('document.querySelector("#agreement-hint")?.textContent.startsWith("Centang pernyataan dan bubuhkan tanda tangan")', 'Unavailable agree button not explained');
	run('click', '.declare input'); run('wait', '200');
	check('document.querySelector("#agreement-hint")?.textContent.startsWith("Bubuhkan tanda tangan")', 'Hint does not follow the declaration tick');
	run('eval', 'window.scrollTo(0, 400); true'); run('wait', '500');
	check('[...document.querySelectorAll(".agreement .decisions button")].every((b) => { const r = b.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })', 'Decision buttons leave the screen while the customer scrolls');
	run('eval', 'window.scrollTo(0, 0); true');

	// Portrait tablet: the step caption replaces the six names; values keep their units; no overflow.
	run('set', 'viewport', '800', '1280');
	show(service, 'CS sedang memeriksa');
	check('getComputedStyle(document.querySelector(".stage-caption")).display === "block" && document.querySelector(".stage-caption").textContent.includes("Tahap 2 dari 6: Pemeriksaan")', 'Portrait step caption missing');
	check('[...document.querySelectorAll(".recheck")].some((r) => r.textContent === "divalidasi\\u00a012,44\\u00a0gram")', 'Validated weight may break inside its value');
	check('document.documentElement.scrollWidth <= 800', 'Horizontal overflow at 800x1280');
	check('!document.querySelector(".context-toggle") && !document.querySelector("#service-context").hidden', 'Summary folded without a question');
	run('set', 'viewport', '1280', '800');

	// The review: the send button says why it waits.
	show({ review: { ticket_id: 'layout-review', lane: 'perhiasan', number: 14, cs_name: 'CS Uji', reviewed: false } }, 'Bagaimana pelayanan kami');
	check('document.querySelector("#rating-hint")?.textContent === "Pilih nilai 1 sampai 5 untuk mengirim penilaian."', 'Unavailable review button not explained');

	// Offline: icon and the time of the last answer from the server.
	show(service, 'Kalung uji tata letak');
	unroute(); run('network', 'route', '**/pelanggan/state', '--abort');
	run('wait', '--text', 'Koneksi terputus');
	check('!!document.querySelector(".notice.state .state-icon svg") && /^Terakhir diperbarui pukul \\d{2}\\.\\d{2} WIB$/.test(document.querySelector(".state-time")?.textContent ?? "")', 'Offline screen lacks its icon or last update time');
	console.log('Customer tablet layout UI passed: header under 200px at 1280x800 and 190px at 1024x600, summary and items folded behind a button while a question waits, split agreement card with a sticky signing column and a scroll box for the akad, hints for unavailable buttons, values kept with their units, portrait step caption, offline screen with its last update time.');
} finally {
	spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, 'close'], { windowsHide: true });
}
