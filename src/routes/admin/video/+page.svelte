<script lang="ts">
	import '#lib/admin-workspace.css';
	import { onMount } from 'svelte';
	import '../../../lib/video-tokens.css';
	import logo from '#lib/assets/safar-logo.webp';
	type Video = { id: string; filename: string; size_bytes: number; active: boolean };
	type Pending = { id: string; name: string; size: number };
	let videos = $state<Video[]>([]), current = $state<{ id: string; version: number } | null>(null);
	let selected = $state<File | null>(null), busy = $state(false), loading = $state(true), ready = $state(false), message = $state(''), problem = $state('');
	let pending = $state<Pending | null>(null), storageError = $state(false);
	let fileInput = $state<HTMLInputElement>();
	const pendingKey = 'safar-video-upload-pending';
	async function load() {
		loading = true; if (!storageError) problem = '';
		try { const res = await fetch('/api/portrait-videos', { cache: 'no-store' }); if (!res.ok) throw new Error(); const body = await res.json(); videos = body.videos; current = body.current; ready = true; }
		catch { ready = false; problem = 'Daftar video tidak dapat dimuat. Periksa koneksi dan coba lagi.'; }
		finally { loading = false; }
	}
	async function upload() {
		if (!selected || busy || storageError) return;
		problem = ''; message = '';
		if (selected.type !== 'video/mp4' || selected.size > 50 * 1024 * 1024 || !selected.size) { problem = 'Pilih file MP4 hingga 50 MiB.'; return; }
		if (pending && (selected.name !== pending.name || selected.size !== pending.size)) { problem = 'Pilih file yang sama dengan unggahan sebelumnya, atau periksa dan hentikan permintaan tersebut.'; return; }
		try {
			if (!pending) { pending = { id: crypto.randomUUID(), name: selected.name, size: selected.size }; sessionStorage.setItem(pendingKey, JSON.stringify(pending)); }
		} catch { pending = null; storageError = true; problem = 'Penyimpanan browser tidak tersedia. Video belum dikirim.'; return; }
		busy = true;
		try {
			const response = await fetch(`/api/portrait-videos?name=${encodeURIComponent(pending.name)}&id=${pending.id}`, { method: 'POST', headers: { 'content-type': 'video/mp4' }, body: selected });
			if (!response.ok) throw new Error();
			sessionStorage.removeItem(pendingKey); pending = null; selected = null; if (fileInput) fileInput.value = ''; await load(); message = 'Video tersimpan. Periksa video sebelum diterbitkan.';
		} catch { problem = 'Hasil unggahan belum dapat dipastikan. Coba lagi dengan file yang sama, atau periksa dan hentikan permintaan.'; }
		finally { busy = false; }
	}
	async function resolve() {
		if (!pending || busy || storageError) return;
		busy = true; problem = ''; message = '';
		try {
			const response = await fetch('/api/portrait-videos?resolve=1', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: pending.id }) });
			if (!response.ok) throw new Error();
			const result = await response.json();
			if (!['saved', 'cancelled'].includes(result.status)) throw new Error();
			sessionStorage.removeItem(pendingKey); pending = null; selected = null; if (fileInput) fileInput.value = '';
			await load(); message = result.status === 'saved' ? 'Video sudah tersimpan. Periksa sebelum diterbitkan.' : 'Permintaan unggah yang belum tersimpan telah dihentikan.';
		} catch { problem = 'Status unggahan belum dapat dipastikan. Periksa koneksi dan coba lagi pada tab ini.'; }
		finally { busy = false; }
	}
	async function publish(id: string) {
		if (busy || !ready) return;
		busy = true; problem = ''; message = '';
		try {
			const response = await fetch('/api/portrait-videos?publish=1', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, version: current?.version ?? 0 }) });
			if (!response.ok) throw new Error();
			const result = await response.json(); await load();
			message = result.published ? 'Video diterbitkan untuk TV.' : 'Video aktif telah berubah. Periksa kembali sebelum menerbitkan.';
		} catch { ready = false; problem = 'Hasil penerbitan belum dapat dipastikan. Muat ulang daftar untuk memeriksa.'; }
		finally { busy = false; }
	}
	onMount(() => {
		try {
			const saved = sessionStorage.getItem(pendingKey);
			if (saved) {
				const value = JSON.parse(saved);
				if (typeof value.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.id) || typeof value.name !== 'string' || !value.name.trim() || value.name.length > 200 || !Number.isSafeInteger(value.size) || value.size < 1 || value.size > 50 * 1024 * 1024) throw new Error();
				pending = value;
			}
		} catch { storageError = true; problem = 'Permintaan tersimpan tidak dapat dibaca. Hubungi administrator.'; }
		void load();
	});
</script>
<svelte:head><title>Video TV | Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main data-unsaved={Boolean(selected || pending)}><section class="admin-workspace">
	<h1>Video TV portrait</h1><p>Unggah video MP4 hingga 50 MiB, periksa video, lalu terbitkan untuk TV. Hanya satu video aktif pada satu waktu.</p>
	<div class="page-grid"><div class="page-panel"><h2>Unggah video</h2>{#if pending}<p>Unggahan {pending.name} belum dipastikan. Pilih file yang sama untuk mencoba ulang, atau periksa dan hentikan permintaan.</p>{/if}
	<label>File video <input bind:this={fileInput} type="file" accept="video/mp4" disabled={busy || storageError} onchange={(e) => { selected = e.currentTarget.files?.[0] ?? null; }} /></label>
	<button onclick={upload} disabled={!selected || busy || storageError}>{pending ? 'Coba unggah lagi' : 'Unggah video'}</button>
	{#if pending}<button class="secondary" onclick={resolve} disabled={busy || storageError}>Periksa dan hentikan jika belum tersimpan</button>{/if}
	{#if problem}<p role="alert" class="error">{problem}</p>{/if}{#if message}<p role="status">{message}</p>{/if}
	</div><div class="page-panel"><div class="panel-heading"><h2>Video tersimpan</h2><button class="secondary" onclick={load} disabled={loading || busy}>Muat ulang daftar</button></div>
	{#if loading}<p>Memuat video…</p>{:else if ready && !videos.length}<p class="empty">Belum ada video yang diunggah.</p>{:else if ready}
		{#each videos as video (video.id)}<article><h3>{video.filename}</h3><p>{video.active ? 'Video aktif untuk TV' : 'Belum aktif'}</p>
			<!-- svelte-ignore a11y_media_has_caption: Captions are provided in the uploaded content when available. -->
			<video controls preload="metadata" poster={logo} src={`/api/portrait-video/${video.id}`} aria-label={`Pratinjau ${video.filename}`}></video>
			<button disabled={busy || !ready || video.active} onclick={() => publish(video.id)}>Terbitkan untuk TV</button></article>{/each}
	{/if}
	</div></div>
</section></main>
<style>
	:global(body) { margin: 0; background: var(--video-paper); color: var(--video-ink); font-family: 'Safar Manrope', system-ui, sans-serif; }
	section { max-width: 1050px; padding: 40px clamp(20px,4vw,48px); } h1, h2 { font-family: 'Safar Playfair', Georgia, serif; text-wrap: balance; } p { line-height: 1.5; color: var(--video-muted); }
	label { display: block; margin: 16px 0 12px; font-weight: 600; } input { display: block; margin-top: 8px; max-width: 100%; }
	input[type='file'] { box-sizing: border-box; width: min(100%, 420px); min-height: 48px; padding: 6px; border: 1px solid #bfc6ce; border-radius: 8px; background: #fff; color: #526070; font: inherit; font-size: .9rem; }
	input[type='file']::file-selector-button { min-height: 34px; margin-right: 12px; padding: 6px 14px; border: 1px solid #c9c5bb; border-radius: 6px; background: #fffdf6; color: #202b3a; font: inherit; font-weight: 650; cursor: pointer; }
	input[type='file']:hover:not(:disabled)::file-selector-button { background: #f5efe2; }
	button { min-height: 44px; padding: 12px 16px; background: var(--video-gold); border: 1px solid var(--video-focus); border-radius: 8px; font: inherit; cursor: pointer; } button:disabled { opacity: .55; cursor: not-allowed; } button:active { opacity: .8; }
	button:focus-visible, input:focus-visible { outline: 3px solid var(--video-focus); outline-offset: 3px; } .secondary { background: var(--video-surface); }
	article { padding: 20px 0; border-bottom: 1px solid var(--video-border); } video { display: block; width: min(100%, 300px); max-height: 400px; background: var(--video-dark); margin-bottom: 12px; } .error { color: var(--video-error); }


	article video { width: min(100%, 225px); height: auto; max-height: none; aspect-ratio: 9 / 16; object-fit: contain; }

</style>
