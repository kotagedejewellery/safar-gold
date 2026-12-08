// Browser check for the public landing page (/), its 404 page, the error page on staff paths and robots.txt.
// The staff error page is opened by the synthetic CS account.
// To check the price list it adds one reference price publication by the synthetic admin account directly in the
// local database and deletes exactly that row afterwards; run it only against the local database.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const origin = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(origin.hostname)) throw new Error('Loopback test server required');
if (process.env.DATABASE_URL !== 'postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55440/safar_system_local') throw new Error('Local database required');
if (!process.env.SAFAR_UI_ADMIN_EMAIL?.endsWith('@example.test') || !process.env.SAFAR_UI_CS_EMAIL?.endsWith('@example.test')) throw new Error('Synthetic admin and CS accounts required');
const session = `safar-landing-${randomUUID()}`;
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const publicationId = randomUUID();

function run(...args) {
	const result = spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error) throw result.error;
	if (result.status !== 0) throw new Error(`Browser command failed: ${args.join(' ').slice(0, 120)}: ${result.stdout}${result.stderr}`);
	return result.stdout ?? '';
}
// eval prints its result as JSON; scripts return JSON strings, so parse twice.
const value = (script) => JSON.parse(JSON.parse(run('eval', `JSON.stringify(${script})`).trim()));
function assert(condition, message) { if (!condition) throw new Error(message); }
function ref(snapshot, label) {
	const match = snapshot.split('\n').find((line) => line.includes(label))?.match(/\bref=(e\d+)\]/);
	if (!match) throw new Error(`Element not found: ${label}`);
	return `@${match[1]}`;
}
function open(path, width = 1440) {
	run('set', 'viewport', String(width), '900');
	run('open', new URL(path, origin).href);
	run('wait', '800');
}

try {
	const identity = await pool.query('SELECT current_database() AS db');
	assert(identity.rows[0].db === 'safar_system_local', 'Unexpected database');

	// Contact, links and search metadata.
	open('/');
	const page = value(`({
		title: document.title,
		h1: document.querySelector('h1')?.textContent,
		links: Object.fromEntries([...document.querySelectorAll('#lokasi a')].map((a) => [a.textContent.trim(), a.getAttribute('href')])),
		hours: [...document.querySelectorAll('#lokasi .facts div')].slice(0, 2).map((row) => row.innerText.replace(/\\s+/g, ' ').trim()),
		heroActions: [...document.querySelectorAll('.hero .actions a')].map((a) => a.textContent.trim()),
		map: document.querySelector('#lokasi iframe') && { loading: document.querySelector('#lokasi iframe').getAttribute('loading'), title: document.querySelector('#lokasi iframe').title },
		fontPreloads: document.querySelectorAll('link[rel="preload"][as="font"]').length,
		infoBar: document.querySelector('.info-bar')?.innerText.replace(/\\s+/g, ' ').trim(),
		staffLinks: [...document.querySelectorAll('a')].filter((a) => a.getAttribute('href')?.startsWith('/login') || /petugas/i.test(a.textContent)).length,
		ogImage: document.querySelector('meta[property="og:image"]')?.content,
		canonical: document.querySelector('link[rel="canonical"]')?.href,
		ld: JSON.parse(document.querySelector('script[type="application/ld+json"]')?.textContent ?? 'null'),
		description: document.querySelector('meta[name="description"]')?.content,
		body: document.body.innerText
	})`);
	assert(page.h1 === 'Jual beli emas, diperiksa di depan Anda.', 'Hero heading missing');
	assert(page.links['Petunjuk arah']?.startsWith('https://www.google.com/maps/'), 'Maps link missing');
	assert(page.links['Baca di Google Maps'] === page.links['Petunjuk arah'], 'Reviews link missing');
	assert(page.links['Chat WhatsApp'] === 'https://wa.me/6285281008200', 'WhatsApp link wrong');
	assert(page.links['0852-8100-8200'] === 'tel:085281008200', 'Phone link wrong');
	assert(page.links['@safargold.id'] === 'https://instagram.com/safargold.id', 'Instagram link wrong');
	assert(JSON.stringify(page.hours) === JSON.stringify(['Senin–Sabtu 09.00–17.00 WIB', 'Minggu Tutup']), `Opening hours wrong: ${JSON.stringify(page.hours)}`);
	assert(JSON.stringify(page.heroActions) === '["Petunjuk arah","Chat WhatsApp"]', `Hero actions wrong: ${JSON.stringify(page.heroActions)}`);
	assert(page.map?.loading === 'lazy' && page.map.title === 'Peta lokasi Safar Gold', `Map embed wrong: ${JSON.stringify(page.map)}`);
	assert(page.fontPreloads === 2, `Font preloads: ${page.fontPreloads}`);
	assert(page.infoBar?.startsWith('Buka Senin–Sabtu, 09.00–17.00 WIB') && page.infoBar.includes('WhatsApp'), `Info bar wrong: ${page.infoBar}`);
	assert(page.staffLinks === 0, 'The landing page still links to the staff login');
	assert(page.ogImage?.startsWith(origin.origin + '/'), `og:image must be absolute: ${page.ogImage}`);
	assert(page.canonical === `${origin.origin}/`, 'Canonical link wrong');
	assert(page.ld?.['@type'] === 'JewelryStore' && page.ld.address?.postalCode === '55194' && page.ld.openingHours?.[0] === 'Mo-Sa 09:00-17:00' && page.ld.telephone === '+62-852-8100-8200', 'Structured data wrong');
	// The tablet does not show transaction values yet, so the page must not claim it does.
	assert(!/nilai transaksi tampil|menampilkan[^.]*nilai transaksi/i.test(page.body + page.description), 'Page claims the tablet shows transaction values');
	assert(!/sama dengan yang dicatat/i.test(page.body), 'Unverifiable claim about staff records');
	console.log('Contact, links and metadata: ok');

	// Price list: a fresh publication is "hari ini" and amounts use Indonesian grouping.
	const admin = await pool.query('SELECT id FROM "user" WHERE lower(email) = lower($1)', [process.env.SAFAR_UI_ADMIN_EMAIL]);
	assert(admin.rowCount === 1, 'Synthetic admin account missing; run npm run seed:local-accounts');
	await pool.query('INSERT INTO reference_price_publications (id, published_by, entries) VALUES ($1, $2, $3::jsonb)', [publicationId, admin.rows[0].id, JSON.stringify([{ name: 'Uji landing 1 gram', unit: 'gram', amount: '1985000' }, { name: 'Uji landing pecahan', unit: 'gram', amount: '1720000.5' }, ...[3, 4, 5, 6].map((n) => ({ name: `Uji landing ${n}`, unit: 'gram', amount: `${n}000000` }))])]);
	open('/');
	let prices = value(`({ title: document.querySelector('#harga-title')?.textContent, rows: [...document.querySelectorAll('.price-list li')].map((li) => li.innerText.replace(/\\s+/g, ' ').trim()), stamp: document.querySelector('.stamp')?.textContent ?? '', more: document.querySelector('.price-card .more')?.textContent, board: document.querySelectorAll('#daftar-harga .board-list li').length })`);
	assert(prices.title === 'Harga acuan hari ini', `Fresh price title wrong: ${prices.title}`);
	assert(prices.rows.includes('Uji landing 1 gram Rp 1.985.000 per gram') && prices.rows.includes('Uji landing pecahan Rp 1.720.000,5 per gram'), `Price rows wrong: ${JSON.stringify(prices.rows)}`);
	assert(prices.stamp.includes('WIB'), 'Publication time missing');
	assert(prices.rows.length === 4 && prices.more === 'Lihat semua 6 harga' && prices.board === 6, `Card limit or full board wrong: ${JSON.stringify(prices)}`);
	// An older latest publication is "terbaru"; only checked when no other publication is newer.
	await pool.query(`UPDATE reference_price_publications SET published_at = now() - interval '2 days' WHERE id = $1`, [publicationId]);
	const latest = await pool.query('SELECT id FROM reference_price_publications ORDER BY published_at DESC, id DESC LIMIT 1');
	if (latest.rows[0]?.id === publicationId) {
		open('/');
		prices = value(`({ title: document.querySelector('#harga-title')?.textContent })`);
		assert(prices.title === 'Harga acuan terbaru', `Older price title wrong: ${prices.title}`);
	}
	console.log('Price list: ok');

	// Layout at six widths, and the phone navigation keeps Harga and Lokasi.
	for (const width of [1920, 1440, 1024, 820, 390, 320]) {
		open('/', width);
		assert(!value('document.documentElement.scrollWidth > innerWidth'), `Horizontal overflow at ${width}px`);
	}
	const nav = value(`[...document.querySelectorAll('nav a')].filter((a) => getComputedStyle(a).display !== 'none').map((a) => a.textContent)`);
	assert(JSON.stringify(nav) === '["Harga","Lokasi"]', `Phone navigation wrong: ${JSON.stringify(nav)}`);
	assert(value(`document.querySelector('.info-bar').scrollHeight <= 48`), 'Info bar wraps on phones');
	assert(value(`getComputedStyle(document.querySelector('.hero-media')).display !== 'none'`), 'Hero photo hidden on phones');
	console.log('Responsive layout: ok');

	// Sticky header, active section and the phone action bar. Scrolling is instant so positions are final.
	const jump = (target) => { run('eval', `(${target}).scrollIntoView({ behavior: 'instant' })`); run('wait', '700'); };
	const header = () => value(`({
		top: Math.round(document.querySelector('.header-bar').getBoundingClientRect().top),
		scrolled: document.querySelector('.site-header').hasAttribute('data-scrolled'),
		current: document.querySelector('nav a[aria-current]')?.textContent ?? null,
		cta: document.querySelector('.header-cta').classList.contains('shown'),
		bar: document.querySelector('.action-bar').classList.contains('shown')
	})`);
	open('/', 1440);
	run('eval', `scrollTo({ top: 0, behavior: 'instant' })`);
	run('wait', '500');
	let state = header();
	assert(!state.scrolled && state.current === null && !state.cta, `Header at the top wrong: ${JSON.stringify(state)}`);
	jump(`document.getElementById('pemeriksaan')`);
	state = header();
	assert(state.top === 0 && state.scrolled && state.current === 'Pemeriksaan' && state.cta, `Sticky header wrong: ${JSON.stringify(state)}`);
	run('eval', `document.querySelector('nav a[href="#lokasi"]').click()`);
	run('wait', '1500');
	const lokasiTop = value(`document.getElementById('lokasi-title').getBoundingClientRect().top`);
	assert(lokasiTop > 64, `Lokasi heading hidden under the header: ${lokasiTop}`);
	assert(header().current === 'Lokasi', 'Lokasi not marked as the current section');
	open('/', 390);
	run('eval', `scrollTo({ top: 0, behavior: 'instant' })`);
	run('wait', '500');
	assert(!header().bar, 'Phone action bar shown over the hero');
	jump(`document.getElementById('layanan')`);
	state = header();
	assert(state.bar && state.top === 0, `Phone action bar or header missing after the hero: ${JSON.stringify(state)}`);
	jump(`document.getElementById('lokasi')`);
	assert(!header().bar, 'Phone action bar still shown at the location section');
	console.log('Sticky header and action bar: ok');

	// Unknown addresses get the Safar 404 page.
	const status = await fetch(new URL('/halaman-yang-tidak-ada', origin)).then((r) => r.status);
	assert(status === 404, `Unknown page status ${status}`);
	open('/halaman-yang-tidak-ada', 390);
	const notFound = value(`({ h1: document.querySelector('h1')?.textContent, home: document.querySelector('a[href="/"]')?.textContent, login: document.querySelectorAll('a[href^="/login"]').length })`);
	assert(notFound.h1 === 'Halaman tidak ditemukan' && notFound.home === 'Kembali ke beranda' && notFound.login === 0, `404 page wrong: ${JSON.stringify(notFound)}`);
	assert(!value('document.documentElement.scrollWidth > innerWidth'), 'Horizontal overflow on 404 page');
	console.log('404 page: ok');

	// Staff paths: the error page goes back instead of to the public landing page, and admin paths offer the dashboard.
	open('/login');
	waitForLoginHydration(run);
	const form = run('snapshot', '-i');
	run('fill', ref(form, 'textbox "Email"'), process.env.SAFAR_UI_CS_EMAIL);
	run('fill', ref(form, 'textbox "Kata sandi"'), process.env.SAFAR_UI_CS_PASSWORD);
	run('click', ref(form, 'button "Masuk"'));
	run('wait', '--url', '**/admin');
	const staffError = () => value(`({ h1: document.querySelector('h1')?.textContent, buttons: [...document.querySelectorAll('.actions button, .actions a')].map((el) => el.textContent.trim()), login: document.querySelectorAll('a[href^="/login"]').length })`);
	open('/admin/halaman-yang-tidak-ada');
	let staff = staffError();
	assert(staff.h1 === 'Halaman tidak ditemukan' && JSON.stringify(staff.buttons) === '["Kembali ke halaman sebelumnya","Buka dashboard"]' && staff.login === 0, `Admin error page wrong: ${JSON.stringify(staff)}`);
	open('/kios');
	staff = staffError();
	assert(staff.h1 === 'Halaman tidak dapat dibuka' && JSON.stringify(staff.buttons) === '["Kembali ke halaman sebelumnya"]', `Kiosk error page wrong: ${JSON.stringify(staff)}`);
	run('click', ref(run('snapshot', '-i'), 'button "Kembali ke halaman sebelumnya"'));
	run('wait', '--url', '**/admin/halaman-yang-tidak-ada');
	console.log('Staff error page: ok');

	const robots = await fetch(new URL('/robots.txt', origin)).then((r) => r.text());
	for (const path of ['/admin', '/login', '/kios', '/pelanggan', '/tv', '/api']) assert(robots.includes(`Disallow: ${path}\n`), `robots.txt does not disallow ${path}`);
	assert(!/^Disallow: \/\s*$/m.test(robots), 'robots.txt blocks the landing page');
	console.log('robots.txt: ok');
} finally {
	await pool.query('DELETE FROM reference_price_publications WHERE id = $1', [publicationId]);
	await pool.end();
	spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, 'close'], { windowsHide: true });
}
