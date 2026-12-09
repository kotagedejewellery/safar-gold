import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { nextSlot, previousSlot, type MarketSource } from './market-schedule';

// Market data for administrators: world gold from MetalpriceAPI (rupiah rate from MetalpriceAPI, else the ECB
// reference rate through Frankfurter) and the Antam price per gram read from logammulia.com through Firecrawl, which the site allows
// where a plain server request is refused. Nothing here publishes a price; the admin still publishes reference prices.

const OUNCE_IN_GRAMS = 31.1034768;
const MANUAL_COOLDOWN = '5 minutes';
// A scheduled slot gets one more try this long after a failed attempt, and no more than two attempts in all.
const SLOT_RETRY_AFTER = '15 minutes';
const SLOT_ATTEMPTS = 2;
const FRANKFURTER_URL = 'https://api.frankfurter.dev/v1/latest?base=USD&symbols=IDR';

export type ErrorType = 'not_configured' | 'network' | 'timeout' | 'provider_http' | 'provider_rejected' | 'invalid_data' | 'parse_failed';
export class MarketError extends Error {
	constructor(readonly type: ErrorType) { super(type); }
}
type Fetch = typeof fetch;
type Env = Record<string, string | undefined>;
export type GoldData = { xau_usd_oz: string; xag_usd_oz: string | null; xpd_usd_oz: string | null; usd_idr: string; usd_idr_source: 'metalpriceapi' | 'frankfurter'; idr_per_gram: string };
export type AntamData = { idr_per_gram: string };

const keyName: Record<MarketSource, string> = { metalpriceapi: 'METALPRICE_API_KEY', antam: 'FIRECRAWL_API_KEY' };
const keyOf = (source: MarketSource, env: Env) => env[keyName[source]]?.trim() || null;
export const isConfigured = (source: MarketSource, env: Env = process.env) => keyOf(source, env) !== null;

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

/** logammulia.com as Firecrawl markdown: "Emas / Harga/gram Rp2.700.000,00", else "Harga Terakhir: Rp...". */
export function parseAntamPrice(markdown: string): number | null {
	const patterns = [/Emas\s*\n+\s*Harga\s*\/\s*gram\s*:?\s*Rp\.?\s*([\d.]+)/i, /Harga\s+Terakhir\s*:?\s*Rp\.?\s*([\d.]+)/i];
	for (const pattern of patterns) {
		const match = markdown.match(pattern);
		if (!match) continue;
		const price = Number(match[1].replace(/\./g, ''));
		if (Number.isInteger(price) && price >= 500_000 && price <= 20_000_000) return price;
	}
	return null;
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
	if (!response.ok) throw new MarketError('provider_http');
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

export async function fetchAntam(apiKey: string, fetcher: Fetch = fetch, pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))): Promise<AntamData> {
	const body = JSON.stringify({ url: 'https://www.logammulia.com', formats: ['markdown'], onlyMainContent: true, maxAge: 0, storeInCache: false });
	let last: MarketError = new MarketError('network');
	for (let attempt = 0; attempt < 3; attempt++) {
		if (attempt) await pause(attempt * 1500);
		try {
			const response = await request(fetcher, 'https://api.firecrawl.dev/v2/scrape', { method: 'POST', headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' }, body }, 30_000);
			if (!response.ok) { last = new MarketError('provider_http'); continue; }
			const data = await response.json().catch(() => null) as { success?: unknown; data?: { markdown?: unknown } } | null;
			if (!data || data.success !== true || typeof data.data?.markdown !== 'string' || !data.data.markdown) { last = new MarketError('provider_rejected'); continue; }
			const price = parseAntamPrice(data.data.markdown);
			// A page that loads but no longer matches is a site change, not a passing glitch: do not retry it.
			if (price === null) throw new MarketError('parse_failed');
			return { idr_per_gram: String(price) };
		} catch (error) {
			if (error instanceof MarketError && error.type === 'parse_failed') throw error;
			last = error instanceof MarketError ? error : new MarketError('network');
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
	const apiKey = keyOf(source, deps.env ?? process.env);
	if (!apiKey) return { status: 'not_configured', error_type: 'not_configured' };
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
			let data: GoldData | AntamData | null = null, errorType: ErrorType | null = null;
			try { data = source === 'metalpriceapi' ? await fetchGold(apiKey, deps.fetcher) : await fetchAntam(apiKey, deps.fetcher); }
			catch (error) { errorType = error instanceof MarketError ? error.type : 'network'; }
			await client.query(
				'INSERT INTO market_price_snapshots (id, source, trigger, requested_by, status, data, error_type) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)',
				[randomUUID(), source, options.trigger, options.trigger === 'manual' ? options.actorId : null, data ? 'ok' : 'failed', data ? JSON.stringify(data) : null, errorType]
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
		pool.query(`SELECT fetched_at::text AS fetched_at, data FROM market_price_snapshots WHERE source = $1 AND status = 'ok' ORDER BY fetched_at DESC, id DESC LIMIT 2`, [source]),
		pool.query(`SELECT fetched_at::text AS fetched_at, status, error_type FROM market_price_snapshots WHERE source = $1 ORDER BY fetched_at DESC, id DESC LIMIT 1`, [source])
	]);
	const configured = isConfigured(source, env);
	const due = previousSlot(source, now);
	return {
		latest: ok.rows[0] ?? null,
		previous: ok.rows[1] ?? null,
		status: {
			configured,
			last_attempt_at: attempt.rows[0]?.fetched_at ?? null,
			last_status: attempt.rows[0]?.status ?? null,
			last_error: attempt.rows[0]?.error_type ?? null,
			next_run_at: configured ? nextSlot(source, now).toISOString() : null,
			// Behind only when the latest slot that has passed brought no value; weekends and nights are not late.
			behind: Boolean(ok.rows[0]) && new Date(ok.rows[0].fetched_at) < due && now.getTime() - due.getTime() > 30 * 60_000
		}
	};
}

/** The latest successful value per source, the one before it for the change, and the last attempt's outcome. */
export async function marketPrices(pool: Pool, env: Env = process.env, now = new Date()) {
	const [gold, antam] = await Promise.all([sourceState(pool, 'metalpriceapi', env, now), sourceState(pool, 'antam', env, now)]);
	return {
		gold: gold.latest ? { fetched_at: gold.latest.fetched_at, ...(gold.latest.data as GoldData), previous_idr_per_gram: (gold.previous?.data as GoldData | undefined)?.idr_per_gram ?? null } : null,
		antam: antam.latest ? { fetched_at: antam.latest.fetched_at, ...(antam.latest.data as AntamData), previous_idr_per_gram: (antam.previous?.data as AntamData | undefined)?.idr_per_gram ?? null } : null,
		goldStatus: gold.status,
		antamStatus: antam.status
	};
}
