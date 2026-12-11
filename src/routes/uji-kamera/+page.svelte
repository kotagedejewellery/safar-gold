<script lang="ts">
	import { onMount } from 'svelte';
	import { cameraAddress, framesDecoded, openStream, stallWatch, takeFrame, type CameraAddress } from '../../lib/camera-pilot';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type Status = 'idle' | 'connecting' | 'playing' | 'stalled' | 'error';
	const statusText: Record<Status, string> = { idle: 'Belum tersambung', connecting: 'Menyambungkan…', playing: 'Tayangan berjalan', stalled: 'Tayangan terhenti, menyambung ulang…', error: 'Tidak tersambung, mencoba lagi…' };
	const storageKey = 'safar-camera-pilot';

	let server = $state(''), name = $state('timbangan');
	let formError = $state('');
	let status = $state<Status>('idle');
	let problem = $state('');
	let startedIn = $state<number | null>(null);
	let size = $state('');
	let video: HTMLVideoElement;

	let address: CameraAddress | null = null;
	let pc: RTCPeerConnection | null = null;
	let controller: AbortController | null = null;
	let ticker: ReturnType<typeof setInterval> | undefined;
	let retry: ReturnType<typeof setTimeout> | undefined;
	let active = $state(false);

	let still = $state<{ url: string; width: number; height: number; kb: number; at: string } | null>(null);
	let stillBusy = $state(false), stillError = $state('');

	let now = $state(Date.now());
	let frame = 0;
	const clock = $derived.by(() => {
		const d = new Date(now);
		const two = (n: number) => String(n).padStart(2, '0');
		return `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, '0')}`;
	});

	onMount(() => {
		try {
			const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
			if (typeof saved?.server === 'string') server = saved.server;
			if (typeof saved?.name === 'string') name = saved.name;
		} catch { /* nothing saved */ }
		const tick = () => { now = Date.now(); frame = requestAnimationFrame(tick); };
		frame = requestAnimationFrame(tick);
		return () => {
			active = false;
			teardown();
			cancelAnimationFrame(frame);
			if (still) URL.revokeObjectURL(still.url);
		};
	});

	function teardown() {
		clearInterval(ticker);
		clearTimeout(retry);
		controller?.abort();
		controller = null;
		pc?.close();
		pc = null;
		if (video) video.srcObject = null;
	}

	function reachProblem(error: unknown) {
		if (error instanceof DOMException && error.name === 'TimeoutError') return 'Server kamera tidak menjawab dalam 8 detik.';
		if (error instanceof TypeError) return 'Server kamera tidak dapat dijangkau. Periksa jaringan toko, alamat server, dan izin akses jaringan lokal di browser.';
		return error instanceof Error ? error.message : 'Sambungan gagal.';
	}

	async function start(after: Status) {
		if (!active || !address) return;
		teardown();
		status = after;
		const began = performance.now();
		const ours = (controller = new AbortController());
		try {
			const opened = await openStream(address, video, ours.signal);
			if (!active || controller !== ours) { opened.close(); return; }
			pc = opened;
			const stalled = stallWatch(3);
			opened.onconnectionstatechange = () => { if (pc === opened && (opened.connectionState === 'failed' || opened.connectionState === 'closed')) again('stalled'); };
			ticker = setInterval(async () => {
				if (!pc) return;
				const frames = await framesDecoded(pc);
				if (frames > 0 && status !== 'playing') { status = 'playing'; problem = ''; startedIn ??= (performance.now() - began) / 1000; }
				if (stalled(frames)) again('stalled');
			}, 1000);
		} catch (error) {
			if (!active || controller !== ours) return;
			problem = reachProblem(error);
			again('error');
		}
	}

	// Drops the current session and tries again shortly, so the stream returns by itself after a camera or mini PC restart.
	function again(next: Status) {
		teardown();
		status = next;
		retry = setTimeout(() => start(next), 2000);
	}

	function connect(event: SubmitEvent) {
		event.preventDefault();
		const parsed = cameraAddress(server, name);
		if (!parsed) { formError = 'Alamat server harus diawali https:// (atau http://localhost untuk pengembangan), dan nama kamera hanya huruf, angka, - atau _.'; return; }
		formError = '';
		address = parsed;
		localStorage.setItem(storageKey, JSON.stringify({ server: server.trim(), name: name.trim() }));
		active = true;
		startedIn = null;
		problem = '';
		void start('connecting');
	}

	function disconnect() {
		active = false;
		teardown();
		status = 'idle';
		problem = '';
		size = '';
	}

	async function snapshot() {
		const target = address ?? cameraAddress(server, name);
		if (!target) { stillError = 'Isi alamat server dan nama kamera terlebih dahulu.'; return; }
		stillBusy = true;
		stillError = '';
		try {
			const blob = await takeFrame(target, AbortSignal.timeout(10000));
			const bitmap = await createImageBitmap(blob);
			if (still) URL.revokeObjectURL(still.url);
			still = { url: URL.createObjectURL(blob), width: bitmap.width, height: bitmap.height, kb: Math.round(blob.size / 1024), at: clock };
			bitmap.close();
		} catch (error) {
			stillError = error instanceof DOMException && error.name === 'TimeoutError' ? 'Server kamera tidak menjawab dalam 10 detik.' : reachProblem(error);
		} finally {
			stillBusy = false;
		}
	}
</script>

<svelte:head><title>Uji kamera alat · Safar Gold</title></svelte:head>

<main class="pilot">
	<header>
		<h1>Uji kamera alat</h1>
		<a class="back" href={data.back}>Kembali</a>
	</header>
	<p class="lead">Halaman uji coba kamera. Tidak menampilkan data pelanggan dan tidak menyimpan apa pun di sistem. Panduan: <code>docs/uji-coba-kamera-alat.md</code>.</p>

	<form class="address" onsubmit={connect}>
		<label>Alamat server kamera<input type="url" bind:value={server} placeholder="https://kamera.safargold.com" autocomplete="off" required /></label>
		<label>Nama kamera<input bind:value={name} autocomplete="off" required /></label>
		<div class="actions">
			<button type="submit">{active ? 'Sambungkan ulang' : 'Sambungkan'}</button>
			{#if active}<button type="button" class="secondary" onclick={disconnect}>Putuskan</button>{/if}
		</div>
		{#if formError}<p class="error" role="alert">{formError}</p>{/if}
	</form>

	<div class="grid">
		<section class="stage" aria-label="Tayangan kamera">
			<!-- svelte-ignore a11y_media_has_caption -->
			<video bind:this={video} autoplay muted playsinline onresize={() => (size = video.videoWidth ? `${video.videoWidth} × ${video.videoHeight}` : '')}></video>
			<p class="status {status}" role="status">
				<strong>{statusText[status]}</strong>
				{#if status === 'playing'}<span>{size || 'ukuran belum diketahui'}{startedIn !== null ? `, gambar pertama ${startedIn.toFixed(1).replace('.', ',')} detik sejak mulai menyambung` : ''}</span>{/if}
				{#if problem && status !== 'playing'}<span>{problem}</span>{/if}
			</p>
		</section>

		<aside class="tools">
			<section>
				<h2>Jam pengukur jeda</h2>
				<p class="clock" aria-hidden="true">{clock}</p>
				<p>Letakkan perangkat lain yang membuka halaman ini di depan kamera, lalu ambil screenshot layar ini. Jeda adalah jam di atas dikurangi jam yang terlihat di tayangan.</p>
			</section>
			<section>
				<h2>Foto sesaat</h2>
				<button type="button" onclick={snapshot} disabled={stillBusy}>{stillBusy ? 'Mengambil foto…' : 'Ambil foto sesaat'}</button>
				{#if stillError}<p class="error" role="alert">{stillError}</p>{/if}
				{#if still}
					<img src={still.url} alt="Foto sesaat dari kamera {name}" width={still.width} height={still.height} />
					<p>{still.width} × {still.height}, {still.kb} KB, diambil {still.at}</p>
					<a class="download" href={still.url} download="foto-sesaat-{name}.jpg">Unduh foto</a>
				{/if}
			</section>
		</aside>
	</div>
</main>

<style>
	@font-face { font-family: 'Safar Manrope'; src: url('../../lib/assets/fonts/manrope-latin.woff2') format('woff2'); font-style: normal; font-weight: 400 700; font-display: swap; }
	:global(html), :global(body) { overflow-x: clip; }
	:global(body) { margin: 0; background: #f8f6f0; }
	.pilot {
		--ink: #202b3a; --muted: #475467; --line: #e0d5c1; --surface: #fffcf6; --navy: #152534; --gold: #c8961f; --gold-ink: #1a1a1a;
		--ok: #1f6f43; --warn: #8a5a00; --bad: #a3271f; --screen: #0f1723;
		box-sizing: border-box; max-width: 1320px; margin: 0 auto; padding: 24px clamp(16px, 4vw, 48px) 48px;
		color: var(--ink); font-family: 'Safar Manrope', system-ui, sans-serif;
	}
	.pilot :global(*) { box-sizing: border-box; }
	header { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
	h1 { margin: 0; font-size: clamp(1.5rem, 2.4vw, 2rem); }
	h2 { margin: 0 0 10px; font-size: 1.1rem; }
	p { margin: 0; color: var(--muted); line-height: 1.5; }
	.lead { margin-top: 6px; max-width: 70ch; }
	code { font-size: .95em; }
	a { color: var(--ink); }
	.back { padding: 10px 14px; border: 1px solid var(--line); border-radius: 8px; background: var(--surface); text-decoration: none; font-weight: 600; }
	.address { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) auto; align-items: end; gap: 12px 16px; margin-top: 20px; padding: 16px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); }
	label { display: grid; gap: 6px; font-weight: 600; }
	input { min-height: 48px; padding: 10px 12px; border: 1px solid #b9ad97; border-radius: 8px; background: #fff; color: var(--ink); font: inherit; font-weight: 400; }
	.actions { display: flex; gap: 10px; }
	button, .download { display: inline-flex; align-items: center; justify-content: center; min-height: 48px; padding: 10px 18px; border: 1px solid var(--gold); border-radius: 8px; background: var(--gold); color: var(--gold-ink); font: inherit; font-weight: 700; cursor: pointer; text-decoration: none; }
	button.secondary, .download { border-color: #b9ad97; background: #fff; }
	button:disabled { opacity: .6; cursor: progress; }
	button:focus-visible, input:focus-visible, a:focus-visible { outline: 3px solid var(--navy); outline-offset: 2px; }
	.error { grid-column: 1 / -1; color: var(--bad); }
	.grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 340px); gap: 20px; margin-top: 20px; }
	.stage { min-width: 0; }
	video { display: block; width: 100%; aspect-ratio: 16 / 9; border-radius: 12px; background: var(--screen); object-fit: contain; }
	.status { display: grid; gap: 2px; margin-top: 10px; }
	.status strong { color: var(--ink); }
	.status.playing strong { color: var(--ok); } .status.stalled strong, .status.connecting strong { color: var(--warn); } .status.error strong { color: var(--bad); }
	.tools { display: grid; align-content: start; gap: 16px; min-width: 0; }
	.tools section { padding: 16px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); }
	.tools section > p + p, .tools section > * + p { margin-top: 10px; }
	.clock { color: var(--ink); font-size: clamp(1.8rem, 3.4vw, 2.6rem); font-weight: 700; font-variant-numeric: tabular-nums; letter-spacing: .01em; }
	img { display: block; width: 100%; height: auto; margin-top: 12px; border-radius: 8px; background: var(--screen); }
	.download { margin-top: 10px; }
	@media (max-width: 1000px) { .grid { grid-template-columns: minmax(0, 1fr); } }
	@media (max-width: 640px) { .address { grid-template-columns: minmax(0, 1fr); } .actions > * { flex: 1; } }
</style>
