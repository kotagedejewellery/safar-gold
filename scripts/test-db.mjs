// Runs the whole Vitest suite against a disposable PostgreSQL container, so database tests never add records to the
// local development database. The container is removed afterwards, also when the tests fail.
// Usage: npm run test:db [-- vitest arguments]
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';

const name = 'safar-test-db-tmp';
const url = 'postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local';
const run = (command, args, options = {}) => spawnSync(command, args, { encoding: 'utf8', windowsHide: true, ...options });
const docker = (...args) => run('docker', args);

if (docker('ps', '-a', '--filter', `name=^${name}$`, '--format', '{{.Names}}').stdout.trim()) throw new Error(`${name} already exists; stop it first (docker stop ${name})`);
const started = docker('run', '--rm', '-d', '--name', name, '-e', 'POSTGRES_USER=safar_system_local', '-e', 'POSTGRES_PASSWORD=safar_system_local_only',
	'-e', 'POSTGRES_DB=safar_system_local', '-p', '127.0.0.1:55441:5432', 'postgres:17-alpine');
if (started.status !== 0) throw new Error(`Could not start the test database: ${started.stderr}`);
let status = 1;
try {
	const deadline = Date.now() + 60000;
	while (docker('exec', name, 'pg_isready', '-U', 'safar_system_local', '-h', '127.0.0.1').status !== 0) {
		if (Date.now() > deadline) throw new Error('Test database did not start in time');
		Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500);
	}
	const migrations = readdirSync(new URL('../migrations/', import.meta.url)).filter((file) => /^\d{3}_.+\.sql$/.test(file)).sort();
	for (const file of migrations) {
		const applied = run('docker', ['exec', '-i', name, 'psql', '-q', '-v', 'ON_ERROR_STOP=1', '-U', 'safar_system_local', '-d', 'safar_system_local'],
			{ input: readFileSync(new URL(`../migrations/${file}`, import.meta.url), 'utf8') });
		if (applied.status !== 0) throw new Error(`Migration ${file} failed: ${applied.stderr}`);
	}
	console.log(`Test database ready with ${migrations.length} migrations`);
	const env = { ...process.env, DATABASE_URL: url, QUEUE_TEST_DATABASE_URL: url, BETTER_AUTH_URL: process.env.BETTER_AUTH_URL ?? 'http://localhost:5173', BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET ?? 'local-dev-only-secret-safar-gold-0123456789' };
	status = run('npx', ['vitest', 'run', ...process.argv.slice(2)], { env, stdio: 'inherit', shell: process.platform === 'win32' }).status ?? 1;
} finally {
	docker('stop', name);
}
process.exit(status);
