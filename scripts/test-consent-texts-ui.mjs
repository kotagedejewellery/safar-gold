// Browser check for Naskah persetujuan (/admin/naskah-persetujuan) with the synthetic admin account. Every GraphQL
// request is answered with browser-only data, so no draft is saved and no text is published: the status links,
// the button hierarchy, the document-style texts, the shortened draft list, the review card and the 390px layout.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const origin = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(origin.hostname)) throw new Error('Loopback test server required');
if (!process.env.SAFAR_UI_ADMIN_EMAIL?.endsWith('@example.test')) throw new Error('Synthetic admin account required');
const session = `safar-consent-texts-${randomUUID()}`;
function run(...args) {
	const result = spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error) throw result.error;
	if (result.status !== 0) throw new Error(`Browser command failed: ${args.join(' ').slice(0, 120)}: ${result.stdout}${result.stderr}`);
	return result.stdout ?? '';
}
const value = (script) => { let parsed = JSON.parse(run('eval', `JSON.stringify(${script})`).trim()); if (typeof parsed === 'string') { try { parsed = JSON.parse(parsed); } catch { /* plain text */ } } return parsed; };
function assert(condition, message) { if (!condition) throw new Error(message); }
function ref(snapshot, label) {
	const match = snapshot.split('\n').find((line) => line.includes(label))?.match(/\bref=(e\d+)\]/);
	if (!match) throw new Error(`Element not found: ${label}`);
	return `@${match[1]}`;
}

const published = 'Naskah contoh yang berlaku. Bukan redaksi resmi Safar.';
const long = 'Paragraf contoh yang panjang untuk naskah draf. '.repeat(20);
const draft = (n, body, day) => ({ id: `3333333${n}-3333-4333-8333-333333333333`, body, created_at: `2026-12-${day}T02:00:00Z`, author: 'Admin contoh' });
const mock = { data: {
	adminInspectionConsentPublication: { id: '11111111-1111-4111-8111-111111111111', draft_id: '33333332-3333-4333-8333-333333333333', body: published, published_at: '2026-12-10T03:00:00Z', publisher: 'Admin contoh' },
	adminInspectionConsentDrafts: [draft(1, long, 14), draft(2, published, 10), draft(3, 'Draf contoh ketiga.', 9), draft(4, 'Draf contoh keempat.', 8), draft(5, 'Draf contoh kelima.', 7)] } };
const gold = 'rgb(200, 145, 22)';

try {
	run('open', new URL('/login', origin).href);
	waitForLoginHydration(run);
	const login = run('snapshot', '-i');
	run('fill', ref(login, 'textbox "Email"'), process.env.SAFAR_UI_ADMIN_EMAIL);
	run('fill', ref(login, 'textbox "Kata sandi"'), process.env.SAFAR_UI_ADMIN_PASSWORD);
	run('click', ref(login, 'button "Masuk"'));
	run('wait', '--url', '**/admin');
	run('network', 'route', '**/api/graphql', '--body', JSON.stringify(mock));
	run('set', 'viewport', '1440', '900');
	run('open', new URL('/admin/naskah-persetujuan', origin).href);
	run('wait', '#consent-draft-declaration');
	run('wait', '--fn', `document.querySelectorAll('.sections .pill.ok').length === 4`);

	// Status links on top; the four section headings stay the page's only h2 headings.
	const top = value(`({ links: [...document.querySelectorAll('.sections a')].map((a) => a.innerText.replace(/\\s+/g, ' ').trim()), headings: [...document.querySelectorAll('main h2')].map((h) => h.textContent.trim()) })`);
	assert(top.links.length === 4 && top.links.every((text) => text.endsWith('Ditetapkan 10 Des 2026')), `Status links wrong: ${JSON.stringify(top.links)}`);
	assert(JSON.stringify(top.headings) === JSON.stringify(['Persetujuan pemeriksaan barang', 'Akad pelanggan menjual', 'Akad pelanggan membeli', 'Pernyataan asal barang']), `Section headings changed: ${JSON.stringify(top.headings)}`);

	// Gold only for saving and publishing; reloads and opening a review are secondary.
	const tool = `document.querySelector('#consent-draft-inspection').closest('.dashboard-tool')`;
	const colors = value(`(() => { const tool = ${tool}; const bg = (text) => getComputedStyle([...tool.querySelectorAll('button')].find((b) => b.textContent.trim() === text)).backgroundColor; return { save: bg('Simpan draf'), reload: bg('Muat ulang naskah'), drafts: bg('Muat ulang draf'), review: bg('Tinjau untuk ditetapkan'), read: bg('Baca lengkap') }; })()`);
	assert(colors.save === gold && [colors.reload, colors.drafts, colors.review, colors.read].every((color) => color !== gold), `Button hierarchy wrong: ${JSON.stringify(colors)}`);

	// Texts as documents with an Indonesian byline; three newest drafts, long ones shortened, the published one marked.
	const list = value(`(() => { const tool = ${tool}; const articles = [...tool.querySelectorAll('article')]; return { byline: tool.querySelector('.byline')?.textContent.trim(), count: articles.length, more: [...tool.querySelectorAll('button')].some((b) => b.textContent.trim() === 'Tampilkan semua (5)'), clamp: articles[0].querySelector('.text').classList.contains('clamp'), first: articles[0].querySelector('button').textContent.trim(), same: articles[1].querySelector('.same')?.textContent, doc: Boolean(tool.querySelector('.doc .text')) }; })()`);
	assert(list.byline === 'Kamis, 10 Desember 2026 pukul 10.00 WIB, oleh Admin contoh' && list.doc, `Published text byline wrong: ${JSON.stringify(list)}`);
	assert(list.count === 3 && list.more && list.clamp && list.first === 'Tinjau untuk ditetapkan' && list.same === 'Sama dengan naskah yang ditetapkan', `Draft list wrong: ${JSON.stringify(list)}`);
	run('eval', `[...${tool}.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Baca lengkap').click()`);
	run('wait', '--fn', `!${tool}.querySelector('article .text').classList.contains('clamp')`);

	// The draft field counts characters; the review opens as its own card with a secondary "Kembali".
	run('fill', '#consent-draft-inspection', 'abc');
	assert(value(`document.querySelector('#consent-count-inspection').textContent`) === '3 / 6.000 karakter', 'Character count wrong');
	run('eval', `${tool}.querySelector('article button').click()`);
	run('wait', '.review');
	const review = value(`(() => { const card = document.querySelector('.review'); return { title: card.querySelector('h3')?.textContent, back: getComputedStyle([...card.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Kembali')).backgroundColor, publish: getComputedStyle([...card.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Saya sudah meninjau, tetapkan naskah')).backgroundColor }; })()`);
	assert(review.title === 'Tinjau naskah sebelum menetapkan' && review.publish === gold && review.back !== gold, `Review card wrong: ${JSON.stringify(review)}`);

	// Narrow: the status links stack and nothing runs off the screen.
	run('set', 'viewport', '390', '844');
	run('wait', '500');
	assert(value('document.documentElement.scrollWidth') <= 390, 'Horizontal overflow at 390px');
	// Empty the draft so leaving the page does not ask to discard it.
	run('fill', '#consent-draft-inspection', '');
	console.log('Consent texts UI passed: status links, button hierarchy, document texts with Indonesian bylines, three newest drafts with Baca lengkap, published draft marked, character count, review card, 390px.');
} finally {
	spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, 'close'], { windowsHide: true });
}
