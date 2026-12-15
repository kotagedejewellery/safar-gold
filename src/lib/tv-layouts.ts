// TV layout templates for a landscape 16:9 screen, shared by the server (validation), the admin editor and /tv/video.
// Zones are in percent of the screen: x, y, width, height.
export type TemplateId = 'full' | 'split' | 'main-side' | 'main-two' | 'grid' | 'main-ticker';
export type Zone = { x: number; y: number; w: number; h: number };
export const templates: { id: TemplateId; label: string; zones: Zone[] }[] = [
	{ id: 'full', label: 'Penuh', zones: [{ x: 0, y: 0, w: 100, h: 100 }] },
	{ id: 'split', label: 'Belah dua', zones: [{ x: 0, y: 0, w: 50, h: 100 }, { x: 50, y: 0, w: 50, h: 100 }] },
	{ id: 'main-side', label: 'Utama + samping', zones: [{ x: 0, y: 0, w: 70, h: 100 }, { x: 70, y: 0, w: 30, h: 100 }] },
	{ id: 'main-two', label: 'Utama + 2 samping', zones: [{ x: 0, y: 0, w: 70, h: 100 }, { x: 70, y: 0, w: 30, h: 50 }, { x: 70, y: 50, w: 30, h: 50 }] },
	{ id: 'grid', label: 'Grid 2 × 2', zones: [{ x: 0, y: 0, w: 50, h: 50 }, { x: 50, y: 0, w: 50, h: 50 }, { x: 0, y: 50, w: 50, h: 50 }, { x: 50, y: 50, w: 50, h: 50 }] },
	{ id: 'main-ticker', label: 'Utama + pita bawah', zones: [{ x: 0, y: 0, w: 100, h: 82 }, { x: 0, y: 82, w: 100, h: 18 }] }
];
export const templateIds = templates.map((template) => template.id);
export const template = (id: string) => templates.find((entry) => entry.id === id) ?? templates[0];
// Limits: zones come from the template (at most 4); smart-TV browsers decode about two videos at once reliably.
export const maxLayouts = 10, maxItemsPerZone = 30, maxVideoZones = 2;
// Pixel size of a zone on a 1920 × 1080 screen, the size to design content for.
export const zonePixels = (zone: Zone) => `${Math.round((zone.w / 100) * 1920)} × ${Math.round((zone.h / 100) * 1080)} px`;
// What an item is: an uploaded or linked video or image, or an embedded YouTube/Vimeo player.
export type ItemKind = 'video' | 'image' | 'youtube' | 'vimeo';
// Seconds an item shows: images 5–120, YouTube/Vimeo 5–3600 (they have no end the screen can see); videos play to their end.
export const durationRange = (kind: ItemKind): [number, number] | null => kind === 'image' ? [5, 120] : kind === 'youtube' || kind === 'vimeo' ? [5, 3600] : null;
export const defaultDuration = (kind: ItemKind) => kind === 'image' ? 10 : kind === 'youtube' || kind === 'vimeo' ? 60 : null;
// Items that decode video on the screen, counted for the two-video-zone limit.
export const playsVideo = (kind: ItemKind) => kind !== 'image';
