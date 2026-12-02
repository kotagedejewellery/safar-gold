<script lang="ts">
	import { onMount } from 'svelte';
	import '../../../lib/video-tokens.css';
	import logo from '#lib/assets/safar-logo.webp';
	let current = $state<{ id: string; version: number } | null>(null);
	let connectionState = $state<'loading' | 'ready' | 'offline'>('loading');
	let videoError = $state(false);
	let autoplayBlocked = $state(false);
	let player = $state<HTMLVideoElement>();
	function play() {
		if (player) void player.play().then(() => { autoplayBlocked = false; }).catch(() => { autoplayBlocked = true; });
	}
	onMount(() => {
		let stopped = false, timer: ReturnType<typeof setTimeout>;
		async function refresh() {
			try {
				const response = await fetch('/api/portrait-video', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
				if (!response.ok) throw new Error();
				const next = await response.json();
				if (!stopped) { if (next?.version !== current?.version) videoError = false; current = next; connectionState = 'ready'; }
			} catch { if (!stopped) connectionState = 'offline'; }
			if (!stopped) timer = setTimeout(refresh, 10000);
		}
		void refresh();
		return () => { stopped = true; clearTimeout(timer); };
	});
</script>
<svelte:head><title>Video TV | Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main>
	{#if current}
		{#key current.id}
			<!-- svelte-ignore a11y_media_has_caption: Captions are provided in the published content when available. -->
			<video bind:this={player} src={`/api/portrait-video/${current.id}`} poster={logo} autoplay muted loop controls playsinline aria-label="Video Safar Gold" oncanplay={play} onerror={() => videoError = true}></video>
		{/key}
	{/if}
	{#if connectionState === 'loading'}<p role="status">Memuat video…</p>
	{:else if connectionState === 'offline'}<p role="alert">Koneksi belum tersedia. Layar akan mencoba kembali.</p>
	{:else if !current}<p>Belum ada video yang diterbitkan.</p>
	{:else if videoError}<p role="alert">Video tidak dapat diputar. Periksa file dan perangkat.</p>
	{:else if autoplayBlocked}<p>Browser meminta tindakan untuk memulai. <button onclick={play}>Putar video</button></p>{/if}
</main>
<style>
	:global(body) { margin: 0; background: var(--video-dark); color: var(--video-paper); font-family: var(--video-sans); }
	main { min-height: 100svh; display: grid; place-items: center; }
	video { width: 100%; height: 100svh; object-fit: contain; background: var(--video-dark); }
	p { position: fixed; margin: 20px; padding: 16px; background: var(--video-dark); line-height: 1.5; }
	button { min-height: 44px; padding: 8px 16px; font: inherit; } button:focus-visible { outline: 3px solid var(--video-gold); outline-offset: 3px; }
</style>
