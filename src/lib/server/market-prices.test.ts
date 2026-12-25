import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { antamProvider, fetchAntam, fetchAntamViaScraper, fetchGold, isConfigured, MarketError, marketPrices, parseAntamPrice, parseFrankfurterRate, parseMetalprice, publicMarketPrices, refreshMarketSource } from './market-prices';
import { currentSlot, nextSlot, previousSlot, scheduleEnabled } from './market-schedule';
import { auth, authPool } from './auth';
import { yoga } from './graphql';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const metalprice = { success: true, base: 'USD', rates: { XAU: 1 / 4000, XAG: 1 / 50, XPD: 1 / 1200, IDR: 16500 } };
// The "Harga Hari Ini" block of logammulia.com exactly as Firecrawl returned it in production on 9 December 2026.
const antamPage = "## Harga Hari Ini\n\nTerakhir diperbarui: Rabu, 09 Desember 2026 \| 06:02 WIB\n\nHarga Beli Emas\n\n\nRp 2,510,000/gr\n\n![arrow down](https://logammulia.com/images/dashboard/ic-price-down.svg)\n\nRp 15,000\n\n\nSelengkapnya\n\n\nBRANKAS\n\n\nRp 2,452,120/gr\n\n![arrow down](https://logammulia.com/images/dashboard/ic-price-down.svg)\n\nRp 15,000\n\n\nSelengkapnya\n\n\nBRANKAS Korporat\n\n\nRp 2,450,600/gr\n\n![arrow down](https://logammulia.com/images/dashboard/ic-price-down.svg)\n\nRp 15,000\n\n\nSelengkapnya\n\n\nHarga Beli Perak\n\n\nRp 31,450/gr\n\n![arrow down](https://logammulia.com/images/dashboard/ic-price-down.svg)\n\nRp 300\n\n\nSelengkapnya\n\n\nHarga Jual Emas\n\n\nRp 2,235,000/gr\n\n![arrow down](https://logammulia.com/images/dashboard/ic-price-down.svg)\n\nRp 15,000\n\n\nSelengkapnya\n\n\nApa yang kami tawarkan\n\n\n## Produk dan Layanan Kami\n\nKami menyediakan produk dan layanan terbaik untuk memenuhi kebutuhan Anda.";
// The same block as the Scraper API's stealth browser returned it on 22 December 2026 (relative icon paths, single blank lines).
const scraperPage = "Harga Hari Ini\n--------------\n\nTerakhir diperbarui: Selasa, 22 Desember 2026 | 08:50 WIB\n\nHarga Beli Emas\n\nRp 2,438,000/gr\n\n![arrow down](/images/dashboard/ic-price-down.svg)\n\nRp 20,000\n\nSelengkapnya\n\nBRANKAS\n\nRp 2,380,120/gr\n\n![arrow down](/images/dashboard/ic-price-down.svg)\n\nRp 20,000\n\nSelengkapnya\n\nBRANKAS Korporat\n\nRp 2,378,600/gr\n\n![arrow down](/images/dashboard/ic-price-down.svg)\n\nRp 20,000\n\nSelengkapnya\n\nHarga Beli Perak\n\nRp 29,550/gr\n\n![arrow down](/images/dashboard/ic-price-down.svg)\n\nRp 600\n\nSelengkapnya\n\nHarga Jual Emas\n\nRp 2,159,000/gr\n\n![arrow down](/images/dashboard/ic-price-down.svg)\n\nRp 28,000\n\nSelengkapnya\n\nApa yang kami tawarkan\n\nProduk dan Layanan Kami\n-----------------------";
const scraperAntam = { idr_per_gram: '2438000', buyback_idr_per_gram: '2159000', source_updated_at: '2026-12-22T01:50:00.000Z', change_idr_per_gram: '-20000', buyback_change_idr_per_gram: '-28000' };
const typeOf = async (promise: Promise<unknown>) => promise.then(() => 'resolved', (error) => error instanceof MarketError ? error.type : 'other');

describe('market price parsing', () => {
	it('reads MetalpriceAPI quotes as dollars per ounce and refuses missing or absurd gold', () => {
		expect(parseMetalprice(metalprice)).toEqual({ xauUsdOz: 4000, xagUsdOz: 50, xpdUsdOz: 1200, usdIdr: 16500 });
		expect(parseMetalprice({ success: true, rates: { XAU: 1 / 4000, IDR: 1 } })).toMatchObject({ xagUsdOz: null, xpdUsdOz: null, usdIdr: null });
		for (const body of [null, { success: false, error: { info: 'secret' } }, { success: true, rates: {} }, { success: true, rates: { XAU: 0 } }, { success: true, rates: { XAU: 1 } }]) {
			expect(() => parseMetalprice(body)).toThrow(MarketError);
		}
	});
	it('reads the Frankfurter USD to rupiah rate and refuses other bases or absurd values', () => {
		expect(parseFrankfurterRate({ amount: 1, base: 'USD', date: '2026-12-08', rates: { IDR: 18398 } })).toBe(18398);
		for (const body of [null, {}, { base: 'EUR', rates: { IDR: 18398 } }, { base: 'USD', rates: { IDR: 12 } }, { base: 'USD', rates: { IDR: '18398' } }]) expect(parseFrankfurterRate(body)).toBeNull();
	});
	it('reads the Antam buy price, buyback, update time and Antam changes from the live page and nothing else', () => {
		expect(parseAntamPrice(antamPage)).toEqual({ buy: 2510000, buyback: 2235000, updatedAt: '2026-12-08T23:02:00.000Z', buyChange: -15000, buybackChange: -15000 });
		// Dot thousands and cents are read the same way; the buyback and update time are optional.
		expect(parseAntamPrice('Harga Beli Emas\n\nRp 2.510.000,00/gr')).toEqual({ buy: 2510000, buyback: null, updatedAt: null, buyChange: null, buybackChange: null });
		expect(parseAntamPrice('Harga Beli Emas\nRp2510000 / gram\nHarga Jual Emas\nRp 2,235,000/gr')).toEqual({ buy: 2510000, buyback: 2235000, updatedAt: null, buyChange: null, buybackChange: null });
		// Without its own price right after the label (BRANKAS, silver, the change line) there is no buy price.
		expect(parseAntamPrice(antamPage.replace('Harga Beli Emas', 'Harga Emas'))).toBeNull();
		expect(parseAntamPrice('Harga Beli Emas\n\n![arrow down](x.svg)\n\nRp 15,000\n\nBRANKAS\n\nRp 2,452,120/gr')).toBeNull();
		expect(parseAntamPrice('Harga Beli Perak\n\nRp 31,450/gr')).toBeNull();
		// Implausible or mixed separators are refused rather than misread.
		expect(parseAntamPrice('Harga Beli Emas\n\nRp 31,450/gr')).toBeNull();
		expect(parseAntamPrice('Harga Beli Emas\n\nRp 2,510.000/gr')).toBeNull();
		expect(parseAntamPrice('Harga Beli Emas\n\nRp 2,510,000/gr\n\nHarga Jual Emas\n\nRp 9/gr')).toEqual({ buy: 2510000, buyback: null, updatedAt: null, buyChange: null, buybackChange: null });
		// An unreadable update time is dropped, not guessed.
		expect(parseAntamPrice(antamPage.replace('Desember', 'Desembr'))?.updatedAt).toBeNull();
		// Any weekday spelling is accepted; a date that does not exist is dropped instead of rolling over.
		expect(parseAntamPrice(antamPage.replace('Rabu, 09 Desember', "Jum'at, 11 Desember"))?.updatedAt).toBe('2026-12-10T23:02:00.000Z');
		expect(parseAntamPrice(antamPage.replace('09 Desember', '31 Februari'))?.updatedAt).toBeNull();
		expect(parseAntamPrice(antamPage.replace('06:02', '24:02'))?.updatedAt).toBeNull();
		expect(parseAntamPrice('')).toBeNull();
		// Antam's own change: up, unchanged, or unknown when the arrow says neither; never the next price.
		expect(parseAntamPrice(antamPage.replaceAll('arrow down', 'arrow up').replaceAll('ic-price-down', 'ic-price-up'))).toMatchObject({ buyChange: 15000, buybackChange: 15000 });
		expect(parseAntamPrice('Harga Beli Emas\n\nRp 2,510,000/gr\n\nRp 0\n\nSelengkapnya')).toMatchObject({ buyChange: 0 });
		expect(parseAntamPrice(antamPage.replace('![arrow down](https://logammulia.com/images/dashboard/ic-price-down.svg)', '![](https://logammulia.com/images/dashboard/ic.svg)'))).toMatchObject({ buyChange: null, buybackChange: -15000 });
		expect(parseAntamPrice('Harga Beli Emas\n\nRp 2,510,000/gr\n\n![arrow down](x.svg)\n\nRp 2,452,120/gr')).toMatchObject({ buyChange: null });
	});
});

describe('market price fetching', () => {
	it('converts world gold to rupiah per gram and falls back to Frankfurter for the rate', async () => {
		const urls: string[] = [];
		const gold = await fetchGold('test-key', (async (url: string) => { urls.push(url); return json(metalprice); }) as typeof fetch);
		expect(gold).toEqual({ xau_usd_oz: '4000.00', xag_usd_oz: '50.00', xpd_usd_oz: '1200.00', usd_idr: '16500.00', usd_idr_source: 'metalpriceapi', idr_per_gram: String(Math.round((4000 * 16500) / 31.1034768)) });
		expect(urls).toHaveLength(1);
		const withoutRate = { ...metalprice, rates: { XAU: 1 / 4000 } };
		const fallback = await fetchGold('test-key', (async (url: string) => url.includes('frankfurter') ? json({ amount: 1, base: 'USD', rates: { IDR: 16000 } }) : json(withoutRate)) as typeof fetch);
		expect(fallback).toMatchObject({ usd_idr: '16000.00', usd_idr_source: 'frankfurter', xag_usd_oz: null });
		expect(await typeOf(fetchGold('test-key', (async (url: string) => url.includes('frankfurter') ? new Response('', { status: 500 }) : json(withoutRate)) as typeof fetch))).toBe('invalid_data');
		expect(await typeOf(fetchGold('test-key', (async () => json({}, 401)) as typeof fetch))).toBe('provider_http');
		expect(await typeOf(fetchGold('test-key', (async () => { throw new TypeError('fetch failed'); }) as typeof fetch))).toBe('network');
	});
	it('retries Firecrawl on provider errors but stops when the page no longer matches', async () => {
		const noPause = async () => {};
		let calls = 0;
		const flaky = (async () => (++calls < 3 ? json({}, 502) : json({ success: true, data: { markdown: antamPage } }))) as typeof fetch;
		expect(await fetchAntam('test-key', flaky, noPause)).toEqual({ idr_per_gram: '2510000', buyback_idr_per_gram: '2235000', source_updated_at: '2026-12-08T23:02:00.000Z', change_idr_per_gram: '-15000', buyback_change_idr_per_gram: '-15000' });
		expect(calls).toBe(3);
		calls = 0;
		const changed = (async () => { calls++; return json({ success: true, data: { markdown: '# Halaman baru' } }); }) as typeof fetch;
		expect(await typeOf(fetchAntam('test-key', changed, noPause))).toBe('parse_failed');
		expect(calls).toBe(1);
		expect(await typeOf(fetchAntam('test-key', (async () => json({ success: false })) as typeof fetch, noPause))).toBe('provider_rejected');
		// Firecrawl answers fine but Logam Mulia refused it: a refusal, retried, never read as a changed page.
		calls = 0;
		const blocked = (async () => { calls++; return json({ success: true, data: { markdown: 'Access Denied', metadata: { statusCode: 403 } } }); }) as typeof fetch;
		const refusal = await fetchAntam('test-key', blocked, noPause).then(() => null, (error: MarketError) => error);
		expect([refusal?.type, refusal?.httpStatus]).toEqual(['source_blocked', 403]);
		expect(calls).toBe(3);
	});
	it('asks Firecrawl for the page from Indonesia and names its refusals by status, retrying only passing faults', async () => {
		const noPause = async () => {};
		let sent: Record<string, unknown> = {}, calls = 0;
		const answer = (status: number, body: unknown) => (async (_url: string, init: RequestInit) => { calls++; sent = JSON.parse(String(init.body)); return json(body, status); }) as unknown as typeof fetch;
		const failure = async (status: number, body: unknown) => {
			calls = 0;
			const error = await fetchAntam('test-key', answer(status, body), noPause).then(() => null, (caught: MarketError) => caught);
			return error && [error.type, error.httpStatus, error.code, calls];
		};
		expect(await failure(401, { success: false, error: 'Unauthorized: Invalid token' })).toEqual(['provider_auth', 401, null, 1]);
		expect(sent).toMatchObject({ url: 'https://www.logammulia.com', waitFor: 2000, timeout: 45000, location: { country: 'ID', languages: ['id-ID'] } });
		expect(await failure(402, { success: false, error: 'Payment Required: Insufficient credits' })).toEqual(['provider_quota', 402, null, 1]);
		expect(await failure(403, { success: false, error: 'We apologize…', code: 'UNSUPPORTED_SITE' })).toEqual(['provider_forbidden', 403, 'UNSUPPORTED_SITE', 1]);
		expect(await failure(408, { success: false, error: 'Request timed out', code: 'SCRAPE_TIMEOUT' })).toEqual(['source_timeout', 408, 'SCRAPE_TIMEOUT', 1]);
		expect(await failure(429, { success: false, error: 'Rate limit exceeded' })).toEqual(['provider_rate_limited', 429, null, 1]);
		expect(await failure(500, { success: false, error: 'Internal Server Error', code: 'UNKNOWN_ERROR' })).toEqual(['provider_failed', 500, 'UNKNOWN_ERROR', 3]);
		// Only a bare identifier is kept as the code: never a message that could carry anything else.
		expect(await failure(400, { success: false, code: 'Bad request: see https://example.com' })).toEqual(['provider_http', 400, null, 1]);
	});
	it('reads Antam through the Scraper API stealth browser and names its refusals by status', async () => {
		const noPause = async () => {};
		let sent: { url?: string; init?: RequestInit } = {}, calls = 0;
		const answer = (status: number, body: unknown) => (async (url: string, init: RequestInit) => { calls++; sent = { url, init }; return json(body, status); }) as unknown as typeof fetch;
		expect(await fetchAntamViaScraper('http://scrapling-api:8080', 'scraper-key', answer(200, { url: 'https://www.logammulia.com', status: 200, mode: 'stealth', content: [scraperPage] }), noPause)).toEqual(scraperAntam);
		expect(sent.url).toBe('http://scrapling-api:8080/v1/fetch');
		expect(new Headers(sent.init?.headers).get('x-api-key')).toBe('scraper-key');
		expect(JSON.parse(String(sent.init?.body))).toMatchObject({ url: 'https://www.logammulia.com', mode: 'stealth', output: 'markdown' });
		// The API is told to wait for a price per gram, not for its label, which the page shows first.
		const [, pattern, flags] = JSON.parse(String(sent.init?.body)).wait_selector.match(/^text=\/(.+)\/(\w*)$/);
		const shown = new RegExp(pattern, flags);
		expect(['Rp 2,442,000/gr', 'Rp 2.442.000 / gram'].every((text) => shown.test(text))).toBe(true);
		expect(['Harga Beli Emas', 'Rp 2,000', 'Rp 0/gr', 'Rp 31,450/gr'].some((text) => shown.test(text))).toBe(false);
		const failure = async (status: number, body: unknown = { detail: 'x' }) => {
			calls = 0;
			const error = await fetchAntamViaScraper('http://scrapling-api:8080', 'scraper-key', answer(status, body), noPause).then(() => null, (caught: MarketError) => caught);
			return error && [error.type, error.httpStatus, calls];
		};
		expect(await failure(401)).toEqual(['provider_auth', 401, 1]);
		expect(await failure(400)).toEqual(['provider_forbidden', 400, 1]);
		expect(await failure(429)).toEqual(['provider_rate_limited', 429, 1]);
		expect(await failure(504)).toEqual(['source_timeout', 504, 1]);
		// All browsers busy (503) or the fetch failed (502): passing faults, retried.
		expect(await failure(503)).toEqual(['provider_failed', 503, 3]);
		expect(await failure(502)).toEqual(['provider_failed', 502, 3]);
		// Logam Mulia refused the browser: retried, never read as a changed page.
		expect(await failure(200, { status: 403, content: ['Access Denied'] })).toEqual(['source_blocked', 403, 3]);
		expect(await failure(200, { status: 200, content: ['# Halaman baru'] })).toEqual(['parse_failed', null, 2]);
		// Read before the price was drawn (December 2026: 200 with no content, or the label without its figure): one more try.
		expect(await failure(200, { status: 200, content: [] })).toEqual(['source_incomplete', null, 2]);
		expect(await failure(200, { status: 200, content: ['Harga Hari Ini\n\nHarga Beli Emas\n\nHarga Jual Emas'] })).toEqual(['source_incomplete', null, 2]);
		expect(await failure(200, { status: 200 })).toEqual(['provider_rejected', null, 3]);
		// A page read too early once is read again within the same run.
		let first = true;
		const late = (async () => { const content = first ? [] : [scraperPage]; first = false; return json({ status: 200, content }); }) as unknown as typeof fetch;
		expect(await fetchAntamViaScraper('http://scrapling-api:8080', 'scraper-key', late, noPause)).toEqual(scraperAntam);
	});
	it('uses the Scraper API for Antam when both of its settings are set, else Firecrawl', () => {
		expect(antamProvider({ SCRAPER_API_URL: 'http://scrapling-api:8080/', SCRAPER_API_KEY: ' k ', FIRECRAWL_API_KEY: 'f' })).toEqual({ kind: 'scraper-api', url: 'http://scrapling-api:8080', key: 'k' });
		expect(antamProvider({ SCRAPER_API_URL: 'http://scrapling-api:8080', FIRECRAWL_API_KEY: 'f' })).toEqual({ kind: 'firecrawl', key: 'f' });
		expect(antamProvider({ SCRAPER_API_KEY: 'k' })).toBeNull();
		expect(isConfigured('antam', { SCRAPER_API_URL: 'http://scrapling-api:8080', SCRAPER_API_KEY: 'k' })).toBe(true);
		expect(isConfigured('antam', { METALPRICE_API_KEY: 'm' })).toBe(false);
		expect(isConfigured('metalpriceapi', { SCRAPER_API_URL: 'http://scrapling-api:8080', SCRAPER_API_KEY: 'k' })).toBe(false);
	});
});

describe('market schedule', () => {
	const at = (iso: string) => new Date(iso);
	it('runs world gold hourly 09.00–17.00 WIB and Antam at 08.30, 12.00 and 15.00 WIB, Monday to Saturday', () => {
		// Wednesday 9 December 2026, 10.20 WIB.
		expect(currentSlot('metalpriceapi', at('2026-12-09T03:20:00Z'))?.toISOString()).toBe('2026-12-09T03:00:00.000Z');
		expect(currentSlot('antam', at('2026-12-09T03:20:00Z'))?.toISOString()).toBe('2026-12-09T01:30:00.000Z');
		expect(nextSlot('antam', at('2026-12-09T03:20:00Z')).toISOString()).toBe('2026-12-09T05:00:00.000Z');
		// 07.00 WIB: no slot yet today.
		expect(currentSlot('metalpriceapi', at('2026-12-09T00:00:00Z'))).toBeNull();
		// Saturday 18.00 WIB: the next gold slot is Monday 09.00 WIB; Sunday has none.
		expect(nextSlot('metalpriceapi', at('2026-12-12T11:00:00Z')).toISOString()).toBe('2026-12-14T02:00:00.000Z');
		expect(currentSlot('antam', at('2026-12-13T06:00:00Z'))).toBeNull();
		// 23.30 UTC on Tuesday is already Wednesday 06.30 WIB.
		expect(nextSlot('antam', at('2026-12-08T23:30:00Z')).toISOString()).toBe('2026-12-09T01:30:00.000Z');
		// The latest slot that has passed: on Sunday and early Monday it is still Saturday's last one.
		expect(previousSlot('antam', at('2026-12-13T06:00:00Z')).toISOString()).toBe('2026-12-12T08:00:00.000Z');
		expect(previousSlot('metalpriceapi', at('2026-12-14T01:00:00Z')).toISOString()).toBe('2026-12-12T10:00:00.000Z');
		expect(previousSlot('metalpriceapi', at('2026-12-09T03:20:00Z')).toISOString()).toBe('2026-12-09T03:00:00.000Z');
	});
	it('fetches on schedule in the built server only, unless the setting says otherwise', () => {
		expect(scheduleEnabled(false, undefined)).toBe(true);
		expect(scheduleEnabled(false, 'off')).toBe(false);
		expect(scheduleEnabled(true, undefined)).toBe(false);
		expect(scheduleEnabled(true, '')).toBe(false);
		expect(scheduleEnabled(true, 'on')).toBe(true);
	});
});

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');
describe.skipIf(!local)('market price storage', () => {
	afterAll(async () => { await authPool.end(); });
	async function signIn(role: 'admin' | 'cs' | 'finance') {
		const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
		await auth.api.createUser({ body: { email, password, name: 'Market Price Test', role } });
		const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
		return response.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
	}
	const graphql = async (query: string, cookie: string, variables: Record<string, unknown> = {}) =>
		(await yoga.fetch('http://localhost:5173/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ query, variables }) })).json();

	it('records every attempt, keeps the last good value, and spends no quota twice in a slot or a cooldown', async () => {
		const admin = await signIn('admin');
		const actorId = (await auth.api.getSession({ headers: new Headers({ cookie: admin }) }))!.user.id;
		const env = { METALPRICE_API_KEY: 'test-key', FIRECRAWL_API_KEY: 'test-key' };
		let calls = 0;
		const quote = (gold: number) => (async () => { calls++; return json({ ...metalprice, rates: { ...metalprice.rates, XAU: 1 / gold } }); }) as typeof fetch;
		await authPool.query("DELETE FROM market_price_snapshots WHERE source = 'metalpriceapi'");
		const slotStart = new Date(Date.now() - 60_000);

		expect(await refreshMarketSource(authPool, 'metalpriceapi', { trigger: 'schedule', slotStart }, { env, fetcher: quote(4000) })).toEqual({ status: 'ok', error_type: null });
		expect(await refreshMarketSource(authPool, 'metalpriceapi', { trigger: 'schedule', slotStart }, { env, fetcher: quote(4100) })).toEqual({ status: 'skipped', error_type: null });
		expect(await refreshMarketSource(authPool, 'metalpriceapi', { trigger: 'manual', actorId }, { env, fetcher: quote(4100) })).toEqual({ status: 'cooldown', error_type: null });
		expect(calls).toBe(1);
		expect(await refreshMarketSource(authPool, 'metalpriceapi', { trigger: 'manual', actorId }, { env: {}, fetcher: quote(4100) })).toEqual({ status: 'not_configured', error_type: 'not_configured' });

		// Older attempts make room for a new slot: a good value, then a failure that must not replace it.
		await authPool.query("UPDATE market_price_snapshots SET fetched_at = now() - interval '2 hours' WHERE source = 'metalpriceapi'");
		expect((await refreshMarketSource(authPool, 'metalpriceapi', { trigger: 'manual', actorId }, { env, fetcher: quote(4100) })).status).toBe('ok');
		await authPool.query("UPDATE market_price_snapshots SET fetched_at = fetched_at - interval '1 hour' WHERE source = 'metalpriceapi'");
		expect(await refreshMarketSource(authPool, 'metalpriceapi', { trigger: 'schedule', slotStart }, { env, fetcher: (async () => json({}, 429)) as typeof fetch })).toEqual({ status: 'failed', error_type: 'provider_http' });

		const state = await marketPrices(authPool, env, new Date('2026-12-09T03:20:00Z'));
		expect(state.gold).toMatchObject({ xau_usd_oz: '4100.00', idr_per_gram: String(Math.round((4100 * 16500) / 31.1034768)), previous_idr_per_gram: String(Math.round((4000 * 16500) / 31.1034768)) });
		expect(state.goldStatus).toMatchObject({ configured: true, last_status: 'failed', last_error: 'provider_http', last_error_http_status: 429, last_error_code: null, next_run_at: '2026-12-09T04:00:00.000Z' });
		const stored = await authPool.query("SELECT trigger, requested_by, status, data, error_type FROM market_price_snapshots WHERE source = 'metalpriceapi' ORDER BY fetched_at");
		expect(stored.rows.map((row) => [row.trigger, row.requested_by, row.status])).toEqual([['schedule', null, 'ok'], ['manual', actorId, 'ok'], ['schedule', null, 'failed']]);
		expect(JSON.stringify(stored.rows)).not.toContain('test-key');

		// Two runs at once: one fetches, the other is told a run is already in progress.
		await authPool.query("UPDATE market_price_snapshots SET fetched_at = fetched_at - interval '1 hour' WHERE source = 'metalpriceapi'");
		let release!: () => void;
		const held = new Promise<void>((resolve) => { release = resolve; });
		const slow = (async () => { await held; return json(metalprice); }) as typeof fetch;
		const first = refreshMarketSource(authPool, 'metalpriceapi', { trigger: 'manual', actorId }, { env, fetcher: slow });
		await new Promise((resolve) => setTimeout(resolve, 200));
		expect(await refreshMarketSource(authPool, 'metalpriceapi', { trigger: 'manual', actorId }, { env, fetcher: slow })).toEqual({ status: 'busy', error_type: null });
		release();
		expect((await first).status).toBe('ok');
	}, 30000);

	it('retries a failed slot once after 15 minutes and flags only slots that brought no value', async () => {
		const env = { FIRECRAWL_API_KEY: 'test-key' };
		let calls = 0;
		const changed = (async () => { calls++; return json({ success: true, data: { markdown: '# Halaman baru' } }); }) as typeof fetch;
		const slotStart = new Date(Date.now() - 60 * 60_000);
		const age = (minutes: number) => authPool.query(`UPDATE market_price_snapshots SET fetched_at = fetched_at - make_interval(mins => $1) WHERE source = 'antam'`, [minutes]);
		await authPool.query("DELETE FROM market_price_snapshots WHERE source = 'antam'");
		try {
			expect(await refreshMarketSource(authPool, 'antam', { trigger: 'schedule', slotStart }, { env, fetcher: changed })).toEqual({ status: 'failed', error_type: 'parse_failed' });
			expect((await refreshMarketSource(authPool, 'antam', { trigger: 'schedule', slotStart }, { env, fetcher: changed })).status).toBe('skipped');
			await age(20);
			expect(await refreshMarketSource(authPool, 'antam', { trigger: 'schedule', slotStart }, { env, fetcher: changed })).toEqual({ status: 'failed', error_type: 'parse_failed' });
			await age(20);
			expect((await refreshMarketSource(authPool, 'antam', { trigger: 'schedule', slotStart }, { env, fetcher: changed })).status).toBe('skipped');
			expect(calls).toBe(2);

			// A good value after Saturday's last slot is not late on Sunday or right at Monday's slot, only once
			// Monday's slot has passed without a value.
			await authPool.query(`INSERT INTO market_price_snapshots (id, source, trigger, fetched_at, status, data) VALUES ($1, 'antam', 'schedule', '2030-01-05T09:00:00Z', 'ok', '{"idr_per_gram":"2350000"}')`, [randomUUID()]);
			const behind = async (now: string) => (await marketPrices(authPool, env, new Date(now))).antamStatus.behind;
			// A value stored before the buyback and update time were read still shows, with both empty.
			expect((await marketPrices(authPool, env, new Date('2030-01-06T05:00:00Z'))).antam).toMatchObject({ idr_per_gram: '2350000', buyback_idr_per_gram: null, source_updated_at: null, previous_buyback_idr_per_gram: null, change_idr_per_gram: null, buyback_change_idr_per_gram: null });
			expect(await behind('2030-01-06T05:00:00Z')).toBe(false);
			expect(await behind('2030-01-07T05:20:00Z')).toBe(false);
			expect(await behind('2030-01-07T06:00:00Z')).toBe(true);
		} finally {
			await authPool.query("DELETE FROM market_price_snapshots WHERE source = 'antam'");
		}
	}, 30000);

	it('stores Antam read through the Scraper API when it is configured, without calling Firecrawl', async () => {
		const env = { SCRAPER_API_URL: 'http://scrapling-api:8080', SCRAPER_API_KEY: 'scraper-key', FIRECRAWL_API_KEY: 'firecrawl-key' };
		const urls: string[] = [];
		const fetcher = (async (url: string) => { urls.push(url); return json({ status: 200, content: [scraperPage] }); }) as typeof fetch;
		await authPool.query("DELETE FROM market_price_snapshots WHERE source = 'antam'");
		try {
			expect(await refreshMarketSource(authPool, 'antam', { trigger: 'schedule', slotStart: new Date(Date.now() - 60_000) }, { env, fetcher })).toEqual({ status: 'ok', error_type: null });
			expect(urls).toEqual(['http://scrapling-api:8080/v1/fetch']);
			const stored = await authPool.query("SELECT status, data FROM market_price_snapshots WHERE source = 'antam'");
			expect(stored.rows).toEqual([{ status: 'ok', data: scraperAntam }]);
		} finally {
			await authPool.query("DELETE FROM market_price_snapshots WHERE source = 'antam'");
		}
	});

	it('shows the public only recent figures and their times, never fetch status or errors', async () => {
		const add = (source: string, fetchedAt: string, status: 'ok' | 'failed', data: Record<string, unknown> | null) =>
			authPool.query(`INSERT INTO market_price_snapshots (id, source, trigger, fetched_at, status, data, error_type) VALUES ($1, $2, 'schedule', $3, $4, $5, $6)`,
				[randomUUID(), source, fetchedAt, status, data && JSON.stringify(data), status === 'failed' ? 'provider_http' : null]);
		await authPool.query('DELETE FROM market_price_snapshots');
		try {
			expect(await publicMarketPrices(authPool, new Date('2031-02-03T05:00:00Z'))).toEqual({ gold: null, antam: null });
			await add('metalpriceapi', '2031-02-03T03:00:00Z', 'ok', { xau_usd_oz: '4000.00', xag_usd_oz: '50.00', xpd_usd_oz: null, usd_idr: '16500.00', usd_idr_source: 'metalpriceapi', idr_per_gram: '2121951' });
			await add('metalpriceapi', '2031-02-03T04:00:00Z', 'failed', null);
			await add('antam', '2031-02-03T01:30:00Z', 'ok', { idr_per_gram: '2510000', buyback_idr_per_gram: '2235000', source_updated_at: '2031-02-02T23:02:00.000Z', change_idr_per_gram: '-15000', buyback_change_idr_per_gram: null });
			const shown = await publicMarketPrices(authPool, new Date('2031-02-03T05:00:00Z'));
			// A later failure does not hide the last good value, and nothing about it is shown.
			expect(shown).toEqual({
				gold: { fetched_at: '2031-02-03T03:00:00.000Z', idr_per_gram: '2121951', change_idr_per_gram: null },
				antam: { fetched_at: '2031-02-03T01:30:00.000Z', idr_per_gram: '2510000', buyback_idr_per_gram: '2235000', change_idr_per_gram: '-15000', buyback_change_idr_per_gram: null }
			});
			// The world price's change is against the previous WIB day's last good value, never an earlier hour of the
			// same day or a day further back.
			await add('metalpriceapi', '2031-02-01T09:00:00Z', 'ok', { idr_per_gram: '2000000' });
			expect((await publicMarketPrices(authPool, new Date('2031-02-03T05:00:00Z'))).gold?.change_idr_per_gram).toBeNull();
			await add('metalpriceapi', '2031-02-02T08:00:00Z', 'ok', { idr_per_gram: '2130000' });
			await add('metalpriceapi', '2031-02-02T10:00:00Z', 'ok', { idr_per_gram: '2125000' });
			await add('metalpriceapi', '2031-02-02T16:59:00Z', 'ok', { idr_per_gram: '2110000' });
			await add('metalpriceapi', '2031-02-02T17:30:00Z', 'ok', { idr_per_gram: '2190000' });
			// 16:59 UTC on 2 Feb is 23:59 WIB, the last value of 2 Feb; 17:30 UTC is already 3 Feb in WIB.
			expect((await publicMarketPrices(authPool, new Date('2031-02-03T05:00:00Z'))).gold?.change_idr_per_gram).toBe('11951');
			// Three days after the last good value, a source is no longer shown.
			expect(await publicMarketPrices(authPool, new Date('2031-02-06T02:00:00Z'))).toEqual({ gold: expect.objectContaining({ idr_per_gram: '2121951' }), antam: null });
			expect(await publicMarketPrices(authPool, new Date('2031-02-06T04:00:00Z'))).toEqual({ gold: null, antam: null });
		} finally {
			await authPool.query('DELETE FROM market_price_snapshots');
		}
	}, 30000);

	it('compares Antam with its previous published price, not with a fetch of the same price', async () => {
		const env = { FIRECRAWL_API_KEY: 'test-key' };
		const add = (fetchedAt: string, data: Record<string, string>) =>
			authPool.query(`INSERT INTO market_price_snapshots (id, source, trigger, fetched_at, status, data) VALUES ($1, 'antam', 'schedule', $2, 'ok', $3)`, [randomUUID(), fetchedAt, JSON.stringify(data)]);
		const monday = { idr_per_gram: '2525000', buyback_idr_per_gram: '2250000', source_updated_at: '2031-01-05T23:02:00.000Z' };
		const tuesday = { idr_per_gram: '2510000', buyback_idr_per_gram: '2235000', source_updated_at: '2031-01-06T23:02:00.000Z' };
		await authPool.query("DELETE FROM market_price_snapshots WHERE source = 'antam'");
		try {
			await add('2031-01-06T01:30:00Z', monday);
			// Tuesday's price fetched at all three slots.
			await add('2031-01-07T01:30:00Z', tuesday);
			await add('2031-01-07T05:00:00Z', tuesday);
			await add('2031-01-07T08:00:00Z', tuesday);
			const now = new Date('2031-01-07T09:00:00Z');
			expect((await marketPrices(authPool, env, now)).antam).toMatchObject({ idr_per_gram: '2510000', previous_idr_per_gram: '2525000', buyback_idr_per_gram: '2235000', previous_buyback_idr_per_gram: '2250000', source_updated_at: tuesday.source_updated_at, previous_source_updated_at: monday.source_updated_at });
			// A value stored without Antam's update time is compared with the fetch before it.
			await add('2031-01-08T01:30:00Z', { idr_per_gram: '2600000' });
			expect((await marketPrices(authPool, env, new Date('2031-01-08T02:00:00Z'))).antam).toMatchObject({ idr_per_gram: '2600000', previous_idr_per_gram: '2510000', source_updated_at: null, previous_source_updated_at: tuesday.source_updated_at });
		} finally {
			await authPool.query("DELETE FROM market_price_snapshots WHERE source = 'antam'");
		}
	}, 30000);

	it('shows market data and manual refresh to administrators only', async () => {
		const admin = await signIn('admin'), cs = await signIn('cs'), finance = await signIn('finance');
		const query = 'query { adminMarketPrices { gold { idr_per_gram } goldStatus { configured } antamStatus { configured next_run_at } } }';
		const mutation = 'mutation($source: MarketSource!) { refreshMarketPrices(source: $source) { status error_type } }';
		for (const cookie of ['', cs, finance]) {
			for (const result of [await graphql(query, cookie), await graphql(mutation, cookie, { source: 'antam' })]) {
				expect(result.errors).toBeDefined();
				expect(result.data ?? null).toBeNull();
			}
		}
		const before = await authPool.query("SELECT count(*)::int AS count FROM market_price_snapshots WHERE source = 'antam'");
		const read = await graphql(query, admin);
		expect(read.errors).toBeUndefined();
		expect(read.data.adminMarketPrices.antamStatus).toEqual({ configured: false, next_run_at: null });
		// The test server has no API keys: the refresh says so and records nothing.
		expect((await graphql(mutation, admin, { source: 'antam' })).data.refreshMarketPrices).toEqual({ status: 'not_configured', error_type: 'not_configured' });
		expect((await graphql(mutation, admin, { source: 'other' })).errors).toBeDefined();
		const after = await authPool.query("SELECT count(*)::int AS count FROM market_price_snapshots WHERE source = 'antam'");
		expect(after.rows[0].count).toBe(before.rows[0].count);
	}, 30000);
});
