<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import logo from '#lib/assets/safar-logo.webp';
	type Item = { id: string; kind: 'video' | 'image' | 'youtube' | 'vimeo' | 'tiktok'; duration: number | null; src?: string };
	// One zone of the screen plays its own list: each video to its end, each image for its duration, then the next.
	// The page remounts the zone for a new published version, so its position always starts at the first item.
	let { items, nudge, offline, onshow, onfail, onblocked }: { items: Item[]; nudge: number; offline: boolean; onshow: () => void; onfail: () => void; onblocked: (blocked: boolean) => void } = $props();
	let index = $state(0);
	// Failures in a row: when every item has failed the zone gives up until the page tries again.
	let failures = $state(0);
	let shown = $state(false);
	// Each step mounts a fresh player, also when the same item comes round again.
	let step = $state(0);
	let player = $state<HTMLVideoElement>();
	let imageTimer: ReturnType<typeof setTimeout> | undefined;
	const item = $derived(items.length ? items[index % items.length] : null);
	const failed = $derived(items.length > 0 && failures >= items.length);
	// A single video loops seamlessly; in a list each video plays once.
	const single = $derived(items.length === 1);
	// Links load from the internet: YouTube/Vimeo players and other sites. Uploaded files come from this server.
	const external = (entry: Item) => Boolean(entry.src && !entry.src.startsWith('/'));
	const src = (entry: Item) => entry.src ?? `/api/portrait-video/${entry.id}`;

	function play() {
		if (player) void player.play().then(() => onblocked(false)).catch(() => onblocked(true));
	}
	// The page asks every zone to start again after the "Putar video" button.
	$effect(() => { if (nudge) untrack(play); });
	function next() {
		clearTimeout(imageTimer);
		if (!items.length) return;
		index = (index + 1) % items.length; step++;
	}
	function show() {
		shown = true; failures = 0; onblocked(false); onshow();
		// Images and YouTube/Vimeo players show for their duration; videos end on their own.
		if (item && item.kind !== 'video' && !single) { clearTimeout(imageTimer); imageTimer = setTimeout(next, (item.duration ?? 10) * 1000); }
	}
	function broken() {
		failures++;
		if (failures < items.length) next(); else { clearTimeout(imageTimer); onfail(); }
	}
	// A player page shows something even when its video cannot load, so when the screen has no connection at the moment
	// a link comes up, it is skipped in favour of uploaded files. A link already showing keeps showing.
	$effect(() => { const entry = item; void step; if (entry && untrack(() => offline) && external(entry)) untrack(broken); });
	onDestroy(() => clearTimeout(imageTimer));
</script>
{#if item && !failed}
	{#key `${item.id}:${step}`}
		{#if item.kind === 'video'}
			<!-- svelte-ignore a11y_media_has_caption: Captions are provided in the published content when available. -->
			<video class:ready={shown} bind:this={player} src={src(item)} autoplay muted loop={single} playsinline aria-label="Video Safar Gold" oncanplay={play} onplaying={show} onended={next} onerror={broken}></video>
		{:else if item.kind === 'image'}
			<img class="slide" class:ready={shown} src={src(item)} alt="Promosi Safar Gold" referrerpolicy="no-referrer" onload={show} onerror={broken} />
		{:else}
			<!-- The player runs muted and without controls; nobody operates the screen, so it never takes focus. -->
			<iframe class="slide player" class:ready={shown} src={src(item)} title="Video Safar Gold" tabindex="-1" allow="autoplay; encrypted-media; picture-in-picture"
				referrerpolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-presentation" onload={show}></iframe>
		{/if}
	{/key}
{:else}
	<!-- An empty or failed zone shows the logo small, so the screen never has a hole. -->
	<img class="placeholder" src={logo} alt="" />
{/if}
<style>
	video, .slide { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; background: var(--video-dark); opacity: 0; }
	.player { border: 0; pointer-events: none; }
	video.ready, .slide.ready { opacity: 1; }
	.placeholder { position: absolute; inset: 0; margin: auto; width: min(28%, 30vmin); height: auto; max-height: 50%; object-fit: contain; opacity: .55; }
</style>
