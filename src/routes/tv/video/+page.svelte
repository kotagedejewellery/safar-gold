<script lang="ts">
	import { onMount } from 'svelte';
	import '../../../lib/video-tokens.css';
	import logo from '#lib/assets/safar-logo.webp';
	import QueueIcon from '#lib/QueueIcon.svelte';
	import { areasOf, type Orientation, type Zone } from '../../../lib/tv-layouts';
	import TvZone from './TvZone.svelte';
	type Item = { id: string; kind: 'video' | 'image' | 'youtube' | 'vimeo' | 'tiktok'; duration: number | null; src?: string };
	let playlist = $state<{ version: number; paused: boolean; template: string; orientation?: Orientation; areas?: Zone[] | null; zones: { items: Item[] }[] } | null>(null);
	let connectionState = $state<'loading' | 'ready' | 'offline'>('loading');
	// The branded idle view covers the screen until any zone shows its first item.
	let playing = $state(false);
	let autoplayBlocked = $state(false);
	// Zones whose every item failed; when all zones with content have failed, the idle view shows the problem.
	let failedZones = $state<number[]>([]);
	// A new version or a retry remounts every zone, which starts each list again from its first item.
	let mount = $state(0);
	let nudge = $state(0);
	let cursorIdle = $state(true);
	const zones = $derived(playlist ? areasOf(playlist).map((box, zone) => ({ box, items: playlist?.zones[zone]?.items ?? [] })) : []);
	const filled = $derived(zones.map((zone, index) => zone.items.length ? index : -1).filter((index) => index >= 0));
	const empty = $derived(!filled.length);
	const failed = $derived(filled.length > 0 && filled.every((index) => failedZones.includes(index)));

	function restart() { playing = false; failedZones = []; autoplayBlocked = false; mount++; }
	onMount(() => {
		let stopped = false, timer: ReturnType<typeof setTimeout>, cursorTimer: ReturnType<typeof setTimeout>;
		async function refresh() {
			try {
				const response = await fetch('/api/tv-playlist', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
				if (!response.ok) throw new Error();
				const next = await response.json();
				if (!stopped) {
					// A new version starts again; content that failed everywhere is tried again at each check.
					const changed = next?.version !== playlist?.version;
					playlist = next; connectionState = 'ready';
					if (changed || failed) restart();
				}
			} catch { if (!stopped) connectionState = 'offline'; }
			if (!stopped) timer = setTimeout(refresh, 10000);
		}
		// The pointer shows while staff move the mouse and hides after three still seconds, so it never sits on the content.
		const wake = () => { cursorIdle = false; clearTimeout(cursorTimer); cursorTimer = setTimeout(() => { cursorIdle = true; }, 3000); };
		window.addEventListener('pointermove', wake);
		void refresh();
		return () => { stopped = true; clearTimeout(timer); clearTimeout(cursorTimer); window.removeEventListener('pointermove', wake); };
	});
</script>
<svelte:head><title>Video TV | Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main class="tv-video-page" class:cursor-idle={cursorIdle}>
	{#if playlist && !playlist.paused && !empty && !failed}
		{#key mount}
			<div class="screen" class:shown={playing} class:portrait={playlist.orientation === 'portrait'} class:landscape={playlist.orientation !== 'portrait'}>
				{#each zones as zone, index (index)}
					<div class="zone" data-zone={index + 1} style={`left:${zone.box.x}%;top:${zone.box.y}%;width:${zone.box.w}%;height:${zone.box.h}%`}>
						<TvZone items={zone.items} {nudge} offline={connectionState === 'offline'} onshow={() => { playing = true; }} onfail={() => { failedZones = [...failedZones, index]; }} onblocked={(blocked) => { autoplayBlocked = blocked; }} />
					</div>
				{/each}
			</div>
		{/key}
	{/if}
	{#if !playing || playlist?.paused || empty || failed}
		<div class="idle">
			<img src={logo} alt="" />
			<p class="brand">Safar Gold</p>
			{#if connectionState === 'loading'}<p class="status" role="status">Memuat tayangan…</p>
			{:else if connectionState === 'offline' && !playlist}<p class="status warn" role="alert"><QueueIcon name="wifi-off" /> Koneksi belum tersedia. Layar akan mencoba kembali.</p>
			{:else if playlist?.paused}<!-- Paused: the brand alone, nothing for customers to read. -->
			{:else if connectionState === 'offline'}<p class="status warn" role="alert"><QueueIcon name="wifi-off" /> Koneksi belum tersedia. Layar akan mencoba kembali.</p>
			{:else if empty}<p class="status" role="status">Belum ada konten yang diterbitkan.</p>
			{:else if failed}<p class="status warn" role="alert"><QueueIcon name="alert" /> Konten tidak dapat diputar. Layar mencoba lagi setiap 10 detik; jika tetap gagal, periksa file dan perangkat.</p>
			{:else if autoplayBlocked}<p class="status" role="status">Browser meminta tindakan untuk memulai.</p><button onclick={() => nudge++}>Putar video</button>
			{:else}<p class="status" role="status">Memuat tayangan…</p>{/if}
		</div>
	{:else if connectionState === 'offline'}
		<p class="badge" role="status"><QueueIcon name="wifi-off" /> Koneksi terputus. Tayangan tetap berjalan.</p>
	{/if}
</main>
<style>
	@font-face { font-family: 'Safar Playfair'; src: url('../../../lib/assets/fonts/playfair-display-latin.woff2') format('woff2'); font-style: normal; font-weight: 600 700; font-display: swap; }
	@font-face { font-family: 'Safar Manrope'; src: url('../../../lib/assets/fonts/manrope-latin.woff2') format('woff2'); font-style: normal; font-weight: 400 700; font-display: swap; }
	/* Tied to this page being on screen: after a client-side move its stylesheet stays, and must not colour the next page. */
	:global(body:has(.tv-video-page)) { margin: 0; background: var(--video-dark); color: var(--video-paper); font-family: 'Safar Manrope', var(--video-sans); }
	main { position: relative; min-height: 100svh; display: grid; place-items: center; overflow: hidden; }
	main.cursor-idle, main.cursor-idle * { cursor: none; }
	/* No browser controls: nobody operates a shop-floor screen. Zones are placed by the template in percent of the screen. */
	.screen { position: absolute; inset: 0; height: 100svh; opacity: 0; }
	/* A layout made for the other orientation sits in the middle at its own shape, so nothing is stretched. */
	@media (orientation: landscape) { .screen.portrait { inset: 0 auto; left: 50%; width: min(100vw, calc(100svh * 9 / 16)); transform: translateX(-50%); } }
	@media (orientation: portrait) { .screen.landscape { inset: auto 0; top: 50%; height: min(100svh, calc(100vw * 9 / 16)); transform: translateY(-50%); } }
	.screen.shown { opacity: 1; }
	.zone { position: absolute; overflow: hidden; background: var(--video-dark); }
	/* The branded idle screen stands in whenever nothing is showing, so the screen never looks switched off. */
	.idle { position: relative; z-index: 1; width: min(88vw, 900px); display: grid; justify-items: center; gap: clamp(12px, 2vh, 28px); text-align: center; }
	.idle img { width: clamp(120px, 26vmin, 360px); height: auto; }
	.brand { margin: 0; color: var(--video-gold); font-family: 'Safar Playfair', var(--video-serif); font-size: clamp(2.2rem, 6vmin, 5rem); font-weight: 700; line-height: 1.1; }
	.status { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: .5em; margin: clamp(8px, 2vh, 32px) 0 0; color: #d8d2c4; font-size: clamp(1.1rem, 2.4vmin, 2rem); line-height: 1.45; }
	.status.warn { color: #f2c48a; }
	button { min-height: 56px; padding: .6em 1.6em; border: 0; border-radius: 10px; background: #c89116; color: #182332; font: inherit; font-size: clamp(1.1rem, 2.4vmin, 2rem); font-weight: 700; cursor: pointer; }
	button:focus-visible { outline: 3px solid var(--video-paper); outline-offset: 4px; }
	/* While content keeps showing through a lost connection, only a small corner note tells staff; the promotion stays clear. */
	.badge { position: absolute; z-index: 1; right: clamp(12px, 2vmin, 32px); bottom: clamp(12px, 2vmin, 32px); display: flex; align-items: center; gap: .5em; margin: 0; padding: .45em .8em; border-radius: 8px; background: rgba(23, 19, 15, .72); color: #f2c48a; font-size: clamp(.8rem, 1.4vmin, 1.1rem); }
</style>
