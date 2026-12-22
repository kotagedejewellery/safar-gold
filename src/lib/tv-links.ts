// Links accepted in the TV library, shared by the server (validation) and the admin page (live reading, previews).
// Only https: YouTube, Vimeo and TikTok videos, and direct links to .jpg/.jpeg/.png/.webp images or .mp4 videos.
export type LinkKind = 'youtube' | 'vimeo' | 'tiktok' | 'image' | 'video';
export type ParsedLink = { kind: LinkKind; url: string; key: string | null; title: string };
const youtubeHosts = ['youtube.com', 'youtube-nocookie.com', 'youtu.be'];

export function parseLink(input: string): ParsedLink | null {
	const text = input.trim();
	if (!text || text.length > 2000) return null;
	let url: URL;
	try { url = new URL(text); } catch { return null; }
	if (url.protocol !== 'https:' || url.username || url.password) return null;
	const host = url.hostname.toLowerCase().replace(/^(www|m)\./, '');
	if (youtubeHosts.includes(host)) {
		const id = host === 'youtu.be' ? url.pathname.slice(1).split('/')[0]
			: url.pathname === '/watch' ? url.searchParams.get('v') : url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1];
		return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? { kind: 'youtube', url: `https://www.youtube.com/watch?v=${id}`, key: id, title: `YouTube ${id}` } : null;
	}
	if (host === 'vimeo.com' || host === 'player.vimeo.com') {
		// Unlisted videos carry a hash after the number (vimeo.com/123/abc) or as ?h= on the player link.
		const match = url.pathname.match(/^\/(?:video\/)?(\d{6,12})(?:\/([0-9a-f]{6,20}))?\/?$/i);
		if (!match) return null;
		const hash = match[2] ?? url.searchParams.get('h');
		if (hash && !/^[0-9a-f]{6,20}$/i.test(hash)) return null;
		return { kind: 'vimeo', url: `https://vimeo.com/${match[1]}${hash ? `/${hash}` : ''}`, key: hash ? `${match[1]}:${hash}` : match[1], title: `Vimeo ${match[1]}` };
	}
	// A TikTok video by its full address (tiktok.com/@account/video/ID) or its player; short links (vm./vt.tiktok.com) only
	// redirect there and are not read.
	if (host === 'tiktok.com') {
		const match = url.pathname.match(/^\/(?:(@[A-Za-z0-9._]{1,40})\/video|player\/v1|embed(?:\/v2)?)\/(\d{15,22})\/?$/);
		if (!match) return null;
		return { kind: 'tiktok', url: match[1] ? `https://www.tiktok.com/${match[1]}/video/${match[2]}` : `https://www.tiktok.com/player/v1/${match[2]}`, key: match[2], title: `TikTok ${match[2]}` };
	}
	const extension = url.pathname.toLowerCase().match(/\.(jpe?g|png|webp|mp4)$/)?.[1];
	if (!extension) return null;
	const name = decodeURIComponent(url.pathname.split('/').pop() ?? '').slice(0, 200) || url.hostname;
	return { kind: extension === 'mp4' ? 'video' : 'image', url: url.href, key: null, title: name };
}

// What the screen loads for a link: the muted, autoplaying player without controls, or the link itself.
export function linkSource(kind: LinkKind, url: string) {
	const link = parseLink(url);
	if (!link || link.kind !== kind) return null;
	if (kind === 'youtube') return `https://www.youtube-nocookie.com/embed/${link.key}?autoplay=1&mute=1&controls=0&loop=1&playlist=${link.key}&playsinline=1&rel=0&modestbranding=1&iv_load_policy=3`;
	if (kind === 'vimeo') { const [id, hash] = (link.key ?? '').split(':'); return `https://player.vimeo.com/video/${id}?autoplay=1&muted=1&loop=1&background=1${hash ? `&h=${hash}` : ''}`; }
	// TikTok's embed player (developers.tiktok.com/doc/embed-player): muted for good, looping, with every control and caption hidden.
	if (kind === 'tiktok') return `https://www.tiktok.com/player/v1/${link.key}?autoplay=1&loop=1&force_muted=1&controls=0&progress_bar=0&play_button=0&volume_control=0&fullscreen_button=0&timestamp=0&music_info=0&description=0&rel=0&native_context_menu=0&closed_caption=0`;
	return link.url;
}
// A preview picture for the admin page (YouTube publishes one per video; Vimeo needs its API, so none).
export function linkThumbnail(kind: LinkKind, url: string) {
	const link = parseLink(url);
	return link?.kind === 'youtube' ? `https://i.ytimg.com/vi/${link.key}/hqdefault.jpg` : link?.kind === 'image' ? link.url : null;
}
// Social media links that cannot play on the TV: Instagram and Facebook players need a tap, a login or show their own
// frame, and a TikTok link other than a full video address (a short link, a profile) names no video. The admin page names
// the platform and says what to do instead.
const socialHosts: Record<string, string> = { 'instagram.com': 'Instagram', 'instagr.am': 'Instagram', 'tiktok.com': 'TikTok', 'vm.tiktok.com': 'TikTok', 'vt.tiktok.com': 'TikTok', 'facebook.com': 'Facebook', 'fb.watch': 'Facebook', 'fb.com': 'Facebook' };
export function socialPlatform(input: string) {
	try { return socialHosts[new URL(input.trim()).hostname.toLowerCase().replace(/^(www|m|web)\./, '')] ?? null; } catch { return null; }
}
export const linkLabels: Record<LinkKind, string> = { youtube: 'YouTube', vimeo: 'Vimeo', tiktok: 'TikTok', image: 'Gambar dari link', video: 'Video dari link' };
