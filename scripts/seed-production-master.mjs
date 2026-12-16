// Seeds the master data a fresh Safar database needs before end-to-end use: the manual reference prices, manual stock
// items with their opening balance, the three consent texts (inspection, akad, declaration), service desks and
// inspection devices. Users, queue numbers and customers are never seeded.
//
// Additive only: each part is added only when it is missing (prices and texts when none is published yet, stock items,
// desks and devices by their name), so running it again changes nothing, and existing rows are never changed or deleted.
// Everything is written in one transaction under the same locks the application uses, as the named admin.
//
// Usage: node scripts/seed-production-master.mjs <admin email> [--apply]
// Without --apply it only prints the plan. --apply refuses until scripts/seed-data/production-master.json says
// "reviewed": true. The target must be the production database (as in create-first-admin.mjs); a loopback database is
// accepted only with SAFAR_SEED_NON_PRODUCTION=1, for checking the seed on a local or disposable database.
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import pg from 'pg';

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const email = args.find((value) => !value.startsWith('--'))?.trim().toLowerCase();
if (!email) throw new Error('Provide the admin email: node scripts/seed-production-master.mjs <admin email> [--apply]');
const target = new URL(process.env.DATABASE_URL ?? 'postgresql://invalid');
const production = target.hostname === 'database' && target.port === '5432' && target.pathname === '/safar_gold' && target.username === 'safar_app';
const loopback = ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(target.hostname);
if (!production && !(loopback && process.env.SAFAR_SEED_NON_PRODUCTION === '1')) throw new Error('Unexpected Safar database target');

const data = JSON.parse(readFileSync(process.env.SAFAR_SEED_FILE ?? new URL('./seed-data/production-master.json', import.meta.url), 'utf8'));
if (apply && data.reviewed !== true) throw new Error('The seed data has not been reviewed: check every value, then set "reviewed": true');

// The same rules as the application's own forms.
const number = /^\d+(?:[.,]\d+)?$/;
const text = (value, max) => typeof value === 'string' && value.trim().length >= 1 && value.trim().length <= max;
const amount = (value) => typeof value === 'string' && value.length <= 30 && number.test(value) && /[1-9]/.test(value);
const prices = data.referencePrices ?? [];
if (!Array.isArray(prices) || prices.length > 20 || !prices.every((p) => text(p?.name, 100) && text(p?.unit, 40) && amount(p?.amount))) throw new Error('Invalid reference prices');
const stock = data.stock ?? [];
if (!Array.isArray(stock) || !stock.every((s) => text(s?.name, 200) && text(s?.unit, 40) && (s.openingBalance === undefined || s.openingBalance === '0' || amount(s.openingBalance)))) throw new Error('Invalid stock items');
const texts = data.consentTexts ?? {};
const kinds = ['inspection', 'akad', 'declaration'];
if (Object.keys(texts).some((kind) => !kinds.includes(kind)) || !Object.values(texts).every((body) => typeof body === 'string' && body.trim().length > 0 && body.length <= 6000)) throw new Error('Invalid consent texts');
const desks = data.desks ?? [];
if (!Array.isArray(desks) || !desks.every((label) => text(label, 40))) throw new Error('Invalid desks');
const devices = data.inspectionDevices ?? [];
if (!Array.isArray(devices) || !devices.every((d) => text(d?.label, 60) && ['weight', 'water', 'xrf'].includes(d?.kind))) throw new Error('Invalid inspection devices');
const unique = (values) => new Set(values.map((value) => value.trim().toLowerCase())).size === values.length;
if (!unique(stock.map((s) => s.name)) || !unique(desks) || !unique(devices.map((d) => d.label))) throw new Error('Duplicate names in the seed data');
const decimal = (value) => value.replace(',', '.');

const pool = new pg.Pool({ connectionString: target.href });
const client = await pool.connect();
const plan = [];
try {
	await client.query('BEGIN');
	const actor = (await client.query(`SELECT id FROM "user" WHERE lower(email) = $1 AND role = 'admin' AND banned IS NOT TRUE`, [email])).rows[0];
	if (!actor) throw new Error('No active admin with that email');

	if (prices.length) {
		await client.query("SELECT pg_advisory_xact_lock(hashtextextended('safar-reference-price-publication', 0))");
		if ((await client.query('SELECT 1 FROM reference_price_publications LIMIT 1')).rowCount) plan.push('Harga acuan: sudah ada terbitan, dilewati');
		else {
			const entries = prices.map((p) => ({ name: p.name.trim(), unit: p.unit.trim(), amount: decimal(p.amount.trim()) }));
			await client.query('INSERT INTO reference_price_publications (id, published_by, entries) VALUES ($1, $2, $3::jsonb)', [randomUUID(), actor.id, JSON.stringify(entries)]);
			plan.push(`Harga acuan: diterbitkan ${entries.length} baris`);
		}
	}

	for (const kind of kinds) {
		if (!texts[kind]) continue;
		await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [kind === 'inspection' ? 'safar-inspection-consent-publication' : `safar-consent-publication:${kind}`]);
		if ((await client.query('SELECT 1 FROM inspection_consent_publications WHERE kind = $1 LIMIT 1', [kind])).rowCount) { plan.push(`Naskah ${kind}: sudah ada terbitan, dilewati`); continue; }
		const draft = randomUUID();
		await client.query('INSERT INTO inspection_consent_drafts (id, body, created_by, kind) VALUES ($1, $2, $3, $4)', [draft, texts[kind], actor.id, kind]);
		await client.query('INSERT INTO inspection_consent_publications (id, draft_id, body, published_by, previous_id, kind) VALUES ($1, $2, $3, $4, NULL, $5)', [randomUUID(), draft, texts[kind], actor.id, kind]);
		plan.push(`Naskah ${kind}: draf dibuat dan ditetapkan`);
	}

	for (const item of stock) {
		const name = item.name.trim();
		if ((await client.query('SELECT 1 FROM stock_items WHERE lower(btrim(name)) = lower($1) LIMIT 1', [name])).rowCount) { plan.push(`Stok ${name}: sudah ada, dilewati`); continue; }
		const id = randomUUID(), opening = item.openingBalance && item.openingBalance !== '0' ? decimal(item.openingBalance) : null;
		await client.query('INSERT INTO stock_items (id, name, unit, balance, version, created_by) VALUES ($1, $2, $3, $4::numeric, $5, $6)', [id, name, item.unit.trim(), opening ?? '0', opening ? 1 : 0, actor.id]);
		if (opening) await client.query("INSERT INTO stock_movements (id, item_id, actor_id, direction, quantity, reason, resulting_balance, sequence) VALUES ($1, $2, $3, 'in', $4::numeric, 'Saldo awal', $4::numeric, 1)", [randomUUID(), id, actor.id, opening]);
		plan.push(`Stok ${name}: dibuat${opening ? `, saldo awal ${opening} ${item.unit.trim()}` : ''}`);
	}

	for (const label of desks.map((value) => value.trim())) {
		const added = await client.query('INSERT INTO service_desks (id, label, created_by) VALUES ($1, $2, $3) ON CONFLICT ((lower(btrim(label)))) DO NOTHING', [randomUUID(), label, actor.id]);
		plan.push(`Meja ${label}: ${added.rowCount ? 'dibuat' : 'sudah ada, dilewati'}`);
	}

	for (const device of devices) {
		const label = device.label.trim();
		const added = await client.query('INSERT INTO inspection_devices (id, label, kind, created_by) VALUES ($1, $2, $3, $4) ON CONFLICT ((lower(btrim(label)))) DO NOTHING', [randomUUID(), label, device.kind, actor.id]);
		plan.push(`Alat uji ${label}: ${added.rowCount ? 'dibuat' : 'sudah ada, dilewati'}`);
	}

	await client.query(apply ? 'COMMIT' : 'ROLLBACK');
	for (const line of plan) console.log(`- ${line}`);
	console.log(apply ? 'Seed diterapkan.' : 'Uji coba saja: tidak ada yang disimpan. Tambahkan --apply untuk menerapkan.');
} catch (error) {
	await client.query('ROLLBACK').catch(() => {});
	throw error;
} finally {
	client.release();
	await pool.end();
}
