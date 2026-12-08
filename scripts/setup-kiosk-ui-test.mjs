import pg from 'pg';
import { betterAuth } from 'better-auth';
import { admin } from 'better-auth/plugins';

if (process.env.DATABASE_URL !== 'postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55440/safar_system_local') throw new Error('Isolated test database required');
if (!process.env.SAFAR_UI_KIOSK_EMAIL?.endsWith('@example.test') || !process.env.SAFAR_UI_KIOSK_PASSWORD) throw new Error('Synthetic account required');
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
try {
	const identity = await pool.query('SELECT current_database() AS db, current_user AS actor');
	if (identity.rows[0].db !== 'safar_system_local' || identity.rows[0].actor !== 'safar_system_local') throw new Error('Unexpected test database identity');
	// The fixed kiosk account from seed-local-test-accounts.mjs is reused as it is.
	if ((await pool.query('SELECT 1 FROM "user" WHERE lower(email) = lower($1)', [process.env.SAFAR_UI_KIOSK_EMAIL])).rowCount) { console.log('Kiosk account already exists'); process.exit(0); }
	const auth = betterAuth({ database: pool, emailAndPassword: { enabled: true }, plugins: [admin()] });
	await auth.api.createUser({ body: { name: 'Kiosk UI test', email: process.env.SAFAR_UI_KIOSK_EMAIL, password: process.env.SAFAR_UI_KIOSK_PASSWORD, role: 'kiosk' } });
} finally { await pool.end(); }
