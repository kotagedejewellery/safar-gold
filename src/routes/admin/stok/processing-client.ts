import { formatAmount } from '../../tv/price-format';
import { karatLabel } from '../../../lib/processing';

// GraphQL for Barang masuk and Serah terima: the error's code (ITEMS_UNAVAILABLE, RESULT_RECORDED, ...) is kept so the
// page can explain a refusal; anything else is "Unavailable".
export class RequestError extends Error { constructor(readonly code: string | null) { super(code ?? 'Unavailable'); } }
export async function graphql(query: string, variables: Record<string, unknown> = {}) {
	let response: Response;
	try { response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) }); }
	catch { throw new RequestError(null); }
	const body = await response.json().catch(() => null);
	if (!response.ok || !body || body.errors || !body.data) throw new RequestError(body?.errors?.[0]?.extensions?.code ?? null);
	return body.data;
}

/** Grams as typed, grouped Indonesian style ("1.250,5"). */
export const grams = (value: string) => formatAmount(value);
/** Grams with at least two decimals ("0,50"), for estimates. */
export const grams2 = (value: string) => { const [whole, part = ''] = value.split('.'); return formatAmount(`${whole}.${part.padEnd(2, '0')}`); };
export const rupiah = (value: string) => `Rp ${formatAmount(value)}`;
/** "K10 · 41,7%" */
export const purity = (value: string) => `${karatLabel(value)} · ${formatAmount(value)}%`;
export const wib = (value: string) => `${new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })} WIB`;
export const day = (value: string) => new Date(`${value.slice(0, 10)}T00:00:00Z`).toLocaleDateString('id-ID', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
export const jakartaToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
export const statusLabel: Record<string, string> = { open: 'Dalam pengolahan', done: 'Selesai', cancelled: 'Dibatalkan' };
