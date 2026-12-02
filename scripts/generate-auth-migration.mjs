import { writeFile } from 'node:fs/promises';
import { getMigrations } from 'better-auth/db/migration';
import { auth } from '../src/lib/server/auth.ts';

const url = new URL(process.env.DATABASE_URL ?? 'postgresql://invalid');
if (url.hostname !== '127.0.0.1' || url.port !== '55440' || url.pathname !== '/safar_system_local') {
	throw new Error('Schema generation is restricted to the dedicated local database');
}

const migration = await getMigrations(auth.options);
await writeFile('migrations/002_auth.sql', await migration.compileMigrations(), { flag: 'wx' });
console.log('Generated migrations/002_auth.sql');
process.exit(0);
