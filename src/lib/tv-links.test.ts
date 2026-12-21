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
