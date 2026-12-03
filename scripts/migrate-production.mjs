import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import pg from 'pg';

const target = new URL(process.env.DATABASE_URL ?? 'postgresql://invalid');
if (target.protocol !== 'postgresql:' || target.hostname !== 'database' || target.port !== '5432' || target.pathname !== '/safar_gold' || target.username !== 'safar_migrator' || !/^[A-Za-z0-9_-]{32,128}$/.test(target.password) || target.search || target.hash || !/^[A-Za-z0-9_-]{32,128}$/.test(process.env.SAFAR_APP_PASSWORD ?? '')) {
	throw new Error('Migration target must be the dedicated Safar database; check DATABASE_URL and password format');
}
const files = (await readdir(new URL('../migrations/', import.meta.url))).filter((name) => /^\d{3}_.+\.sql$/.test(name)).sort();
if (!files.length || files.some((name, index) => Number(name.slice(0, 3)) !== index + 1)) throw new Error('Migration sequence is incomplete');
const migrations = await Promise.all(files.map(async (name) => {
	const sql = await readFile(new URL(`../migrations/${name}`, import.meta.url), 'utf8');
	return { name, sql, hash: createHash('sha256').update(sql).digest('hex') };
}));
const pool = new pg.Pool({ connectionString: target.href, max: 1 });
const client = await pool.connect();
try {
	await client.query("SELECT pg_advisory_lock(hashtextextended('safar-schema-migrations', 0))");
	const identity = await client.query('SELECT current_database() AS db, current_user AS actor');
	if (identity.rows[0].db !== 'safar_gold' || identity.rows[0].actor !== 'safar_migrator') throw new Error('Unexpected database identity');
	const ledger = await client.query("SELECT to_regclass('public.safar_schema_migrations') AS name");
	if (!ledger.rows[0].name) {
		const objects = await client.query("SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind IN ('r','p','v','m','S','f') LIMIT 1");
		if (objects.rowCount) throw new Error('Existing database has no migration ledger; manual review required');
		await client.query('CREATE TABLE public.safar_schema_migrations (name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())');
	}
	const existing = await client.query('SELECT name, checksum FROM public.safar_schema_migrations ORDER BY name');
	if (existing.rows.some((row, index) => row.name !== migrations[index]?.name || row.checksum !== migrations[index]?.hash)) throw new Error('Migration history differs from available files');
	for (const migration of migrations.slice(existing.rows.length)) {
		const wrapped = /^\s*BEGIN;[\s\S]*COMMIT;\s*$/i.test(migration.sql);
		const sql = wrapped ? migration.sql.replace(/^\s*BEGIN;\s*/i, '').replace(/\s*COMMIT;\s*$/i, '') : migration.sql;
		if (/^\s*(BEGIN|COMMIT|ROLLBACK)\s*;/im.test(sql)) throw new Error(`Unexpected transaction in ${migration.name}`);
		await client.query('BEGIN');
		try {
			await client.query(sql);
			await client.query('INSERT INTO public.safar_schema_migrations (name, checksum) VALUES ($1, $2)', [migration.name, migration.hash]);
			await client.query('COMMIT');
		} catch (error) { await client.query('ROLLBACK'); throw error; }
		console.log(`Applied ${migration.name}`);
	}
	const role = await client.query("SELECT rolsuper, rolcanlogin, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls FROM pg_roles WHERE rolname = 'safar_app'");
	if (!role.rowCount) {
		const command = await client.query("SELECT format('CREATE ROLE safar_app LOGIN PASSWORD %L', $1::text) AS sql", [process.env.SAFAR_APP_PASSWORD]);
		await client.query(command.rows[0].sql);
	} else if (!role.rows[0].rolcanlogin || ['rolsuper', 'rolcreatedb', 'rolcreaterole', 'rolreplication', 'rolbypassrls'].some((flag) => role.rows[0][flag])) {
		throw new Error('Existing application role has unsafe privileges');
	}
	if ((await client.query("SELECT 1 FROM pg_auth_members m JOIN pg_roles r ON r.oid = m.member WHERE r.rolname = 'safar_app' LIMIT 1")).rowCount) throw new Error('Application role has unexpected role memberships');
	await client.query('GRANT USAGE ON SCHEMA public TO safar_app');
	await client.query('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO safar_app');
	await client.query('REVOKE ALL ON public.safar_schema_migrations FROM safar_app');
	await client.query('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO safar_app');
	const appTarget = new URL(target.href);
	appTarget.username = 'safar_app';
	appTarget.password = process.env.SAFAR_APP_PASSWORD;
	const appPool = new pg.Pool({ connectionString: appTarget.href, max: 1 });
	try { await appPool.query('SELECT 1 FROM public.safar_schema_migrations LIMIT 0').then(() => { throw new Error('Application role may read migration ledger'); }, (error) => { if (error.code !== '42501') throw error; }); }
	finally { await appPool.end(); }
	console.log('Safar migrations are up to date');
} finally {
	client.release();
	await pool.end();
}
