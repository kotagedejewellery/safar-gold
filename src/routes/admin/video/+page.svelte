<script lang="ts">
	import '#lib/admin-workspace.css';
	import { getContext, onMount } from 'svelte';
	import '../../../lib/video-tokens.css';
	import logo from '#lib/assets/safar-logo.webp';
	const confirmAction = getContext<(message: string) => Promise<boolean>>('safar-admin-confirm');
	type Video = { id: string; filename: string; size_bytes: number; uploaded_at?: string; active: boolean };
	type Pending = { id: string; name: string; size: number };
	const limit = 50 * 1024 * 1024;
	let videos = $state<Video[]>([]), current = $state<{ id: string; version: number; published_at?: string } | null>(null);
	let selected = $state<File | null>(null), busy = $state(false), loading = $state(true), ready = $state(false);
	// Messages sit beside what caused them: uploading on the left, the list and publishing on the right.
	let uploadMessage = $state(''), uploadProblem = $state(''), listMessage = $state(''), listProblem = $state('');
	let pending = $state<Pending | null>(null), storageError = $state(false);
	let uploading = $state(false), progress = $state(0);
	let fileInput = $state<HTMLInputElement>();
	const pendingKey = 'safar-video-upload-pending';
	const active = $derived(current ? videos.find((video) => video.id === current?.id) : undefined);

	// Sizes in MB as people read them (the limit stays 50 × 1024 × 1024 bytes); dates in WIB.
	const mb = (bytes: number) => (bytes / 1024 / 1024).toLocaleString('id-ID', { maximumFractionDigits: 1 });
	const size = (bytes: number) => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024)).toLocaleString('id-ID')} KB` : `${mb(bytes)} MB`;
	const parse = (text?: string) => { if (!text) return null; const date = new Date(text.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00')); return Number.isNaN(date.getTime()) ? null : date; };
	const day = (text?: string) => { const date = parse(text); return date ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' }).format(date) : ''; };
	const moment = (text?: string) => { const date = parse(text); if (!date) return ''; const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', ...options }).format(date); return `${part({ day: 'numeric', month: 'long', year: 'numeric' })} pukul ${part({ hour: '2-digit', minute: '2-digit', hour12: false }).replace(':', '.')} WIB`; };

	function clearFile() { selected = null; if (fileInput) fileInput.value = ''; }
	// The file is checked as soon as it is chosen; a new choice clears the previous problem.
	function choose(file: File | null) {
		uploadProblem = ''; uploadMessage = '';
		if (!file) { selected = null; return; }
		const reason = file.type !== 'video/mp4' ? `${file.name} bukan video MP4.` : !file.size ? `${file.name} kosong.` : file.size > limit ? `Ukuran ${mb(file.size)} MB melebihi batas 50 MB.` : pending && (file.name !== pending.name || file.size !== pending.size) ? `Pilih file yang sama dengan unggahan sebelumnya (${pending.name}), atau periksa dan hentikan permintaan tersebut.` : '';
		if (reason) { clearFile(); uploadProblem = reason; return; }
		selected = file;
	}
	async function load() {
		loading = true; listProblem = '';
		try { const res = await fetch('/api/portrait-videos', { cache: 'no-store' }); if (!res.ok) throw new Error(); const body = await res.json(); videos = body.videos; current = body.current; ready = true; }
		catch { ready = false; listProblem = 'Daftar video tidak dapat dimuat. Periksa koneksi dan coba lagi.'; }
		finally { loading = false; }
	}
	// XMLHttpRequest reports upload progress, which fetch does not; the request itself is unchanged.
	function send(url: string, file: File) {
		return new Promise<number>((resolve, reject) => {
			const request = new XMLHttpRequest();
			request.open('POST', url);
			request.setRequestHeader('content-type', 'video/mp4');
			request.upload.onprogress = (event) => { if (event.lengthComputable) progress = Math.round((event.loaded / event.total) * 100); };
			request.onload = () => resolve(request.status);
			request.onerror = request.onabort = request.ontimeout = () => reject(new Error('Upload failed'));
			request.send(file);
		});
	}
	async function upload() {
		if (!selected || busy || storageError) return;
		uploadProblem = ''; uploadMessage = ''; listMessage = '';
		try {
			if (!pending) { pending = { id: crypto.randomUUID(), name: selected.name, size: selected.size }; sessionStorage.setItem(pendingKey, JSON.stringify(pending)); }
		} catch { pending = null; storageError = true; uploadProblem = 'Penyimpanan browser tidak tersedia. Video belum dikirim.'; return; }
		busy = true; uploading = true; progress = 0;
		const name = selected.name;
		try {
			const status = await send(`/api/portrait-videos?name=${encodeURIComponent(pending.name)}&id=${pending.id}`, selected);
			if (status < 200 || status >= 300) throw new Error();
			sessionStorage.removeItem(pendingKey); pending = null; clearFile(); await load();
			uploadMessage = `${name} tersimpan. Periksa pratinjaunya di daftar sebelum diterbitkan.`;
		} catch { uploadProblem = 'Hasil unggahan belum dapat dipastikan. Coba lagi dengan file yang sama, atau periksa dan hentikan permintaan.'; }
		finally { busy = false; uploading = false; }
	}
	async function resolve() {
		if (!pending || busy || storageError) return;
		busy = true; uploadProblem = ''; uploadMessage = '';
		try {
			const response = await fetch('/api/portrait-videos?resolve=1', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: pending.id }) });
			if (!response.ok) throw new Error();
			const result = await response.json();
			if (!['saved', 'cancelled'].includes(result.status)) throw new Error();
			const name = pending.name;
			sessionStorage.removeItem(pendingKey); pending = null; clearFile();
			await load(); uploadMessage = result.status === 'saved' ? `${name} sudah tersimpan. Periksa sebelum diterbitkan.` : 'Permintaan unggah yang belum tersimpan telah dihentikan.';
		} catch { uploadProblem = 'Status unggahan belum dapat dipastikan. Periksa koneksi dan coba lagi pada tab ini.'; }
		finally { busy = false; }
	}
	async function publish(video: Video) {
		if (busy || !ready) return;
		// Publishing replaces what the store TV plays right away, so it is confirmed first.
		if (!(await confirmAction(active ? `Ganti video di TV dari ${active.filename} ke ${video.filename}? TV langsung menayangkan video baru.` : `Tayangkan ${video.filename} di TV?`))) return;
		busy = true; listProblem = ''; listMessage = ''; uploadMessage = '';
		try {
			const response = await fetch('/api/portrait-videos?publish=1', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: video.id, version: current?.version ?? 0 }) });
			if (!response.ok) throw new Error();
			const result = await response.json(); await load();
			if (result.published) listMessage = `${video.filename} kini tayang di TV.`;
			else listProblem = 'Video aktif telah berubah. Periksa kembali sebelum menerbitkan.';
		} catch { ready = false; listProblem = 'Hasil penerbitan belum dapat dipastikan. Muat ulang daftar untuk memeriksa.'; }
		finally { busy = false; }
	}
	onMount(() => {
		try {
			const saved = sessionStorage.getItem(pendingKey);
			if (saved) {
				const value = JSON.parse(saved);
				if (typeof value.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.id) || typeof value.name !== 'string' || !value.name.trim() || value.name.length > 200 || !Number.isSafeInteger(value.size) || value.size < 1 || value.size > limit) throw new Error();
				pending = value;
			}
		} catch { storageError = true; uploadProblem = 'Permintaan tersimpan tidak dapat dibaca. Hubungi administrator.'; }
		void load();
	});
</script>
<svelte:head><title>Video TV | Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main data-unsaved={Boolean(selected || pending)}><section class="admin-workspace">
	<h1>Video TV</h1><p>Unggah video berdiri (portrait) MP4 hingga 50 MB, periksa pratinjaunya, lalu terbitkan. TV menayangkan satu video pada satu waktu.</p>
	<div class="page-grid"><div class="page-panel upload-panel"><h2>Unggah video</h2>{#if pending}<p class="notice">Unggahan {pending.name} belum dipastikan. Pilih file yang sama untuk mencoba ulang, atau periksa dan hentikan permintaan.</p>{/if}
	<div class="picker">
		<input bind:this={fileInput} id="video-file" class="visually-hidden" type="file" accept="video/mp4" disabled={busy || storageError} aria-describedby="video-file-info" onchange={(e) => choose(e.currentTarget.files?.[0] ?? null)} />
		<label for="video-file" class="pick" class:disabled={busy || storageError}>{selected ? 'Ganti video' : 'Pilih video'}</label>
		<p class="chosen" id="video-file-info">{#if selected}<strong>{selected.name}</strong>, {size(selected.size)}{:else}Belum ada file dipilih. MP4, maksimal 50&nbsp;MB.{/if}</p>
	</div>
	{#if uploading}<div class="progress"><progress max="100" value={progress} aria-label="Kemajuan unggah"></progress><span aria-live="polite">Mengunggah… {progress}%</span></div>{/if}
	<div class="actions"><button onclick={upload} disabled={!selected || busy || storageError}>{uploading ? 'Mengunggah…' : pending ? 'Coba unggah lagi' : 'Unggah video'}</button>
	{#if pending}<button class="secondary" onclick={resolve} disabled={busy || storageError}>Periksa dan hentikan jika belum tersimpan</button>{/if}</div>
	{#if uploadProblem}<p role="alert" class="error">{uploadProblem}</p>{/if}{#if uploadMessage}<p role="status" class="success">{uploadMessage}</p>{/if}
	</div><div class="page-panel list-panel"><div class="panel-heading"><h2>Video tersimpan</h2><button class="secondary" onclick={load} disabled={loading || busy}>Muat ulang daftar</button></div>
	{#if listProblem}<p role="alert" class="error">{listProblem}</p>{/if}{#if listMessage}<p role="status" class="success">{listMessage}</p>{/if}
	{#if loading}<p>Memuat video…</p>{:else if ready && !videos.length}<p class="empty">Belum ada video yang diunggah.</p>{:else if ready}
		{#if current}<div class="on-air"><span class="live">Sedang tayang di TV</span><strong title={active?.filename}>{active?.filename ?? 'Video aktif'}</strong>{#if current.published_at}<span>Diterbitkan {moment(current.published_at)}</span>{/if}</div>{/if}
		<ul class="videos">{#each videos as video (video.id)}<li class:active={video.active}>
			<!-- svelte-ignore a11y_media_has_caption: Captions are provided in the uploaded content when available. -->
			<video controls preload="metadata" poster={logo} src={`/api/portrait-video/${video.id}`} aria-label={`Pratinjau ${video.filename}`}></video>
			<h3 title={video.filename}>{video.filename}</h3>
			<p class="meta">{size(video.size_bytes)}{#if day(video.uploaded_at)}, {day(video.uploaded_at)}{/if}</p>
			{#if video.active}<span class="pill">Sedang tayang</span>{:else}<button disabled={busy || !ready} aria-label={`Terbitkan ${video.filename} untuk TV`} onclick={() => publish(video)}>Terbitkan</button>{/if}
		</li>{/each}</ul>
	{/if}
	</div></div>
</section></main>
<style>
	:global(body) { margin: 0; background: var(--video-paper); color: var(--video-ink); font-family: 'Safar Manrope', system-ui, sans-serif; }
	section { max-width: 1050px; padding: 40px clamp(20px,4vw,48px); } h1, h2 { font-family: 'Safar Playfair', Georgia, serif; text-wrap: balance; } p { line-height: 1.5; color: var(--video-muted); }
	button { min-height: 44px; padding: 12px 16px; background: var(--video-gold); border: 1px solid var(--video-focus); border-radius: 8px; font: inherit; cursor: pointer; } button:disabled { opacity: .55; cursor: not-allowed; } button:active { opacity: .8; }
	button:focus-visible { outline: 3px solid var(--video-focus); outline-offset: 3px; } .secondary { background: var(--video-surface); }
	.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
	/* The file picker reads in Indonesian: a bordered button like the ivory secondary controls, then the chosen file. */
	.picker { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin: 16px 0; }
	.pick { display: inline-flex; align-items: center; min-height: 44px; padding: 8px 16px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fffdf6; color: #202b3a; font-weight: 650; cursor: pointer; }
	.pick:hover:not(.disabled) { background: #f5efe2; }
	.pick.disabled { opacity: .55; cursor: not-allowed; }
	input:focus-visible + .pick { outline: 3px solid var(--video-focus); outline-offset: 3px; }
	.chosen { flex: 1 1 14rem; min-width: 0; margin: 0; overflow-wrap: anywhere; }
	.chosen strong { color: var(--video-ink); }
	.actions { display: flex; flex-wrap: wrap; gap: 8px; }
	.progress { display: grid; gap: 6px; margin: 0 0 12px; color: #202b3a; font-weight: 650; font-variant-numeric: tabular-nums; }
	progress { width: 100%; height: 10px; accent-color: #c89116; }
	.notice { padding: 12px 14px; border: 1px solid #e2c873; border-radius: 8px; background: #fdf6e3; color: #4a3a12; }
	.error.error, .success.success { margin: 12px 0 0; padding: 12px 14px; border-radius: 8px; }
	.error.error { border: 1px solid #dca8a8; color: var(--video-error); background: #fff7f7; }
	.success.success { border: 1px solid #a9c5ab; color: #28542e; background: #f4fbf4; }
	.list-panel { container: videos / inline-size; }
	.list-panel .success, .list-panel .error { margin: 0 0 16px; }
	.on-air { display: grid; gap: 4px; margin-bottom: 20px; padding: 14px 16px; border: 1px solid #a9c5ab; border-radius: 12px; background: #f4fbf4; }
	.on-air strong { overflow: hidden; color: var(--video-ink); text-overflow: ellipsis; white-space: nowrap; }
	.on-air span:not(.live) { color: #3d5a40; font-size: .875rem; }
	.live { color: #22543a; font-size: .75rem; font-weight: 800; letter-spacing: .04em; text-transform: uppercase; }
	/* Cards: two per row on narrow screens, more as the panel widens. */
	.videos { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px 16px; margin: 0; padding: 0; list-style: none; }
	@container videos (min-width: 560px) { .videos { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
	@container videos (min-width: 760px) { .videos { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
	.videos li { display: grid; align-content: start; gap: 6px; min-width: 0; }
	.videos li.active video { outline: 3px solid #4f8a5b; outline-offset: 2px; }
	video { display: block; width: 100%; height: auto; aspect-ratio: 9 / 16; object-fit: contain; border-radius: 8px; background: var(--video-dark); }
	h3 { margin: 4px 0 0; overflow: hidden; font-size: .9375rem; text-overflow: ellipsis; white-space: nowrap; }
	.meta { margin: 0; font-size: .8125rem; font-variant-numeric: tabular-nums; }
	.videos button { justify-self: start; min-height: 40px; padding: 8px 12px; font-size: .875rem; }
	.pill { justify-self: start; padding: 4px 10px; border-radius: 99px; background: #dcefe0; color: #22543a; font-size: .8125rem; font-weight: 700; }
</style>
