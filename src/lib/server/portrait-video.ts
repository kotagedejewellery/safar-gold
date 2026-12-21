import { createHash, randomUUID } from 'node:crypto';
import { mkdir, open, rename, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import type { Pool, PoolClient } from 'pg';
import { areasOf, durationRange, layoutKinds, maxItemsPerZone, maxLayouts, maxVideoZones, playsVideo, roundZone, template, zonesProblem, type ItemKind, type LayoutKind, type Orientation, type Zone } from '../tv-layouts';
import { linkSource, parseLink } from '../tv-links';

// The TV library: MP4 videos and JPEG/PNG/WebP images, played in the order of one published playlist.
export const videoLimit = 50 * 1024 * 1024;
export const imageLimit = 10 * 1024 * 1024;
export type MediaKind = 'video' | 'image';
export const mediaTypes: Record<string, MediaKind> = { 'video/mp4': 'video', 'image/jpeg': 'image', 'image/png': 'image', 'image/webp': 'image' };

const directory = () => path.resolve(process.env.PORTRAIT_VIDEO_DIR ?? '.local-video');
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function videoPath(id: string) { return mediaPath(id, 'video'); }
export function mediaPath(id: string, kind: MediaKind) {
	if (!uuid.test(id)) throw new Error('Invalid video');
	return path.join(directory(), `${id}.${kind === 'video' ? 'mp4' : 'image'}`);
}
// The first bytes must match the declared type, so a renamed file is refused.
function matches(type: string, header: Buffer) {
	if (header.length < 12) return false;
	if (type === 'video/mp4') return header.subarray(4, 8).toString('ascii') === 'ftyp';
	if (type === 'image/jpeg') return header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
	if (type === 'image/png') return header.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
	return header.subarray(0, 4).toString('ascii') === 'RIFF' && header.subarray(8, 12).toString('ascii') === 'WEBP';
}

export async function uploadVideo(pool: Pool, actor: string, name: string, body: ReadableStream<Uint8Array>, requestId: string = randomUUID(), type = 'video/mp4') {
	name = name.trim();
	const kind = mediaTypes[type];
	if (!kind || !name || name.length > 200 || !uuid.test(requestId)) throw new Error('Invalid request');
	const limit = kind === 'video' ? videoLimit : imageLimit;
	requestId = requestId.toLowerCase();
	await mkdir(directory(), { recursive: true });
	const id = randomUUID(), file = mediaPath(id, kind), temp = `${file}.upload`;
	const handle = await open(temp, 'wx', 0o600);
	const reader = body.getReader();
	let length = 0, header = Buffer.alloc(0);
	const hash = createHash('sha256');
	try {
		while (true) {
			const { done, value } = await reader.read();
			if (done) break;
			length += value.length;
			if (length > limit) { await reader.cancel(); throw new Error('File too large'); }
			if (header.length < 12) header = Buffer.concat([header, Buffer.from(value)]).subarray(0, 12);
			hash.update(value);
			await handle.writeFile(value);
		}
		if (!matches(type, header)) throw new Error('Invalid file');
		await handle.close();
		const digest = hash.digest('hex');
		const client = await pool.connect();
		try {
			await client.query('BEGIN');
			await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`portrait-upload:${requestId}`]);
			const cancelled = await client.query('SELECT 1 FROM portrait_video_upload_cancellations WHERE request_id = $1', [requestId]);
			if (cancelled.rowCount) throw new Error('Upload cancelled');
			const existing = await client.query('SELECT id, filename, uploaded_by, size_bytes, content_sha256, content_type FROM portrait_videos WHERE request_id = $1', [requestId]);
			if (existing.rowCount) {
				const saved = existing.rows[0];
				if (saved.uploaded_by !== actor || saved.filename !== name || Number(saved.size_bytes) !== length || saved.content_sha256 !== digest || saved.content_type !== type) throw new Error('Upload does not match');
				await client.query('COMMIT');
				await unlink(temp);
				return { id: saved.id };
			}
			await rename(temp, file);
			await client.query('INSERT INTO portrait_videos (id, filename, size_bytes, uploaded_by, request_id, content_sha256, kind, content_type) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)', [id, name, length, actor, requestId, digest, kind, type]);
			await client.query('COMMIT');
			return { id };
		} catch (error) { await client.query('ROLLBACK'); throw error; }
		finally { client.release(); }
	} catch (error) {
		await handle.close().catch(() => {});
		await unlink(temp).catch(() => {});
		throw error;
	} finally { reader.releaseLock(); }
}

export async function resolveVideoUpload(pool: Pool, actor: string, requestId: string) {
	if (!uuid.test(requestId)) throw new Error('Invalid request');
	requestId = requestId.toLowerCase();
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`portrait-upload:${requestId}`]);
		const saved = await client.query('SELECT id, uploaded_by FROM portrait_videos WHERE request_id = $1', [requestId]);
		if (saved.rowCount) {
			if (saved.rows[0].uploaded_by !== actor) throw new Error('Request unavailable');
			await client.query('COMMIT'); return { status: 'saved', id: saved.rows[0].id };
		}
		const cancelled = await client.query(`INSERT INTO portrait_video_upload_cancellations (request_id, actor_id) VALUES ($1, $2)
			ON CONFLICT (request_id) DO UPDATE SET request_id = EXCLUDED.request_id
			WHERE portrait_video_upload_cancellations.actor_id = $2 RETURNING request_id`, [requestId, actor]);
		if (!cancelled.rowCount) throw new Error('Request unavailable');
		await client.query('COMMIT'); return { status: 'cancelled', id: null };
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}

// The library: uploaded files and links. Items on air or used in a saved layout come first, then the newest.
export async function listMedia(pool: Pool) {
	const result = await pool.query(`SELECT m.id, m.source, m.kind, m.content_type, m.filename, m.size_bytes, m.url, m.uploaded_at::text AS uploaded_at, m.on_air, m.layouts FROM (
		SELECT v.id, 'file' AS source, v.kind, v.content_type, v.filename, v.size_bytes::int AS size_bytes, NULL::text AS url, v.uploaded_at,
			EXISTS (SELECT 1 FROM tv_playlist_items i WHERE i.media_id = v.id) AS on_air,
			COALESCE((SELECT array_agg(DISTINCT t.name ORDER BY t.name) FROM tv_layout_items li JOIN tv_layouts t ON t.id = li.layout_id WHERE li.media_id = v.id), '{}') AS layouts
		FROM portrait_videos v
		UNION ALL
		SELECT l.id, 'link', l.kind, NULL, l.title, NULL, l.url, l.created_at,
			EXISTS (SELECT 1 FROM tv_playlist_items i WHERE i.link_id = l.id),
			COALESCE((SELECT array_agg(DISTINCT t.name ORDER BY t.name) FROM tv_layout_items li JOIN tv_layouts t ON t.id = li.layout_id WHERE li.link_id = l.id), '{}')
		FROM tv_links l) m
		ORDER BY m.on_air DESC, cardinality(m.layouts) > 0 DESC, m.uploaded_at DESC, m.id DESC LIMIT 500`);
	return result.rows;
}

// Adds a link to the library. The id comes from the browser, so a repeated request returns the same link.
export async function addLink(pool: Pool, actor: string, id: string, url: string, title: string) {
	if (typeof id !== 'string' || !uuid.test(id)) throw new Error('Invalid request');
	const link = typeof url === 'string' ? parseLink(url) : null;
	if (!link) return { status: 'invalid' as const, reason: 'url' as const };
	const name = typeof title === 'string' && title.trim() ? title.trim() : link.title;
	if (name.length > 200) return { status: 'invalid' as const, reason: 'title' as const };
	const inserted = await pool.query(`INSERT INTO tv_links (id, kind, url, title, created_by) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (id) DO NOTHING RETURNING id`, [id, link.kind, link.url, name, actor]);
	if (!inserted.rowCount) {
		const saved = await pool.query('SELECT url, created_by FROM tv_links WHERE id = $1', [id]);
		if (saved.rows[0]?.url !== link.url || saved.rows[0]?.created_by !== actor) throw new Error('Request identifier already used');
	}
	return { status: 'saved' as const, id, kind: link.kind };
}

type Queryable = Pick<Pool, 'query'> | PoolClient;
export type Item = { id: string; source: 'file' | 'link'; kind: ItemKind; filename: string; url: string | null; duration: number | null; enabled: boolean };
// Item columns for a row of tv_playlist_items or tv_layout_items (alias i), whichever source it points at.
const itemColumns = `COALESCE(v.id, k.id) AS id, CASE WHEN v.id IS NULL THEN 'link' ELSE 'file' END AS source, COALESCE(v.kind, k.kind) AS kind,
	COALESCE(v.filename, k.title) AS filename, k.url, i.duration_seconds AS duration, i.enabled`;
const itemJoins = 'LEFT JOIN portrait_videos v ON v.id = i.media_id LEFT JOIN tv_links k ON k.id = i.link_id';
// Groups rows that carry a zone number into one list per zone of the layout, in order.
function zonesOf(count: number, rows: (Item & { zone: number })[]) {
	const zones: Item[][] = Array.from({ length: count }, () => []);
	for (const { zone, ...item } of rows) zones[zone - 1]?.push(item);
	return zones;
}

export async function currentPublication(pool: Queryable) {
	const publication = await pool.query('SELECT paused, version, published_at::text, template, orientation, areas, layout_id, layout_name, layout_version FROM tv_playlist_publication WHERE singleton');
	if (!publication.rowCount) return { version: 0, paused: false, published_at: null as string | null, template: 'full' as LayoutKind, orientation: 'landscape' as Orientation, areas: template('full').zones, layout_id: null as string | null, layout_name: null as string | null, layout_version: null as number | null, zones: [[]] as Item[][] };
	const row = publication.rows[0];
	const areas = areasOf(row);
	const items = await pool.query(`SELECT i.zone, ${itemColumns} FROM tv_playlist_items i ${itemJoins} ORDER BY i.zone, i.position`);
	return { version: row.version as number, paused: row.paused as boolean, published_at: row.published_at as string | null, template: row.template as LayoutKind, orientation: row.orientation as Orientation, areas,
		layout_id: row.layout_id as string | null, layout_name: row.layout_name as string | null, layout_version: row.layout_version as number | null, zones: zonesOf(areas.length, items.rows) };
}

// What the screen plays: enabled items per zone, nothing while paused. `items` repeats the first zone for screens
// still running the single-list page until they reload.
export async function publicPlaylist(pool: Pool) {
	const { version, paused, template: templateId, orientation, areas, zones } = await currentPublication(pool);
	// Each item carries what the screen loads: the file, the YouTube/Vimeo player, or the direct link.
	const shown = zones.map((items) => paused ? [] : items.filter((item) => item.enabled)
		.map(({ id, source, kind, url, duration }) => ({ id, kind, duration, src: source === 'file' ? `/api/portrait-video/${id}` : linkSource(kind as never, url ?? '') }))
		.filter((item): item is { id: string; kind: ItemKind; duration: number | null; src: string } => Boolean(item.src)));
	return { version, paused, template: templateId, orientation, areas, zones: shown.map((items) => ({ items })), items: shown[0] ?? [] };
}

// Screens still running the single-video page before a reload get the first enabled video.
export async function legacyVideo(pool: Pool) {
	const playlist = await publicPlaylist(pool);
	const video = playlist.zones.flatMap((zone) => zone.items).find((item) => item.kind === 'video' && item.src.startsWith('/api/'));
	return video ? { id: video.id, version: playlist.version } : null;
}

export async function isOnAir(pool: Pool, id: string) {
	return (await publicPlaylist(pool)).zones.some((zone) => zone.items.some((item) => item.id === id));
}

export type SavedLayout = { id: string; name: string; template: LayoutKind; orientation: Orientation; areas: Zone[]; version: number; updated_at: string; zones: Item[][] };
export async function listLayouts(pool: Queryable): Promise<SavedLayout[]> {
	const layouts = await pool.query('SELECT id, name, template, orientation, areas, version, updated_at::text FROM tv_layouts ORDER BY created_at, id');
	const items = await pool.query(`SELECT i.layout_id, i.zone, ${itemColumns} FROM tv_layout_items i ${itemJoins} ORDER BY i.layout_id, i.zone, i.position`);
	return layouts.rows.map((layout) => { const areas = areasOf(layout); return { ...layout, areas, zones: zonesOf(areas.length, items.rows.filter((row) => row.layout_id === layout.id).map(({ layout_id: _, ...row }) => row)) }; });
}

async function locked<T>(pool: Pool, run: (client: PoolClient) => Promise<T>) {
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await client.query("SELECT pg_advisory_xact_lock(hashtextextended('safar-portrait-video', 0))");
		const result = await run(client);
		await client.query('COMMIT');
		return result;
	} catch (error) { await client.query('ROLLBACK'); throw error; }
	finally { client.release(); }
}
const validVersion = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
export type ItemInput = { id: string; duration: number | null; enabled: boolean };
// areas: the zones' rectangles; left out, the template's. orientation: landscape when left out.
export type LayoutInput = { name: string; template: string; orientation?: string; areas?: Zone[] | null; zones: ItemInput[][] };
export type Invalid = 'name' | 'template' | 'orientation' | 'areas' | 'overlap' | 'zones' | 'missing' | 'duration' | 'video_zones';
// The rectangles a layout input stands for: its own, or its template's.
const inputAreas = (input: LayoutInput) => input.areas ?? (input.template === 'custom' ? null : template(input.template).zones);

// Checks a layout against the template and the library. Returns the first problem, or null when it can be saved.
async function problem(client: PoolClient, input: LayoutInput): Promise<Invalid | null> {
	if (typeof input?.name !== 'string' || !input.name.trim() || input.name.trim().length > 60) return 'name';
	if (!layoutKinds.includes(input.template as LayoutKind)) return 'template';
	if (input.orientation !== undefined && input.orientation !== 'landscape' && input.orientation !== 'portrait') return 'orientation';
	const areas = inputAreas(input), shape = zonesProblem(areas);
	if (shape) return shape === 'overlap' ? 'overlap' : 'areas';
	const zones = input.zones;
	if (!Array.isArray(zones) || zones.length !== areas!.length || zones.some((items) => !Array.isArray(items) || items.length > maxItemsPerZone)) return 'zones';
	const items = zones.flat();
	if (items.some((item) => !item || typeof item.id !== 'string' || !uuid.test(item.id) || typeof item.enabled !== 'boolean')) return 'zones';
	const ids = [...new Set(items.map((item) => item.id.toLowerCase()))];
	const kinds = new Map<string, ItemKind>((await client.query(`SELECT id, kind FROM portrait_videos WHERE id = ANY($1::uuid[])
		UNION ALL SELECT id, kind FROM tv_links WHERE id = ANY($1::uuid[])`, [ids])).rows.map((row) => [row.id, row.kind]));
	for (const item of items) {
		const kind = kinds.get(item.id.toLowerCase());
		if (!kind) return 'missing';
		const range = durationRange(kind);
		const ok = range ? Number.isInteger(item.duration) && (item.duration as number) >= range[0] && (item.duration as number) <= range[1] : item.duration === null;
		if (!ok) return 'duration';
	}
	if (zones.filter((zone) => zone.some((item) => item.enabled && playsVideo(kinds.get(item.id.toLowerCase())!))).length > maxVideoZones) return 'video_zones';
	return null;
}
async function filesPresent(client: PoolClient, ids: string[]) {
	const media = await client.query('SELECT id, kind, size_bytes FROM portrait_videos WHERE id = ANY($1::uuid[])', [ids]);
	for (const row of media.rows)
		if (await stat(mediaPath(row.id, row.kind)).then((file) => file.size, () => -1) !== Number(row.size_bytes)) return false;
	return media.rowCount === new Set(ids).size;
}
async function writeItems(client: PoolClient, table: 'tv_layout_items' | 'tv_playlist_items', zones: ItemInput[][], layoutId?: string) {
	const ids = [...new Set(zones.flat().map((item) => item.id.toLowerCase()))];
	const links = new Set((await client.query('SELECT id FROM tv_links WHERE id = ANY($1::uuid[])', [ids])).rows.map((row) => row.id as string));
	for (const [zone, items] of zones.entries())
		for (const [index, item] of items.entries()) {
			const link = links.has(item.id.toLowerCase());
			const values = [zone + 1, index + 1, link ? null : item.id, link ? item.id : null, item.duration, item.enabled];
			if (table === 'tv_layout_items') await client.query('INSERT INTO tv_layout_items (layout_id, zone, position, media_id, link_id, duration_seconds, enabled) VALUES ($1, $2, $3, $4, $5, $6, $7)', [layoutId, ...values]);
			else await client.query('INSERT INTO tv_playlist_items (zone, position, media_id, link_id, duration_seconds, enabled) VALUES ($1, $2, $3, $4, $5, $6)', values);
		}
}

// Creates (expectedVersion 0) or updates a saved layout. Nothing reaches the screen until it is published.
export async function saveLayout(pool: Pool, actor: string, id: string, input: LayoutInput, expectedVersion: number) {
	if (typeof id !== 'string' || !uuid.test(id) || !validVersion(expectedVersion)) throw new Error('Invalid request');
	return locked(pool, async (client) => {
		const existing = await client.query('SELECT version FROM tv_layouts WHERE id = $1', [id]);
		const current = existing.rows[0]?.version ?? 0;
		if (current !== expectedVersion) return { status: 'conflict' as const, version: current as number };
		const reason = await problem(client, input);
		if (reason) return { status: 'invalid' as const, reason };
		const name = input.name.trim(), orientation = input.orientation ?? 'landscape';
		const areas = JSON.stringify(inputAreas(input)!.map(roundZone));
		if (!current) {
			if ((await client.query('SELECT count(*)::int AS count FROM tv_layouts')).rows[0].count >= maxLayouts) return { status: 'limit' as const };
			await client.query('INSERT INTO tv_layouts (id, name, template, orientation, areas, version, created_by, updated_by) VALUES ($1, $2, $3, $5, $6::jsonb, 1, $4, $4)', [id, name, input.template, actor, orientation, areas]);
		} else {
			await client.query('UPDATE tv_layouts SET name = $2, template = $3, orientation = $5, areas = $6::jsonb, version = version + 1, updated_by = $4, updated_at = now() WHERE id = $1', [id, name, input.template, actor, orientation, areas]);
			await client.query('DELETE FROM tv_layout_items WHERE layout_id = $1', [id]);
		}
		await writeItems(client, 'tv_layout_items', input.zones, id);
		return { status: 'saved' as const, version: current + 1 };
	});
}

export async function deleteLayout(pool: Pool, id: string, expectedVersion: number) {
	if (typeof id !== 'string' || !uuid.test(id) || !validVersion(expectedVersion)) throw new Error('Invalid request');
	return locked(pool, async (client) => {
		const existing = await client.query('SELECT version FROM tv_layouts WHERE id = $1', [id]);
		if (!existing.rowCount) return { status: 'missing' as const };
		if (existing.rows[0].version !== expectedVersion) return { status: 'conflict' as const, version: existing.rows[0].version as number };
		await client.query('DELETE FROM tv_layouts WHERE id = $1', [id]);
		return { status: 'deleted' as const };
	});
}

// Puts a saved layout on the screen as a copy: later edits to the layout change nothing until it is published again.
// The pause state stays as it is.
export async function publishLayout(pool: Pool, actor: string, id: string, layoutVersion: number, expectedVersion: number) {
	if (typeof id !== 'string' || !uuid.test(id) || !validVersion(layoutVersion) || !validVersion(expectedVersion)) throw new Error('Invalid request');
	return locked(pool, async (client) => {
		const current = await currentPublication(client);
		if (current.version !== expectedVersion) return { status: 'conflict' as const, version: current.version };
		const layout = (await listLayouts(client)).find((entry) => entry.id === id);
		if (!layout || layout.version !== layoutVersion) return { status: 'stale' as const };
		const zones = layout.zones.map((items) => items.map(({ id: media, duration, enabled }) => ({ id: media, duration, enabled })));
		if (!(await filesPresent(client, layout.zones.flat().filter((item) => item.source === 'file').map((item) => item.id)))) return { status: 'invalid' as const, reason: 'missing' as Invalid };
		const version = current.version + 1;
		await client.query(`INSERT INTO tv_playlist_publication (singleton, paused, published_by, version, template, layout_id, layout_name, layout_version, orientation, areas)
			VALUES (true, false, $1, $2, $3, $4, $5, $6, $7, $8::jsonb)
			ON CONFLICT (singleton) DO UPDATE SET published_by = $1, published_at = now(), version = $2, template = $3, layout_id = $4, layout_name = $5, layout_version = $6, orientation = $7, areas = $8::jsonb`,
			[actor, version, layout.template, layout.id, layout.name, layout.version, layout.orientation, JSON.stringify(layout.areas)]);
		await client.query('DELETE FROM tv_playlist_items');
		await writeItems(client, 'tv_playlist_items', zones);
		return { status: 'published' as const, version };
	});
}

export async function setPaused(pool: Pool, actor: string, paused: boolean, expectedVersion: number) {
	if (typeof paused !== 'boolean' || !validVersion(expectedVersion)) throw new Error('Invalid request');
	return locked(pool, async (client) => {
		const current = await currentPublication(client);
		if (current.version !== expectedVersion) return { status: 'conflict' as const, version: current.version };
		const version = current.version + 1;
		await client.query(`INSERT INTO tv_playlist_publication (singleton, paused, published_by, version) VALUES (true, $1, $2, $3)
			ON CONFLICT (singleton) DO UPDATE SET paused = $1, published_by = $2, published_at = now(), version = $3`, [paused, actor, version]);
		return { status: 'saved' as const, version };
	});
}

// Removes a library item: an uploaded file (with the file itself) or a link. An item on air or in a saved layout is
// refused with where it is used, unless the admin confirmed taking it out everywhere (force): it then leaves every saved
// layout (each a new version) and the screen (a new publication version; a screen in step with its layout stays in step).
// The single-video publication from before the playlist is no longer read; a pointer to a deleted file is cleared.
export async function deleteMedia(pool: Pool, id: string, actor: string | null = null, force = false) {
	if (!uuid.test(id) || typeof force !== 'boolean' || (force && !actor)) throw new Error('Invalid request');
	const removed = await locked(pool, async (client) => {
		const file = await client.query('SELECT kind FROM portrait_videos WHERE id = $1 FOR UPDATE', [id]);
		const link = file.rowCount ? null : await client.query('SELECT 1 FROM tv_links WHERE id = $1 FOR UPDATE', [id]);
		if (!file.rowCount && !link?.rowCount) return { status: 'missing' as const };
		const column = file.rowCount ? 'media_id' : 'link_id';
		const onAir = Boolean((await client.query(`SELECT 1 FROM tv_playlist_items WHERE ${column} = $1`, [id])).rowCount);
		const used = (await client.query(`SELECT DISTINCT l.id, l.name, l.version FROM tv_layout_items li JOIN tv_layouts l ON l.id = li.layout_id WHERE li.${column} = $1 ORDER BY l.name`, [id])).rows;
		if ((onAir || used.length) && !force) return { status: 'in_use' as const, on_air: onAir, layouts: used.map((entry) => entry.name as string) };
		for (const layout of used) {
			await client.query(`DELETE FROM tv_layout_items WHERE layout_id = $1 AND ${column} = $2`, [layout.id, id]);
			await client.query('UPDATE tv_layouts SET version = version + 1, updated_by = $2, updated_at = now() WHERE id = $1', [layout.id, actor]);
		}
		if (onAir) {
			await client.query(`DELETE FROM tv_playlist_items WHERE ${column} = $1`, [id]);
			await client.query(`UPDATE tv_playlist_publication SET version = version + 1, published_by = $1, published_at = now(),
				layout_version = CASE WHEN layout_version = (SELECT version - 1 FROM tv_layouts WHERE id = layout_id AND id = ANY($2::uuid[])) THEN layout_version + 1 ELSE layout_version END
				WHERE singleton`, [actor, used.map((entry) => entry.id)]);
		}
		if (!file.rowCount) { await client.query('DELETE FROM tv_links WHERE id = $1', [id]); return { status: 'deleted' as const, kind: null }; }
		await client.query('DELETE FROM portrait_video_publication WHERE video_id = $1', [id]);
		await client.query('DELETE FROM portrait_videos WHERE id = $1', [id]);
		return { status: 'deleted' as const, kind: file.rows[0].kind as MediaKind };
	});
	if (removed.status !== 'deleted') return removed;
	if (removed.kind) await unlink(mediaPath(id, removed.kind)).catch(() => {});
	return { status: 'deleted' as const };
}
