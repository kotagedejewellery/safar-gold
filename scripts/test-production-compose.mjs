import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const image = process.argv[2];
if (!image || !/^[a-zA-Z0-9._/:@-]+$/.test(image)) throw new Error('Provide a valid application image');
const tempRoot = resolve(tmpdir());
const dir = mkdtempSync(join(tempRoot, 'safar-compose-test-'));
if (dirname(resolve(dir)) !== tempRoot) throw new Error('Unexpected temporary directory');
const base = join(dir, 'compose.yml'), override = join(dir, 'override.yml'), env = join(dir, '.env.production');
const project = `safartest${randomUUID().replaceAll('-', '')}`;
function docker(args, input, allowFailure = false) {
	const result = spawnSync('docker', args, { input, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
	if (result.error || (!allowFailure && result.status !== 0)) throw new Error(`docker ${args[0]} failed: ${result.error?.message ?? result.stderr.trim()}`);
	return result;
}
try {
	writeFileSync(base, readFileSync(new URL('../compose.production.yml', import.meta.url)));
	writeFileSync(env, 'SAFAR_HOST=safargold.com\nORIGIN=http://localhost:3000\nBETTER_AUTH_URL=http://localhost:3000\nBETTER_AUTH_SECRET=local-only-compose-validation-secret-123456\nSAFAR_POSTGRES_PASSWORD=local_test_password_01234567890123456789\nSAFAR_APP_PASSWORD=local_app_password_012345678901234567890\n');
	writeFileSync(override, `services:\n  database:\n    volumes: !reset []\n    tmpfs: [/var/lib/postgresql/data]\n  app:\n    image: ${image}\n    volumes: !reset []\n  migrate:\n    image: ${image}\nnetworks:\n  proxy:\n    external: false\n`);
	const compose = (args, input, allowFailure = false) => docker(['compose', '-p', project, '--env-file', env, '-f', base, '-f', override, ...args], input, allowFailure);
	try {
		compose(['up', '-d', '--no-build']);
		const db = compose(['ps', '-q', 'database']).stdout.trim();
		const app = compose(['ps', '-q', 'app']).stdout.trim();
		if (!/^[a-f0-9]{64}$/.test(db) || !/^[a-f0-9]{64}$/.test(app)) throw new Error('Unexpected container identifiers');
		const mounts = JSON.parse(docker(['inspect', '--format', '{{json .Mounts}}', db]).stdout);
		if (mounts.some((mount) => mount.Type === 'volume')) throw new Error('Test database unexpectedly uses a persistent volume');
		let healthy = false;
		for (let attempt = 0; attempt < 30; attempt++) {
			if (docker(['inspect', '--format', '{{.State.Health.Status}}', app]).stdout.trim() === 'healthy') { healthy = true; break; }
			await delay(1000);
		}
		if (!healthy) throw new Error('Application health check did not pass');
		compose(['run', '--rm', '-T', '--no-deps', 'app', 'node', 'scripts/create-first-admin.mjs', 'Synthetic Admin', 'admin@example.test'], 'SyntheticPassword12345');
		const login = `const response = await fetch('http://127.0.0.1:3000/api/auth/sign-in/email',{method:'POST',headers:{'content-type':'application/json',origin:'http://localhost:3000',host:'localhost:3000'},body:JSON.stringify({email:'admin@example.test',password:'SyntheticPassword12345'})}); if (!response.ok || (await response.json()).user.role !== 'admin') process.exit(1);`;
		docker(['exec', app, 'node', '--input-type=module', '-e', login]);
		const sql = (statement) => compose(['exec', '-T', 'database', 'psql', '-X', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-U', 'safar_migrator', '-d', 'safar_gold'], statement).stdout.trim();
		sql("INSERT INTO queue_tickets (id,service_date,lane,number) VALUES ('11111111-1111-4111-8111-111111111111','2000-01-01','lm',1);");
		compose(['up', '-d', '--no-build']);
		if (sql('SELECT count(*) FROM queue_tickets;') !== '1') throw new Error('Repeat deployment changed data');
		console.log('Compose integration passed: database, migration, health, admin login, and repeat deployment.');
	} finally { compose(['down'], undefined, true); }
} finally {
	for (const file of [base, override, env]) { try { unlinkSync(file); } catch (error) { if (error.code !== 'ENOENT') throw error; } }
	rmdirSync(dir);
}
