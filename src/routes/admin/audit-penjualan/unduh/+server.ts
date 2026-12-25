import { error } from '@sveltejs/kit';
import { requireFinanceReader } from '../../../../lib/server/admin-auth';
import { auditCsv, auditFilterFrom } from '../audit-format';
import type { RequestHandler } from './$types';

// The whole audit of the period and filter as CSV, not only the page shown. No customer data goes in it.
export const GET: RequestHandler = async ({ request, url }) => {
	const { pool } = await requireFinanceReader(request);
	const { salesAuditRows } = await import('../../../../lib/server/finance-report');
	const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
	try {
		const { from, to, rows } = await salesAuditRows(pool, auditFilterFrom(url, today));
		return new Response(auditCsv(rows), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="audit-penjualan-${from}-${to}.csv"`, 'cache-control': 'private, no-store' } });
	} catch (cause) {
		if (cause instanceof Error && (cause.message === 'Invalid range' || cause.message === 'Invalid filter')) error(400, 'Periode atau saringan tidak valid.');
		throw cause;
	}
};
