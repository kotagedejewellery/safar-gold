import { stdin } from 'node:process';
import pg from 'pg';
import { betterAuth } from 'better-auth';
import { admin } from 'better-auth/plugins';

const [name, email] = process.argv.slice(2);
if (!name?.trim() || !email?.trim()) throw new Error('Provide the admin name and email');
const target = new URL(process.env.DATABASE_URL ?? 'postgresql://invalid');
if (target.hostname !== 'database' || target.port !== '5432' || target.pathname !== '/safar_gold' || target.username !== 'safar_app') throw new Error('Unexpected Safar database target');
if (!process.env.BETTER_AUTH_SECRET || process.env.BETTER_AUTH_SECRET.length < 32) throw new Error('A runtime authentication secret is required');
let password = '';
for await (const chunk of stdin) { password += chunk; if (password.length > 128) throw new Error('Password is too long'); }
if (password.length < 12) throw new Error('Password must contain at least 12 characters');
const pool = new pg.Pool({ connectionString: target.href });
const client = await pool.connect();
try {
	await client.query("SELECT pg_advisory_lock(hashtextextended('safar-first-admin', 0))");
	if ((await client.query("SELECT 1 FROM \"user\" WHERE role = 'admin' LIMIT 1")).rowCount) throw new Error('An admin already exists');
	const auth = betterAuth({ database: pool, emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 12 }, plugins: [admin()] });
	await auth.api.createUser({ body: { name: name.trim(), email: email.trim(), password, role: 'admin' } });
	console.log('First admin created');
} finally {
	client.release();
	await pool.end();
}
