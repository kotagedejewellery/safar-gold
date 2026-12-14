<script lang="ts">
	import { onMount } from 'svelte';
	import '../../../lib/video-tokens.css';
	import logo from '#lib/assets/safar-logo.webp';
	import QueueIcon from '#lib/QueueIcon.svelte';
	let current = $state<{ id: string; version: number } | null>(null);
	let connectionState = $state<'loading' | 'ready' | 'offline'>('loading');
	let videoError = $state(false);
	let autoplayBlocked = $state(false);
	// The video stays hidden behind the branded idle screen until its first frame plays.
	let playing = $state(false);
	// A failed video is loaded again at the next check; each attempt mounts a fresh player.
	let attempt = $state(0);
	let cursorIdle = $state(true);
	let player = $state<HTMLVideoElement>();
	function play() {
		if (player) void player.play().then(() => { autoplayBlocked = false; }).catch(() => { autoplayBlocked = true; });
	}
	onMount(() => {
		let stopped = false, timer: ReturnType<typeof setTimeout>, cursorTimer: ReturnType<typeof setTimeout>;
		async function refresh() {
			try {
				const response = await fetch('/api/portrait-video', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
				if (!response.ok) throw new Error();
				const next = await response.json();
				if (!stopped) {
					if (next?.version !== current?.version) { videoError = false; playing = false; }
					else if (videoError) { videoError = false; playing = false; attempt++; }
					current = next; connectionState = 'ready';
				}
			} catch { if (!stopped) connectionState = 'offline'; }
			if (!stopped) timer = setTimeout(refresh, 10000);
		}
		// The pointer shows while staff move the mouse and hides after three still seconds, so it never sits on the video.
		const wake = () => { cursorIdle = false; clearTimeout(cursorTimer); cursorTimer = setTimeout(() => { cursorIdle = true; }, 3000); };
		window.addEventListener('pointermove', wake);
		void refresh();
		return () => { stopped = true; clearTimeout(timer); clearTimeout(cursorTimer); window.removeEventListener('pointermove', wake); };
	});
</script>
<svelte:head><title>Video TV | Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main class:cursor-idle={cursorIdle}>
	{#if !playing}
		<div class="idle">
			<img src={logo} alt="" />
			<p class="brand">Safar Gold</p>
			{#if connectionState === 'loading'}<p class="status" role="status">Memuat video…</p>
			{:else if connectionState === 'offline'}<p class="status warn" role="alert"><QueueIcon name="wifi-off" /> Koneksi belum tersedia. Layar akan mencoba kembali.</p>
			{:else if !current}<p class="status" role="status">Belum ada video yang diterbitkan.</p>
			{:else if videoError}<p class="status warn" role="alert"><QueueIcon name="alert" /> Video tidak dapat diputar. Layar mencoba lagi setiap 10 detik; jika tetap gagal, periksa file dan perangkat.</p>
			{:else if autoplayBlocked}<p class="status" role="status">Browser meminta tindakan untuk memulai.</p><button onclick={play}>Putar video</button>
			{:else}<p class="status" role="status">Memuat video…</p>{/if}
		</div>
	{:else if connectionState === 'offline'}
		<p class="badge" role="status"><QueueIcon name="wifi-off" /> Koneksi terputus. Video tetap diputar.</p>
	{/if}
	{#if current && !videoError}
		{#key `${current.id}:${attempt}`}
			<!-- svelte-ignore a11y_media_has_caption: Captions are provided in the published content when available. -->
			<video class:ready={playing} bind:this={player} src={`/api/portrait-video/${current.id}`} autoplay muted loop playsinline aria-label="Video Safar Gold" oncanplay={play} onplaying={() => { playing = true; autoplayBlocked = false; }} onerror={() => { videoError = true; playing = false; }}></video>
		{/key}
	{/if}
</main>
<style>
	@font-face { font-family: 'Safar Playfair'; src: url('../../../lib/assets/fonts/playfair-display-latin.woff2') format('woff2'); font-style: normal; font-weight: 600 700; font-display: swap; }
	@font-face { font-family: 'Safar Manrope'; src: url('../../../lib/assets/fonts/manrope-latin.woff2') format('woff2'); font-style: normal; font-weight: 400 700; font-display: swap; }
	:global(body) { margin: 0; background: var(--video-dark); color: var(--video-paper); font-family: 'Safar Manrope', var(--video-sans); }
	main { position: relative; min-height: 100svh; display: grid; place-items: center; overflow: hidden; }
	main.cursor-idle, main.cursor-idle * { cursor: none; }
	/* No browser controls: nobody operates a shop-floor screen, and the bar would sit on the promotion. */
	video { position: absolute; inset: 0; width: 100%; height: 100svh; object-fit: contain; background: var(--video-dark); opacity: 0; }
	video.ready { opacity: 1; }
	/* The branded idle screen stands in whenever no video is playing, so the screen never looks switched off. */
	.idle { position: relative; z-index: 1; width: min(88vw, 900px); display: grid; justify-items: center; gap: clamp(12px, 2vh, 28px); text-align: center; }
	.idle img { width: clamp(120px, 26vmin, 360px); height: auto; }
	.brand { margin: 0; color: var(--video-gold); font-family: 'Safar Playfair', var(--video-serif); font-size: clamp(2.2rem, 6vmin, 5rem); font-weight: 700; line-height: 1.1; }
	.status { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: .5em; margin: clamp(8px, 2vh, 32px) 0 0; color: #d8d2c4; font-size: clamp(1.1rem, 2.4vmin, 2rem); line-height: 1.45; }
	.status.warn { color: #f2c48a; }
	button { min-height: 56px; padding: .6em 1.6em; border: 0; border-radius: 10px; background: #c89116; color: #182332; font: inherit; font-size: clamp(1.1rem, 2.4vmin, 2rem); font-weight: 700; cursor: pointer; }
	button:focus-visible { outline: 3px solid var(--video-paper); outline-offset: 4px; }
	/* While a video keeps playing through a lost connection, only a small corner note tells staff; the promotion stays clear. */
	.badge { position: absolute; z-index: 1; right: clamp(12px, 2vmin, 32px); bottom: clamp(12px, 2vmin, 32px); display: flex; align-items: center; gap: .5em; margin: 0; padding: .45em .8em; border-radius: 8px; background: rgba(23, 19, 15, .72); color: #f2c48a; font-size: clamp(.8rem, 1.4vmin, 1.1rem); }
</style>
