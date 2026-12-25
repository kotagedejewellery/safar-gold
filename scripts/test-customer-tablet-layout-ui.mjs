// Browser test of the desk tablet's layout: a compact header on short screens, a question alone on screen, a consent
// split into reading and a sticky signing column with a scroll box for long texts, the transaction read in three steps
// (details, akad, signature), hints under unavailable buttons, values kept with their units, the step pills on portrait
// tablets and the offline screen's last update.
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
const agreement = { id: 'layout-agreement', intent: 'customer_sells', version: 1, total_rupiah: '20150000', items: [{ description: 'Kalung uji tata letak', amount_rupiah: '19350000', inspections: items[0].inspections }, { description: 'Cincin uji tata letak', amount_rupiah: '800000', inspections: [] }], akad, akad_parts: null, declaration: 'Saya menyatakan barang ini milik saya sendiri.', decision: null, payout: { bank: 'BCA', account: '1234567890', name: 'Pelanggan Uji' }, payment_method: 'transfer' };
const consent = { id: 'layout-consent', item_description: 'Kalung uji tata letak', action_description: 'Memotong sedikit bagian kait', body: akad, decision: null };
// Clicks the button with exactly this text; agent-browser clicks take CSS selectors, and these buttons share classes.
const press = (text) => run('eval', `[...document.querySelectorAll("button")].find((b) => b.textContent.trim() === ${JSON.stringify(text)}).click(); true`);
const inView = (selector) => `[...document.querySelectorAll(${JSON.stringify(selector)})].every((b) => { const r = b.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })`;
try {
	run('open', 'about:blank');
	run('set', 'viewport', '1280', '800');
	// The poll is answered by the browser from the start, so the tablet never reads a real service.
	unroute(); run('network', 'route', '**/pelanggan/state', '--body', 'null');
	run('open', new URL('/login', base).href); waitForLoginHydration(run);
	const snapshot = run('snapshot', '-i');
	run('fill', ref(snapshot, 'textbox "Email"'), email); run('fill', ref(snapshot, 'textbox "Kata sandi"'), password);
	run('click', ref(snapshot, 'button "Masuk"')); run('wait', '--url', '**/pelanggan');

	// A question: the header stays under 200px on a 1280x800 tablet and the question has the screen to itself.
	show({ ...service, customer_confirmation: { id: 'layout-confirm', status: 'open', name: 'Pelanggan Uji', phone: '0812-0000-0000', nik_masked: null, wording: 'Saya bersedia dihubungi melalui WhatsApp.' } }, 'Periksa data Anda');
	check('document.querySelector(".tablet-header").getBoundingClientRect().height <= 200', `Header too tall at 1280x800: ${read('document.querySelector(".tablet-header").getBoundingClientRect().height')}`);
	check('document.querySelector("#confirm-hint")?.textContent === "Pilih salah satu jawaban di atas untuk mengirim." && document.querySelector(".ask button.primary").disabled && document.querySelector(".ask button.primary").getAttribute("aria-describedby") === "confirm-hint"', 'Unavailable send button not explained');
	check('!document.querySelector(".results")', 'Items shown while a question waits');
	run('set', 'viewport', '1024', '600'); run('wait', '400');
	check('document.querySelector(".tablet-header").getBoundingClientRect().height <= 190', `Header too tall at 1024x600: ${read('document.querySelector(".tablet-header").getBoundingClientRect().height')}`);
	check('document.documentElement.scrollWidth <= 1024', 'Horizontal overflow at 1024x600');
	run('set', 'viewport', '1280', '800');

	// A consent: reading and signing side by side, the long text in a scroll box, the decision in view while scrolling.
	show({ ...service, inspection_consent_request: consent }, 'Memotong sedikit bagian kait');
	check('getComputedStyle(document.querySelector(".split")).display === "grid" && getComputedStyle(document.querySelector(".split .act")).position === "sticky"', 'Consent not split with a sticky signing column');
	check('document.querySelector(".reading").dataset.overflow === "more" && document.querySelector(".reading").tabIndex === 0 && getComputedStyle(document.querySelector(".read-more")).display === "block"', 'Long text not in a scroll box with its note');
	run('eval', 'const box = document.querySelector(".reading"); box.scrollTop = box.scrollHeight; true'); run('wait', '300');
	check('getComputedStyle(document.querySelector(".read-more")).display === "none"', 'Scroll note stays after reading to the end');
	check('document.querySelector("#consent-hint")?.textContent === "Bubuhkan tanda tangan untuk mengaktifkan Saya setuju."', 'Unavailable agree button not explained');
	run('eval', 'window.scrollTo(0, 400); true'); run('wait', '500');
	check(inView('.act .buttons button'), 'Decision buttons leave the screen while the customer scrolls');
	run('eval', 'window.scrollTo(0, 0); true');

	// The transaction in three steps: details with the declaration, the akad read by the CS, then the signature.
	show({ ...service, service_stage: 'review', sale_agreement: agreement }, 'Rincian transaksi');
	check('getComputedStyle(document.querySelector(".agreement .split")).display === "grid" && getComputedStyle(document.querySelector(".agreement .act")).position === "sticky"', 'Details not split with a sticky total column');
	check('[...document.querySelectorAll(".agreement .why")].some((p) => p.textContent === "Centang pernyataan untuk melanjutkan.") && [...document.querySelectorAll(".agreement button")].find((b) => b.textContent.trim() === "Lanjut ke akad").disabled', 'Unavailable next button not explained');
	run('click', '.declare input'); run('wait', '200');
	check('!document.querySelector(".agreement .why") && ![...document.querySelectorAll(".agreement button")].find((b) => b.textContent.trim() === "Lanjut ke akad").disabled', 'Next button does not follow the declaration tick');
	press('Lanjut ke akad'); run('wait', '--text', 'Petugas sedang membacakan akad');
	check('document.querySelector(".agreement .akad")?.textContent.includes("Dengan ini saya menjual barang tersebut")', 'Akad text missing');
	check(inView('.agreement .act .buttons button'), 'Akad step buttons out of view');
	press('Saya setuju, lanjut tanda tangan'); run('wait', '--text', 'Setuju dan tanda tangani');
	check('document.querySelector("#agreement-hint")?.textContent.startsWith("Bubuhkan tanda tangan") && document.querySelector(".sign button.primary").disabled && document.querySelector(".sign button.primary").getAttribute("aria-describedby") === "agreement-hint"', 'Unavailable sign button not explained');
	check('document.documentElement.scrollWidth <= 1280', 'Horizontal overflow on the signing step');

	// Portrait tablet: the steps move to their own row with only the current name; values keep their units; no overflow.
	run('set', 'viewport', '800', '1280');
	show({ ...service, service_stage: 'validation' }, 'Emas Anda sedang divalidasi');
	check('getComputedStyle(document.querySelector(".tablet-header nav")).gridRowStart === "2" && document.querySelector(".tablet-header [aria-current=step] .name").textContent === "Validasi emas" && document.querySelector(".tablet-header [aria-current=step] .name").getBoundingClientRect().width > 1 && [...document.querySelectorAll(".tablet-header li:not([aria-current]) .name")].every((n) => n.getBoundingClientRect().width <= 1)', 'Portrait step pills wrong');
	check('[...document.querySelectorAll(".results td.num")].some((td) => td.textContent.includes("12,44 g") && getComputedStyle(td).whiteSpace === "nowrap")', 'Validated weight may break inside its value');
	check('document.documentElement.scrollWidth <= 800', 'Horizontal overflow at 800x1280');
	// Phone-wide tablet: the results table is wider than its box and scrolls inside it; its screen-reader text must not widen the page.
	run('set', 'viewport', '390', '844'); run('wait', '400');
	check('document.querySelector(".results").scrollWidth > document.querySelector(".results").clientWidth', 'Results table no longer wider than its box at 390px');
	check('document.documentElement.scrollWidth <= 390', `Horizontal overflow at 390x844: ${read('document.documentElement.scrollWidth')}`);
	// Item names wrap between words only: every word of a name sits on one line.
	const brokenWords = 'Array.from(document.querySelectorAll(".results td.name")).flatMap((cell) => { const text = cell.firstChild; return Array.from(text.data.matchAll(/\\S+/g)).filter((word) => { const range = document.createRange(); range.setStart(text, word.index); range.setEnd(text, word.index + word[0].length); return new Set(Array.from(range.getClientRects()).map((rect) => Math.round(rect.top))).size > 1; }).map((word) => word[0]); })';
	check(`${brokenWords}.length === 0`, `Item name broken inside a word at 390x844: ${read(brokenWords)}`);
	run('set', 'viewport', '1280', '800');

	// The review: the send button says why it waits.
	show({ review: { ticket_id: 'layout-review', lane: 'perhiasan', number: 14, cs_name: 'CS Uji', reviewed: false, whatsapp: false } }, 'Bagaimana pelayanan kami');
	check('document.querySelector("#rating-hint")?.textContent === "Pilih nilai 1 sampai 5 untuk Pelayanan, Kecepatan dan Penampilan."', 'Unavailable review button not explained');

	// Offline: icon and the time of the last answer from the server.
	show(service, 'Kalung uji tata letak');
	unroute(); run('network', 'route', '**/pelanggan/state', '--abort');
	run('wait', '--text', 'Koneksi terputus');
	check('!!document.querySelector(".notice .state-icon svg") && /^Terakhir diperbarui pukul \\d{2}\\.\\d{2} WIB$/.test(document.querySelector(".state-time")?.textContent ?? "")', 'Offline screen lacks its icon or last update time');
	console.log('Customer tablet layout UI passed: header under 200px at 1280x800 and 190px at 1024x600, a question alone on screen, split consent with a sticky signing column and a scroll box, the transaction in three steps with hints for unavailable buttons, values kept with their units, portrait step pills, offline screen with its last update time.');
} finally {
	spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, 'close'], { windowsHide: true });
}
