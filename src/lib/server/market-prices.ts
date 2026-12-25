import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { nextSlot, previousSlot, type MarketSource } from './market-schedule';

// Market data for administrators: world gold from MetalpriceAPI (rupiah rate from MetalpriceAPI, else the ECB
// reference rate through Frankfurter) and the Antam price per gram read from logammulia.com, which refuses a plain server
// request: through the company's own Scraper API (a stealth browser) when SCRAPER_API_URL and SCRAPER_API_KEY are set,
// else through Firecrawl. Nothing here publishes a price; the admin still publishes reference prices.

const OUNCE_IN_GRAMS = 31.1034768;
const MANUAL_COOLDOWN = '5 minutes';
// A scheduled slot gets one more try this long after a failed attempt, and no more than two attempts in all.
const SLOT_RETRY_AFTER = '15 minutes';
const SLOT_ATTEMPTS = 2;
const FRANKFURTER_URL = 'https://api.frankfurter.dev/v1/latest?base=USD&symbols=IDR';

export type ErrorType = 'not_configured' | 'network' | 'timeout' | 'provider_http' | 'provider_rejected' | 'source_blocked' | 'invalid_data' | 'parse_failed'
	| 'provider_auth' | 'provider_quota' | 'provider_forbidden' | 'provider_rate_limited' | 'source_timeout' | 'source_incomplete' | 'provider_failed';
// httpStatus and code: the provider's HTTP status and its bare machine error code, kept with the attempt; never its message.
export class MarketError extends Error {
	constructor(readonly type: ErrorType, readonly httpStatus: number | null = null, readonly code: string | null = null) { super(type); }
}
type Fetch = typeof fetch;
type Env = Record<string, string | undefined>;
export type GoldData = { xau_usd_oz: string; xag_usd_oz: string | null; xpd_usd_oz: string | null; usd_idr: string; usd_idr_source: 'metalpriceapi' | 'frankfurter'; idr_per_gram: string };
/** The changes are Antam's own, signed rupiah per gram as its page shows them; null when the page did not say clearly. */
export type AntamData = { idr_per_gram: string; buyback_idr_per_gram: string | null; source_updated_at: string | null; change_idr_per_gram: string | null; buyback_change_idr_per_gram: string | null };

const keyName: Record<MarketSource, string> = { metalpriceapi: 'METALPRICE_API_KEY', antam: 'FIRECRAWL_API_KEY' };
const keyOf = (source: MarketSource, env: Env) => env[keyName[source]]?.trim() || null;

/** Where the Antam page is read: the Scraper API when both of its settings are set, else Firecrawl, else nowhere. */
export type AntamProvider = { kind: 'scraper-api'; url: string; key: string } | { kind: 'firecrawl'; key: string };
export function antamProvider(env: Env = process.env): AntamProvider | null {
	const url = env.SCRAPER_API_URL?.trim().replace(/\/+$/, ''), key = env.SCRAPER_API_KEY?.trim();
	if (url && key) return { kind: 'scraper-api', url, key };
	const firecrawl = keyOf('antam', env);
	return firecrawl ? { kind: 'firecrawl', key: firecrawl } : null;
}
export const isConfigured = (source: MarketSource, env: Env = process.env) => source === 'antam' ? antamProvider(env) !== null : keyOf(source, env) !== null;

const positive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;
const fixed = (value: number, digits = 2) => value.toFixed(digits);

/** MetalpriceAPI quotes units per US dollar; metals become US dollars per troy ounce. */
export function parseMetalprice(body: unknown) {
	const data = body as { success?: unknown; rates?: Record<string, unknown> } | null;
	if (!data || data.success !== true || !data.rates) throw new MarketError('provider_rejected');
	const { XAU, XAG, XPD, IDR } = data.rates;
	if (!positive(XAU)) throw new MarketError('invalid_data');
	const xau = 1 / XAU;
	if (xau < 100 || xau > 100_000) throw new MarketError('invalid_data');
	return {
		xauUsdOz: xau,
		xagUsdOz: positive(XAG) ? 1 / XAG : null,
		xpdUsdOz: positive(XPD) ? 1 / XPD : null,
		usdIdr: positive(IDR) && IDR >= 5_000 && IDR <= 100_000 ? IDR : null
	};
}

/** Frankfurter publishes the ECB reference rate once a working day: { base: 'USD', rates: { IDR: 18398 } }. */
export function parseFrankfurterRate(body: unknown): number | null {
	const data = body as { base?: unknown; rates?: Record<string, unknown> } | null;
	const rate = data?.base === 'USD' ? data.rates?.IDR : undefined;
	return positive(rate) && rate >= 5_000 && rate <= 100_000 ? rate : null;
}

/** A rupiah amount per gram written with comma or dot thousands ("2,510,000", "2.510.000,00"), within a sane range. */
function gramAmount(raw: string): number | null {
	const value = raw.replace(/[.,]\d{1,2}$/, '');
	if (!/^\d{1,3}(?:([.,])\d{3}(?:\1\d{3})*)?$|^\d+$/.test(value)) return null;
	const amount = Number(value.replace(/[.,]/g, ''));
	return amount >= 500_000 && amount <= 20_000_000 ? amount : null;
}
const months = ['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember'];

/**
 * The "Harga Hari Ini" block of logammulia.com as Firecrawl markdown (December 2026):
 * "Terakhir diperbarui: Rabu, 09 Desember 2026 \| 06:02 WIB", "Harga Beli Emas" (what a customer pays Antam per
 * gram) and "Harga Jual Emas" (what Antam pays, its buyback), each followed by "Rp 2,510,000/gr". Each label must be
 * followed directly by its price, so BRANKAS, silver and the "Rp 15,000" change lines are never taken as prices. Right
 * after each price the page gives Antam's own change: an arrow image ("![arrow down](…ic-price-down.svg)") and
 * "Rp 15,000". The buy price is required; the buyback, the update time and the changes are kept when present.
 */
export function parseAntamPrice(markdown: string): { buy: number; buyback: number | null; updatedAt: string | null; buyChange: number | null; buybackChange: number | null } | null {
	const read = (label: string) => {
		const match = markdown.match(new RegExp(String.raw`${label}\s+Rp\.?\s*([\d.,]+)\s*\/\s*gr(?:am)?\b`, 'i'));
		if (!match || match.index === undefined) return { price: null, change: null };
		const price = gramAmount(match[1]);
		return { price, change: price === null ? null : antamChange(markdown.slice(match.index + match[0].length)) };
	};
	const { price: buy, change: buyChange } = read('Harga Beli Emas');
	if (buy === null) return null;
	const { price: buyback, change: buybackChange } = read('Harga Jual Emas');
	let updatedAt: string | null = null;
	// Any weekday spelling up to the comma ("Rabu", "Jum'at"); a date that does not exist is dropped, not rolled over.
	const stamp = markdown.match(/Terakhir diperbarui:\s*[^,\n]{2,12},\s*(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})\s*\\?\|\s*(\d{1,2})[:.](\d{2})\s*WIB/i);
	if (stamp) {
		const month = months.indexOf(stamp[2].toLowerCase());
		const [day, year, hour, minute] = [stamp[1], stamp[3], stamp[4], stamp[5]].map(Number);
		const wib = new Date(Date.UTC(year, month, day, hour, minute));
		if (month >= 0 && hour <= 23 && minute <= 59 && wib.getUTCDate() === day && wib.getUTCMonth() === month) updatedAt = new Date(wib.getTime() - 7 * 60 * 60 * 1000).toISOString();
	}
	return { buy, buyback, updatedAt, buyChange, buybackChange };
}

/**
 * The change line directly after a price: an optional arrow image, then "Rp 15,000" (never another "/gr" price). The
 * direction comes only from an arrow that clearly says up or down; Rp 0 is no change. Anything else is unknown (null).
 */
function antamChange(rest: string): number | null {
	const match = rest.match(/^\s*(?:!\[([^\]]*)\]\(([^)]*)\)\s*)?Rp\.?\s*(\d{1,3}(?:([.,])\d{3}(?:\4\d{3})*)?|\d+)(?![\d.,]*\s*\/)/i);
	if (!match) return null;
	const amount = Number(match[3].replace(/[.,]/g, ''));
	if (amount === 0) return 0;
	if (amount > 1_000_000) return null;
	const arrow = `${match[1] ?? ''} ${match[2] ?? ''}`.toLowerCase();
	const up = /\bup\b|price-up|naik/.test(arrow), down = /\bdown\b|price-down|turun/.test(arrow);
	return up === down ? null : up ? amount : -amount;
}

async function request(fetcher: Fetch, url: string, init: RequestInit, timeout: number) {
	try {
		return await fetcher(url, { ...init, signal: AbortSignal.timeout(timeout) });
	} catch (error) {
		throw new MarketError(error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError') ? 'timeout' : 'network');
	}
}

async function fetchFrankfurter(fetcher: Fetch) {
	try {
		const response = await request(fetcher, FRANKFURTER_URL, { headers: { accept: 'application/json' } }, 10_000);
		return response.ok ? parseFrankfurterRate(await response.json()) : null;
	} catch { return null; }
}

export async function fetchGold(apiKey: string, fetcher: Fetch = fetch): Promise<GoldData> {
	const url = `https://api.metalpriceapi.com/v1/latest?api_key=${encodeURIComponent(apiKey)}&base=USD&currencies=XAU,XAG,XPD,IDR`;
	const response = await request(fetcher, url, { headers: { accept: 'application/json' } }, 15_000);
	if (!response.ok) throw new MarketError('provider_http', response.status);
	let body: unknown;
	try { body = await response.json(); } catch { throw new MarketError('invalid_data'); }
	const quote = parseMetalprice(body);
	let usdIdr = quote.usdIdr, rateSource: GoldData['usd_idr_source'] = 'metalpriceapi';
	if (usdIdr === null) { usdIdr = await fetchFrankfurter(fetcher); rateSource = 'frankfurter'; }
	if (usdIdr === null) throw new MarketError('invalid_data');
	return {
		xau_usd_oz: fixed(quote.xauUsdOz),
		xag_usd_oz: quote.xagUsdOz === null ? null : fixed(quote.xagUsdOz),
		xpd_usd_oz: quote.xpdUsdOz === null ? null : fixed(quote.xpdUsdOz),
		usd_idr: fixed(usdIdr),
		usd_idr_source: rateSource,
		idr_per_gram: String(Math.round((quote.xauUsdOz * usdIdr) / OUNCE_IN_GRAMS))
	};
}

// Firecrawl's own page timeout; the app waits a little longer so Firecrawl's answer (408) arrives first.
const FIRECRAWL_TIMEOUT = 45_000;
// Firecrawl's error answer by HTTP status (docs.firecrawl.dev/api-reference/errors), with its machine code when it is a bare identifier.
async function firecrawlError(response: Response) {
	const body = await response.json().catch(() => null) as { code?: unknown } | null;
	const code = typeof body?.code === 'string' && /^[A-Za-z0-9_]{1,60}$/.test(body.code) ? body.code : null;
	const { status } = response;
	const type: ErrorType = status === 401 ? 'provider_auth' : status === 402 ? 'provider_quota' : status === 403 ? 'provider_forbidden'
		: status === 408 ? 'source_timeout' : status === 429 ? 'provider_rate_limited' : status >= 500 ? 'provider_failed' : 'provider_http';
	return new MarketError(type, status, code);
}
// Worth another try within the same run: passing provider faults and refusals. A refused key, an empty quota, a site the
// provider will not open, a page that took too long, a rate limit or a changed page end the run; a scheduled slot still
// gets its own retry 15 minutes later.
const retried = new Set<ErrorType>(['network', 'provider_failed', 'provider_rejected', 'source_blocked']);
// Logam Mulia refused the fetcher: keep the page's own HTTP status so the admin sees the refusal (403 and the like).
const blocked = (status: number) => new MarketError('source_blocked', Number.isInteger(status) && status <= 599 ? status : null);

export async function fetchAntam(apiKey: string, fetcher: Fetch = fetch, pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))): Promise<AntamData> {
	// Through Indonesian proxies (the site may refuse visitors from abroad), with two seconds for the price block to render.
	const body = JSON.stringify({
		url: 'https://www.logammulia.com', formats: ['markdown'], onlyMainContent: true, maxAge: 0, storeInCache: false,
		waitFor: 2000, timeout: FIRECRAWL_TIMEOUT, location: { country: 'ID', languages: ['id-ID'] }
	});
	let last: MarketError = new MarketError('network');
	for (let attempt = 0; attempt < 3; attempt++) {
		if (attempt) await pause(attempt * 1500);
		try {
			const response = await request(fetcher, 'https://api.firecrawl.dev/v2/scrape', { method: 'POST', headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' }, body }, FIRECRAWL_TIMEOUT + 10_000);
			if (!response.ok) { last = await firecrawlError(response); if (!retried.has(last.type)) throw last; continue; }
			const data = await response.json().catch(() => null) as { success?: unknown; data?: { markdown?: unknown; metadata?: { statusCode?: unknown } } } | null;
			if (!data || data.success !== true) { last = new MarketError('provider_rejected'); continue; }
			// Firecrawl succeeds even when logammulia.com refuses it (403 "Access Denied"): that is a refusal to retry, not a site change.
			const pageStatus = data.data?.metadata?.statusCode;
			if (typeof pageStatus === 'number' && pageStatus >= 400) { last = blocked(pageStatus); continue; }
			if (typeof data.data?.markdown !== 'string' || !data.data.markdown) { last = new MarketError('provider_rejected'); continue; }
			const quote = parseAntamPrice(data.data.markdown);
			// A page that loads but no longer matches is a site change, not a passing glitch: do not retry it.
			if (quote === null) throw new MarketError('parse_failed');
			const text = (value: number | null) => (value === null ? null : String(value));
			return { idr_per_gram: String(quote.buy), buyback_idr_per_gram: text(quote.buyback), source_updated_at: quote.updatedAt, change_idr_per_gram: text(quote.buyChange), buyback_change_idr_per_gram: text(quote.buybackChange) };
		} catch (error) {
			last = error instanceof MarketError ? error : new MarketError('network');
			if (!retried.has(last.type)) throw last;
		}
	}
	throw last;
}

// The Scraper API's own wait for the page, in seconds; the app waits longer, as the API adds browser start-up and its queue.
const SCRAPER_TIMEOUT = 45;
// logammulia.com draws its prices with JavaScript about two seconds after the page and its network have settled, so the
// API waits for the first amount per gram itself ("Rp 2,442,000/gr"); its label alone appears before the figure.
const PRICE_SHOWN = String.raw`text=/Rp\s*\d{1,3}([.,]\d{3}){2}\s*\/\s*gr/i`;
// The Scraper API's answers by HTTP status. 503 means its browsers are all busy and 400 that it refused the URL.
function scraperError(status: number) {
	const type: ErrorType = status === 401 ? 'provider_auth' : status === 400 ? 'provider_forbidden' : status === 429 ? 'provider_rate_limited'
		: status === 504 ? 'source_timeout' : status >= 500 ? 'provider_failed' : 'provider_http';
	return new MarketError(type, status);
}

/** The Antam page through the Scraper API's stealth browser (logammulia.com renders its prices with JavaScript). */
export async function fetchAntamViaScraper(baseUrl: string, apiKey: string, fetcher: Fetch = fetch, pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))): Promise<AntamData> {
	const body = JSON.stringify({ url: 'https://www.logammulia.com', mode: 'stealth', wait_selector: PRICE_SHOWN, output: 'markdown', timeout: SCRAPER_TIMEOUT });
	let last: MarketError = new MarketError('network');
	let unread = false;
	for (let attempt = 0; attempt < 3; attempt++) {
		if (attempt) await pause(attempt * 1500);
		try {
			const response = await request(fetcher, `${baseUrl}/v1/fetch`, { method: 'POST', headers: { 'x-api-key': apiKey, 'content-type': 'application/json' }, body }, (SCRAPER_TIMEOUT + 45) * 1000);
			if (!response.ok) { last = scraperError(response.status); if (!retried.has(last.type)) throw last; continue; }
			const data = await response.json().catch(() => null) as { status?: unknown; content?: unknown } | null;
			if (!data || !Array.isArray(data.content)) { last = new MarketError('provider_rejected'); continue; }
			// The API answers 200 with the page's own status: Logam Mulia refusing the browser is a refusal to retry.
			if (typeof data.status === 'number' && data.status >= 400) { last = blocked(data.status); continue; }
			const markdown = data.content.filter((chunk): chunk is string => typeof chunk === 'string').join('\n');
			const quote = parseAntamPrice(markdown);
			if (quote === null) {
				// The API answers with what it has when the wait runs out: an empty page, or the price block without its figure,
				// had not finished drawing; any other page has probably changed. Either way one more try, no more: each waits long.
				const error = new MarketError(!markdown || /Harga Beli Emas/i.test(markdown) ? 'source_incomplete' : 'parse_failed');
				if (unread) throw error;
				unread = true; last = error; continue;
			}
			const text = (value: number | null) => (value === null ? null : String(value));
			return { idr_per_gram: String(quote.buy), buyback_idr_per_gram: text(quote.buyback), source_updated_at: quote.updatedAt, change_idr_per_gram: text(quote.buyChange), buyback_change_idr_per_gram: text(quote.buybackChange) };
		} catch (error) {
			last = error instanceof MarketError ? error : new MarketError('network');
			if (!retried.has(last.type)) throw last;
		}
	}
	throw last;
}

export type RefreshResult = { status: 'ok' | 'failed' | 'busy' | 'cooldown' | 'skipped' | 'not_configured'; error_type: ErrorType | null };
type RefreshOptions = { trigger: 'schedule'; slotStart: Date } | { trigger: 'manual'; actorId: string };

/**
 * Fetches one source and records the attempt. One run per source at a time (advisory lock). A scheduled slot is
 * fetched once; after a failure it gets one more try 15 minutes later, and a success (scheduled or manual) closes it.
 * A manual run waits five minutes after the last attempt. Restarts, several app instances and repeated clicks
 * therefore do not spend the providers' quota.
 */
export async function refreshMarketSource(pool: Pool, source: MarketSource, options: RefreshOptions, deps: { env?: Env; fetcher?: Fetch } = {}): Promise<RefreshResult> {
	const env = deps.env ?? process.env;
	const apiKey = source === 'metalpriceapi' ? keyOf(source, env) : null, provider = source === 'antam' ? antamProvider(env) : null;
	if (!apiKey && !provider) return { status: 'not_configured', error_type: 'not_configured' };
	const client = await pool.connect();
	const lock = `safar-market-${source}`;
	let broken: Error | undefined;
	try {
		const locked = await client.query("SELECT pg_try_advisory_lock(hashtextextended($1, 0)) AS ok", [lock]);
		if (!locked.rows[0].ok) return { status: 'busy', error_type: null };
		try {
			if (options.trigger === 'manual') {
				const recent = await client.query(`SELECT 1 FROM market_price_snapshots WHERE source = $1 AND fetched_at > now() - $2::interval LIMIT 1`, [source, MANUAL_COOLDOWN]);
				if (recent.rows.length) return { status: 'cooldown', error_type: null };
			} else {
				const slot = await client.query(`
					SELECT count(*)::int AS attempts, bool_or(status = 'ok') AS succeeded, max(fetched_at) > now() - $3::interval AS recent
					FROM market_price_snapshots WHERE source = $1 AND fetched_at >= $2`, [source, options.slotStart, SLOT_RETRY_AFTER]);
				const { attempts, succeeded, recent } = slot.rows[0];
				if (succeeded || attempts >= SLOT_ATTEMPTS || recent) return { status: 'skipped', error_type: null };
			}
			let data: GoldData | AntamData | null = null, errorType: ErrorType | null = null, httpStatus: number | null = null, code: string | null = null;
			try {
				data = apiKey ? await fetchGold(apiKey, deps.fetcher)
					: provider!.kind === 'scraper-api' ? await fetchAntamViaScraper(provider!.url, provider!.key, deps.fetcher)
					: await fetchAntam(provider!.key, deps.fetcher);
			}
			catch (error) {
				errorType = error instanceof MarketError ? error.type : 'network';
				if (error instanceof MarketError) ({ httpStatus, code } = error);
			}
			await client.query(
				'INSERT INTO market_price_snapshots (id, source, trigger, requested_by, status, data, error_type, error_http_status, error_code) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9)',
				[randomUUID(), source, options.trigger, options.trigger === 'manual' ? options.actorId : null, data ? 'ok' : 'failed', data ? JSON.stringify(data) : null, errorType, httpStatus, code]
			);
			return { status: data ? 'ok' : 'failed', error_type: errorType };
		} finally {
			// A connection that could not give the lock back would keep it while idle in the pool and leave this source
			// "busy" for good; it is closed instead.
			await client.query('SELECT pg_advisory_unlock(hashtextextended($1, 0))', [lock]).catch((error: Error) => { broken = error; });
		}
	} finally {
		client.release(broken);
	}
}

async function sourceState(pool: Pool, source: MarketSource, env: Env, now: Date) {
	const [ok, attempt] = await Promise.all([
		pool.query(`SELECT id, fetched_at, fetched_at::text AS fetched_text, data FROM market_price_snapshots WHERE source = $1 AND status = 'ok' ORDER BY fetched_at DESC, id DESC LIMIT 1`, [source]),
		pool.query(`SELECT fetched_at::text AS fetched_at, status, error_type, error_http_status, error_code FROM market_price_snapshots WHERE source = $1 ORDER BY fetched_at DESC, id DESC LIMIT 1`, [source])
	]);
	const latest = ok.rows[0];
	// The value to compare with. Antam publishes once or a few times a day while it is fetched three times, so its
	// change is measured against the last value Antam published at a different time; without that time (older
	// values, world gold) it is the fetch before.
	const previous = latest ? await pool.query(`
		SELECT data FROM market_price_snapshots
		WHERE source = $1 AND status = 'ok' AND (fetched_at, id) < ($2::timestamptz, $3::uuid)
			AND ($4::text IS NULL OR data->>'source_updated_at' IS DISTINCT FROM $4::text)
		ORDER BY fetched_at DESC, id DESC LIMIT 1`, [source, latest.fetched_at, latest.id, latest.data?.source_updated_at ?? null]) : null;
	const configured = isConfigured(source, env);
	const due = previousSlot(source, now);
	return {
		latest: latest ? { fetched_at: latest.fetched_text as string, data: latest.data } : null,
		previous: previous?.rows[0] ?? null,
		status: {
			configured,
			last_attempt_at: attempt.rows[0]?.fetched_at ?? null,
			last_status: attempt.rows[0]?.status ?? null,
			last_error: attempt.rows[0]?.error_type ?? null,
			last_error_http_status: attempt.rows[0]?.error_http_status ?? null,
			last_error_code: attempt.rows[0]?.error_code ?? null,
			next_run_at: configured ? nextSlot(source, now).toISOString() : null,
			// Behind only when the latest slot that has passed brought no value; weekends and nights are not late.
			behind: Boolean(latest) && latest.fetched_at < due && now.getTime() - due.getTime() > 30 * 60_000
		}
	};
}

// Antam values stored before the buyback, update time or Antam's own changes were read lack them; they read as null.
function antamView(fetchedAt: string, latest: Partial<AntamData>, previous?: Partial<AntamData>) {
	return {
		fetched_at: fetchedAt,
		idr_per_gram: latest.idr_per_gram,
		buyback_idr_per_gram: latest.buyback_idr_per_gram ?? null,
		source_updated_at: latest.source_updated_at ?? null,
		change_idr_per_gram: latest.change_idr_per_gram ?? null,
		buyback_change_idr_per_gram: latest.buyback_change_idr_per_gram ?? null,
		previous_idr_per_gram: previous?.idr_per_gram ?? null,
		previous_buyback_idr_per_gram: previous?.buyback_idr_per_gram ?? null,
		previous_source_updated_at: previous?.source_updated_at ?? null
	};
}

/** The latest successful value per source, the one before it for the change, and the last attempt's outcome. */
export async function marketPrices(pool: Pool, env: Env = process.env, now = new Date()) {
	const [gold, antam] = await Promise.all([sourceState(pool, 'metalpriceapi', env, now), sourceState(pool, 'antam', env, now)]);
	return {
		gold: gold.latest ? { fetched_at: gold.latest.fetched_at, ...(gold.latest.data as GoldData), previous_idr_per_gram: (gold.previous?.data as GoldData | undefined)?.idr_per_gram ?? null } : null,
		antam: antam.latest ? antamView(antam.latest.fetched_at, antam.latest.data, antam.previous?.data) : null,
		goldStatus: gold.status,
		antamStatus: antam.status
	};
}

/** Market data shown to anyone is dropped once it is this old, so a stalled source never shows a stale price. */
export const PUBLIC_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * The latest successful value per source for the public landing page: the figures and their times only. Fetch
 * status, errors and whether a key is set stay with administrators.
 */
export async function publicMarketPrices(pool: Pool, now = new Date()) {
	const since = new Date(now.getTime() - PUBLIC_MAX_AGE_MS);
	const latest = (source: MarketSource) => pool.query<{ fetched_at: Date; data: Record<string, unknown> }>(
		`SELECT fetched_at, data FROM market_price_snapshots WHERE source = $1 AND status = 'ok' AND fetched_at > $2 AND fetched_at <= $3 ORDER BY fetched_at DESC, id DESC LIMIT 1`,
		[source, since, now]);
	const [gold, antam] = await Promise.all([latest('metalpriceapi'), latest('antam')]);
	const goldRow = gold.rows[0], antamRow = antam.rows[0];
	const goldData = goldRow?.data as Partial<GoldData> | undefined, antamData = antamRow?.data as Partial<AntamData> | undefined;
	// The world gold price is fetched hourly; its change is the day's change: against the last good value of the
	// calendar day (WIB) before the shown one. With no value from that very day there is no change to show.
	let goldChange: string | null = null;
	if (goldRow && goldData?.idr_per_gram && /^\d+$/.test(goldData.idr_per_gram)) {
		const previous = await pool.query<{ idr: string | null }>(
			`WITH day AS (SELECT (date_trunc('day', $1::timestamptz AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta') AS start)
			 SELECT s.data->>'idr_per_gram' AS idr FROM market_price_snapshots s, day
			 WHERE s.source = 'metalpriceapi' AND s.status = 'ok' AND s.fetched_at < day.start AND s.fetched_at >= day.start - interval '1 day'
			 ORDER BY s.fetched_at DESC, s.id DESC LIMIT 1`, [goldRow.fetched_at]);
		const before = previous.rows[0]?.idr;
		if (before && /^\d+$/.test(before)) goldChange = (BigInt(goldData.idr_per_gram) - BigInt(before)).toString();
	}
	return {
		gold: goldRow && goldData?.idr_per_gram ? { fetched_at: goldRow.fetched_at.toISOString(), idr_per_gram: goldData.idr_per_gram, change_idr_per_gram: goldChange } : null,
		antam: antamRow && antamData?.idr_per_gram ? {
			fetched_at: antamRow.fetched_at.toISOString(),
			idr_per_gram: antamData.idr_per_gram,
			buyback_idr_per_gram: antamData.buyback_idr_per_gram ?? null,
			change_idr_per_gram: antamData.change_idr_per_gram ?? null,
			buyback_change_idr_per_gram: antamData.buyback_change_idr_per_gram ?? null
		} : null
	};
}
