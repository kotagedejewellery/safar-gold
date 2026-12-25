<script lang="ts" module>
	import type { MotionKind } from './DeviceMotion.svelte';
	export type DeviceState =
		// motion: the check drawn at work, for a check under way that the camera does not show (yet); still: drawn at rest,
		// for the next check; done: every check of the item is done.
		| { kind: 'idle'; text: string; motion?: MotionKind | null; still?: boolean; done?: boolean }
		| { kind: 'queued'; position: number; note: string }
		| { kind: 'live'; note?: string }
		// area: the device's display in the photo (x, y, width, height in percent), shown enlarged; a tap shows the whole photo.
		| { kind: 'fixed'; value: string; photo?: string | null; area?: number[] | null; refused?: boolean;
			// settled: a validated result (or logam mulia's single check); the first check's results are only recorded.
			settled?: boolean };
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import QueueIcon from '#lib/QueueIcon.svelte';
	import DeviceScene from './DeviceScene.svelte';
	// The device in use for this service, as the customer sees it: waiting for the CS, waiting in line for a shared
	// unit, live (the camera, cropped to the device's display, is given as children), or the value fixed with its photo.
	// bar: logam mulia, so the check is drawn with a bar instead of a ring.
	let { title, bar = false, state, children, onPhoto }: { title: string; bar?: boolean; state: DeviceState; children?: Snippet; onPhoto?: () => void } = $props();
	// The photo's own proportions, read once it loads, keep the enlarged display undistorted (16:9 until then).
	function fitCrop(img: HTMLImageElement, crop: number[]) {
		if (img.naturalWidth && img.naturalHeight && img.parentElement) img.parentElement.style.setProperty('--crop', String((crop[2] * img.naturalWidth) / (crop[3] * img.naturalHeight)));
	}
	const area = $derived(state.kind === 'fixed' && state.area?.length === 4 ? state.area : null);
	const badge = $derived(state.kind === 'live' ? 'Siaran langsung' : state.kind === 'fixed' ? (state.settled ? 'Ditetapkan' : 'Tercatat') : state.kind === 'queued' ? 'Menunggu alat' : null);
</script>

<section class="device {state.kind}" aria-label={title}>
	<header><h3>{title}</h3>{#if badge}<span class="badge">{badge}</span>{/if}</header>
	<div class="screen">
		{#if state.kind === 'live'}
			{#if children}{@render children()}{:else}<div class="placeholder"><span class="live-dot" aria-hidden="true"></span>Kamera alat</div>{/if}
			{#if state.note}<p class="note">{state.note}</p>{/if}
		{:else if state.kind === 'fixed'}
			{#if state.photo && area}
				<button type="button" class="photo" onclick={onPhoto} aria-label="Lihat foto hasil secara penuh"><span class="crop" style={`--crop: ${(area[2] * 16) / (area[3] * 9)}`}><img src={state.photo} alt="" onload={(event) => fitCrop(event.currentTarget as HTMLImageElement, area)} style={`width: ${10000 / area[2]}%; left: ${-area[0] * 100 / area[2]}%; top: ${-area[1] * 100 / area[3]}%`} /></span></button>
			{:else if state.photo}<button type="button" class="photo" onclick={onPhoto} aria-label="Perbesar foto hasil"><img src={state.photo} alt="" /></button>{:else}<div class="placeholder"></div>{/if}
			<p class="result-tag" class:refused={state.refused}><QueueIcon name={state.refused ? 'alert' : 'check'} /><span><small>{state.settled ? 'Hasil ditetapkan' : 'Hasil awal, belum final'}</small><strong>{state.value}</strong></span></p>
		{:else if state.kind === 'queued'}
			<div class="center"><strong class="position">{state.position}</strong><p>Urutan Anda untuk alat ini</p><span>{state.note}</span></div>
		{:else}
			<div class="center" class:done={state.done} class:at-work={state.motion}>{#if state.motion}<DeviceScene kind={state.motion} still={state.still} {bar} />{:else}<QueueIcon name={state.done ? 'check' : 'clock'} />{/if}<p>{state.text}</p></div>
		{/if}
	</div>
</section>

<style>
	.device { display: grid; grid-template-rows: auto minmax(0, 1fr); min-height: 0; border: 1px solid var(--t-line); border-radius: var(--t-radius); background: var(--t-card); overflow: hidden; }
	header { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 12px 16px; border-bottom: 1px solid var(--t-line); }
	h3 { display: flex; align-items: baseline; gap: 8px; margin: 0; color: var(--t-ink); font-size: 1rem; font-weight: 700; }
	.badge { padding: 3px 10px; border-radius: 999px; background: var(--t-tint); color: var(--t-muted); font-size: .8rem; font-weight: 700; }
	.live .badge { background: #fdecec; color: #a12b2b; }
	.device.fixed .badge { background: var(--t-ok-soft); color: var(--t-ok); }
	.queued .badge { background: var(--t-gold-soft); color: var(--t-gold-ink); }
	.screen { position: relative; display: grid; min-height: 220px; background: #11161d; }
	.idle .screen, .queued .screen { background: var(--t-tint); }
	.screen > :global(*:not(.note):not(.result-tag)) { grid-area: 1 / 1; }
	.placeholder { display: flex; align-items: center; justify-content: center; gap: 10px; color: #c9ced6; font-weight: 600; }
	.live-dot { width: 10px; height: 10px; border-radius: 50%; background: #e0483e; animation: pulse 1.4s ease-in-out infinite; }
	button.photo { width: 100%; height: 100%; min-height: 0; padding: 0; border: 0; background: none; cursor: zoom-in; }
	.photo img { display: block; width: 100%; height: 100%; object-fit: cover; }
	/* The display area of the photo, enlarged to the panel's height and centred. */
	.photo:has(.crop) { display: grid; place-items: center; container-type: size; }
	/* As large as fits the panel at the area's proportions (--crop = width / height). */
	.crop { position: relative; display: block; width: min(100cqw, 100cqh * var(--crop)); aspect-ratio: var(--crop); overflow: hidden; }
	.crop img { position: absolute; max-width: none; height: auto; object-fit: fill; }
	.note { position: absolute; left: 12px; bottom: 12px; margin: 0; padding: 4px 10px; border-radius: 999px; background: rgb(17 22 29 / .72); color: #fff; font-size: .85rem; }
	.result-tag { position: absolute; left: 12px; bottom: 12px; display: flex; align-items: center; gap: 10px; margin: 0; padding: 8px 14px 8px 10px; border-radius: 12px; background: rgb(255 255 255 / .94); box-shadow: 0 4px 14px rgb(0 0 0 / .18); }
	.result-tag :global(svg) { width: 22px; height: 22px; padding: 3px; border-radius: 50%; background: var(--t-ok); color: #fff; stroke-width: 2.6; }
	.result-tag.refused :global(svg) { background: #8e1e1e; } .result-tag.refused strong { color: #8e1e1e; }
	.result-tag span { display: grid; line-height: 1.15; }
	.result-tag small { color: var(--t-muted); font-size: .75rem; font-weight: 700; }
	.result-tag strong { color: var(--t-ink); font-size: 1.35rem; }
	.center { display: grid; place-content: center; justify-items: center; gap: 6px; padding: 20px; color: var(--t-muted); text-align: center; }
	.center :global(svg) { width: 30px; height: 30px; color: var(--t-quiet); }
	/* The check drawn at work fills the panel on a light desk. */
	.center.at-work { overflow: hidden; grid-template-columns: minmax(0, 1fr); align-content: center; background: linear-gradient(#fff, #eef1f5); }
	.center.at-work :global(svg.motion) { width: 100%; height: auto; max-height: 260px; }
	.center.done :global(svg) { padding: 4px; border-radius: 50%; background: var(--t-ok); color: #fff; stroke-width: 2.6; }
	.center p { margin: 0; color: var(--t-text); font-weight: 600; }
	.center span { font-size: .9rem; }
	.position { color: var(--t-ink); font: 700 3rem/1 var(--t-serif); }
	@keyframes pulse { 50% { opacity: .35; } }
</style>
