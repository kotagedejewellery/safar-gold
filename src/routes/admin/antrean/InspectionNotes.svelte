<script lang="ts">
	import { sessionReadonly } from '../../../lib/session-readonly';
	const readonly = sessionReadonly();
	import { getContext, tick as nextFrame } from 'svelte';
	const confirmAction = getContext<(message: string) => Promise<boolean>>('safar-admin-confirm');
	import { onMount } from 'svelte';
	import { latestInspectionNotes, type InspectionNote } from '../../../lib/inspection-summary';
	import { validPurity } from '../../../lib/purity';
	import { deviceKindOf, pmvMatch, pmvMismatch } from '../../../lib/customer-inspection';
	import { preparePhoto, type PreparedPhoto } from '../../../lib/photo-shrink';
	import { takeFrame } from '../../../lib/camera-pilot';
	import InspectionDevices, { type Held } from './InspectionDevices.svelte';
	import ItemChecklist from './ItemChecklist.svelte';
	import SectionCard from './SectionCard.svelte';
	import type { StepStatus } from './StepHeading.svelte';
	import type { Snippet } from 'svelte';
	type Item = { id: string; description: string; buyback_label?: string | null };
	type Pending = { id: string; itemId: string; phase: string; kind: string; status: string; note: string; weight_grams?: string | null; customer_result?: string | null; purity_percent?: string | null };
	let { ticketId, items, graphql, onInspectionChanged, stage = 'initial', single = false, step, consents = {}, between, onProgress, onReject }: { ticketId: string; items: Item[]; graphql: (query: string, variables?: Record<string, unknown>) => Promise<any>; onInspectionChanged: () => void; stage?: 'initial' | 'validation';
		/** Logam mulia the customer sells: checked once, by XRF and PMV, its weight read from the packaging (owner, 2026-12-25). */
		single?: boolean; onProgress?: (progress: { phase: 'initial' | 'validation'; done: number }) => void; onReject?: (itemId: string) => Promise<void>;
		/** The place of the checks among the tab's steps; what the caller puts between them and the folded notes (between) follows it. */
		step: number; consents?: Record<string, string>; between?: Snippet } = $props();
	// The manual form, the latest notes and their history are rarely needed: folded until the CS (or a waiting check) opens them.
	let notesOpen = $state(false);
	let checked = $state<{ phase: string; done: number } | null>(null);
	const finished = $derived(checked?.phase === stage ? checked.done : null);
	const checksStatus = $derived<StepStatus>(!items.length ? { label: 'Belum ada barang', tone: 'muted' } : finished === null ? { label: 'Memuat', tone: 'muted' }
		: finished >= items.length ? { label: 'Lengkap', tone: 'ok' } : { label: `${finished} dari ${items.length} barang selesai`, tone: 'warn' });
	let notes = $state<InspectionNote[]>([]);
	let latest = $derived(latestInspectionNotes(notes));
	let itemId = $state('');
	let phase = $state('initial');
	// The open tab sets the phase of a new note. A note being retried or a device already held keeps its own phase.
	$effect(() => { const next = stage; if (!pending && !held) phase = next; });
	let kind = $state('magnet');
	$effect(() => { if (single && !pending && !['weight', 'xrf', 'pmv'].includes(kind)) kind = 'xrf'; });
	let status = $state('recorded');
	let note = $state('');
	let weight = $state('');
	let purity = $state('');
	let customerResult = $state('');
	// A ticked check is a result of its own (checklist), so the internal note is always optional.
	const noteRequired = false;
	let pending = $state<Pending | null>(null);
	let storageError = $state(false);
	let loading = $state(true);
	let busy = $state(false);
	let error = $state('');
	let listError = $state('');
	let notice = $state('');
	// Cek emas and Validasi share this panel: a message from one tab does not carry over to the other.
	$effect(() => { void stage; notice = ''; });
	let key = $derived(`safar-inspection-pending-${ticketId}`);
	let itemSelect: HTMLSelectElement;
	const kinds: Record<string, string> = { magnet: 'Magnet', weight: 'Berat', water: 'Timbangan air', xrf: 'XRF', pmv: 'PMV' };
	const phaseName = (value: string) => single && value === 'initial' ? 'Pemeriksaan' : value === 'initial' ? 'Awal' : 'Validasi emas';
	const phaseText = (value: string) => single && value === 'initial' ? 'pemeriksaan' : value === 'initial' ? 'pemeriksaan awal' : 'validasi emas';
	// Evidence photos ("foto saat ditetapkan") of recorded weight, water-scale and XRF notes; the customer tablet shows
	// the latest one beside the result. A failed upload is retried with the same id and bytes from this tab.
	// Logam mulia reads its weight from the packaging, so that one needs no photo of a device.
	const evidenceKinds = $derived(single ? ['xrf', 'pmv'] : ['weight', 'water', 'xrf']);
	let evidence = $state<Record<string, string[]>>({});
	let evidenceBusy = $state(''), evidenceMessage = $state(''), evidenceError = $state('');
	let evidencePending: { id: string; noteId: string; itemId: string; photo: PreparedPhoto; source?: 'camera' } | null = $state(null);
	// The shared device this CS holds for this session; its camera gives the evidence photo when the result is saved.
	let held = $state<Held | null>(null);
	let devicePanel: ReturnType<typeof InspectionDevices> | undefined = $state();
	// Whether saving this result takes the held device's camera frame (the device is held for this item, phase and kind
	// and its camera is ready). Otherwise a weight, water-scale or XRF result needs a photo of the device screen.
	// The weight is read from the water scale, so a held water scale gives the photo of the weight too.
	const cameraFor = (target: string, checkKind: string, checkPhase: string = stage) => Boolean(held?.address && held.itemId === target && held.phase === checkPhase && held.kind === deviceKindOf(checkKind));
	// The photo of the device screen for the result being saved; it is uploaded as the note's evidence once the note is saved.
	let screenShot = $state<PreparedPhoto | null>(null);
	let screenInput: HTMLInputElement | undefined = $state();
	async function chooseScreen(file: File | undefined) {
		error = '';
		if (!file) { screenShot = null; return; }
		const photo = await preparePhoto(file);
		if (!photo) { screenShot = null; if (screenInput) screenInput.value = ''; error = 'Foto tidak dapat dibaca. Gunakan foto dari kamera, JPEG atau PNG.'; return; }
		screenShot = photo;
	}
	const photoBase = $derived(`/api/item-photos?ticketId=${encodeURIComponent(ticketId)}`);
	async function loadEvidence() {
		try {
			const response = await fetch(photoBase, { cache: 'no-store' });
			if (!response.ok) throw new Error('Unavailable');
			const next: Record<string, string[]> = {};
			for (const photo of (await response.json()) as { id: string; note_id: string | null }[]) if (photo.note_id) (next[photo.note_id] ??= []).push(photo.id);
			evidence = next;
		} catch { evidenceError = 'Foto bukti tidak dapat dimuat. Muat ulang pemeriksaan.'; }
	}
	async function addEvidence(entry: InspectionNote, file: File | undefined) {
		if (!file || evidenceBusy || readonly()) return;
		evidenceMessage = ''; evidenceError = ''; evidenceBusy = entry.id;
		try {
			const photo = await preparePhoto(file);
			if (!photo) { evidenceError = 'Foto tidak dapat dibaca. Gunakan foto dari kamera, JPEG atau PNG.'; return; }
			evidencePending = { id: crypto.randomUUID(), noteId: entry.id, itemId: entry.item_id, photo };
			await sendEvidence();
		} finally { evidenceBusy = ''; }
	}
	async function sendEvidence() {
		if (!evidencePending) return;
		const { id, noteId, itemId, photo, source } = evidencePending;
		evidenceBusy = noteId; evidenceError = '';
		try {
			const response = await fetch(`${photoBase}&itemId=${encodeURIComponent(itemId)}&noteId=${noteId}&id=${id}${source ? `&source=${source}` : ''}`, { method: 'POST', headers: { 'content-type': photo.type }, body: photo.bytes });
			if (!response.ok) throw new Error('Unavailable');
			evidencePending = null; evidenceMessage = source === 'camera' ? 'Foto kamera alat tersimpan sebagai foto bukti dan tampil di tablet pelanggan.' : 'Foto bukti tersimpan dan tampil di tablet pelanggan.';
			await loadEvidence();
		} catch { evidenceError = 'Foto bukti belum dapat dipastikan tersimpan. Gunakan Coba lagi.'; }
		finally { evidenceBusy = ''; }
	}

	// A water scale just reserved is first used for the dry weight; once the weight of that item and phase is recorded, for the water test.
	function scaleCheck(use: { itemId: string; phase: string; kind: string }) {
		if (use.kind !== 'water') return use.kind;
		return notes.some((n) => n.item_id === use.itemId && n.phase === use.phase && n.kind === 'weight' && n.status === 'recorded' && n.weight_grams) ? 'water' : 'weight';
	}

	// A tick from the checklist card: the same save as the form (retry, device release, camera photo or the photo of the
	// device screen), with no note. Null once the result is saved, otherwise what is wrong, said in the row that was ticked.
	async function tick(target: string, tickKind: string, values: { weight?: string; purity?: string; result?: string }, photo?: File): Promise<string | null> {
		if (busy || storageError || readonly()) return 'Pemeriksaan sedang diproses. Tunggu sebentar, lalu coba lagi.';
		if (pending) return 'Hasil sebelumnya belum pasti tersimpan. Tekan Coba lagi di atas daftar barang dulu.';
		if ((note || weight || purity || customerResult || screenShot) && !(await confirmAction('Isian formulir catatan belum disimpan. Kosongkan isian dan simpan centang ini?'))) return 'Belum disimpan. Selesaikan formulir catatan manual dulu.';
		error = '';
		let shotNow: PreparedPhoto | null = null;
		if (photo) {
			shotNow = await preparePhoto(photo);
			if (!shotNow) return 'Foto tidak dapat dibaca. Gunakan foto dari kamera, JPEG atau PNG.';
		}
		itemId = target; phase = stage; kind = tickKind; status = 'recorded';
		note = ''; purity = values.purity ?? ''; customerResult = values.result ?? ''; weight = values.weight ?? ''; screenShot = shotNow;
		if (screenInput) screenInput.value = '';
		const saved = await save();
		if (saved) return null;
		// A result that may have been stored keeps its request for Coba lagi; anything else is said in the row only.
		if (pending) return 'Hasil belum pasti tersimpan. Tekan Coba lagi di atas daftar barang.';
		const refused = error || 'Hasil belum tersimpan. Coba lagi.';
		error = ''; screenShot = null; weight = ''; purity = ''; customerResult = '';
		return refused;
	}

	async function continueInspection(entry: InspectionNote) {
		if (busy || storageError || pending) return;
		if ((note || weight || purity || customerResult) && !(await confirmAction('Isian pemeriksaan belum disimpan. Kosongkan isian dan lanjutkan pemeriksaan tertunda?'))) return;
		itemId = entry.item_id; phase = entry.phase; kind = entry.kind; status = 'recorded';
		note = ''; weight = ''; purity = ''; customerResult = ''; error = ''; notice = 'Isi hasil pemeriksaan, lalu simpan catatan.';
		notesOpen = true; await nextFrame();
		itemSelect?.focus();
	}

	async function refresh() {
		loading = true;
		listError = '';
		void loadEvidence();
		try { notes = (await graphql('query($ticketId: ID!) { inspectionNotes(ticketId: $ticketId) { id item_id phase kind status note weight_grams customer_result purity_percent created_at item_description } }', { ticketId })).inspectionNotes; }
		catch { listError = 'Riwayat pemeriksaan tidak dapat dimuat. Periksa koneksi dan muat ulang.'; }
		finally { loading = false; }
	}

	async function save(): Promise<boolean> {
		if (busy || storageError) return false;
		error = ''; notice = '';
		let shot: PreparedPhoto | null = null, shotFailed = false;
		try {
			if (!pending) {
				if (!itemId) { error = 'Pilih barang yang diperiksa.'; return false; }
				if (noteRequired && !note.trim()) { error = 'Isi hasil pemeriksaan atau catatan internal untuk hasil yang dicatat.'; return false; }
				// The weight is read dry from the water scale and saved as its own check (owner, 2026-12-24).
				const grams = kind === 'weight' && status === 'recorded' ? weight.trim() : '';
				if (kind === 'weight' && status === 'recorded' && !grams) { error = single ? 'Isi berat yang tertera pada kemasan atau sertifikat dengan dua angka di belakang koma, misalnya 5,00.' : 'Isi berat dari timbangan air dengan dua angka di belakang koma, misalnya 3,55.'; return false; }
				if (grams && (!/^\d+[.,]\d{2}$/.test(grams) || !/[1-9]/.test(grams))) { error = 'Isi berat dengan dua angka di belakang koma, misalnya 3,55.'; return false; }
				const percentage = kind === 'xrf' && status === 'recorded' ? purity.trim() : '';
				if (single && kind === 'xrf' && status === 'recorded' && !percentage) { error = 'Isi kadar XRF dalam persen, misalnya 99,99.'; return false; }
				if (kind === 'pmv' && status === 'recorded' && customerResult !== pmvMatch && customerResult !== pmvMismatch) { error = 'Pilih hasil PMV: sesuai atau tidak sesuai.'; return false; }
				if (percentage && !validPurity(percentage)) { error = 'Kadar harus antara 0 dan 100 persen, misalnya 75,5.'; return false; }
				// Without the device camera, the photo of the device screen is the evidence the customer tablet shows (UAT poin 4).
				if (status === 'recorded' && evidenceKinds.includes(kind) && !cameraFor(itemId, kind, phase) && !screenShot) { error = 'Kamera alat tidak dipakai untuk hasil ini. Ambil foto layar alat dulu sebagai foto bukti.'; return false; }
				const next = { id: crypto.randomUUID(), itemId, phase, kind, status, note: note.trim(), weight_grams: grams || null, purity_percent: percentage || null, customer_result: status === 'recorded' ? customerResult.trim() || null : null };
				sessionStorage.setItem(key, JSON.stringify(next));
				pending = next;
			}
		} catch { error = 'Penyimpanan browser tidak tersedia. Catatan belum dikirim.'; return false; }
		busy = true;
		// A result for the device this CS holds: take the camera's still frame first, while the reservation still opens
		// the camera (saving the result releases it).
		const camera = held?.address && pending && pending.status === 'recorded' && cameraFor(pending.itemId, pending.kind, pending.phase) ? held.address : null;
		if (camera) {
			try {
				const blob = await takeFrame(camera, AbortSignal.timeout(5000));
				shot = await preparePhoto(new File([blob], 'kamera-alat.jpg', { type: blob.type }));
				if (!shot) shotFailed = true;
			} catch { shotFailed = true; }
		}
		try {
			await graphql('mutation($ticketId: ID!, $input: InspectionInput!) { addInspectionNote(ticketId: $ticketId, input: $input) { id } }', { ticketId, input: pending });
			onInspectionChanged();
			const withEvidence = pending!.status === 'recorded' && evidenceKinds.includes(pending!.kind);
			const saved = pending!;
			const screen = withEvidence && !shot ? screenShot : null;
			sessionStorage.removeItem(key); pending = null; note = ''; weight = ''; purity = ''; customerResult = ''; screenShot = null;
			if (screenInput) screenInput.value = '';
			notice = shot ? 'Catatan pemeriksaan tersimpan dan alat dilepas.'
				: screen ? 'Catatan pemeriksaan tersimpan. Foto layar alat dikirim sebagai foto bukti.'
				: shotFailed ? 'Catatan pemeriksaan tersimpan dan alat dilepas. Foto kamera alat tidak dapat diambil; tambahkan foto bukti secara manual.'
				: withEvidence ? 'Catatan pemeriksaan tersimpan. Tambahkan foto bukti pada catatan terakhir barang ini.' : 'Catatan pemeriksaan tersimpan.';
			void devicePanel?.load();
			await refresh();
			if (shot) { evidencePending = { id: crypto.randomUUID(), noteId: saved.id, itemId: saved.itemId, photo: shot, source: 'camera' }; await sendEvidence(); }
			else if (screen) { evidencePending = { id: crypto.randomUUID(), noteId: saved.id, itemId: saved.itemId, photo: screen }; await sendEvidence(); }
			return true;
		} catch { error = 'Hasil belum dapat dipastikan. Gunakan Coba lagi pada tab ini untuk mengirim catatan yang sama.'; return false; }
		finally { busy = false; }
	}

	onMount(() => {
		try {
			const saved = sessionStorage.getItem(key);
			if (saved) {
				const value = JSON.parse(saved);
				if (typeof value.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(value.id) || typeof value.itemId !== 'string' || !/^[0-9a-f-]{36}$/i.test(value.itemId) || !['initial', 'validation'].includes(value.phase) || !Object.keys(kinds).includes(value.kind) || !['pending', 'recorded'].includes(value.status) || typeof value.note !== 'string' || value.note.length > 1000 || (value.status === 'recorded' && !value.note.trim() && value.weight_grams == null && value.purity_percent == null && value.customer_result == null) || (value.weight_grams != null && (typeof value.weight_grams !== 'string' || value.weight_grams.length > 100 || !/^\d+(?:[.,]\d+)?$/.test(value.weight_grams) || !/[1-9]/.test(value.weight_grams) || value.kind !== 'weight' || value.status !== 'recorded'))) throw new Error('Invalid saved request');
				if (value.customer_result != null && (typeof value.customer_result !== 'string' || !value.customer_result.trim() || value.customer_result.length > 1000 || value.status !== 'recorded')) throw new Error('Invalid saved customer result');
				if (value.purity_percent != null && (typeof value.purity_percent !== 'string' || !validPurity(value.purity_percent) || value.kind !== 'xrf' || value.status !== 'recorded')) throw new Error('Invalid saved purity');
				pending = value; itemId = value.itemId; phase = value.phase; kind = value.kind; status = value.status; note = value.note; weight = value.weight_grams ?? ''; purity = value.purity_percent ?? ''; customerResult = value.customer_result ?? '';
			}
		} catch { storageError = true; error = 'Data permintaan pemeriksaan tidak dapat dibaca. Hubungi administrator.'; }
		void refresh();
	});
	// Numbers read with a decimal comma, as everywhere else in the app.
	const comma = (value: string) => value.replace('.', ',');
</script>

<div class="inspection" data-unsaved={Boolean(note || weight || purity || customerResult || screenShot || pending)}>
<InspectionDevices bind:this={devicePanel} bind:held {ticketId} {items} {graphql} {itemId} {phase} {single} readonly={readonly()}
	onreserved={(use) => { if (pending) return; itemId = use.itemId; phase = use.phase; kind = scaleCheck(use); status = 'recorded'; notice = ''; }}>
{#snippet children(tools)}
	<SectionCard {step} id="checks-title-{ticketId}" title={single ? 'Pemeriksaan logam mulia' : stage === 'validation' ? 'Validasi emas' : 'Pemeriksaan awal'} status={checksStatus}>
		<p>{single ? 'Diperiksa satu kali dengan XRF dan PMV, tanpa dipotong.' : stage === 'validation' ? 'Ulangi keempat pemeriksaan setelah barang dipotong, lalu pilih kadar final. Tinjau & akad terbuka setelah semua barang lengkap.' : 'Kerjakan berurutan untuk setiap barang, lalu isi estimasi kadar. Foto bukti diambil otomatis dari kamera alat.'}</p>
		{#if items.length}{@render tools.status()}{/if}
		{#if error}<p class="error" role="alert">{error}{#if pending && !busy && !storageError} <button type="button" class="secondary" onclick={save}>Coba lagi</button>{/if}</p>{/if}
		{#if listError}<p class="error" role="alert">{listError}</p>{/if}
		{#if notice}<p class="notice" role="status">{notice}</p>{/if}
		{#if evidenceMessage}<p class="notice" role="status">{evidenceMessage}</p>{/if}
		{#if evidenceError}<p class="error" role="alert">{evidenceError}{#if evidencePending && !evidenceBusy} <button type="button" class="secondary" onclick={sendEvidence}>Kirim ulang foto</button>{/if}</p>{/if}
		{#if loading && !notes.length}<p>Memuat pemeriksaan…</p>
		{:else if !items.length}<p>Tambahkan barang pada langkah 1 untuk mulai memeriksa.</p>
		{:else if !listError}<ItemChecklist {ticketId} {items} {notes} phase={stage} {single} {busy} {graphql} onTick={tick} {cameraFor} {tools} {consents} onChanged={onInspectionChanged} onProgress={(value) => { checked = value; onProgress?.(value); }} {onReject} />{/if}
	</SectionCard>
	{@render between?.()}
	<SectionCard folded bind:open={notesOpen} id="notes-title-{ticketId}" title="Catatan manual dan riwayat" status={notes.length ? { label: `${notes.length} catatan`, tone: 'muted' } : { label: 'Bila perlu', tone: 'muted' }}>
		<p>Untuk pemeriksaan yang tertunda, catatan internal, hasil tambahan untuk pelanggan, foto bukti susulan dan mengulang pemeriksaan. Catatan baru tidak menghapus catatan sebelumnya.</p>
		{#if !loading && !listError && items.length}
		<h4>Catatan terakhir per barang</h4>
		<p>Menampilkan catatan terbaru untuk setiap tahap dan jenis, bukan penilaian kelulusan pemeriksaan.</p>
		{#each items as item (item.id)}
			<div class="item-summary">
				<strong>{item.description}</strong>
				{#if !latest.has(item.id)}<p>Belum ada catatan pemeriksaan.</p>
				{:else}<ul>{#each latest.get(item.id) ?? [] as entry (entry.id)}<li>{phaseName(entry.phase)} · {kinds[entry.kind]} · <strong>{entry.status === 'pending' ? 'Tertunda' : 'Hasil dicatat'}</strong>{#if entry.weight_grams != null}{' '}· {comma(entry.weight_grams)} gram{/if}{#if entry.purity_percent != null}{' '}· {comma(entry.purity_percent)}%{/if}{#if entry.customer_result}{' '}· Hasil untuk pelanggan: {entry.customer_result}{/if}{#if entry.note}{' '}· Internal: {entry.note}{/if}{#if entry.status === 'pending'} <button type="button" class="secondary" disabled={busy || storageError || pending !== null} onclick={() => continueInspection(entry)} aria-label={`Lanjutkan ${kinds[entry.kind]} ${phaseText(entry.phase)} untuk ${item.description}`}>Lanjutkan pemeriksaan</button>{/if}
					{#if entry.status === 'recorded' && evidenceKinds.includes(entry.kind)}
						<span class="evidence">
							{#each evidence[entry.id] ?? [] as photoId, index (photoId)}<a href={`${photoBase}&id=${photoId}`} target="_blank" rel="noopener">Foto bukti {index + 1}</a>{/each}
							{#if !readonly()}<label class="evidence-add" class:disabled={!!evidenceBusy || !!evidencePending}>{evidenceBusy === entry.id ? 'Mengunggah…' : (evidence[entry.id]?.length ? 'Ganti foto bukti' : 'Tambah foto bukti')}<input type="file" accept="image/*" class="visually-hidden" disabled={!!evidenceBusy || !!evidencePending} aria-label={`Foto bukti ${kinds[entry.kind]} ${phaseText(entry.phase)} untuk ${item.description}`} onchange={(event) => { const input = event.currentTarget; void addEvidence(entry, input.files?.[0]).finally(() => { input.value = ''; }); }} /></label>{/if}
							{#if evidencePending?.noteId === entry.id && !evidenceBusy}<button type="button" class="secondary" onclick={sendEvidence}>Coba lagi</button>{/if}
						</span>
					{/if}</li>{/each}</ul>{/if}
			</div>
		{/each}
		{/if}
		<h4>Tambah catatan</h4>
		{@render tools.units()}
		<form onsubmit={(event) => { event.preventDefault(); void save(); }}>
			<fieldset disabled={busy || storageError || pending !== null || readonly()}>
				<label>Barang<select bind:this={itemSelect} bind:value={itemId} required><option value="">Pilih barang</option>{#each items as item (item.id)}<option value={item.id}>{item.description}</option>{/each}</select></label>
				{#if phase !== stage}<p class="phase-note">Catatan ini untuk tahap {phase === 'initial' ? 'pemeriksaan awal' : 'validasi emas'}, mengikuti alat atau catatan yang sedang berjalan.</p>{/if}
				<label>Jenis pemeriksaan<select bind:value={kind} onchange={() => { if (single) customerResult = ''; }}>{#if single}<option value="weight">Berat (kemasan atau sertifikat)</option><option value="xrf">XRF</option><option value="pmv">PMV</option>{:else}<option value="magnet">Magnet</option><option value="weight">Berat (timbangan air)</option><option value="xrf">XRF</option><option value="water">Timbangan air (uji air)</option>{/if}</select></label>
				<label>Status<select bind:value={status}><option value="pending">Tertunda</option><option value="recorded">Hasil dicatat</option></select></label>
				{#if kind === 'weight' && status === 'recorded'}<label>Berat dalam gram<input type="text" inputmode="decimal" maxlength="100" bind:value={weight} aria-describedby="weight-help" /></label><p id="weight-help">{single ? 'Masukkan berat yang tertera pada kemasan atau sertifikat dengan dua angka di belakang koma, misalnya 5,00.' : 'Masukkan berat dari timbangan air dengan dua angka di belakang koma, misalnya 3,55.'}</p>{/if}
				{#if kind === 'xrf' && status === 'recorded'}<label>Kadar XRF dalam persen{single ? '' : ' (opsional)'}<input type="text" inputmode="decimal" maxlength="100" bind:value={purity} aria-describedby="purity-help" /></label><p id="purity-help">Masukkan hasil manual antara 0 dan 100 persen. Nilai ini terlihat pada tablet pelanggan dan tidak dibulatkan.</p>{/if}
				{#if kind === 'pmv' && status === 'recorded'}<label>Hasil PMV<select bind:value={customerResult} aria-describedby="pmv-help"><option value="">Pilih hasil</option><option value={pmvMatch}>{pmvMatch}</option><option value={pmvMismatch}>{pmvMismatch}</option></select></label><p id="pmv-help">Tampil di tablet pelanggan dan di laporan hasil uji. Barang yang tidak sesuai tidak dapat dibeli Safar.</p>{/if}
				{#if status === 'recorded' && evidenceKinds.includes(kind) && !cameraFor(itemId, kind, phase)}<label>Foto layar alat (wajib tanpa kamera alat)<input bind:this={screenInput} type="file" accept="image/*" capture="environment" onchange={(event) => chooseScreen(event.currentTarget.files?.[0])} aria-describedby="screen-help" /></label><p id="screen-help">{screenShot ? 'Foto siap; dikirim sebagai foto bukti setelah catatan tersimpan dan tampil di tablet pelanggan.' : 'Kamera alat tidak dipakai untuk hasil ini. Foto layar alat dengan kamera tablet atau ponsel; foto ini tampil di tablet pelanggan.'}</p>{/if}
				<label>Catatan internal CS{noteRequired ? '' : ' (opsional)'}<textarea maxlength="1000" rows="3" bind:value={note} required={noteRequired} aria-describedby={status === 'recorded' ? 'note-help' : undefined}></textarea></label>{#if status === 'recorded'}<p id="note-help">Opsional. Tidak tampil di tablet pelanggan maupun di laporan.</p>{/if}
				{#if status === 'recorded' && kind !== 'pmv'}<label>Hasil untuk pelanggan (opsional)<textarea maxlength="1000" rows="3" bind:value={customerResult} aria-describedby="customer-result-help"></textarea></label><p id="customer-result-help">Teks ini akan terlihat pada tablet pelanggan yang terhubung.</p>{/if}
			</fieldset>
			<div class="actions"><button disabled={busy || storageError || (!pending && items.length === 0) || readonly()}>{pending ? 'Coba lagi' : 'Simpan catatan'}</button><button type="button" class="secondary" disabled={loading || busy} onclick={refresh}>Muat ulang pemeriksaan</button></div>
		</form>
		<h4>Riwayat catatan</h4>
		{#if loading}<p>Memuat pemeriksaan…</p>{:else if !listError && notes.length === 0}<p>Belum ada catatan pemeriksaan.</p>{:else if !listError}<ul>{#each notes as entry (entry.id)}<li><strong>{items.find((item) => item.id === entry.item_id)?.description ?? (entry.item_description ? `${entry.item_description} (dikeluarkan)` : 'Barang')}</strong> · {phaseName(entry.phase)} · {kinds[entry.kind]} · {entry.status === 'pending' ? 'Tertunda' : 'Hasil dicatat'}{#if entry.weight_grams != null}{' '}· {comma(entry.weight_grams)} gram{/if}{#if entry.purity_percent != null}{' '}· {comma(entry.purity_percent)}%{/if}{#if entry.customer_result}{' '}· Hasil untuk pelanggan: {entry.customer_result}{/if}{#if entry.note}{' '}· Internal: {entry.note}{/if} <span>({new Date(entry.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB)</span></li>{/each}</ul>{/if}
	</SectionCard>
{/snippet}
</InspectionDevices>
</div>

<style>
	/* The steps are the cards; this box only marks unsaved work. */
	.inspection { margin-top: 24px; } .inspection > :global(:first-child) { margin-top: 0; }
	.notice { color: #1f5f3a; font-weight: 600; }
	h4 { margin: 24px 0 0; font-size: 1rem; }
	.item-summary { padding: 12px 0; border-bottom: 1px solid #e8e4d8; overflow-wrap: anywhere; }
	.item-summary p, .item-summary ul { margin: 6px 0 0; }
	p, li { color: #526070; line-height: 1.5; }
	li { margin-bottom: 8px; overflow-wrap: anywhere; }
	form, fieldset, label { display: grid; gap: 12px; }
	fieldset { padding: 0; border: 0; }
	label { gap: 6px; font-weight: 600; }
	select, textarea, input { width: 100%; min-height: 48px; padding: 10px 12px; border: 1px solid #c9c5bb; border-radius: 8px; font: inherit; }
	.actions { display: flex; flex-wrap: wrap; gap: 12px; }
	button { min-height: 48px; padding: 10px 18px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-weight: 650; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	.secondary { background: #fff; border: 1px solid #c9c5bb; }
	button:focus-visible, select:focus-visible, textarea:focus-visible, input:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	/* Evidence photo links and the file picker dressed as a small button, on their own line under the result. */
	.evidence { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; margin-top: 6px; }
	.evidence a { color: #71520b; font-weight: 650; text-underline-offset: 3px; }
	.evidence-add { display: inline-flex; align-items: center; min-height: 40px; padding: 6px 14px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fff; color: #1a1a1a; font-weight: 650; cursor: pointer; }
	.evidence-add.disabled { opacity: .55; cursor: not-allowed; }
	.evidence-add:focus-within { outline: 3px solid #9b7110; outline-offset: 2px; }
	.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
	.error { padding: 12px; border: 1px solid #dca8a8; border-radius: 8px; color: #8e1e1e; background: #fff7f7; }
</style>
