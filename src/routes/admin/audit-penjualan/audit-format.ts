import { csvCell } from '../../../lib/csv';
import type { AuditCheck, AuditDay, AuditRow } from '../../../lib/server/finance-report';
import { ticketLabel } from '../riwayat/riwayat';

// The audit's checks in the order shown: money and stock that do not add up first, then things to know.
// tone: stop needs a correction, wait needs someone to finish it, info is allowed but worth a look.
export const checks: { key: AuditCheck; label: string; help: string; tone: 'stop' | 'wait' | 'info' }[] = [
	{ key: 'closing_differs', label: 'Beda dengan tutup kas', help: 'Kas hari itu sudah ditutup, tetapi rekapnya tidak memuat konfirmasi ini dengan nilai dan metode yang sama.', tone: 'stop' },
	{ key: 'stock', label: 'Stok tidak sesuai', help: 'Pelayanan selesai, tetapi stok yang keluar tidak sama dengan jumlah yang dijual.', tone: 'stop' },
	{ key: 'unclosed', label: 'Kas belum ditutup', help: 'Dikonfirmasi pada hari yang sudah lewat dan kasnya belum ditutup.', tone: 'wait' },
	{ key: 'unfinished', label: 'Pelayanan belum selesai', help: 'Sudah dibayar, tetapi CS belum menyelesaikan pelayanan. Stok baru berkurang setelah selesai.', tone: 'wait' },
	{ key: 'cancelled_confirmation', label: 'Konfirmasi pernah dibatalkan', help: 'Finance pernah membatalkan konfirmasi pembayarannya.', tone: 'info' },
	{ key: 'not_valid', label: 'Invoice tidak berlaku', help: 'Diganti, rincian atau rekeningnya berubah, atau pelayanannya dibatalkan. Tidak dihitung sebagai uang.', tone: 'info' },
	{ key: 'price', label: 'Harga diubah CS', help: 'Harga barang berbeda dari hitungan sistem; CS menulis alasannya.', tone: 'info' },
	{ key: 'discount', label: 'Ada diskon', help: 'CS memberi diskon pada transaksi ini.', tone: 'info' }
];
export const checkOf = Object.fromEntries(checks.map((check) => [check.key, check])) as Record<AuditCheck, typeof checks[number]>;

export const statusNames: Record<string, string> = { pending: 'Menunggu Finance', paid: 'Dibayar', outdated: 'Rincian berubah', replaced: 'Diganti', service_cancelled: 'Pelayanan dibatalkan', payout_changed: 'Rekening berubah' };
export const statusTone: Record<string, string> = { pending: 'wait', paid: 'good' };
export const dayStates: Record<AuditDay['state'], { label: string; tone: string }> = { closed: { label: 'Sesuai', tone: 'good' }, differs: { label: 'Berbeda', tone: 'stop' }, unclosed: { label: 'Belum ditutup', tone: 'wait' }, today: { label: 'Hari ini, belum ditutup', tone: '' } };
export const methodName = (method: string | null) => method === 'cash' ? 'Tunai' : method === 'transfer' ? 'Transfer' : '';
export const directionName = (direction: string) => direction === 'receive' ? 'Penjualan' : 'Buyback';

/** The filter of the address, shared by the page and its CSV so both always cover the same requests. */
export const auditFilterFrom = (url: URL, today: string) => ({
	from: url.searchParams.get('dari') || `${today.slice(0, 8)}01`, to: url.searchParams.get('sampai') || today,
	check: url.searchParams.get('periksa'), direction: url.searchParams.get('arah'), q: url.searchParams.get('cari')
});

const wib = (value: string | null) => value ? new Date(value).toLocaleString('sv-SE', { timeZone: 'Asia/Jakarta' }) : null;
export function stockState(row: Pick<AuditRow, 'stock_sold' | 'stock_short' | 'completed_at' | 'status'>) {
	if (!row.stock_sold || row.status !== 'paid') return '';
	return !row.completed_at ? 'Menunggu pelayanan selesai' : row.stock_short ? 'Tidak sesuai' : 'Sudah berkurang';
}

export function auditCsv(rows: AuditRow[]) {
	const header = ['Invoice', 'Antrean', 'Jenis', 'Status', 'Total', 'Diskon', 'Alasan diskon', 'CS', 'Diajukan (WIB)', 'Disetujui pelanggan (WIB)', 'Dikonfirmasi (WIB)', 'Dikonfirmasi oleh', 'Metode', 'Referensi', 'Catatan', 'Konfirmasi dibatalkan (kali)', 'Kas ditutup (WIB)', 'Pelayanan selesai (WIB)', 'Stok', 'Perlu diperiksa'];
	const lines = rows.map((row) => [row.invoice_number, ticketLabel(row.lane, row.number), directionName(row.direction), statusNames[row.status] ?? row.status, row.total_rupiah, row.discount_rupiah, row.discount_reason, row.cs_name,
		wib(row.submitted_at), wib(row.agreed_at), wib(row.last_event_at), row.actor_name, methodName(row.method), row.reference, row.note, row.cancellations, wib(row.closed_at), wib(row.completed_at), stockState(row), row.checks.map((check) => checkOf[check].label).join('; ')]);
	return '\ufeff' + [header, ...lines].map((line) => line.map(csvCell).join(',')).join('\r\n');
}
