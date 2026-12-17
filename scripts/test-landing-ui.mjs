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
const marketIds = [randomUUID(), randomUUID()];
const goldYesterdayId = randomUUID();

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
		hours: [...document.querySelectorAll('#lokasi .facts div')].slice(0, 2).map((row) => (row.querySelector('dt .day')?.textContent ?? row.querySelector('dt').textContent) + ' ' + row.querySelector('dd').textContent),
		today: document.querySelector('#lokasi .facts .today .day')?.textContent ?? null,
		todayTags: document.querySelectorAll('#lokasi .today-tag').length,
		heroActions: [...document.querySelectorAll('.hero .actions a')].filter((a) => a.checkVisibility()).map((a) => a.textContent.trim()),
		map: document.querySelector('#lokasi iframe') && { loading: document.querySelector('#lokasi iframe').getAttribute('loading'), title: document.querySelector('#lokasi iframe').title },
		fontPreloads: document.querySelectorAll('link[rel="preload"][as="font"]').length,
		infoBar: document.querySelectorAll('.info-bar').length,
		heroInfo: document.querySelectorAll('.hero-info').length,
		footer: document.querySelector('.site-footer')?.innerText.replace(/\\s+/g, ' ').trim(),
		footerLinks: Object.fromEntries([...document.querySelectorAll('.site-footer a')].map((a) => [a.textContent.replace(/\\s+/g, ' ').trim(), a.getAttribute('href')])),
		brand: document.querySelector('.site-header .brand')?.innerText.replace(/\\s+/g, ' ').trim(),
		staffLinks: [...document.querySelectorAll('a')].filter((a) => a.getAttribute('href')?.startsWith('/login') || /petugas/i.test(a.textContent)).length,
		ogImage: document.querySelector('meta[property="og:image"]')?.content,
		ogImageAlt: document.querySelector('meta[property="og:image:alt"]')?.content,
		twitterCard: document.querySelector('meta[name="twitter:card"]')?.content,
		h1InMain: !!document.querySelector('main h1'),
		skip: document.querySelector('.landing > a.skip-link')?.getAttribute('href'),
		skipTarget: document.getElementById('konten')?.tagName,
		navLabels: [...document.querySelectorAll('nav')].map((nav) => nav.getAttribute('aria-label')),
		canonical: document.querySelector('link[rel="canonical"]')?.href,
		ld: JSON.parse(document.querySelector('script[type="application/ld+json"]')?.textContent ?? 'null'),
		description: document.querySelector('meta[name="description"]')?.content,
		body: document.body.innerText
	})`);
	assert(page.h1 === 'Jual beli emas, diperiksa di depan Anda.', 'Hero heading missing');
	assert(page.links['Petunjuk arah']?.startsWith('https://www.google.com/maps/'), 'Maps link missing');
	assert(!('Baca di Google Maps' in page.links), 'The reviews row repeats the directions link');
	assert(page.links['Chat WhatsApp'] === 'https://wa.me/6285281008200', 'WhatsApp link wrong');
	assert(page.links['0852-8100-8200'] === 'tel:085281008200', 'Phone link wrong');
	assert(page.links['@safargold.id'] === 'https://instagram.com/safargold.id', 'Instagram link wrong');
	assert(JSON.stringify(page.hours) === JSON.stringify(['Senin–Sabtu 09.00–17.00 WIB', 'Minggu Tutup']), `Opening hours wrong: ${JSON.stringify(page.hours)}`);
	// WhatsApp is in the header on wide screens, so the hero offers only directions there.
	assert(JSON.stringify(page.heroActions) === '["Petunjuk arah"]', `Hero actions wrong: ${JSON.stringify(page.heroActions)}`);
	assert(page.map?.loading === 'lazy' && page.map.title === 'Peta lokasi Safar Gold', `Map embed wrong: ${JSON.stringify(page.map)}`);
	assert(page.fontPreloads === 2, `Font preloads: ${page.fontPreloads}`);
	assert(page.infoBar === 0, 'The bar above the header is back');
	assert(page.heroInfo === 0, 'The hero visit strip is back; the footer carries the contact details');
	// Lokasi holds the hours and full contact once; the footer only signs off with the address, WhatsApp and Instagram.
	for (const text of ['Jl. Gedongkuning Selatan No. 97, Pringgolayan, Banguntapan', '© ']) assert(page.footer?.includes(text), `Footer is missing "${text}"`);
	for (const text of ['Navigasi', 'Jam buka', '09.00–17.00 WIB', 'Telepon']) assert(!page.footer?.includes(text), `Footer repeats "${text}"`);
	const fl = page.footerLinks;
	assert(JSON.stringify(Object.keys(fl).sort()) === JSON.stringify(['Instagram @safargold.id', 'WhatsApp 0852-8100-8200']) && fl['WhatsApp 0852-8100-8200'] === 'https://wa.me/6285281008200' && fl['Instagram @safargold.id'] === 'https://instagram.com/safargold.id', `Footer contact links wrong: ${JSON.stringify(fl)}`);
	assert(page.brand === 'Safar Gold' && !/Kotagede Jewellery/.test(page.footer ?? ''), `Brand wrong: ${page.brand}`);
	// Today's row in WIB is marked once (0 = Minggu).
	const wibDay = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jakarta', weekday: 'short' }).format(new Date()));
	assert(page.todayTags === 1 && page.today === (wibDay === 0 ? 'Minggu' : 'Senin–Sabtu'), `Today's opening row wrong: ${page.today} (${page.todayTags})`);
	assert(page.staffLinks === 0, 'The landing page still links to the staff login');
	assert(page.ogImage?.startsWith(origin.origin + '/') && page.ogImage.includes('emas-batangan'), `og:image must be the absolute landscape photo: ${page.ogImage}`);
	assert(page.ogImageAlt && page.twitterCard === 'summary_large_image', 'Share preview metadata missing');
	assert(page.h1InMain && page.skip === '#konten' && page.skipTarget === 'MAIN', `Main landmark or skip link wrong: ${JSON.stringify({ h1InMain: page.h1InMain, skip: page.skip, target: page.skipTarget })}`);
	assert(new Set(page.navLabels).size === page.navLabels.length, `Navigation labels repeat: ${JSON.stringify(page.navLabels)}`);
	assert(page.canonical === `${origin.origin}/`, 'Canonical link wrong');
	assert(page.ld?.['@type'] === 'JewelryStore' && page.ld.address?.postalCode === '55194' && page.ld.openingHours?.[0] === 'Mo-Sa 09:00-17:00' && page.ld.telephone === '+62-852-8100-8200', 'Structured data wrong');
	// The tablet does not show transaction values yet, so the page must not claim it does.
	assert(!/nilai transaksi tampil|menampilkan[^.]*nilai transaksi/i.test(page.body + page.description), 'Page claims the tablet shows transaction values');
	assert(!/sama dengan yang dicatat/i.test(page.body), 'Unverifiable claim about staff records');
	console.log('Contact, links and metadata: ok');

	// Price list: a fresh publication is "hari ini" and amounts use Indonesian grouping.
	const admin = await pool.query('SELECT id FROM "user" WHERE lower(email) = lower($1)', [process.env.SAFAR_UI_ADMIN_EMAIL]);
	assert(admin.rowCount === 1, 'Synthetic admin account missing; run npm run seed:local-accounts');
	const publish = () => pool.query('INSERT INTO reference_price_publications (id, published_by, entries) VALUES ($1, $2, $3::jsonb)', [publicationId, admin.rows[0].id, JSON.stringify([{ name: 'Uji landing 1 gram', unit: 'gram', amount: '1985000' }, { name: 'Uji landing pecahan', unit: 'gram', amount: '1720000.5' }, ...[3, 4, 5, 6].map((n) => ({ name: `Uji landing ${n}`, unit: 'gram', amount: `${n}000000` }))])]);
	await publish();
	open('/');
	// Safar's prices appear once, on the board; the hero card only points there (it lists market prices, if any).
	let prices = value(`({ title: document.querySelector('#daftar-harga-title')?.textContent, rows: [...document.querySelectorAll('#daftar-harga .board-list li')].map((li) => li.innerText.replace(/\\s+/g, ' ').trim()), lead: document.querySelector('#daftar-harga .section-lead')?.textContent ?? '', cta: document.querySelector('.price-card .card-cta')?.textContent.trim(), heroRows: document.querySelectorAll('.price-card li').length, nav: document.querySelector('.header-nav a')?.getAttribute('href') })`);
	assert(prices.title === 'Harga hari ini', `Fresh price title wrong: ${prices.title}`);
	assert(prices.rows.includes('Uji landing 1 gram Rp 1.985.000 per gram') && prices.rows.includes('Uji landing pecahan Rp 1.720.000,5 per gram') && prices.rows.length === 6, `Price rows wrong: ${JSON.stringify(prices.rows)}`);
	assert(prices.lead.includes('WIB'), 'Publication time missing');
	assert(prices.cta === 'Lihat harga Safar hari ini' && prices.nav === '#daftar-harga' && !/Uji landing/.test(value(`document.querySelector('.price-card').innerText`)), `Hero card repeats Safar prices or misses its link: ${JSON.stringify(prices)}`);
	// An older latest publication is "terbaru"; only checked when no other publication is newer.
	await pool.query(`UPDATE reference_price_publications SET published_at = now() - interval '2 days' WHERE id = $1`, [publicationId]);
	const latest = await pool.query('SELECT id FROM reference_price_publications ORDER BY published_at DESC, id DESC LIMIT 1');
	if (latest.rows[0]?.id === publicationId) {
		open('/');
		prices = value(`({ title: document.querySelector('#daftar-harga-title')?.textContent })`);
		assert(prices.title === 'Harga terbaru', `Older price title wrong: ${prices.title}`);
	}
	console.log('Price list: ok');

	// Market prices: the latest good world gold and Antam values, as plain rows closed by their update time.
	await pool.query(`INSERT INTO market_price_snapshots (id, source, trigger, fetched_at, status, data) VALUES
		($1, 'metalpriceapi', 'schedule', now() - interval '10 minutes', 'ok', $3), ($2, 'antam', 'schedule', now() - interval '10 minutes', 'ok', $4)`,
		[...marketIds, JSON.stringify({ xau_usd_oz: '4000.00', xag_usd_oz: null, xpd_usd_oz: null, usd_idr: '16500.00', usd_idr_source: 'frankfurter', idr_per_gram: '2121951' }),
			JSON.stringify({ idr_per_gram: '2510000', buyback_idr_per_gram: '2235000', source_updated_at: null, change_idr_per_gram: '-15000', buyback_change_idr_per_gram: null })]);
	// Yesterday's last world price (WIB), so the card shows the day's change for it.
	await pool.query(`INSERT INTO market_price_snapshots (id, source, trigger, fetched_at, status, data) VALUES
		($1, 'metalpriceapi', 'schedule', (date_trunc('day', now() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta') - interval '1 hour', 'ok', $2)`,
		[goldYesterdayId, JSON.stringify({ xau_usd_oz: '3960.00', xag_usd_oz: null, xpd_usd_oz: null, usd_idr: '16500.00', usd_idr_source: 'frankfurter', idr_per_gram: '2100000' })]);
	const card = () => value(`({
		title: document.querySelector('#harga-title')?.textContent,
		text: document.querySelector('.price-card')?.innerText.replace(/\\s+/g, ' ') ?? '',
		rows: [...document.querySelectorAll('.price-card .market-list li')].map((li) => li.innerText.replace(/\\s+/g, ' ').trim()),
		empty: document.querySelectorAll('.price-card .price-empty').length,
		trends: [...document.querySelectorAll('.price-card .market-list li')].map((li) => li.querySelector('.price-change')?.className.replace('price-change', '').trim() ?? null),
		arrows: document.querySelectorAll('.price-card .price-change svg').length
	})`);
	const marketRows = ['Emas dunia Rp 2.121.951 per gram naik Rp 21.951 dari kemarin', 'Emas Antam Rp 2.510.000 per gram turun Rp 15.000', 'Buyback Antam Rp 2.235.000 per gram'];
	// Customers see no sources or rate notes in the card, only the line that these are market prices, not Safar's.
	const quiet = (text) => !/MetalpriceAPI|logammulia|ECB|USD|Nilai transaksi|belum diterbitkan/i.test(text) && text.includes('Acuan harga pasar, bukan harga Safar Gold.');
	open('/');
	let shown = card();
	assert(JSON.stringify(shown.rows) === JSON.stringify(marketRows) && shown.title === 'Harga emas hari ini' && /Diperbarui .+ WIB/.test(shown.text) && /Lihat harga Safar hari ini/.test(shown.text) && quiet(shown.text), `Market prices under Safar prices wrong: ${JSON.stringify(shown)}`);
	// Each change has its arrow and colour class; a row without change data has none.
	assert(JSON.stringify(shown.trends) === '["up","down",null]' && shown.arrows === 2, `Price change marks wrong: ${JSON.stringify(shown)}`);
	// Without a Safar publication the market rows stand alone under "Harga emas hari ini", with no "not published" note.
	await pool.query('DELETE FROM reference_price_publications WHERE id = $1', [publicationId]);
	if ((await pool.query('SELECT 1 FROM reference_price_publications LIMIT 1')).rowCount === 0) {
		open('/');
		shown = card();
		assert(shown.title === 'Harga emas hari ini' && JSON.stringify(shown.rows) === JSON.stringify(marketRows) && !/Lihat harga Safar/.test(shown.text) && shown.empty === 0 && quiet(shown.text), `Market prices alone wrong: ${JSON.stringify(shown)}`);
		// Antam two days old beside today's world gold: not "hari ini", and the update line carries Antam's older time.
		await pool.query(`UPDATE market_price_snapshots SET fetched_at = now() - interval '2 days' WHERE id = $1`, [marketIds[1]]);
		const older = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long' });
		open('/');
		shown = card();
		assert(shown.title === 'Harga emas terbaru' && shown.text.includes(`Diperbarui ${older},`), `Stale Antam hidden behind a fresh time: ${JSON.stringify(shown)}`);
		await pool.query(`UPDATE market_price_snapshots SET fetched_at = now() - interval '10 minutes' WHERE id = $1`, [marketIds[1]]);
	}
	await publish();
	console.log('Market prices: ok');

	// Layout at six widths, and the phone navigation keeps Harga and Lokasi.
	for (const width of [2560, 1920, 1440, 1366, 1280, 1180, 1101, 1024, 820, 390, 320]) {
		open('/', width);
		assert(!value('document.documentElement.scrollWidth > innerWidth'), `Horizontal overflow at ${width}px`);
		// overflow-x: clip hides overflowing elements from scrollWidth, so element edges are checked too.
		const outside = value(`[...document.querySelectorAll('.landing *')].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 1 || r.left < -1) && !el.closest('.hero-media, .skip-link, dialog'); }).map((el) => el.className || el.tagName).slice(0, 5)`);
		assert(outside.length === 0, `Elements outside the viewport at ${width}px: ${JSON.stringify(outside)}`);
		// Laptop widths: the store text keeps a readable column beside or below the photos.
		const storeText = value(`Math.round(document.querySelector('.store-text').getBoundingClientRect().width)`);
		assert(width < 1024 || storeText >= 300, `Store text column too narrow at ${width}px: ${storeText}`);
		// Wide layout: the content column grows to 1600px, so a 1920px screen keeps at most 160px each side.
		if (width >= 1920) {
			const edge = value(`Math.round(document.querySelector('.hero-copy').getBoundingClientRect().left)`);
			assert(edge <= (width - 1600) / 2 + 1, `Content column too narrow at ${width}px: left edge ${edge}`);
		}
	}
	const phoneHeader = value(`({ links: [...document.querySelectorAll('.header-nav a')].filter((a) => a.offsetParent).length, menu: getComputedStyle(document.querySelector('.menu-button')).display, brand: document.querySelector('.site-header .brand').getBoundingClientRect().right, button: document.querySelector('.menu-button').getBoundingClientRect().left })`);
	assert(phoneHeader.links === 0 && phoneHeader.menu !== 'none' && phoneHeader.brand < phoneHeader.button, `Phone header wrong: ${JSON.stringify(phoneHeader)}`);
	assert(value(`getComputedStyle(document.querySelector('.hero-media')).display !== 'none'`), 'Hero photo hidden on phones');
	console.log('Responsive layout: ok');

	// Sticky header, active section and the phone action bar. Scrolling is instant so positions are final.
	const jump = (target) => { run('eval', `(${target}).scrollIntoView({ behavior: 'instant' })`); run('wait', '700'); };
	const header = () => value(`({
		top: Math.round(document.querySelector('.header-bar').getBoundingClientRect().top),
		scrolled: document.querySelector('.site-header').hasAttribute('data-scrolled'),
		current: document.querySelector('.header-nav a[aria-current]')?.textContent ?? null,
		cta: !!document.querySelector('.header-cta')?.offsetParent,
		bar: document.querySelector('.action-bar').classList.contains('shown'),
		toTop: (() => { const a = document.querySelector('.to-top'); const r = a.getBoundingClientRect(); const b = document.querySelector('.action-bar').getBoundingClientRect(); return { shown: a.classList.contains('shown') && getComputedStyle(a).opacity === '1', inert: a.inert, bottom: Math.round(r.bottom), barTop: Math.round(b.top), right: Math.round(innerWidth - r.right), size: Math.round(r.width) }; })()
	})`);
	open('/', 1440);
	run('eval', `scrollTo({ top: 0, behavior: 'instant' })`);
	run('wait', '500');
	let state = header();
	assert(!state.scrolled && state.current === null && state.cta, `Header at the top wrong: ${JSON.stringify(state)}`);
	assert(!state.toTop.shown && state.toTop.inert, `Kembali ke atas shown at the top: ${JSON.stringify(state.toTop)}`);
	jump(`document.getElementById('pemeriksaan')`);
	state = header();
	assert(state.top === 0 && state.scrolled && state.current === 'Pemeriksaan' && state.cta, `Sticky header wrong: ${JSON.stringify(state)}`);
	assert(state.toTop.shown && !state.toTop.inert && state.toTop.size >= 44, `Kembali ke atas missing past the first screen: ${JSON.stringify(state.toTop)}`);
	run('eval', `document.querySelector('.header-nav a[href="#lokasi"]').click()`);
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
	assert(state.toTop.shown && state.toTop.bottom < state.toTop.barTop, `Kembali ke atas overlaps the phone action bar: ${JSON.stringify(state.toTop)}`);
	jump(`document.getElementById('lokasi')`);
	assert(!header().bar, 'Phone action bar still shown at the location section');
	// A jump straight to the bottom never intersects the location section; the bar must still stay away from the footer.
	open('/', 390);
	run('eval', `scrollTo({ top: 0, behavior: 'instant' })`);
	run('wait', '400');
	run('eval', `scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })`);
	run('wait', '600');
	assert(!header().bar, 'Phone action bar covers the footer after a jump to the bottom');
	assert(!value(`!!document.querySelector('.footer-base a[href="#top"]')`), 'The footer still carries its own Kembali ke atas link');
	state = header();
	assert(state.toTop.shown && state.toTop.bottom <= value('innerHeight'), `Kembali ke atas missing at the bottom: ${JSON.stringify(state.toTop)}`);
	run('click', '.to-top');
	run('wait', '1500');
	assert(value('scrollY') < 5, 'Kembali ke atas did not return to the top');
	assert(!header().toTop.shown, 'Kembali ke atas still shown back at the top');
	console.log('Sticky header and action bar: ok');

	// Inspection tools side by side with captions, and the money counter beside the payment line.
	for (const width of [1440, 390]) {
		open('/', width);
		jump(`document.getElementById('pemeriksaan')`);
		run('eval', `document.querySelector('.store').scrollIntoView({ behavior: 'instant' })`);
		run('wait', '800');
		run('eval', `document.getElementById('pemeriksaan').scrollIntoView({ behavior: 'instant' })`);
		run('wait', '800');
		const media = value(`({
			tools: [...document.querySelectorAll('.tools .tool')].map((f) => ({ caption: f.querySelector('figcaption')?.textContent, alt: f.querySelector('img').alt, loaded: f.querySelector('img').naturalWidth > 0, top: Math.round(f.getBoundingClientRect().top), width: Math.round(f.getBoundingClientRect().width) })),
			counter: (() => { const f = document.querySelector('.store .counter'); return f && { caption: f.querySelector('figcaption').textContent, alt: f.querySelector('img').alt, loaded: f.querySelector('img').naturalWidth > 0 }; })()
		})`);
		assert(JSON.stringify(media.tools.map((t) => t.caption)) === '["XRF","Timbangan air dan berat"]' && media.tools.every((t) => t.alt && t.loaded && t.width > 100) && media.tools[0].top === media.tools[1].top, `Inspection tools wrong at ${width}: ${JSON.stringify(media.tools)}`);
		assert(media.counter?.caption === 'Uang tunai dihitung dengan mesin penghitung uang.' && media.counter.alt === 'Mesin penghitung uang' && media.counter.loaded, `Money counter wrong at ${width}: ${JSON.stringify(media.counter)}`);
	}
	console.log('Tool photos: ok');

	// Phone menu: a modal dialog that Esc closes and whose links close it and scroll to their section.
	open('/', 390);
	run('eval', `scrollTo({ top: 0, behavior: 'instant' })`);
	const menuState = () => value(`({ open: document.getElementById('menu').open, expanded: document.querySelector('.menu-button').getAttribute('aria-expanded'), focusInside: document.getElementById('menu').contains(document.activeElement) })`);
	run('click', '.menu-button');
	run('wait', '400');
	let menuNow = menuState();
	assert(menuNow.open && menuNow.expanded === 'true' && menuNow.focusInside, `Menu did not open: ${JSON.stringify(menuNow)}`);
	const menuText = value(`document.getElementById('menu').innerText.replace(/\\s+/g, ' ')`);
	// The menu is navigation only; the phone bar and Lokasi carry the contact.
	assert(['Harga', 'Layanan', 'Pemeriksaan', 'Lokasi'].every((text) => menuText.includes(text)) && !['Jam buka', '0852-8100-8200', 'Petunjuk arah'].some((text) => menuText.includes(text)), `Menu content wrong: ${menuText}`);
	run('press', 'Escape');
	run('wait', '300');
	// On a phone the header has no WhatsApp button, so the hero offers it beside directions.
	const phoneHero = value(`[...document.querySelectorAll('.hero .actions a')].filter((a) => a.checkVisibility()).map((a) => a.textContent.trim())`);
	assert(JSON.stringify(phoneHero) === '["Petunjuk arah","Chat WhatsApp"]', `Phone hero actions wrong: ${JSON.stringify(phoneHero)}`);
	run('click', '.menu-button');
	run('wait', '400');
	run('press', 'Escape');
	run('wait', '300');
	menuNow = menuState();
	assert(!menuNow.open && menuNow.expanded === 'false', `Esc did not close the menu: ${JSON.stringify(menuNow)}`);
	run('click', '.menu-button');
	run('wait', '400');
	run('click', '#menu a[href="#pemeriksaan"]');
	run('wait', '1500');
	const afterLink = value(`({ open: document.getElementById('menu').open, top: document.getElementById('pemeriksaan-title').getBoundingClientRect().top })`);
	assert(!afterLink.open && afterLink.top > 60 && afterLink.top < 400, `Menu link did not close and scroll: ${JSON.stringify(afterLink)}`);
	// Widening past the phone layout (a tablet turned sideways) closes the open menu instead of leaving the page locked.
	run('set', 'viewport', '800', '900');
	run('click', '.menu-button');
	run('wait', '400');
	assert(menuState().open, 'Menu did not open at 800px');
	run('set', 'viewport', '1440', '900');
	run('wait', '500');
	menuNow = menuState();
	assert(!menuNow.open && menuNow.expanded === 'false', `Menu stayed open after widening: ${JSON.stringify(menuNow)}`);
	console.log('Phone menu: ok');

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
	await pool.query('DELETE FROM market_price_snapshots WHERE id = ANY($1::uuid[])', [[...marketIds, goldYesterdayId]]);
	await pool.end();
	spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, 'close'], { windowsHide: true });
}
