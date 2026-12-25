<script lang="ts">
	import { sessionReadonly } from '../../../lib/session-readonly';
	const readonly = sessionReadonly();
	import { onMount } from 'svelte';
	import SectionCard from './SectionCard.svelte';
	let { ticketId }: { ticketId: string } = $props();
	type Pending = { id: string; hash: string; type: string };
	let notes = $state<{ id: string; created_at: string }[]>([]), pending = $state<Pending | null>(null), file = $state<File | null>(null);
	let fileInput: HTMLInputElement, busy = $state(false), loading = $state(true), storageError = $state(false), message = $state(''), listError = $state('');
	let cursors = $state<(string | null)[]>([null]), nextCursor = $state<string | null>(null);
	let key = $derived(`safar-temporary-note-${ticketId}`), base = $derived(`/api/temporary-signed-notes?ticketId=${encodeURIComponent(ticketId)}`);
	async function refresh(next: (string | null)[] = [null]) {
		loading = true; listError = '';
		try { const cursor = next[next.length-1]; const response = await fetch(cursor ? `${base}&after=${encodeURIComponent(cursor)}` : base, { cache: 'no-store' }); if (!response.ok) throw new Error(); const page = await response.json(); notes = page.notes; nextCursor = page.nextCursor; cursors = next; }
		catch { notes = []; nextCursor = null; listError = 'Dokumen tidak dapat dimuat. Periksa koneksi dan muat ulang.'; } finally { loading = false; }
	}
	async function upload() {
		if (busy || storageError || !file) return;
		message = '';
		if (!['image/jpeg','image/png','application/pdf'].includes(file.type) || !file.size || file.size > 1048576) { message = 'Pilih JPEG, PNG, atau PDF maksimal 1 MB.'; return; }
		busy = true;
		try {
			const bytes = await file.arrayBuffer();
			const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), v => v.toString(16).padStart(2,'0')).join('');
			if (pending && (pending.hash !== hash || pending.type !== file.type)) { message = 'Pilih berkas yang sama untuk menyelesaikan unggahan sebelumnya.'; return; }
			if (!pending) { const next = { id: crypto.randomUUID(), hash, type: file.type }; sessionStorage.setItem(key,JSON.stringify(next)); pending = next; }
			const response = await fetch(`${base}&id=${pending.id}`, { method:'POST', headers:{ 'content-type':file.type }, body:bytes });
			if (!response.ok) throw new Error();
			sessionStorage.removeItem(key); pending = null; file = null; fileInput.value = ''; message = 'Salinan sementara tersimpan.'; await refresh();
		} catch { message = 'Hasil belum dapat dipastikan. Pilih berkas yang sama dan coba lagi pada tab ini, atau periksa hasil unggah.'; } finally { busy = false; }
	}
	async function resolve() {
		if (busy || storageError || !pending) return;
		busy = true; message = '';
		try {
			const response = await fetch(`${base}&id=${pending.id}&resolve=1`, { method:'POST' }); if (!response.ok) throw new Error();
			const result = await response.json(); if (!['saved','cancelled'].includes(result.status)) throw new Error();
			sessionStorage.removeItem(key); pending = null; file = null; fileInput.value = '';
			message = result.status === 'saved' ? 'Salinan sebelumnya sudah tersimpan.' : 'Permintaan yang belum tersimpan dihentikan.'; await refresh();
		} catch { message = 'Hasil belum dapat dipastikan. Periksa koneksi dan coba lagi pada tab ini.'; } finally { busy = false; }
	}
	onMount(() => {
		try { const saved = sessionStorage.getItem(key); if (saved) { const v = JSON.parse(saved); if (!/^[0-9a-f-]{36}$/i.test(v.id) || !/^[0-9a-f]{64}$/.test(v.hash) || !['image/jpeg','image/png','application/pdf'].includes(v.type)) throw new Error(); pending = v; } }
		catch { storageError = true; message = 'Permintaan unggah tidak dapat dibaca. Hubungi administrator.'; }
		void refresh();
	});
</script>

<SectionCard folded data-unsaved={Boolean(file || pending)} id="nota-title-{ticketId}" title="Salinan nota sementara" status={notes.length ? { label: `${notes.length} salinan`, tone: 'muted' } : { label: 'Bila perlu', tone: 'muted' }}>
	<p>Unggah foto atau hasil pindai nota bertanda tangan basah. Salinan ini privat dan belum membuktikan transaksi final. JPEG, PNG, atau PDF maksimal 1 MB.</p>
	{#if message}<p role="status">{message}</p>{/if}
	{#if listError}<p role="alert">{listError}</p>{:else if loading}<p>Memuat dokumen…</p>{:else if notes.length === 0}<p>Belum ada salinan.</p>{:else}<ul>{#each notes as note (note.id)}<li><a href={`${base}&id=${note.id}`}>Unduh salinan · {new Date(note.created_at).toLocaleString('id-ID', { timeZone:'Asia/Jakarta' })} WIB</a></li>{/each}</ul>{/if}
	{#if cursors.length > 1 || nextCursor}<div class="actions"><button type="button" class="secondary" disabled={loading || busy || cursors.length === 1} onclick={() => refresh(cursors.slice(0,-1))}>Sebelumnya</button><span>Halaman {cursors.length}</span><button type="button" class="secondary" disabled={loading || busy || !nextCursor} onclick={() => nextCursor && refresh([...cursors,nextCursor])}>Berikutnya</button></div>{/if}
	<form onsubmit={(event) => { event.preventDefault(); void upload(); }}>
		<label>Berkas nota<input type="file" accept="image/jpeg,image/png,application/pdf" required bind:this={fileInput} disabled={busy || storageError || readonly()} onchange={(event) => { file = event.currentTarget.files?.[0] ?? null; }} /></label>
		{#if pending}<p>Pilih berkas yang sama untuk mencoba lagi atau periksa hasil unggah.</p><button type="button" class="secondary" disabled={busy || storageError} onclick={resolve}>Periksa hasil unggah</button>{/if}
		<div class="actions"><button disabled={busy || storageError || readonly()}>{pending ? 'Coba lagi' : 'Simpan salinan'}</button><button type="button" class="secondary" disabled={loading || busy} onclick={() => refresh()}>Muat ulang</button></div>
	</form>
</SectionCard>
<style>
	p,li { color:#526070; line-height:1.5; overflow-wrap:anywhere; }
	form,label { display:grid; gap:12px; } label { gap:6px; font-weight:600; } input { width:100%; min-height:48px; padding:10px 12px; border:1px solid #c9c5bb; border-radius:8px; font:inherit; }
	.actions { display:flex; flex-wrap:wrap; gap:12px; } button { min-height:48px; padding:10px 18px; border:0; border-radius:8px; background:#c89116; color:#1a1a1a; font:inherit; font-weight:650; cursor:pointer; } button:disabled { opacity:.55; cursor:not-allowed; } .secondary { background:#fff; border:1px solid #c9c5bb; } button:focus-visible,input:focus-visible,a:focus-visible { outline:3px solid #9b7110; outline-offset:2px; }
	/* File field: the same bordered picker button as Video TV. */
	input[type='file'] { padding: 6px; color: #526070; font-size: .9rem; }
	input[type='file']::file-selector-button { min-height: 34px; margin-right: 12px; padding: 6px 14px; border: 1px solid #c9c5bb; border-radius: 6px; background: #fffdf6; color: #202b3a; font: inherit; font-weight: 650; cursor: pointer; }
	input[type='file']:hover:not(:disabled)::file-selector-button { background: #f5efe2; }
</style>
