import type { Pool, PoolClient } from 'pg';

// The account a customer who buys transfers to (specs/modul-cs-pelanggan.md, bagian 9b). An admin sets it; the
// newest saved account is in force and earlier ones stay as history.
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type SafarAccount = { id: string; bank: string; account_number: string; account_name: string; saved_at: string; saved_by_name: string };

export async function currentSafarAccount(db: Pool | PoolClient): Promise<SafarAccount | null> {
	return (await db.query(`SELECT a.id, a.bank, a.account_number, a.account_name, a.saved_at::text AS saved_at, u.name AS saved_by_name
		FROM safar_bank_accounts a JOIN "user" u ON u.id = a.saved_by ORDER BY a.saved_at DESC, a.id DESC LIMIT 1`)).rows[0] ?? null;
}

/**
 * Saves the account in force. expectedId is the account the admin started from (null before the first); another one
 * saved meanwhile answers conflict with it. The number keeps digits only (spaces and dashes typed are dropped). A
 * retry with the same id and values is a no-op.
 */
export async function saveSafarAccount(pool: Pool, actorId: string, input: { id: string; expectedId: string | null; bank: string; accountNumber: string; accountName: string }) {
	const bank = typeof input.bank === 'string' ? input.bank.trim().replace(/\s+/g, ' ') : '';
	const name = typeof input.accountName === 'string' ? input.accountName.trim().replace(/\s+/g, ' ') : '';
	const number = typeof input.accountNumber === 'string' && /^[0-9 .-]+$/.test(input.accountNumber) ? input.accountNumber.replace(/\D/g, '') : '';
	if (!uuid.test(input.id) || (input.expectedId !== null && !uuid.test(input.expectedId)) || !bank || bank.length > 60 || !name || name.length > 100 || !/^[0-9]{5,20}$/.test(number)) throw new Error('Invalid account');
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await client.query("SELECT pg_advisory_xact_lock(hashtextextended('safar-bank-account', 0))");
		const saved = await client.query('SELECT bank, account_number, account_name, saved_by FROM safar_bank_accounts WHERE id = $1', [input.id]);
		if (saved.rowCount) {
			const row = saved.rows[0];
			if (row.bank !== bank || row.account_number !== number || row.account_name !== name || row.saved_by !== actorId) throw new Error('Request identifier already used');
		} else {
			const latest = (await client.query('SELECT id FROM safar_bank_accounts ORDER BY saved_at DESC, id DESC LIMIT 1')).rows[0]?.id ?? null;
			if (latest !== (input.expectedId?.toLowerCase() ?? null)) { await client.query('COMMIT'); return { status: 'conflict', account: await currentSafarAccount(pool) }; }
			await client.query('INSERT INTO safar_bank_accounts (id, bank, account_number, account_name, saved_by) VALUES ($1, $2, $3, $4, $5)', [input.id, bank, number, name, actorId]);
		}
		await client.query('COMMIT');
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
	return { status: 'saved', account: await currentSafarAccount(pool) };
}
