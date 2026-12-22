// TV layouts, shared by the server (validation), the admin editor and /tv/video. A layout has an orientation and its
// own zones: rectangles in percent of the screen (x, y, width, height). The templates are starting presets; a layout
// whose zones were changed by hand is "custom". Layouts saved before zones were stored use their template's zones.
export type TemplateId = 'full' | 'split' | 'main-side' | 'main-two' | 'grid' | 'main-ticker' | 'stack' | 'rows-three';
export type LayoutKind = TemplateId | 'custom';
export type Orientation = 'landscape' | 'portrait';
export type Zone = { x: number; y: number; w: number; h: number };
export const templates: { id: TemplateId; label: string; zones: Zone[] }[] = [
	{ id: 'full', label: 'Penuh', zones: [{ x: 0, y: 0, w: 100, h: 100 }] },
	{ id: 'split', label: 'Belah kiri-kanan', zones: [{ x: 0, y: 0, w: 50, h: 100 }, { x: 50, y: 0, w: 50, h: 100 }] },
	{ id: 'stack', label: 'Belah atas-bawah', zones: [{ x: 0, y: 0, w: 100, h: 50 }, { x: 0, y: 50, w: 100, h: 50 }] },
	{ id: 'main-side', label: 'Utama + samping', zones: [{ x: 0, y: 0, w: 70, h: 100 }, { x: 70, y: 0, w: 30, h: 100 }] },
	{ id: 'main-two', label: 'Utama + 2 samping', zones: [{ x: 0, y: 0, w: 70, h: 100 }, { x: 70, y: 0, w: 30, h: 50 }, { x: 70, y: 50, w: 30, h: 50 }] },
	{ id: 'grid', label: 'Grid 2 × 2', zones: [{ x: 0, y: 0, w: 50, h: 50 }, { x: 50, y: 0, w: 50, h: 50 }, { x: 0, y: 50, w: 50, h: 50 }, { x: 50, y: 50, w: 50, h: 50 }] },
	{ id: 'main-ticker', label: 'Utama + pita bawah', zones: [{ x: 0, y: 0, w: 100, h: 82 }, { x: 0, y: 82, w: 100, h: 18 }] },
	{ id: 'rows-three', label: 'Tiga baris', zones: [{ x: 0, y: 0, w: 100, h: 34 }, { x: 0, y: 34, w: 100, h: 33 }, { x: 0, y: 67, w: 100, h: 33 }] }
];
export const templateIds = templates.map((template) => template.id);
export const layoutKinds: LayoutKind[] = [...templateIds, 'custom'];
export const template = (id: string) => templates.find((entry) => entry.id === id) ?? templates[0];
// The zones of a layout: its own, or its template's when it has none stored.
export const areasOf = (layout: { template: string; areas?: Zone[] | null }) => layout.areas?.length ? layout.areas : template(layout.template).zones;
// Limits: up to six zones, each at least 5% wide and high; smart-TV browsers decode about two videos at once reliably.
export const maxLayouts = 10, maxItemsPerZone = 30, maxVideoZones = 2, maxZones = 6, minZone = 5;
export const orientations: { id: Orientation; label: string; ratio: string }[] = [{ id: 'landscape', label: 'Mendatar 16:9', ratio: '16 / 9' }, { id: 'portrait', label: 'Tegak 9:16', ratio: '9 / 16' }];
// Pixel size of a zone on a 1920 × 1080 screen (1080 × 1920 standing), the size to design content for.
export const zonePixels = (zone: Zone, orientation: Orientation = 'landscape') => {
	const [width, height] = orientation === 'portrait' ? [1080, 1920] : [1920, 1080];
	return `${Math.round((zone.w / 100) * width)} × ${Math.round((zone.h / 100) * height)} px`;
};
const round = (value: number) => Math.round(value * 100) / 100;
export const roundZone = (zone: Zone): Zone => ({ x: round(zone.x), y: round(zone.y), w: round(zone.w), h: round(zone.h) });
// The first problem of a set of zones, or null: each inside the screen and at least 5% in both directions, none overlapping.
export function zonesProblem(zones: unknown): 'count' | 'shape' | 'overlap' | null {
	if (!Array.isArray(zones) || zones.length < 1 || zones.length > maxZones) return 'count';
	for (const zone of zones) {
		if (!zone || typeof zone !== 'object') return 'shape';
		const { x, y, w, h } = zone as Zone;
		if (![x, y, w, h].every((value) => typeof value === 'number' && Number.isFinite(value))) return 'shape';
		if (x < 0 || y < 0 || w < minZone || h < minZone || x + w > 100.001 || y + h > 100.001) return 'shape';
	}
	const list = zones as Zone[];
	for (let a = 0; a < list.length; a++)
		for (let b = a + 1; b < list.length; b++) {
			const width = Math.min(list[a].x + list[a].w, list[b].x + list[b].w) - Math.max(list[a].x, list[b].x);
			const height = Math.min(list[a].y + list[a].h, list[b].y + list[b].h) - Math.max(list[a].y, list[b].y);
			if (width > 0.01 && height > 0.01) return 'overlap';
		}
	return null;
}
// What an item is: an uploaded or linked video or image, or an embedded YouTube/Vimeo player.
export type ItemKind = 'video' | 'image' | 'youtube' | 'vimeo' | 'tiktok';
// Seconds an item shows: images 5–120, YouTube/Vimeo 5–3600 (they have no end the screen can see); videos play to their end.
export const durationRange = (kind: ItemKind): [number, number] | null => kind === 'image' ? [5, 120] : kind === 'youtube' || kind === 'vimeo' || kind === 'tiktok' ? [5, 3600] : null;
export const defaultDuration = (kind: ItemKind) => kind === 'image' ? 10 : kind === 'youtube' || kind === 'vimeo' || kind === 'tiktok' ? 60 : null;
// Items that decode video on the screen, counted for the two-video-zone limit.
export const playsVideo = (kind: ItemKind) => kind !== 'image';
