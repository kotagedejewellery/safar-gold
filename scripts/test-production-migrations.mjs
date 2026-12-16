import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

const image = process.argv[2];
if (!image) throw new Error('Provide the application image to test');
function docker(args, input, allowFailure = false) {
	const result = spawnSync('docker', args, { encoding: 'utf8', input, maxBuffer: 8 * 1024 * 1024 });
	if (result.error || (!allowFailure && result.status !== 0)) throw new Error(`docker ${args[0]} failed: ${result.error?.message ?? result.stderr.trim()}`);
	return result;
}
const name = `safar-migration-test-${randomUUID()}`;
const password = 'local_test_password_01234567890123456789';
const appPassword = 'local_app_password_012345678901234567890';
const url = `postgresql://safar_migrator:${password}@database:5432/safar_gold`;
const appUrl = `postgresql://safar_app:${appPassword}@database:5432/safar_gold`;
let network, database;
try {
	network = docker(['network', 'create', '--internal', name]).stdout.trim();
	if (!/^[a-f0-9]{64}$/.test(network)) throw new Error('Network identifier unavailable');
	database = docker(['run', '-d', '--rm', '--network', network, '--network-alias', 'database', '--tmpfs', '/var/lib/postgresql/data', '--pull', 'never', '-e', 'POSTGRES_DB=safar_gold', '-e', 'POSTGRES_USER=safar_migrator', '-e', `POSTGRES_PASSWORD=${password}`, 'postgres:17-alpine']).stdout.trim();
	if (!/^[a-f0-9]{64}$/.test(database)) throw new Error('Container identifier unavailable');
	// Over TCP: on first start the image runs a temporary socket-only server for initialisation and then restarts,
	// so a socket check can pass just before that server shuts down and the next statement loses its connection.
	let ready = false;
	for (let attempt = 0; attempt < 30; attempt++) {
		if (docker(['exec', database, 'pg_isready', '-h', '127.0.0.1', '-U', 'safar_migrator', '-d', 'safar_gold'], undefined, true).status === 0) { ready = true; break; }
		await delay(1000);
	}
	if (!ready) throw new Error('Isolated PostgreSQL did not start');
	const sql = (statement) => docker(['exec', '-i', database, 'psql', '-X', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-U', 'safar_migrator', '-d', 'safar_gold'], statement).stdout.trim();
	const migrate = (allowFailure = false) => docker(['run', '--rm', '--network', network, '-e', `DATABASE_URL=${url}`, '-e', `SAFAR_APP_PASSWORD=${appPassword}`, image, 'node', 'scripts/migrate-production.mjs'], undefined, allowFailure);
	const admin = (allowFailure = false) => docker(['run', '-i', '--rm', '--network', network, '-e', `DATABASE_URL=${appUrl}`, '-e', 'BETTER_AUTH_URL=http://localhost:3000', '-e', 'BETTER_AUTH_SECRET=local-only-validation-secret-1234567890', image, 'node', 'scripts/create-first-admin.mjs', 'Synthetic Admin', 'admin@example.test'], 'SyntheticPassword12345', allowFailure);
	sql('CREATE TABLE existing_data (id integer); INSERT INTO existing_data VALUES (7);');
	if (migrate(true).status === 0 || sql('SELECT id FROM existing_data;') !== '7') throw new Error('Existing database was not protected');
	// Use a separate empty database instance; never clear an existing database to test migrations.
	docker(['stop', '-t', '5', database]); database = undefined;
	database = docker(['run', '-d', '--rm', '--network', network, '--network-alias', 'database', '--tmpfs', '/var/lib/postgresql/data', '--pull', 'never', '-e', 'POSTGRES_DB=safar_gold', '-e', 'POSTGRES_USER=safar_migrator', '-e', `POSTGRES_PASSWORD=${password}`, 'postgres:17-alpine']).stdout.trim();
	if (!/^[a-f0-9]{64}$/.test(database)) throw new Error('Container identifier unavailable');
	ready = false;
	for (let attempt = 0; attempt < 30; attempt++) {
		if (docker(['exec', database, 'pg_isready', '-h', '127.0.0.1', '-U', 'safar_migrator', '-d', 'safar_gold'], undefined, true).status === 0) { ready = true; break; }
		await delay(1000);
	}
	if (!ready) throw new Error('Isolated PostgreSQL did not start');
	migrate();
	if (sql("SELECT rolsuper::text FROM pg_roles WHERE rolname='safar_app';") !== 'false') throw new Error('Application role is a superuser');
	sql("INSERT INTO queue_tickets (id,service_date,lane,number) VALUES ('11111111-1111-4111-8111-111111111111','2000-01-01','lm',1);");
	migrate();
	if (sql('SELECT count(*) FROM queue_tickets;') !== '1') throw new Error('Repeated migration changed data');
	admin();
	if (admin(true).status === 0 || sql('SELECT count(*) FROM "user" WHERE role = \'admin\';') !== '1') throw new Error('First admin guard failed');
	// Master data seed: a plan without --apply stores nothing, --apply waits for reviewed data, and the reviewed data is
	// added once by the application role (a second run adds nothing).
	const seed = (command, allowFailure = false) => docker(['run', '--rm', '--network', network, '-e', `DATABASE_URL=${appUrl}`, image, 'sh', '-c', command], undefined, allowFailure);
	const seeded = () => sql('SELECT (SELECT count(*) FROM reference_price_publications) + (SELECT count(*) FROM stock_items) + (SELECT count(*) FROM service_desks);');
	if (!seed('node scripts/seed-production-master.mjs admin@example.test').stdout.includes('tidak ada yang disimpan') || seeded() !== '0') throw new Error('Seed plan stored data');
	if (seed('node scripts/seed-production-master.mjs admin@example.test --apply', true).status === 0 || seeded() !== '0') throw new Error('Unreviewed seed was applied');
	const reviewed = "sed 's/\"reviewed\": false/\"reviewed\": true/' scripts/seed-data/production-master.json > /tmp/seed.json && SAFAR_SEED_FILE=/tmp/seed.json node scripts/seed-production-master.mjs admin@example.test --apply";
	seed(reviewed);
	const afterSeed = seeded();
	seed(reviewed);
	if (afterSeed === '0' || seeded() !== afterSeed || sql("SELECT count(*) FROM inspection_consent_publications;") !== '3') throw new Error('Seed was not applied exactly once');
	const login = `import pg from 'pg'; import { betterAuth } from 'better-auth'; import { admin } from 'better-auth/plugins'; const pool = new pg.Pool({connectionString:process.env.DATABASE_URL}); try { const auth = betterAuth({database:pool,emailAndPassword:{enabled:true,disableSignUp:true,minPasswordLength:12},plugins:[admin()]}); const result = await auth.api.signInEmail({body:{email:'admin@example.test',password:'SyntheticPassword12345'}}); if (result.user.role !== 'admin') throw new Error('Unexpected role'); } finally { await pool.end(); }`;
	docker(['run', '--rm', '--network', network, '-e', `DATABASE_URL=${appUrl}`, '-e', 'BETTER_AUTH_URL=http://localhost:3000', '-e', 'BETTER_AUTH_SECRET=local-only-validation-secret-1234567890', image, 'node', '--input-type=module', '-e', login]);
	const ddl = `import pg from 'pg'; const pool = new pg.Pool({connectionString:process.env.DATABASE_URL}); try { await pool.query('CREATE TABLE must_not_exist (id integer)'); throw new Error('Application role may create tables'); } catch (error) { if (error.code !== '42501') throw error; } finally { await pool.end(); }`;
	docker(['run', '--rm', '--network', network, '-e', `DATABASE_URL=${appUrl}`, image, 'node', '--input-type=module', '-e', ddl]);
	const before = sql('SELECT count(*) FROM safar_schema_migrations;');
	const nextMigration = String(Number(before) + 1).padStart(3, '0');
	const failure = `printf 'BEGIN;\\nCREATE TABLE synthetic_failure (id integer);\\nSELECT 1 / 0;\\nCOMMIT;\\n' > /app/migrations/${nextMigration}_synthetic_failure.sql; node scripts/migrate-production.mjs`;
	const failedMigration = docker(['run', '--rm', '--network', network, '-e', `DATABASE_URL=${url}`, '-e', `SAFAR_APP_PASSWORD=${appPassword}`, image, 'sh', '-c', failure], undefined, true);
	if (failedMigration.status === 0 || !failedMigration.stderr.includes('division by zero') || sql("SELECT coalesce(to_regclass('public.synthetic_failure')::text, 'absent');") !== 'absent' || sql('SELECT count(*) FROM safar_schema_migrations;') !== before) throw new Error('Failed migration did not roll back atomically');
	migrate();
	sql("UPDATE safar_schema_migrations SET checksum='invalid' WHERE name='001_queue.sql';");
	if (migrate(true).status === 0) throw new Error('Changed migration history was accepted');
	console.log('Migration integration passed: existing data protected, repeat deployment, admin guard, master data seed (plan, review guard, applied once), and altered history rejected.');
} finally {
	if (database) docker(['stop', '-t', '5', database]);
	if (network) docker(['network', 'rm', network]);
}
