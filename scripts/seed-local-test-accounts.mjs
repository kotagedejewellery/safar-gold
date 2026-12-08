// Creates the fixed synthetic accounts used for manual and browser testing on the local development database:
// one account per role, plus "Meja 1" with its customer tablet. Safe to run again: existing accounts are kept.
// Passwords are generated once and kept in .env.ui-test.local (ignored by git); browser scripts read that file
// with `node --env-file=.env.ui-test.local scripts/<test>.mjs`.
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import pg from 'pg';
import { betterAuth } from 'better-auth';
import { admin } from 'better-auth/plugins';

const local = 'postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55440/safar_system_local';
if ((process.env.DATABASE_URL ?? local) !== local) throw new Error('Run against the local development database only (DATABASE_URL)');
const file = new URL('../.env.ui-test.local', import.meta.url);
const saved = existsSync(file) ? Object.fromEntries(readFileSync(file, 'utf8').split(/\r?\n/).filter((line) => /^[A-Z_]+=/.test(line)).map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)])) : {};
const password = (key) => saved[key] || randomBytes(18).toString('base64url');
const accounts = [
	{ key: 'ADMIN', role: 'admin', name: 'Admin Uji', email: 'admin.uji@example.test' },
	{ key: 'CS', role: 'cs', name: 'CS Uji', email: 'cs.uji@example.test' },
	{ key: 'FINANCE', role: 'finance', name: 'Finance Uji', email: 'finance.uji@example.test' },
	{ key: 'KIOSK', role: 'kiosk', name: 'Kios Uji', email: 'kios.uji@example.test' },
	{ key: 'TABLET', role: 'customer_tablet', name: 'Tablet Meja 1', email: 'tablet.meja1@example.test' }
].map((account) => ({ ...account, password: password(`SAFAR_UI_${account.key}_PASSWORD`) }));
const deskLabel = 'Meja 1';

const pool = new pg.Pool({ connectionString: local });
try {
	const identity = await pool.query('SELECT current_database() AS db, current_user AS actor');
	if (identity.rows[0].db !== 'safar_system_local' || identity.rows[0].actor !== 'safar_system_local') throw new Error('Unexpected database identity');
	const auth = betterAuth({ database: pool, emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 12 }, plugins: [admin()] });
	const ids = {};
	for (const account of accounts) {
		const existing = await pool.query('SELECT id, role FROM "user" WHERE lower(email) = $1', [account.email]);
		if (existing.rowCount) {
			if (existing.rows[0].role !== account.role) throw new Error(`${account.email} exists with another role`);
			ids[account.key] = existing.rows[0].id;
			if (!saved[`SAFAR_UI_${account.key}_PASSWORD`]) throw new Error(`${account.email} exists but its password is not in .env.ui-test.local`);
			continue;
		}
		ids[account.key] = (await auth.api.createUser({ body: { name: account.name, email: account.email, password: account.password, role: account.role } })).user.id;
		console.log(`Created ${account.role}: ${account.email}`);
	}
	let desk = (await pool.query('SELECT id FROM service_desks WHERE lower(btrim(label)) = lower($1)', [deskLabel])).rows[0]?.id;
	if (!desk) {
		desk = randomUUID();
		await pool.query('INSERT INTO service_desks (id, label, created_by) VALUES ($1, $2, $3)', [desk, deskLabel, ids.ADMIN]);
		console.log(`Created desk: ${deskLabel}`);
	}
	await pool.query('INSERT INTO customer_tablets (user_id, desk_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [ids.TABLET, desk]);
	const env = {
		DATABASE_URL: local,
		SAFAR_UI_TEST_URL: saved.SAFAR_UI_TEST_URL || 'http://localhost:5173',
		...Object.fromEntries(accounts.flatMap((account) => [[`SAFAR_UI_${account.key}_EMAIL`, account.email], [`SAFAR_UI_${account.key}_PASSWORD`, account.password]])),
		// Older scripts name the administrator SAFAR_UI_TEST_*.
		SAFAR_UI_TEST_EMAIL: accounts[0].email,
		SAFAR_UI_TEST_PASSWORD: accounts[0].password,
		SAFAR_UI_DESK_LABEL: deskLabel
	};
	const extra = Object.entries(saved).filter(([key]) => !(key in env));
	writeFileSync(file, ['# Local synthetic test accounts (scripts/seed-local-test-accounts.mjs). Never commit.', ...Object.entries(env).map(([key, value]) => `${key}=${value}`), ...extra.map(([key, value]) => `${key}=${value}`)].join('\n') + '\n');
	console.log(`Accounts ready; credentials in .env.ui-test.local`);
} finally { await pool.end(); }
