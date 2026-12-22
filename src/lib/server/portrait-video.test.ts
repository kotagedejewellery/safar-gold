import { randomUUID } from 'node:crypto';
import { rm, unlink } from 'node:fs/promises';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from './auth';
import { addLink, currentPublication, deleteLayout, deleteMedia, imageLimit, isOnAir, legacyVideo, listLayouts, listMedia, mediaPath, publicPlaylist, publishLayout, resolveVideoUpload, saveLayout, setPaused, uploadVideo, videoLimit } from './portrait-video';
import { GET, POST } from '../../routes/api/portrait-videos/+server';
import { template as preset } from '../tv-layouts';
import { GET as mediaFile } from '../../routes/api/portrait-video/[id]/+server';
import { GET as playlistApi } from '../../routes/api/tv-playlist/+server';
import { GET as legacyApi } from '../../routes/api/portrait-video/+server';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');
const mp4 = new Uint8Array([0, 0, 0, 12, 102, 116, 121, 112, 105, 115, 111, 109]);
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1]);
const webp = new Uint8Array([82, 73, 70, 70, 4, 0, 0, 0, 87, 69, 66, 80]);
const body = (bytes: Uint8Array) => new Response(new Blob([bytes as Uint8Array<ArrayBuffer>])).body!;

async function admin(role: 'admin' | 'cs' | 'finance' | 'kiosk' = 'admin') {
	const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
	const user = await auth.api.createUser({ body: { email, password, name: 'Video Test', role } });
	const signed = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
	return { id: user.user.id, cookie: signed.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ') };
}
// Each test uploads into its own folder and removes its own rows; the published playlist is global, so tests that
// publish skip when one already exists (only the disposable test database is used).
async function withFolder<T>(run: () => Promise<T>) {
	const previous = process.env.PORTRAIT_VIDEO_DIR;
	const directory = path.resolve('.tmp', `video-test-${randomUUID()}`);
	process.env.PORTRAIT_VIDEO_DIR = directory;
	try { return await run(); } finally {
		await rm(directory, { recursive: true, force: true });
		if (previous === undefined) delete process.env.PORTRAIT_VIDEO_DIR; else process.env.PORTRAIT_VIDEO_DIR = previous;
	}
}
async function cleanUp(actor: string) {
	await authPool.query('DELETE FROM tv_layouts WHERE created_by = $1', [actor]);
	await authPool.query('DELETE FROM tv_playlist_items WHERE media_id IN (SELECT id FROM portrait_videos WHERE uploaded_by = $1)', [actor]);
	await authPool.query('DELETE FROM tv_playlist_items WHERE link_id IN (SELECT id FROM tv_links WHERE created_by = $1)', [actor]);
	await authPool.query('DELETE FROM tv_playlist_publication WHERE published_by = $1', [actor]);
	await authPool.query('DELETE FROM tv_links WHERE created_by = $1', [actor]);
	await authPool.query('DELETE FROM portrait_video_upload_cancellations WHERE actor_id = $1', [actor]);
	await authPool.query('DELETE FROM portrait_videos WHERE uploaded_by = $1', [actor]);
	await authPool.query('DELETE FROM "user" WHERE id = $1', [actor]);
}

describe.skipIf(!local)('TV playlist', () => {
	afterAll(async () => { await authPool.end(); });

	it('restricts management to admin and rejects cross-origin requests', async () => {
		const accounts: string[] = [];
		const url = new URL('http://localhost:5173/api/portrait-videos?name=test.mp4');
		const event = (cookie: string, origin: string, target = url) => ({ request: new Request(target, { method: 'POST', headers: { cookie, origin, 'content-type': 'video/mp4' }, body: 'test' }), url: target }) as Parameters<typeof POST>[0];
		try {
			await expect(POST(event('', url.origin))).rejects.toMatchObject({ status: 401 });
			for (const role of ['admin', 'cs', 'finance', 'kiosk'] as const) {
				const account = await admin(role); accounts.push(account.id);
				if (role === 'admin') {
					await expect(POST(event(account.cookie, 'https://invalid.example'))).rejects.toMatchObject({ status: 403 });
					const remove = new URL('http://localhost:5173/api/portrait-videos?delete=1');
					await expect(POST(event(account.cookie, 'https://invalid.example', remove))).rejects.toMatchObject({ status: 403 });
				} else {
					for (const target of ['?name=test.mp4', '?link=1', '?save=1', '?publish=1', '?removeLayout=1', '?pause=1', '?delete=1'].map((query) => new URL(`http://localhost:5173/api/portrait-videos${query}`)))
						await expect(POST(event(account.cookie, url.origin, target))).rejects.toMatchObject({ status: 403 });
					await expect(GET({ request: new Request(url, { headers: { cookie: account.cookie } }) } as Parameters<typeof GET>[0])).rejects.toMatchObject({ status: 403 });
				}
			}
		} finally { for (const id of accounts) await authPool.query('DELETE FROM "user" WHERE id = $1', [id]); }
	}, 30000);

	it('stores videos and images, checks their content and size, and keeps uploads idempotent', async () => {
		const actor = await admin();
		await withFolder(async () => {
			try {
				await expect(uploadVideo(authPool, actor.id, 'bad.mp4', body(png))).rejects.toThrow('Invalid file');
				await expect(uploadVideo(authPool, actor.id, 'bad.png', body(mp4), randomUUID(), 'image/png')).rejects.toThrow('Invalid file');
				await expect(uploadVideo(authPool, actor.id, 'large.mp4', body(new Uint8Array(videoLimit + 1)))).rejects.toThrow('File too large');
				await expect(uploadVideo(authPool, actor.id, 'large.png', body(new Uint8Array(imageLimit + 1)), randomUUID(), 'image/png')).rejects.toThrow('File too large');
				await expect(uploadVideo(authPool, actor.id, 'x.gif', body(png), randomUUID(), 'image/gif')).rejects.toThrow('Invalid request');
				const video = await uploadVideo(authPool, actor.id, 'promo.mp4', body(mp4));
				const requestId = randomUUID();
				const image = await uploadVideo(authPool, actor.id, 'poster.png', body(png), requestId, 'image/png');
				expect((await uploadVideo(authPool, actor.id, 'poster.png', body(png), requestId, 'image/png')).id).toBe(image.id);
				await expect(uploadVideo(authPool, actor.id, 'poster.png', body(jpeg), requestId, 'image/jpeg')).rejects.toThrow('Upload does not match');
				await uploadVideo(authPool, actor.id, 'foto.jpg', body(jpeg), randomUUID(), 'image/jpeg');
				await uploadVideo(authPool, actor.id, 'foto.webp', body(webp), randomUUID(), 'image/webp');
				const media = (await listMedia(authPool)).filter((item) => [video.id, image.id].includes(item.id));
				expect(media).toEqual(expect.arrayContaining([
					expect.objectContaining({ id: video.id, kind: 'video', content_type: 'video/mp4', filename: 'promo.mp4', size_bytes: 12, on_air: false, layouts: [] }),
					expect.objectContaining({ id: image.id, kind: 'image', content_type: 'image/png', filename: 'poster.png', on_air: false, layouts: [] })]));
				expect(mediaPath(image.id, 'image')).toMatch(/\.image$/);
				expect(await resolveVideoUpload(authPool, actor.id, requestId)).toEqual({ status: 'saved', id: image.id });
			} finally { await cleanUp(actor.id); }
		});
	}, 30000);

	it('saves layouts per template with checks, publishes a copy, pauses it, and protects media in use', async ({ skip }) => {
		if ((await currentPublication(authPool)).version) skip();
		const actor = await admin();
		await withFolder(async () => {
			try {
				const video = await uploadVideo(authPool, actor.id, 'promo.mp4', body(mp4));
				const second = await uploadVideo(authPool, actor.id, 'kedua.mp4', body(mp4), randomUUID());
				const third = await uploadVideo(authPool, actor.id, 'ketiga.mp4', body(mp4), randomUUID());
				const image = await uploadVideo(authPool, actor.id, 'poster.png', body(png), randomUUID(), 'image/png');
				const spare = await uploadVideo(authPool, actor.id, 'lama.png', body(png), randomUUID(), 'image/png');
				expect(await currentPublication(authPool)).toMatchObject({ version: 0, paused: false, template: 'full', layout_id: null, zones: [[]] });
				expect(await publicPlaylist(authPool)).toEqual({ version: 0, paused: false, template: 'full', orientation: 'landscape', areas: preset('full').zones, zones: [{ items: [] }], items: [] });

				// Invalid layouts are refused with a reason: name, template, zone count per template, at most 30 per zone,
				// known media, durations (images 5–120 s, videos none), and videos in at most two zones.
				const v = (id: string, enabled = true) => ({ id, duration: null, enabled }), i = (id: string, duration: number | null = 10, enabled = true) => ({ id, duration, enabled });
				const cases: [unknown, string][] = [
					[{ name: ' ', template: 'full', zones: [[]] }, 'name'], [{ name: 'x'.repeat(61), template: 'full', zones: [[]] }, 'name'],
					[{ name: 'A', template: 'carousel', zones: [[]] }, 'template'], [{ name: 'A', template: 'grid', zones: [[], []] }, 'zones'],
					[{ name: 'A', template: 'full', zones: [Array.from({ length: 31 }, () => i(image.id))] }, 'zones'],
					[{ name: 'A', template: 'full', zones: [[v(randomUUID())]] }, 'missing'],
					[{ name: 'A', template: 'full', zones: [[i(image.id, 4)]] }, 'duration'], [{ name: 'A', template: 'full', zones: [[i(video.id, 10)]] }, 'duration'],
					[{ name: 'A', template: 'main-two', zones: [[v(video.id)], [v(second.id)], [v(third.id)]] }, 'video_zones']];
				for (const [layout, reason] of cases) expect(await saveLayout(authPool, actor.id, randomUUID(), layout as never, 0)).toEqual({ status: 'invalid', reason });
				// A hidden video does not count towards the two video zones.
				const promo = randomUUID();
				const layout = { name: ' Promo akhir tahun ', template: 'main-two', zones: [[v(video.id), i(image.id, 8)], [v(second.id)], [v(third.id, false), i(spare.id, 15)]] };
				expect(await saveLayout(authPool, actor.id, promo, layout, 0)).toEqual({ status: 'saved', version: 1 });
				expect(await saveLayout(authPool, actor.id, promo, layout, 0)).toEqual({ status: 'conflict', version: 1 });
				expect((await listLayouts(authPool)).find((entry) => entry.id === promo)).toMatchObject({ name: 'Promo akhir tahun', template: 'main-two', version: 1, zones: [
					[{ id: video.id, kind: 'video', filename: 'promo.mp4', duration: null, enabled: true }, { id: image.id, kind: 'image', duration: 8 }],
					[{ id: second.id }], [{ id: third.id, enabled: false }, { id: spare.id, duration: 15 }]] });

				// Publishing copies the saved version; an older layout version or publication version is refused.
				expect(await publishLayout(authPool, actor.id, promo, 2, 0)).toEqual({ status: 'stale' });
				expect(await publishLayout(authPool, actor.id, promo, 1, 0)).toEqual({ status: 'published', version: 1 });
				expect(await publishLayout(authPool, actor.id, promo, 1, 0)).toEqual({ status: 'conflict', version: 1 });
				expect(await currentPublication(authPool)).toMatchObject({ version: 1, template: 'main-two', layout_id: promo, layout_name: 'Promo akhir tahun', layout_version: 1 });
				expect(await publicPlaylist(authPool)).toEqual({ version: 1, paused: false, template: 'main-two', orientation: 'landscape', areas: preset('main-two').zones, zones: [
					{ items: [{ id: video.id, kind: 'video', duration: null, src: `/api/portrait-video/${video.id}` }, { id: image.id, kind: 'image', duration: 8, src: `/api/portrait-video/${image.id}` }] },
					{ items: [{ id: second.id, kind: 'video', duration: null, src: `/api/portrait-video/${second.id}` }] }, { items: [{ id: spare.id, kind: 'image', duration: 15, src: `/api/portrait-video/${spare.id}` }] }],
					items: [{ id: video.id, kind: 'video', duration: null, src: `/api/portrait-video/${video.id}` }, { id: image.id, kind: 'image', duration: 8, src: `/api/portrait-video/${image.id}` }] });
				expect(await legacyVideo(authPool)).toEqual({ id: video.id, version: 1 });
				// Editing the saved layout leaves the screen as published.
				expect(await saveLayout(authPool, actor.id, promo, { name: 'Promo akhir tahun', template: 'full', zones: [[i(image.id)]] }, 1)).toEqual({ status: 'saved', version: 2 });
				expect((await publicPlaylist(authPool)).template).toBe('main-two');

				// Media on air or in a saved layout cannot be deleted; the answer says where it is used.
				expect(await deleteMedia(authPool, spare.id)).toEqual({ status: 'in_use', on_air: true, layouts: [] });
				expect(await deleteMedia(authPool, image.id)).toEqual({ status: 'in_use', on_air: true, layouts: ['Promo akhir tahun'] });
				expect(await publishLayout(authPool, actor.id, promo, 2, 1)).toEqual({ status: 'published', version: 2 });
				expect(await deleteMedia(authPool, spare.id)).toEqual({ status: 'deleted' });
				expect(await deleteMedia(authPool, spare.id)).toEqual({ status: 'missing' });
				await expect(unlink(mediaPath(spare.id, 'image'))).rejects.toMatchObject({ code: 'ENOENT' });

				// Pausing hides everything without changing the copy; publishing keeps the pause.
				expect(await setPaused(authPool, actor.id, true, 1)).toEqual({ status: 'conflict', version: 2 });
				expect(await setPaused(authPool, actor.id, true, 2)).toEqual({ status: 'saved', version: 3 });
				expect(await publicPlaylist(authPool)).toEqual({ version: 3, paused: true, template: 'full', orientation: 'landscape', areas: preset('full').zones, zones: [{ items: [] }], items: [] });
				expect(await legacyVideo(authPool)).toBeNull();
				expect(await publishLayout(authPool, actor.id, promo, 2, 3)).toEqual({ status: 'published', version: 4 });
				expect((await currentPublication(authPool)).paused).toBe(true);
				expect(await setPaused(authPool, actor.id, false, 4)).toEqual({ status: 'saved', version: 5 });
				expect((await publicPlaylist(authPool)).zones[0].items).toHaveLength(1);

				// Deleting a saved layout keeps the screen; the copy just loses its link.
				expect(await deleteLayout(authPool, promo, 1)).toEqual({ status: 'conflict', version: 2 });
				expect(await deleteLayout(authPool, promo, 2)).toEqual({ status: 'deleted' });
				expect(await deleteLayout(authPool, promo, 2)).toEqual({ status: 'missing' });
				expect(await currentPublication(authPool)).toMatchObject({ layout_id: null, layout_name: 'Promo akhir tahun', zones: [[{ id: image.id }]] });
			} finally { await cleanUp(actor.id); }
		});
	}, 30000);

	it('adds links to the library and plays them from layouts with their own rules', async ({ skip }) => {
		if ((await currentPublication(authPool)).version) skip();
		const actor = await admin();
		await withFolder(async () => {
			try {
				const video = await uploadVideo(authPool, actor.id, 'promo.mp4', body(mp4));
				const youtubeId = randomUUID();
				// Links are read and normalised; anything else is refused; a repeated request returns the same link.
				expect(await addLink(authPool, actor.id, youtubeId, 'https://youtu.be/dQw4w9WgXcQ?si=x', '  Iklan YouTube ')).toEqual({ status: 'saved', id: youtubeId, kind: 'youtube' });
				expect(await addLink(authPool, actor.id, youtubeId, 'https://youtu.be/dQw4w9WgXcQ', '')).toEqual({ status: 'saved', id: youtubeId, kind: 'youtube' });
				await expect(addLink(authPool, actor.id, youtubeId, 'https://vimeo.com/76979871', '')).rejects.toThrow('Request identifier already used');
				for (const url of ['http://cdn.example.com/a.jpg', 'https://cdn.example.com/page.html', 'javascript:alert(1)'])
					expect(await addLink(authPool, actor.id, randomUUID(), url, '')).toEqual({ status: 'invalid', reason: 'url' });
				expect(await addLink(authPool, actor.id, randomUUID(), 'https://cdn.example.com/a.jpg', 'x'.repeat(201))).toEqual({ status: 'invalid', reason: 'title' });
				const vimeo = (await addLink(authPool, actor.id, randomUUID(), 'https://vimeo.com/76979871', '')).id as string;
				const picture = (await addLink(authPool, actor.id, randomUUID(), 'https://cdn.example.com/promo/cincin.webp', '')).id as string;
				const clip = (await addLink(authPool, actor.id, randomUUID(), 'https://cdn.example.com/iklan.mp4', '')).id as string;
				const listed = (await listMedia(authPool)).filter((item) => [youtubeId, picture].includes(item.id));
				expect(listed).toEqual(expect.arrayContaining([
					expect.objectContaining({ id: youtubeId, source: 'link', kind: 'youtube', filename: 'Iklan YouTube', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', size_bytes: null, on_air: false, layouts: [] }),
					expect.objectContaining({ id: picture, source: 'link', kind: 'image', filename: 'cincin.webp', url: 'https://cdn.example.com/promo/cincin.webp' })]));

				// Durations: YouTube/Vimeo 5–3600 s, linked images 5–120 s, linked videos play to their end.
				const layoutId = randomUUID();
				const save = (zones: unknown[][], version = 0) => saveLayout(authPool, actor.id, layoutId, { name: 'Link', template: 'main-two', zones } as never, version);
				expect(await save([[{ id: youtubeId, duration: 3601, enabled: true }], [], []])).toEqual({ status: 'invalid', reason: 'duration' });
				expect(await save([[{ id: youtubeId, duration: null, enabled: true }], [], []])).toEqual({ status: 'invalid', reason: 'duration' });
				expect(await save([[{ id: picture, duration: 121, enabled: true }], [], []])).toEqual({ status: 'invalid', reason: 'duration' });
				expect(await save([[{ id: clip, duration: 10, enabled: true }], [], []])).toEqual({ status: 'invalid', reason: 'duration' });
				// TikTok videos are stored like YouTube: by their address, shown for a set time.
				const tiktok = await addLink(authPool, actor.id, randomUUID(), 'https://www.tiktok.com/@safar.gold/video/7451234567890123456?is_from_webapp=1', '');
				expect(tiktok).toMatchObject({ status: 'saved', kind: 'tiktok' });
				expect(await save([[{ id: tiktok.id, duration: null, enabled: true }], [], []])).toEqual({ status: 'invalid', reason: 'duration' });
				expect(await save([[{ id: tiktok.id, duration: 3601, enabled: true }], [], []])).toEqual({ status: 'invalid', reason: 'duration' });
				expect(await deleteMedia(authPool, tiktok.id as string)).toEqual({ status: 'deleted' });
				// Embedded players count as video zones.
				expect(await save([[{ id: video.id, duration: null, enabled: true }], [{ id: youtubeId, duration: 60, enabled: true }], [{ id: vimeo, duration: 60, enabled: true }]])).toEqual({ status: 'invalid', reason: 'video_zones' });
				const zones = [[{ id: video.id, duration: null, enabled: true }, { id: clip, duration: null, enabled: true }], [{ id: youtubeId, duration: 3600, enabled: true }], [{ id: picture, duration: 12, enabled: true }, { id: vimeo, duration: 30, enabled: false }]];
				expect(await save(zones)).toEqual({ status: 'saved', version: 1 });
				expect((await listLayouts(authPool)).find((entry) => entry.id === layoutId)?.zones).toEqual([
					[{ id: video.id, source: 'file', kind: 'video', filename: 'promo.mp4', url: null, duration: null, enabled: true }, { id: clip, source: 'link', kind: 'video', filename: 'iklan.mp4', url: 'https://cdn.example.com/iklan.mp4', duration: null, enabled: true }],
					[{ id: youtubeId, source: 'link', kind: 'youtube', filename: 'Iklan YouTube', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', duration: 3600, enabled: true }],
					[{ id: picture, source: 'link', kind: 'image', filename: 'cincin.webp', url: 'https://cdn.example.com/promo/cincin.webp', duration: 12, enabled: true }, { id: vimeo, source: 'link', kind: 'vimeo', filename: 'Vimeo 76979871', url: 'https://vimeo.com/76979871', duration: 30, enabled: false }]]);

				// On the screen each item carries what to load: the file, the player, or the direct link.
				expect(await publishLayout(authPool, actor.id, layoutId, 1, 0)).toEqual({ status: 'published', version: 1 });
				expect((await publicPlaylist(authPool)).zones).toEqual([
					{ items: [{ id: video.id, kind: 'video', duration: null, src: `/api/portrait-video/${video.id}` }, { id: clip, kind: 'video', duration: null, src: 'https://cdn.example.com/iklan.mp4' }] },
					{ items: [{ id: youtubeId, kind: 'youtube', duration: 3600, src: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&mute=1&controls=0&loop=1&playlist=dQw4w9WgXcQ&playsinline=1&rel=0&modestbranding=1&iv_load_policy=3' }] },
					{ items: [{ id: picture, kind: 'image', duration: 12, src: 'https://cdn.example.com/promo/cincin.webp' }] }]);
				// Screens still on the single-video page only get uploaded videos.
				expect(await legacyVideo(authPool)).toEqual({ id: video.id, version: 1 });
				expect(await isOnAir(authPool, youtubeId)).toBe(true);

				// Links in use cannot be deleted; unused ones can.
				expect(await deleteMedia(authPool, youtubeId)).toEqual({ status: 'in_use', on_air: true, layouts: ['Link'] });
				expect(await deleteMedia(authPool, vimeo)).toEqual({ status: 'in_use', on_air: true, layouts: ['Link'] });
				const spare = (await addLink(authPool, actor.id, randomUUID(), 'https://cdn.example.com/lama.png', '')).id as string;
				expect(await deleteMedia(authPool, spare)).toEqual({ status: 'deleted' });
				expect(await deleteMedia(authPool, spare)).toEqual({ status: 'missing' });
			} finally { await cleanUp(actor.id); }
		});
	}, 30000);

	it('saves layouts with their own zones and orientation, and publishes them as saved', async ({ skip }) => {
		if ((await currentPublication(authPool)).version) skip();
		const actor = await admin();
		await withFolder(async () => {
			try {
				const image = await uploadVideo(authPool, actor.id, 'poster.png', body(png), randomUUID(), 'image/png');
				const i = (duration = 10) => ({ id: image.id, duration, enabled: true });
				const two = [{ x: 0, y: 0, w: 100, h: 70 }, { x: 0, y: 70, w: 100, h: 30 }];
				// Own zones are refused when they leave the screen, are too small, overlap, number more than six,
				// or do not match the number of zone lists; "custom" needs zones of its own.
				const cases: [unknown, string][] = [
					[{ name: 'A', template: 'custom', orientation: 'sideways', areas: two, zones: [[], []] }, 'orientation'],
					[{ name: 'A', template: 'custom', zones: [[]] }, 'areas'],
					[{ name: 'A', template: 'custom', areas: [{ x: 50, y: 0, w: 60, h: 100 }], zones: [[]] }, 'areas'],
					[{ name: 'A', template: 'custom', areas: [{ x: 0, y: 0, w: 4, h: 100 }], zones: [[]] }, 'areas'],
					[{ name: 'A', template: 'custom', areas: Array.from({ length: 7 }, (_, n) => ({ x: n * 14, y: 0, w: 14, h: 100 })), zones: Array.from({ length: 7 }, () => []) }, 'areas'],
					[{ name: 'A', template: 'custom', areas: [{ x: 0, y: 0, w: 60, h: 100 }, { x: 50, y: 0, w: 50, h: 100 }], zones: [[], []] }, 'overlap'],
					[{ name: 'A', template: 'custom', areas: two, zones: [[]] }, 'zones']];
				for (const [layout, reason] of cases) expect(await saveLayout(authPool, actor.id, randomUUID(), layout as never, 0)).toEqual({ status: 'invalid', reason });

				// A standing screen with six zones of its own; the zones are stored rounded and published as saved.
				const six = Array.from({ length: 6 }, (_, n) => ({ x: (n % 2) * 50, y: Math.floor(n / 2) * 33.333, w: 50, h: n < 4 ? 33.333 : 33.334 }));
				const own = randomUUID();
				expect(await saveLayout(authPool, actor.id, own, { name: 'Tegak', template: 'custom', orientation: 'portrait', areas: six, zones: [[i()], [], [], [], [], [i(20)]] }, 0)).toEqual({ status: 'saved', version: 1 });
				const saved = (await listLayouts(authPool)).find((entry) => entry.id === own)!;
				expect(saved).toMatchObject({ template: 'custom', orientation: 'portrait', version: 1 });
				expect(saved.areas).toHaveLength(6);
				expect(saved.areas[5]).toEqual({ x: 50, y: 66.67, w: 50, h: 33.33 });
				expect(await publishLayout(authPool, actor.id, own, 1, 0)).toEqual({ status: 'published', version: 1 });
				const shown = await publicPlaylist(authPool);
				expect(shown).toMatchObject({ template: 'custom', orientation: 'portrait', areas: saved.areas });
				expect(shown.zones.map((zone) => zone.items.length)).toEqual([1, 0, 0, 0, 0, 1]);
				// A preset layout without zones of its own still uses its template's zones.
				const plain = randomUUID();
				expect(await saveLayout(authPool, actor.id, plain, { name: 'Biasa', template: 'stack', zones: [[], []] }, 0)).toEqual({ status: 'saved', version: 1 });
				expect((await listLayouts(authPool)).find((entry) => entry.id === plain)).toMatchObject({ orientation: 'landscape', areas: preset('stack').zones });
			} finally { await cleanUp(actor.id); }
		});
	}, 30000);

	it('deletes media in use only when asked to, taking it out of layouts and the screen first', async ({ skip }) => {
		if ((await currentPublication(authPool)).version) skip();
		const actor = await admin();
		await withFolder(async () => {
			try {
				const image = await uploadVideo(authPool, actor.id, 'poster.png', body(png), randomUUID(), 'image/png');
				const other = await uploadVideo(authPool, actor.id, 'lain.png', body(png), randomUUID(), 'image/png');
				const i = (id: string) => ({ id, duration: 10, enabled: true });
				const live = randomUUID(), draft = randomUUID();
				await saveLayout(authPool, actor.id, live, { name: 'Tayang', template: 'split', zones: [[i(image.id), i(other.id)], [i(image.id)]] }, 0);
				await saveLayout(authPool, actor.id, draft, { name: 'Cadangan', template: 'full', zones: [[i(image.id)]] }, 0);
				expect(await publishLayout(authPool, actor.id, live, 1, 0)).toEqual({ status: 'published', version: 1 });
				expect(await deleteMedia(authPool, image.id)).toEqual({ status: 'in_use', on_air: true, layouts: ['Cadangan', 'Tayang'] });
				await expect(deleteMedia(authPool, image.id, null, true)).rejects.toThrow('Invalid request');

				expect(await deleteMedia(authPool, image.id, actor.id, true)).toEqual({ status: 'deleted' });
				await expect(unlink(mediaPath(image.id, 'image'))).rejects.toMatchObject({ code: 'ENOENT' });
				const layouts = await listLayouts(authPool);
				// Both layouts lose the item and move to a new version; the screen does too, and stays in step with its layout.
				expect(layouts.find((entry) => entry.id === live)).toMatchObject({ version: 2, zones: [[{ id: other.id }], []] });
				expect(layouts.find((entry) => entry.id === draft)).toMatchObject({ version: 2, zones: [[]] });
				expect(await currentPublication(authPool)).toMatchObject({ version: 2, layout_id: live, layout_version: 2 });
				expect((await publicPlaylist(authPool)).zones.map((zone) => zone.items.map((item) => item.id))).toEqual([[other.id], []]);
				expect((await listMedia(authPool)).some((item) => item.id === image.id)).toBe(false);
			} finally { await cleanUp(actor.id); }
		});
	}, 30000);

	it('keeps at most ten saved layouts', async () => {
		const actor = await admin();
		try {
			const existing = (await listLayouts(authPool)).length;
			for (let index = existing; index < 10; index++)
				expect(await saveLayout(authPool, actor.id, randomUUID(), { name: `Tata letak ${index + 1}`, template: 'grid', zones: [[], [], [], []] }, 0)).toEqual({ status: 'saved', version: 1 });
			expect(await saveLayout(authPool, actor.id, randomUUID(), { name: 'Kesebelas', template: 'full', zones: [[]] }, 0)).toEqual({ status: 'limit' });
		} finally { await cleanUp(actor.id); }
	}, 30000);

	it('serves only media on air to the public, with byte ranges and its own content type', async ({ skip }) => {
		if ((await currentPublication(authPool)).version) skip();
		const actor = await admin();
		await withFolder(async () => {
			try {
				const video = await uploadVideo(authPool, actor.id, 'promo.mp4', body(mp4));
				const image = await uploadVideo(authPool, actor.id, 'poster.png', body(png), randomUUID(), 'image/png');
				const get = (id: string, headers: Record<string, string> = {}) => mediaFile({ params: { id }, request: new Request(`http://localhost:5173/api/portrait-video/${id}`, { headers }) } as Parameters<typeof mediaFile>[0]);
				await expect(get(image.id)).rejects.toMatchObject({ status: 404 });
				expect((await get(image.id, { cookie: actor.cookie })).headers.get('content-type')).toBe('image/png');
				const layout = randomUUID();
				await saveLayout(authPool, actor.id, layout, { name: 'Uji', template: 'split', zones: [[{ id: image.id, duration: 10, enabled: true }], [{ id: video.id, duration: null, enabled: false }]] }, 0);
				expect(await publishLayout(authPool, actor.id, layout, 1, 0)).toMatchObject({ status: 'published' });
				expect((await get(image.id)).status).toBe(200);
				await expect(get(video.id)).rejects.toMatchObject({ status: 404 });
				await saveLayout(authPool, actor.id, layout, { name: 'Uji', template: 'full', zones: [[{ id: video.id, duration: null, enabled: true }]] }, 1);
				expect(await publishLayout(authPool, actor.id, layout, 2, 1)).toMatchObject({ status: 'published' });
				const part = await get(video.id, { range: 'bytes=4-7' });
				expect(part.status).toBe(206);
				expect(part.headers.get('content-type')).toBe('video/mp4');
				expect(part.headers.get('content-range')).toBe('bytes 4-7/12');
				expect(new Uint8Array(await part.arrayBuffer())).toEqual(mp4.slice(4, 8));
				expect((await get(video.id, { range: 'bytes=999-' })).status).toBe(416);
				expect(await (await playlistApi()).json()).toEqual({ version: 2, paused: false, template: 'full', orientation: 'landscape', areas: preset('full').zones, zones: [{ items: [{ id: video.id, kind: 'video', duration: null, src: `/api/portrait-video/${video.id}` }] }], items: [{ id: video.id, kind: 'video', duration: null, src: `/api/portrait-video/${video.id}` }] });
				expect(await (await legacyApi()).json()).toEqual({ id: video.id, version: 2 });
				expect(await setPaused(authPool, actor.id, true, 2)).toMatchObject({ status: 'saved' });
				await expect(get(video.id)).rejects.toMatchObject({ status: 404 });
			} finally { await cleanUp(actor.id); }
		});
	}, 30000);

	it('answers admin save, publish, pause and delete requests with their outcome', async ({ skip }) => {
		if ((await currentPublication(authPool)).version) skip();
		const actor = await admin();
		await withFolder(async () => {
			try {
				const post = async (query: string, json: unknown) => {
					const url = new URL(`http://localhost:5173/api/portrait-videos?${query}`);
					return POST({ request: new Request(url, { method: 'POST', headers: { cookie: actor.cookie, origin: url.origin, 'content-type': 'application/json' }, body: JSON.stringify(json) }), url } as Parameters<typeof POST>[0]);
				};
				const upload = new URL(`http://localhost:5173/api/portrait-videos?name=poster.png&id=${randomUUID()}`);
				const saved = await POST({ request: new Request(upload, { method: 'POST', headers: { cookie: actor.cookie, origin: upload.origin, 'content-type': 'image/png' }, body: new Blob([png]) }), url: upload } as Parameters<typeof POST>[0]);
				const { id } = await saved.json();
				const layout = randomUUID();
				expect(await (await post('save=1', { id: layout, layout: { name: 'Utama', template: 'full', zones: [[{ id, duration: 10, enabled: true }]] }, version: 0 })).json()).toEqual({ status: 'saved', version: 1 });
				expect(await (await post('save=1', { id: layout, layout: { name: '', template: 'full', zones: [[]] }, version: 1 })).json()).toEqual({ status: 'invalid', reason: 'name' });
				await expect(post('save=1', { id: 'x', layout: {}, version: 0 })).rejects.toMatchObject({ status: 400 });
				expect(await (await post('publish=1', { id: layout, layoutVersion: 1, version: 0 })).json()).toEqual({ status: 'published', version: 1 });
				expect(await (await post('publish=1', { id: layout, layoutVersion: 1, version: 0 })).json()).toEqual({ status: 'conflict', version: 1 });
				expect(await (await post('pause=1', { paused: true, version: 1 })).json()).toEqual({ status: 'saved', version: 2 });
				expect(await (await post('delete=1', { id })).json()).toEqual({ status: 'in_use', on_air: true, layouts: ['Utama'] });
				await expect(post('delete=1', { id: 'x' })).rejects.toMatchObject({ status: 400 });
				const list = await (await GET({ request: new Request('http://localhost:5173/api/portrait-videos', { headers: { cookie: actor.cookie } }) } as Parameters<typeof GET>[0])).json();
				expect(list.publication).toMatchObject({ version: 2, paused: true, template: 'full', layout_id: layout, layout_name: 'Utama', zones: [[{ id, kind: 'image', duration: 10, enabled: true }]] });
				expect(list.layouts).toEqual(expect.arrayContaining([expect.objectContaining({ id: layout, name: 'Utama', version: 1 })]));
				expect(list.media).toEqual(expect.arrayContaining([expect.objectContaining({ id, on_air: true, layouts: ['Utama'] })]));
				expect(await (await post('removeLayout=1', { id: layout, version: 1 })).json()).toEqual({ status: 'deleted' });
			} finally { await cleanUp(actor.id); }
		});
	}, 30000);
});
