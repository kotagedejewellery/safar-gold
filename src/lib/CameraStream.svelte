<script lang="ts">
	// Live picture of one device camera over WebRTC, for the CS preview and the customer tablet. A picture that stops
	// for 3 seconds, or a connection that fails, is reported and retried every 2 seconds until the address changes.
	import { onMount, untrack } from 'svelte';
	import { framesDecoded, openStream, stallWatch, type CameraAddress } from './camera-pilot';

	export type StreamStatus = 'connecting' | 'playing' | 'stalled';
	// area: the part of the picture showing the device's display (x, y, width, height in percent), shown enlarged.
	let { address, label, onstatus, area = null }: { address: CameraAddress; label: string; onstatus?: (status: StreamStatus) => void; area?: number[] | null } = $props();
	const crop = $derived(area?.length === 4 ? { box: `aspect-ratio: ${area[2] * 16} / ${area[3] * 9}`, video: `width: ${10000 / area[2]}%; left: ${-area[0] * 100 / area[2]}%; top: ${-area[1] * 100 / area[3]}%` } : null);

	// State, so the connection starts once the element is bound.
	let video = $state<HTMLVideoElement>();
	let status = $state<StreamStatus>('connecting');
	let pc: RTCPeerConnection | null = null, controller: AbortController | null = null;
	let ticker: ReturnType<typeof setInterval> | undefined, retry: ReturnType<typeof setTimeout> | undefined;
	let alive = false;

	function report(next: StreamStatus) { if (status !== next) { status = next; onstatus?.(next); } }
	function teardown() {
		clearInterval(ticker); clearTimeout(retry);
		controller?.abort(); controller = null;
		pc?.close(); pc = null;
		if (video) video.srcObject = null;
	}
	function again(target: CameraAddress) { teardown(); report('stalled'); retry = setTimeout(() => start(target), 2000); }
	async function start(target: CameraAddress) {
		if (!alive) return;
		teardown();
		const ours = (controller = new AbortController());
		try {
			if (!video) return;
			const opened = await openStream(target, video, ours.signal);
			if (!alive || controller !== ours) { opened.close(); return; }
			pc = opened;
			const stalled = stallWatch(3);
			opened.onconnectionstatechange = () => { if (pc === opened && (opened.connectionState === 'failed' || opened.connectionState === 'closed')) again(target); };
			ticker = setInterval(async () => {
				if (pc !== opened) return;
				const frames = await framesDecoded(opened);
				if (frames > 0) report('playing');
				if (stalled(frames)) again(target);
			}, 1000);
		} catch {
			if (alive && controller === ours) again(target);
		}
	}

	onMount(() => { alive = true; return () => { alive = false; teardown(); }; });
	// Reconnects only when the camera address or token changes, not when the page passes an equal new object.
	const key = $derived(`${address.base}|${address.name}|${address.token ?? ''}`);
	$effect(() => {
		void key;
		if (!video) return;
		const target = untrack(() => ({ base: address.base, name: address.name, token: address.token }));
		alive = true;
		// Status is written by the connection itself; reading it here must not make this effect restart the stream.
		untrack(() => { report('connecting'); void start(target); });
		return () => teardown();
	});
</script>

<div class="camera-stream" class:cropped={crop} data-status={status} style={crop?.box}>
	<!-- svelte-ignore a11y_media_has_caption -->
	<video bind:this={video} autoplay muted playsinline aria-label={label} style={crop?.video}></video>
	{#if status !== 'playing'}<p class="camera-stream-state" role="status">{status === 'connecting' ? 'Menyambungkan kamera…' : 'Tayangan kamera terputus, menyambung ulang…'}</p>{/if}
</div>

<style>
	.camera-stream { position: relative; overflow: hidden; border-radius: 12px; background: #0f1723; }
	video { display: block; width: 100%; aspect-ratio: 16 / 9; object-fit: contain; }
	.cropped video { position: absolute; max-width: none; height: auto; }
	.camera-stream-state { position: absolute; inset: auto 0 0; margin: 0; padding: 10px 14px; background: rgb(15 23 35 / .78); color: #fff9ef; font-size: .95rem; }
</style>
