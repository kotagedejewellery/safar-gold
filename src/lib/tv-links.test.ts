import { describe, expect, it } from 'vitest';
import { linkSource, linkThumbnail, parseLink, socialPlatform } from './tv-links';

describe('TV links', () => {
	it('reads YouTube links in their usual forms into one address', () => {
		for (const url of ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10', 'https://youtu.be/dQw4w9WgXcQ?si=abc', 'https://m.youtube.com/watch?v=dQw4w9WgXcQ',
			'https://www.youtube.com/shorts/dQw4w9WgXcQ', 'https://www.youtube.com/embed/dQw4w9WgXcQ', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'])
			expect(parseLink(url)).toEqual({ kind: 'youtube', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', key: 'dQw4w9WgXcQ', title: 'YouTube dQw4w9WgXcQ' });
		expect(linkSource('youtube', 'https://youtu.be/dQw4w9WgXcQ')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&mute=1&controls=0&loop=1&playlist=dQw4w9WgXcQ&playsinline=1&rel=0&modestbranding=1&iv_load_policy=3');
		expect(linkThumbnail('youtube', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
	});

	it('reads Vimeo links, keeping the hash of unlisted videos', () => {
		expect(parseLink('https://vimeo.com/76979871')).toEqual({ kind: 'vimeo', url: 'https://vimeo.com/76979871', key: '76979871', title: 'Vimeo 76979871' });
		expect(parseLink('https://player.vimeo.com/video/76979871?h=8272103f6e')).toMatchObject({ url: 'https://vimeo.com/76979871/8272103f6e', key: '76979871:8272103f6e' });
		expect(linkSource('vimeo', 'https://vimeo.com/76979871/8272103f6e')).toBe('https://player.vimeo.com/video/76979871?autoplay=1&muted=1&loop=1&background=1&h=8272103f6e');
		expect(linkThumbnail('vimeo', 'https://vimeo.com/76979871')).toBeNull();
	});

	it('reads TikTok video addresses and plays them muted, looping and without controls', () => {
		for (const url of ['https://www.tiktok.com/@safar.gold/video/7451234567890123456?is_from_webapp=1&sender_device=pc', 'https://m.tiktok.com/@safar.gold/video/7451234567890123456/'])
			expect(parseLink(url)).toEqual({ kind: 'tiktok', url: 'https://www.tiktok.com/@safar.gold/video/7451234567890123456', key: '7451234567890123456', title: 'TikTok 7451234567890123456' });
		for (const url of ['https://www.tiktok.com/player/v1/7451234567890123456', 'https://www.tiktok.com/embed/v2/7451234567890123456'])
			expect(parseLink(url)).toMatchObject({ kind: 'tiktok', url: 'https://www.tiktok.com/player/v1/7451234567890123456', key: '7451234567890123456' });
		expect(linkSource('tiktok', 'https://www.tiktok.com/@safar.gold/video/7451234567890123456')).toBe('https://www.tiktok.com/player/v1/7451234567890123456?autoplay=1&loop=1&force_muted=1&controls=0&progress_bar=0&play_button=0&volume_control=0&fullscreen_button=0&timestamp=0&music_info=0&description=0&rel=0&native_context_menu=0&closed_caption=0');
		expect(linkThumbnail('tiktok', 'https://www.tiktok.com/player/v1/7451234567890123456')).toBeNull();
		// Short links, profiles and photo posts name no playable video; the admin page explains what to paste instead.
		for (const url of ['https://vm.tiktok.com/ZSabc/', 'https://www.tiktok.com/@safar.gold', 'https://www.tiktok.com/@safar.gold/photo/7451234567890123456', 'https://www.tiktok.com/@safar.gold/video/123', 'http://www.tiktok.com/@a/video/7451234567890123456']) {
			expect(parseLink(url)).toBeNull();
			if (url.startsWith('https:')) expect(socialPlatform(url)).toBe('TikTok');
		}
	});

	it('reads direct links to images and MP4 videos by their extension', () => {
		expect(parseLink(' https://cdn.example.com/promo/Cincin%20Baru.JPG ')).toEqual({ kind: 'image', url: 'https://cdn.example.com/promo/Cincin%20Baru.JPG', key: null, title: 'Cincin Baru.JPG' });
		expect(parseLink('https://cdn.example.com/a.webp?v=2')).toMatchObject({ kind: 'image' });
		expect(parseLink('https://cdn.example.com/iklan.mp4')).toMatchObject({ kind: 'video', title: 'iklan.mp4' });
		expect(linkSource('video', 'https://cdn.example.com/iklan.mp4')).toBe('https://cdn.example.com/iklan.mp4');
	});

	it('refuses anything else', () => {
		for (const url of ['', 'not a link', 'http://cdn.example.com/a.jpg', 'https://user:pass@cdn.example.com/a.jpg', 'javascript:alert(1)', 'data:image/png;base64,AAAA',
			'https://cdn.example.com/page.html', 'https://cdn.example.com/a.gif', 'https://www.youtube.com/watch?v=short', 'https://www.youtube.com/channel/abc',
			'https://vimeo.com/channels/staffpicks', `https://cdn.example.com/${'a'.repeat(2000)}.jpg`, 'https://www.instagram.com/p/abc/'])
			expect(parseLink(url)).toBeNull();
		expect(linkSource('youtube', 'https://cdn.example.com/a.jpg')).toBeNull();
	});
	it('names the social media platform of a link the TV cannot play, and nothing else', () => {
		expect(socialPlatform('https://www.instagram.com/reel/DhKNfH6SzXo/?hvrq=abc')).toBe('Instagram');
		expect(socialPlatform(' https://m.facebook.com/watch/?v=1 ')).toBe('Facebook');
		expect(socialPlatform('https://fb.watch/abc/')).toBe('Facebook');
		expect(socialPlatform('https://vt.tiktok.com/ZSabc/')).toBe('TikTok');
		for (const url of ['https://youtu.be/dQw4w9WgXcQ', 'https://notinstagram.com/reel/a', 'https://cdn.example.com/a.mp4', 'bukan link'])
			expect(socialPlatform(url)).toBeNull();
	});
});
