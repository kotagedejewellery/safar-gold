import { csvCell } from '../../../lib/csv';
// Shared by the Riwayat pages: the GraphQL call, the default date range and the formats they show.
export async function graphql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
	const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) });
	const body = await response.json();
	if (!response.ok || body.errors || !body.data) throw new Error('Unavailable');
	return body.data as T;
}

export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
export const daysBefore = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) - days * 86400000).toISOString().slice(0, 10);
// The range the server accepts: "to" not before "from", at most 366 days.
export function rangeProblem(from: string, to: string) {
	if (!from || !to) return 'Isi tanggal awal dan akhir.';
	if (from > to) return 'Tanggal awal harus sebelum tanggal akhir.';
	if (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`) > 365 * 86400000) return 'Rentang paling lama satu tahun.';
	return '';
}

export const rupiah = (digits: string | bigint) => `Rp ${BigInt(digits).toLocaleString('id-ID')}`;
export const ticketLabel = (lane: string, number: number) => `${lane === 'lm' ? 'LM' : 'P'}-${String(number).padStart(3, '0')}`;
export const shortDate = (value: string) => new Date(`${value}T00:00:00+07:00`).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric' });
export const dateTime = (value: string) => new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(/\./g, ':');
export const clock = (value: string) => new Date(value).toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' }).replace('.', ':');

// A CSV of the rows shown, in the browser: no customer data goes in it.
export function downloadCsv(name: string, header: string[], rows: (string | number | null)[][]) {
	const blob = new Blob(['﻿' + [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
	const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
	link.click();
	setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
