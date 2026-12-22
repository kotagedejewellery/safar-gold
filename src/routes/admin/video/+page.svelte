<script lang="ts">
	import '#lib/admin-workspace.css';
	import { getContext, onMount } from 'svelte';
	import '../../../lib/video-tokens.css';
	import logo from '#lib/assets/safar-logo.webp';
	import { areasOf, defaultDuration, durationRange, maxItemsPerZone, maxLayouts, maxVideoZones, maxZones, minZone, orientations, playsVideo, roundZone, template, templates, zonePixels, zonesProblem, type ItemKind, type LayoutKind, type Orientation, type TemplateId, type Zone } from '../../../lib/tv-layouts';
	import { linkLabels, linkThumbnail, parseLink, socialPlatform, type LinkKind } from '../../../lib/tv-links';
	const confirmAction = getContext<(message: string) => Promise<boolean>>('safar-admin-confirm');
	type Kind = 'video' | 'image';
	type Media = { id: string; source: 'file' | 'link'; kind: ItemKind; content_type: string | null; filename: string; size_bytes: number | null; url: string | null; uploaded_at?: string; on_air: boolean; layouts: string[] };
	type Item = { id: string; source: 'file' | 'link'; kind: ItemKind; filename: string; url: string | null; duration: number | null; enabled: boolean };
	// areas: the zones' rectangles in percent of the screen; zones: the items of each, in the same order.
	type Layout = { id: string; name: string; template: LayoutKind; orientation: Orientation; areas: Zone[]; version: number; updated_at?: string; zones: Item[][] };
	type Publication = { version: number; paused: boolean; published_at: string | null; template: LayoutKind; orientation: Orientation; areas: Zone[]; layout_id: string | null; layout_name: string | null; layout_version: number | null; zones: Item[][] };
	type Pending = { id: string; name: string; size: number; type: string };
	const types: Record<string, Kind> = { 'video/mp4': 'video', 'image/jpeg': 'image', 'image/png': 'image', 'image/webp': 'image' };
	const limits: Record<Kind, number> = { video: 50 * 1024 * 1024, image: 10 * 1024 * 1024 };
	let media = $state<Media[]>([]), layouts = $state<Layout[]>([]), publication = $state<Publication | null>(null);
	// The layout being edited: a copy of a saved layout (or a new one, version 0) until it is saved.
	let draft = $state<Layout | null>(null), target = $state(0);
	let selected = $state<File | null>(null), busy = $state(false), loading = $state(true), ready = $state(false);
	// Messages sit beside what caused them: uploading, the screen status, the layout editor and the library.
	let uploadMessage = $state(''), uploadProblem = $state(''), statusMessage = $state(''), statusProblem = $state(''), editorMessage = $state(''), editorProblem = $state(''), libraryMessage = $state(''), libraryProblem = $state('');
	let pending = $state<Pending | null>(null), storageError = $state(false);
	let uploading = $state(false), progress = $state(0), checking = $state(false);
	let fileInput = $state<HTMLInputElement>();
	// Adding a link: read as it is typed; the id makes a repeated request return the same link.
	let linkUrl = $state(''), linkTitle = $state(''), linkMessage = $state(''), linkProblem = $state(''), linkRequest = $state(crypto.randomUUID());
	const link = $derived(linkUrl.trim() ? parseLink(linkUrl) : null);
	const social = $derived(linkUrl.trim() && !link ? socialPlatform(linkUrl) : null);
	// Dragging: a row from a zone, or a card from the library; `over` marks where it would land.
	let dragging = $state<{ zone: number; index: number } | { media: string } | null>(null), over = $state<{ zone: number; index: number } | null>(null);
	const pendingKey = 'safar-video-upload-pending';

	const copy = (layout: Layout): Layout => ({ ...layout, areas: areasOf(layout).map((area) => ({ ...area })), zones: layout.zones.map((items) => items.map((item) => ({ ...item }))) });
	const shape = (layout: Layout | null) => layout && JSON.stringify({ name: layout.name, template: layout.template, orientation: layout.orientation ?? 'landscape', areas: areasOf(layout), zones: layout.zones.map((items) => items.map(({ id, duration, enabled }) => ({ id, duration, enabled }))) });
	const saved = $derived(draft ? layouts.find((layout) => layout.id === draft?.id) ?? null : null);
	const changed = $derived(Boolean(draft && (!saved || shape(draft) !== shape(saved))));
	const boxes = $derived(draft ? draft.areas : []);
	// The library adds to this zone; it falls back to zone 1 whenever the draft has fewer zones (undo, another layout).
	const goal = $derived(draft && target < draft.zones.length ? target : 0);
	const durationOk = (item: Item) => { const range = durationRange(item.kind); return !range || (Number.isInteger(item.duration) && item.duration! >= range[0] && item.duration! <= range[1]); };
	const zoneShape = $derived(draft ? zonesProblem(draft.areas) : null);
	const videoZones = $derived(draft ? draft.zones.filter((items) => items.some((item) => item.enabled && playsVideo(item.kind))).length : 0);
	const problems = $derived(draft ? [
		...(!draft.name.trim() || draft.name.trim().length > 60 ? ['Isi nama tata letak, maksimal 60 karakter.'] : []),
		...(draft.zones.some((items) => items.some((item) => !durationOk(item))) ? ['Durasi gambar harus 5–120 detik, YouTube dan Vimeo 5–3600 detik.'] : []),
		...(zoneShape === 'overlap' ? ['Ada zona yang bertumpuk. Geser atau ubah ukurannya agar tidak saling menutupi.'] : zoneShape ? [`Setiap zona harus berada di dalam layar, minimal ${minZone}% lebar dan tinggi.`] : []),
		...(videoZones > maxVideoZones ? [`Video tampil di ${videoZones} zona. Maksimal ${maxVideoZones} zona berisi video agar TV tetap lancar; sembunyikan atau pindahkan video lainnya.`] : [])] : []);
	const emptyZones = $derived(draft ? draft.zones.map((items, zone) => items.length ? 0 : zone + 1).filter(Boolean) : []);
	const onAir = $derived(publication?.version && !publication.paused ? publication.layout_id : null);
	// A publication with nothing enabled left (its content deleted or hidden) shows only the logo: pausing or resuming it
	// changes nothing on the screen, so the status says so instead of offering it.
	const airEmpty = $derived(Boolean(publication?.version && !publication.zones.some((items) => items.some((item) => item.enabled))));
	const airGone = $derived(Boolean(publication?.layout_id && ready && !layouts.some((layout) => layout.id === publication?.layout_id)));
	const newer = $derived(Boolean(draft && publication?.layout_id === draft.id && saved && publication.layout_version !== saved.version));

	// Sizes in MB as people read them (limits stay 50 and 10 × 1024 × 1024 bytes); dates in WIB.
	const mb = (bytes: number) => (bytes / 1024 / 1024).toLocaleString('id-ID', { maximumFractionDigits: 1 });
	const size = (bytes: number) => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024)).toLocaleString('id-ID')} KB` : `${mb(bytes)} MB`;
	const parse = (text?: string | null) => { if (!text) return null; const date = new Date(text.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00')); return Number.isNaN(date.getTime()) ? null : date; };
	const day = (text?: string) => { const date = parse(text); return date ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' }).format(date) : ''; };
	const moment = (text?: string | null) => { const date = parse(text); if (!date) return ''; const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', ...options }).format(date); return `${part({ day: 'numeric', month: 'long', year: 'numeric' })} pukul ${part({ hour: '2-digit', minute: '2-digit', hour12: false }).replace(':', '.')} WIB`; };
	const kindLabel = (item: { kind: ItemKind; source: 'file' | 'link' }) => item.source === 'link' ? linkLabels[item.kind as LinkKind] : item.kind === 'video' ? 'Video' : 'Gambar';
	const playNote = (item: Item) => item.kind === 'video' ? ', diputar sampai selesai' : '';
	const host = (url: string | null) => { try { return url ? new URL(url).hostname.replace(/^www\./, '') : ''; } catch { return ''; } };
	const reasons: Record<string, string> = {
		name: 'Isi nama tata letak, maksimal 60 karakter.', template: 'Pilih salah satu templat.', zones: 'Isi zona tidak sesuai templat atau melebihi 30 konten per zona.',
		missing: 'Ada konten yang tidak lagi tersedia di pustaka. Keluarkan dari zona, lalu simpan lagi.', duration: 'Durasi gambar harus 5–120 detik, YouTube dan Vimeo 5–3600 detik.',
		video_zones: `Maksimal ${maxVideoZones} zona berisi video.`, orientation: 'Pilih orientasi layar.', areas: `Setiap zona harus berada di dalam layar, minimal ${minZone}% lebar dan tinggi, paling banyak ${maxZones} zona.`,
		overlap: 'Ada zona yang bertumpuk. Geser atau ubah ukurannya agar tidak saling menutupi.' };
	// What a layout is called in lists: its preset, or Kustom with its number of zones; and which way the screen stands.
	const layoutLabel = (layout: { template: LayoutKind; areas?: Zone[] | null; orientation?: Orientation }) => `${layout.template === 'custom' ? `Kustom, ${areasOf(layout).length} zona` : template(layout.template).label} · ${layout.orientation === 'portrait' ? 'tegak' : 'mendatar'}`;

	function clearFile() { selected = null; if (fileInput) fileInput.value = ''; }
	// The file is checked as soon as it is chosen; a new choice clears the previous problem.
	function choose(file: File | null) {
		uploadProblem = ''; uploadMessage = '';
		if (!file) { selected = null; return; }
		const kind = types[file.type];
		const reason = !kind ? `${file.name} bukan video MP4 atau gambar JPG, PNG atau WebP.` : !file.size ? `${file.name} kosong.`
			: file.size > limits[kind] ? `Ukuran ${mb(file.size)} MB melebihi batas ${kind === 'video' ? '50' : '10'} MB untuk ${kind === 'video' ? 'video' : 'gambar'}.`
			: pending && (file.name !== pending.name || file.size !== pending.size || file.type !== pending.type) ? `Periksa dulu unggahan ${pending.name} dengan "Periksa lagi", atau pilih file yang sama untuk mengunggahnya lagi.` : '';
		if (reason) { clearFile(); uploadProblem = reason; return; }
		selected = file;
	}
	// Loading never throws away an edited draft; otherwise the selected layout (or the one on air, or the first) is opened.
	async function load(reset = false) {
		loading = true; statusProblem = ''; libraryProblem = '';
		try {
			const res = await fetch('/api/portrait-videos', { cache: 'no-store' }); if (!res.ok) throw new Error();
			const body = await res.json(); const keep = !reset && changed;
			media = body.media; layouts = body.layouts; publication = body.publication; ready = true;
			if (!keep) {
				const open = layouts.find((layout) => layout.id === draft?.id) ?? layouts.find((layout) => layout.id === publication?.layout_id) ?? layouts[0];
				draft = open ? copy(open) : null;
			}
		} catch { ready = false; statusProblem = 'Tata letak dan pustaka tidak dapat dimuat. Periksa koneksi dan coba lagi.'; }
		finally { loading = false; }
	}
	// XMLHttpRequest reports upload progress, which fetch does not.
	function send(url: string, file: File) {
		return new Promise<number>((resolve, reject) => {
			const request = new XMLHttpRequest();
			request.open('POST', url);
			request.setRequestHeader('content-type', file.type);
			request.upload.onprogress = (event) => { if (event.lengthComputable) progress = Math.round((event.loaded / event.total) * 100); };
			request.onload = () => resolve(request.status);
			request.onerror = request.onabort = request.ontimeout = () => reject(new Error('Upload failed'));
			request.send(file);
		});
	}
	async function upload() {
		if (!selected || busy || storageError) return;
		uploadProblem = ''; uploadMessage = '';
		try {
			if (!pending) { pending = { id: crypto.randomUUID(), name: selected.name, size: selected.size, type: selected.type }; sessionStorage.setItem(pendingKey, JSON.stringify(pending)); }
		} catch { pending = null; storageError = true; uploadProblem = 'Penyimpanan browser tidak tersedia. File belum dikirim.'; return; }
		busy = true; uploading = true; progress = 0;
		const name = selected.name;
		let failed = false;
		try {
			const status = await send(`/api/portrait-videos?name=${encodeURIComponent(pending.name)}&id=${pending.id}`, selected);
			if (status < 200 || status >= 300) throw new Error();
			sessionStorage.removeItem(pendingKey); pending = null; clearFile(); await load();
			uploadMessage = `${name} tersimpan di pustaka. Tambahkan ke zona tata letak, simpan, lalu terbitkan.`;
		} catch { failed = true; }
		finally { busy = false; uploading = false; }
		if (failed) await settle();
	}
	// Asks the server what became of an upload whose answer never arrived (the connection dropped, or the page was left):
	// saved, or stopped so that a late copy can no longer be stored. Either way the form is free again. Runs by itself
	// after a failed upload and when the page opens with one waiting; "Periksa lagi" repeats it when it could not ask.
	async function settle() {
		if (!pending || busy || storageError) return;
		busy = true; checking = true; uploadProblem = ''; uploadMessage = '';
		try {
			const response = await fetch('/api/portrait-videos?resolve=1', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: pending.id }) });
			if (!response.ok) throw new Error();
			const result = await response.json();
			if (!['saved', 'cancelled'].includes(result.status)) throw new Error();
			const name = pending.name;
			sessionStorage.removeItem(pendingKey); pending = null; clearFile();
			await load();
			if (result.status === 'saved') uploadMessage = `Unggahan ${name} ternyata sudah tersimpan di pustaka, jadi tidak perlu diunggah lagi.`;
			else uploadProblem = `Unggahan ${name} gagal dan tidak tersimpan; tidak ada yang tertinggal di server. Pilih file, lalu unggah lagi.`;
		} catch { uploadProblem = `Belum dapat memeriksa apakah ${pending?.name ?? 'unggahan sebelumnya'} sudah tersimpan. Periksa koneksi, lalu tekan "Periksa lagi".`; }
		finally { busy = false; checking = false; }
	}
	async function addLink() {
		if (!link || busy) return;
		busy = true; linkProblem = ''; linkMessage = '';
		try {
			const result = await post('link=1', { id: linkRequest, url: linkUrl, title: linkTitle });
			if (result.status === 'saved') {
				linkMessage = `${linkTitle.trim() || link.title} ditambahkan ke pustaka.`;
				linkUrl = ''; linkTitle = ''; linkRequest = crypto.randomUUID(); await load();
			} else linkProblem = result.reason === 'title' ? 'Judul maksimal 200 karakter.' : 'Link tidak dikenali. Gunakan link https YouTube, Vimeo, atau link langsung berakhiran .jpg, .png, .webp atau .mp4.';
		} catch { linkProblem = 'Hasil penambahan link belum dapat dipastikan. Coba lagi; link yang sama tidak akan tersimpan dua kali.'; }
		finally { busy = false; }
	}
	const post = async (query: string, body: unknown) => {
		const response = await fetch(`/api/portrait-videos?${query}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
		if (!response.ok) throw new Error();
		return response.json();
	};
	const clearEditor = () => { editorMessage = ''; editorProblem = ''; libraryMessage = ''; libraryProblem = ''; };

	// Choosing layouts: unsaved changes are confirmed before they are left.
	async function leave() { return !changed || await confirmAction('Perubahan tata letak ini belum disimpan. Tinggalkan dan buang perubahan?'); }
	async function open(layout: Layout) {
		if (draft?.id === layout.id || !(await leave())) return;
		draft = copy(layout); target = 0; clearEditor();
	}
	async function create() {
		if (layouts.length >= maxLayouts || !(await leave())) return;
		draft = { id: crypto.randomUUID(), name: `Tata letak ${layouts.length + 1}`, template: 'full', orientation: 'landscape', areas: template('full').zones.map((area) => ({ ...area })), version: 0, zones: [[]] }; target = 0; clearEditor();
	}
	// A template with fewer zones drops the content of the zones it no longer has, after confirming.
	async function pick(id: TemplateId) {
		if (!draft || draft.template === id) return;
		const count = template(id).zones.length;
		const dropped = draft.zones.slice(count).reduce((sum, items) => sum + items.length, 0);
		if (dropped && !(await confirmAction(`Templat ${template(id).label} hanya punya ${count} zona. ${dropped} konten di zona ${count + 1}${draft.zones.length > count + 1 ? `–${draft.zones.length}` : ''} akan dikeluarkan. Lanjutkan?`))) return;
		draft.zones = Array.from({ length: count }, (_, zone) => draft?.zones[zone] ?? []);
		draft.areas = template(id).zones.map((area) => ({ ...area }));
		draft.template = id;
	}

	// Own zones: split, remove, set by number or drag in the preview. Any such change makes the layout Kustom.
	const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
	function custom() { if (draft) draft.template = 'custom'; }
	// Splits a zone into two halves, side by side or one above the other; the new half starts empty and becomes the target.
	function split(zone: number, across: boolean) {
		if (!draft || draft.areas.length >= maxZones) return;
		const area = draft.areas[zone], half = (across ? area.w : area.h) / 2;
		if (half < minZone) { editorProblem = `Zona ${zone + 1} terlalu kecil untuk dibagi.`; return; }
		const first = roundZone(across ? { ...area, w: half } : { ...area, h: half });
		const second = roundZone(across ? { x: area.x + first.w, y: area.y, w: area.w - first.w, h: area.h } : { x: area.x, y: area.y + first.h, w: area.w, h: area.h - first.h });
		draft.areas = [...draft.areas.slice(0, zone), first, second, ...draft.areas.slice(zone + 1)];
		draft.zones = [...draft.zones.slice(0, zone + 1), [], ...draft.zones.slice(zone + 1)];
		custom(); target = zone + 1; editorProblem = '';
	}
	async function removeZone(zone: number) {
		if (!draft || draft.areas.length <= 1) return;
		const count = draft.zones[zone].length;
		if (count && !(await confirmAction(`Hapus zona ${zone + 1}? ${count} konten di zona ini dikeluarkan dari tata letak; kontennya tetap ada di pustaka.`))) return;
		draft.areas = draft.areas.filter((_, index) => index !== zone); draft.zones = draft.zones.filter((_, index) => index !== zone);
		custom(); target = Math.max(0, zone - 1);
	}
	function setArea(zone: number, key: keyof Zone, value: number) {
		if (!draft || !Number.isFinite(value)) return;
		draft.areas[zone] = roundZone({ ...draft.areas[zone], [key]: value }); custom();
	}
	// Dragging in the preview: a zone moves, its corner handle resizes it, in whole percents and inside the screen.
	let gesture: { zone: number; mode: 'move' | 'resize'; x: number; y: number; start: Zone; width: number; height: number; moved: boolean } | null = null;
	let previewBox = $state<HTMLDivElement>();
	function startGesture(event: PointerEvent, zone: number, mode: 'move' | 'resize') {
		if (!draft || !previewBox || event.button !== 0) return;
		const rect = previewBox.getBoundingClientRect();
		gesture = { zone, mode, x: event.clientX, y: event.clientY, start: { ...draft.areas[zone] }, width: rect.width, height: rect.height, moved: false };
		(event.currentTarget as Element).setPointerCapture(event.pointerId);
		if (mode === 'resize') { event.stopPropagation(); target = zone; }
	}
	function moveGesture(event: PointerEvent) {
		if (!gesture || !draft) return;
		if (!gesture.moved && Math.abs(event.clientX - gesture.x) + Math.abs(event.clientY - gesture.y) < 4) return;
		gesture.moved = true;
		const dx = Math.round(((event.clientX - gesture.x) / gesture.width) * 100), dy = Math.round(((event.clientY - gesture.y) / gesture.height) * 100), start = gesture.start;
		draft.areas[gesture.zone] = gesture.mode === 'move'
			? roundZone({ ...start, x: clamp(start.x + dx, 0, 100 - start.w), y: clamp(start.y + dy, 0, 100 - start.h) })
			: roundZone({ ...start, w: clamp(start.w + dx, minZone, 100 - start.x), h: clamp(start.h + dy, minZone, 100 - start.y) });
		custom();
	}
	function endGesture() { gesture = null; }

	// Editing zones: nothing is saved until "Simpan tata letak", nothing reaches the TV until it is published.
	function add(item: Media, zone = goal, index?: number) {
		if (!draft || draft.zones[zone].length >= maxItemsPerZone) return;
		const entry = { id: item.id, source: item.source, kind: item.kind, filename: item.filename, url: item.url, duration: defaultDuration(item.kind), enabled: true };
		const items = [...draft.zones[zone]]; items.splice(index ?? items.length, 0, entry); draft.zones[zone] = items;
		editorProblem = ''; libraryMessage = `${item.filename} ditambahkan ke zona ${zone + 1}. Simpan tata letak agar tersimpan.`;
	}
	function move(fromZone: number, from: number, toZone: number, to: number) {
		if (!draft) return;
		if (fromZone === toZone) {
			if (to < 0 || to >= draft.zones[fromZone].length || from === to) return;
			const items = [...draft.zones[fromZone]]; const [item] = items.splice(from, 1); items.splice(to, 0, item); draft.zones[fromZone] = items;
			return;
		}
		if (draft.zones[toZone].length >= maxItemsPerZone) { editorProblem = `Zona ${toZone + 1} sudah berisi ${maxItemsPerZone} konten.`; return; }
		const source = [...draft.zones[fromZone]]; const [item] = source.splice(from, 1);
		const destination = [...draft.zones[toZone]]; destination.splice(Math.min(to, destination.length), 0, item);
		draft.zones[fromZone] = source; draft.zones[toZone] = destination;
	}
	function drop(zone: number, index: number) {
		const source = dragging;
		dragging = null; over = null;
		if (!source || !draft) return;
		if ('media' in source) { const item = media.find((entry) => entry.id === source.media); if (item) add(item, zone, index); return; }
		move(source.zone, source.index, zone, source.zone === zone && source.index < index ? index - 1 : index);
	}
	function dragOver(event: DragEvent, zone: number, index: number) { event.preventDefault(); over = { zone, index }; }

	async function save() {
		if (!draft || busy || !ready || problems.length || !changed) return;
		busy = true; clearEditor(); statusMessage = '';
		try {
			const result = await post('save=1', { id: draft.id, version: draft.version, layout: { name: draft.name, template: draft.template, orientation: draft.orientation, areas: draft.areas, zones: draft.zones.map((items) => items.map(({ id, duration, enabled }) => ({ id, duration, enabled }))) } });
			if (result.status === 'saved') {
				const name = draft.name.trim(); await load(true);
				editorMessage = publication?.layout_id === draft?.id ? `${name} tersimpan. Terbitkan ke TV agar perubahan tampil.` : `${name} tersimpan.`;
			} else if (result.status === 'conflict') editorProblem = 'Tata letak ini baru saja diubah atau dihapus admin lain. Muat ulang untuk melihat versi terbaru; perubahan Anda tetap di sini sampai dibatalkan.';
			else if (result.status === 'limit') editorProblem = `Sudah ada ${maxLayouts} tata letak. Hapus salah satu sebelum menyimpan yang baru.`;
			else editorProblem = reasons[result.reason] ?? 'Tata letak belum dapat disimpan. Periksa isinya, lalu coba lagi.';
		} catch { editorProblem = 'Hasil penyimpanan belum dapat dipastikan. Muat ulang untuk memeriksa.'; }
		finally { busy = false; }
	}
	async function publish() {
		if (!draft || !saved || changed || busy || !ready || !publication) return;
		const count = draft.zones.reduce((sum, items) => sum + items.filter((item) => item.enabled).length, 0);
		if (!(await confirmAction(`Terbitkan ${draft.name} (${layoutLabel(draft)}, ${count} konten tampil) ke TV? TV berganti dalam 10 detik.`))) return;
		busy = true; clearEditor(); statusMessage = ''; statusProblem = '';
		try {
			const result = await post('publish=1', { id: draft.id, layoutVersion: saved.version, version: publication.version });
			if (result.status === 'published') { const name = draft.name; await load(); editorMessage = `${name} terbit. TV berganti dalam 10 detik.`; }
			else if (result.status === 'conflict') { await load(); editorProblem = 'Tayangan TV baru saja diubah admin lain. Periksa statusnya, lalu terbitkan lagi bila perlu.'; }
			else if (result.status === 'stale') editorProblem = 'Tata letak ini baru saja diubah admin lain. Muat ulang untuk melihat versi terbaru sebelum menerbitkan.';
			else editorProblem = reasons[result.reason] ?? 'Tata letak belum dapat diterbitkan.';
		} catch { editorProblem = 'Hasil penerbitan belum dapat dipastikan. Muat ulang untuk memeriksa.'; }
		finally { busy = false; }
	}
	async function removeLayout() {
		if (!draft || busy || !ready) return;
		const live = publication?.layout_id === draft.id;
		if (!(await confirmAction(`Hapus tata letak ${draft.name}?${live ? ' TV tetap menayangkan versi yang sudah terbit sampai tata letak lain diterbitkan.' : ''}`))) return;
		if (!saved) { draft = null; await load(true); editorMessage = 'Tata letak baru dibatalkan.'; return; }
		busy = true; clearEditor();
		try {
			const name = draft.name;
			const result = await post('removeLayout=1', { id: draft.id, version: saved.version });
			if (result.status === 'conflict') editorProblem = 'Tata letak ini baru saja diubah admin lain. Muat ulang untuk memeriksa sebelum menghapus.';
			else { draft = null; await load(true); editorMessage = `${name} dihapus.`; }
		} catch { editorProblem = 'Penghapusan belum dapat dipastikan. Muat ulang untuk memeriksa.'; }
		finally { busy = false; }
	}
	async function togglePause() {
		if (busy || !ready || !publication) return;
		const pause = !publication.paused;
		if (!(await confirmAction(pause ? 'Jeda tayangan? TV menampilkan logo Safar Gold sampai tayangan dilanjutkan.' : 'Lanjutkan tayangan di TV?'))) return;
		busy = true; statusProblem = ''; statusMessage = '';
		try {
			const result = await post('pause=1', { paused: pause, version: publication.version });
			await load();
			if (result.status === 'saved') statusMessage = pause ? 'Tayangan dijeda. TV menampilkan logo dalam 10 detik.' : 'Tayangan dilanjutkan. TV kembali memutar tata letak dalam 10 detik.';
			else statusProblem = 'Tayangan baru saja diubah admin lain. Periksa statusnya, lalu coba lagi.';
		} catch { statusProblem = 'Status tayangan belum dapat dipastikan. Muat ulang untuk memeriksa.'; }
		finally { busy = false; }
	}
	// Library filters and selection; deleting works for content in use too, after saying where it is used.
	let libraryKind = $state(''), unusedOnly = $state(false), librarySearch = $state(''), chosen = $state<string[]>([]);
	const shownMedia = $derived(media.filter((item) => (!libraryKind || (libraryKind === 'link' ? item.source === 'link' : item.source === 'file' && item.kind === libraryKind))
		&& (!unusedOnly || (!item.on_air && !item.layouts.length)) && (!librarySearch.trim() || item.filename.toLowerCase().includes(librarySearch.trim().toLowerCase()))));
	const usedWhere = (item: Media) => [item.on_air ? 'tayangan TV' : '', item.layouts.length ? `tata letak ${item.layouts.join(', ')}` : ''].filter(Boolean).join(' dan ');
	const inUse = (item: Media) => item.on_air || item.layouts.length > 0;
	// Content in a saved layout changes that layout, so unsaved edits are kept safe by saving or cancelling them first.
	function blockedByDraft(items: Media[]) {
		if (!changed || !items.some(inUse)) return false;
		libraryProblem = 'Simpan atau batalkan perubahan tata letak dulu, lalu hapus konten yang sedang dipakai.';
		return true;
	}
	async function deleteOne(item: Media) {
		const result = await post('delete=1', { id: item.id, force: inUse(item) });
		if (result.status === 'in_use') throw new Error('in_use');
		chosen = chosen.filter((id) => id !== item.id);
		if (draft && !inUse(item)) draft.zones = draft.zones.map((items) => items.filter((entry) => entry.id !== item.id));
	}
	async function remove(item: Media) {
		if (busy || !ready || blockedByDraft([item])) return;
		const gone = item.source === 'file' ? 'File dihapus permanen dari server.' : 'Link dihapus dari pustaka.';
		if (!(await confirmAction(inUse(item) ? `${item.filename} masih dipakai di ${usedWhere(item)}. Konten akan dikeluarkan dari sana${item.on_air ? ' (TV berganti dalam 10 detik)' : ''}, lalu dihapus. ${gone} Lanjutkan?` : `Hapus ${item.filename} dari pustaka? ${gone}`))) return;
		busy = true; libraryProblem = ''; libraryMessage = '';
		try {
			await deleteOne(item);
			libraryMessage = inUse(item) ? `${item.filename} dihapus dan dikeluarkan dari ${usedWhere(item)}.` : `${item.filename} dihapus dari pustaka.`;
			await load(inUse(item));
		} catch { libraryProblem = 'Penghapusan belum dapat dipastikan. Muat ulang untuk memeriksa.'; await load().catch(() => {}); }
		finally { busy = false; }
	}
	async function removeChosen() {
		const items = media.filter((item) => chosen.includes(item.id));
		if (busy || !ready || !items.length || blockedByDraft(items)) return;
		const used = items.filter(inUse);
		if (!(await confirmAction(`Hapus ${items.length} konten terpilih dari pustaka?${used.length ? ` ${used.length} di antaranya masih dipakai dan akan dikeluarkan dari tata letak${used.some((item) => item.on_air) ? ' serta tayangan TV' : ''}.` : ''} File dihapus permanen dari server.`))) return;
		busy = true; libraryProblem = ''; libraryMessage = '';
		let done = 0;
		try { for (const item of items) { await deleteOne(item); done++; } libraryMessage = `${done} konten dihapus dari pustaka.`; }
		catch { libraryProblem = `${done} dari ${items.length} konten terhapus; sisanya belum dapat dipastikan. Muat ulang untuk memeriksa.`; }
		finally { await load(used.length > 0).catch(() => {}); busy = false; }
	}
	onMount(() => {
		try {
			const saved = sessionStorage.getItem(pendingKey);
			if (saved) {
				const value = JSON.parse(saved);
				// Requests saved before images were allowed have no type and are MP4.
				value.type ??= 'video/mp4';
				const kind = types[value.type];
				if (!kind || typeof value.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.id) || typeof value.name !== 'string' || !value.name.trim() || value.name.length > 200 || !Number.isSafeInteger(value.size) || value.size < 1 || value.size > limits[kind]) throw new Error();
				pending = value;
			}
		} catch { storageError = true; uploadProblem = 'Permintaan tersimpan tidak dapat dibaca. Hubungi administrator.'; }
		void load().then(() => settle());
	});
</script>
{#snippet diagram(layout: { template: LayoutKind; areas?: Zone[] | null; orientation?: Orientation })}
	<span class="mini" class:portrait={layout.orientation === 'portrait'} aria-hidden="true">{#each areasOf(layout) as box, index (index)}<span style={`left:${box.x}%;top:${box.y}%;width:${box.w}%;height:${box.h}%`}></span>{/each}</span>
{/snippet}
{#snippet thumb(item: { id: string; kind: ItemKind; source: 'file' | 'link'; url: string | null }, className: string)}
	{#if item.source === 'link'}
		{@const picture = linkThumbnail(item.kind as LinkKind, item.url ?? '')}
		{#if picture}<img class={className} src={picture} alt="" loading="lazy" referrerpolicy="no-referrer" />
		{:else}<span class={`${className} link-tile`}>{linkLabels[item.kind as LinkKind]}</span>{/if}
	{:else if item.kind === 'image'}<img class={className} src={`/api/portrait-video/${item.id}`} alt="" loading="lazy" />
	{:else}<!-- svelte-ignore a11y_media_has_caption: A silent thumbnail; the library holds the playable preview. -->
	<video class={className} preload="metadata" muted poster={logo} src={`/api/portrait-video/${item.id}#t=0.5`}></video>{/if}
{/snippet}
<svelte:head><title>Konten TV | Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main data-unsaved={Boolean(selected || pending || changed)}><section class="admin-workspace">
	<h1>Konten TV</h1><p>Unggah video MP4 (maksimal 50 MB) atau gambar JPG, PNG, WebP (maksimal 10 MB), atau tambahkan link YouTube, Vimeo, TikTok dan link langsung ke pustaka, susun tata letak untuk TV mendatar atau tegak dengan templat atau zona buatan sendiri, lalu terbitkan. Setiap zona memutar kontennya bergantian: video sampai selesai, gambar dan YouTube/Vimeo sesuai durasinya.</p>
	<div class="page-grid">
		<div class="page-panel upload-panel"><h2>Unggah konten</h2>{#if checking}<p class="notice" role="status">Memeriksa unggahan {pending?.name} di server…</p>{:else if pending}<p class="notice">Unggahan {pending.name} belum dapat dipastikan tersimpan. Tekan "Periksa lagi" untuk menanyakannya ke server.</p>{/if}
			<div class="picker">
				<input bind:this={fileInput} id="video-file" class="visually-hidden" type="file" accept="video/mp4,image/jpeg,image/png,image/webp" disabled={busy || storageError} aria-describedby="video-file-info" onchange={(e) => choose(e.currentTarget.files?.[0] ?? null)} />
				<label for="video-file" class="pick" class:disabled={busy || storageError}>{selected ? 'Ganti file' : 'Pilih file'}</label>
				<p class="chosen" id="video-file-info">{#if selected}<strong>{selected.name}</strong>, {size(selected.size)}{:else}Belum ada file dipilih. Video MP4 maksimal 50&nbsp;MB, gambar JPG, PNG atau WebP maksimal 10&nbsp;MB.{/if}</p>
			</div>
			{#if uploading}<div class="progress"><progress max="100" value={progress} aria-label="Kemajuan unggah"></progress><span aria-live="polite">Mengunggah… {progress}%</span></div>{/if}
			<div class="actions"><button onclick={upload} disabled={!selected || busy || storageError}>{uploading ? 'Mengunggah…' : pending ? 'Coba unggah lagi' : 'Unggah ke pustaka'}</button>
			{#if pending && !checking}<button class="secondary" onclick={settle} disabled={busy || storageError}>Periksa lagi</button>{/if}</div>
			{#if uploadProblem}<p role="alert" class="error">{uploadProblem}</p>{/if}{#if uploadMessage}<p role="status" class="success">{uploadMessage}</p>{/if}
			<form class="link-form" onsubmit={(event) => { event.preventDefault(); void addLink(); }}>
				<h3>Tambah dari link</h3>
				<p class="link-help" id="link-help">YouTube, Vimeo, TikTok, atau link langsung https ke gambar (.jpg, .png, .webp) atau video (.mp4). File tidak diunduh; TV memuatnya dari internet.</p>
				<label>Link<input type="url" inputmode="url" autocomplete="off" spellcheck="false" maxlength="2000" bind:value={linkUrl} placeholder="https://www.youtube.com/watch?v=…" aria-describedby="link-help link-read" aria-invalid={Boolean(linkUrl.trim() && !link)} oninput={() => { linkProblem = ''; linkMessage = ''; }} /></label>
				<p class="link-read" id="link-read" aria-live="polite">{#if link}Terbaca: <strong>{linkLabels[link.kind]}</strong>{link.kind === 'youtube' || link.kind === 'vimeo' || link.kind === 'tiktok' ? ', tampil sesuai durasi yang diatur' : ''}{:else if social === 'TikTok'}Link TikTok ini belum dikenali. Gunakan alamat video lengkap (tiktok.com/@akun/video/…). Link pendek vm.tiktok.com atau vt.tiktok.com: buka dulu di browser, lalu salin alamat lengkapnya.{:else if social}Link {social} tidak dapat diputar otomatis di TV. Unggah file video aslinya (MP4) lewat "Pilih file" di atas.{:else if linkUrl.trim()}Link belum dikenali. Gunakan link YouTube, Vimeo, TikTok, atau link langsung https yang berakhiran .jpg, .png, .webp atau .mp4.{/if}</p>
				<label>Judul <span class="optional">(opsional)</span><input maxlength="200" bind:value={linkTitle} placeholder={link?.title ?? 'Contoh: Promo cincin Desember'} /></label>
				<div class="actions"><button disabled={!link || busy}>Tambah link ke pustaka</button></div>
				{#if linkProblem}<p role="alert" class="error">{linkProblem}</p>{/if}{#if linkMessage}<p role="status" class="success">{linkMessage}</p>{/if}
			</form>
		</div>
		<div class="page-panel status-panel">
			<div class="panel-heading"><div><h2>Tayangan TV</h2><p>TV memeriksa perubahan setiap 10 detik.</p></div><button class="secondary" onclick={() => load()} disabled={loading || busy}>Muat ulang</button></div>
			{#if publication}
				<div class="on-air" class:paused={publication.paused && !airEmpty} class:idle={!publication.version || airEmpty}>
					<div><span class="live">{airEmpty ? 'Tidak ada konten tayang' : publication.paused ? 'Tayangan dijeda' : publication.version ? 'Sedang tayang di TV' : 'Belum pernah diterbitkan'}</span>
					{#if airEmpty}
						<span class="current">{@render diagram(publication)}<strong>TV menampilkan logo Safar Gold</strong></span>
						<span>Tata letak {publication.layout_name ?? 'terbit'} {airGone ? 'sudah dihapus' : 'tidak berisi konten aktif'}. Tambahkan konten ke tata letak, simpan, lalu terbitkan.</span>
					{:else if publication.version}
						<span class="current">{@render diagram(publication)}<strong>{publication.paused ? 'TV menampilkan logo Safar Gold' : publication.layout_name ?? 'Tata letak terbit'}</strong></span>
						<span>{layoutLabel(publication)}{#if publication.published_at}, diubah {moment(publication.published_at)}{/if}</span>
					{:else}<span>Simpan tata letak, lalu terbitkan ke TV.</span>{/if}</div>
					{#if publication.version && !airEmpty}<button class="secondary" onclick={togglePause} disabled={busy || !ready}>{publication.paused ? 'Lanjutkan tayangan' : 'Jeda tayangan'}</button>{/if}
				</div>
			{/if}
			{#if statusProblem}<p role="alert" class="error">{statusProblem}</p>{/if}{#if statusMessage}<p role="status" class="success">{statusMessage}</p>{/if}
		</div>
	</div>

	<div class="page-panel layouts-panel">
		<div class="panel-heading"><div><h2>Tata letak</h2><p>Simpan hingga {maxLayouts} tata letak; satu yang terbit tampil di TV. Pilih templat lalu ubah zonanya sesuai kebutuhan, hingga {maxZones} zona. Setiap zona maksimal {maxItemsPerZone} konten, dan video hanya di {maxVideoZones} zona agar TV tetap lancar.</p></div>
			<button class="secondary" onclick={create} disabled={busy || !ready || layouts.length >= maxLayouts}>Tata letak baru</button></div>
		{#if editorProblem}<p role="alert" class="error">{editorProblem}</p>{/if}{#if editorMessage}<p role="status" class="success">{editorMessage}</p>{/if}
		{#if loading && !ready}<p>Memuat tata letak…</p>{:else if ready}
			{#if layouts.length || (draft && !saved)}
			<ul class="layout-list">
				{#each layouts as layout (layout.id)}<li><button class="secondary layout-card" aria-pressed={draft?.id === layout.id} onclick={() => open(layout)}>
					{@render diagram(layout)}<span class="layout-text"><strong>{layout.name}</strong><span>{layoutLabel(layout)}</span></span>
					{#if publication?.layout_id === layout.id}<span class="pill" class:muted={publication.paused || airEmpty}>{airEmpty ? 'Kosong di TV' : publication.paused ? 'Dijeda' : 'Tayang'}</span>{/if}</button></li>{/each}
				{#if draft && !saved}<li><button class="secondary layout-card" aria-pressed="true">{@render diagram(draft)}<span class="layout-text"><strong>{draft.name || 'Tanpa nama'}</strong><span>Baru, belum disimpan</span></span></button></li>{/if}
			</ul>
			{/if}
			{#if layouts.length >= maxLayouts}<p class="hint">Sudah ada {maxLayouts} tata letak, batas maksimal. Hapus salah satu untuk membuat yang baru.</p>{/if}
			{#if !draft}<p class="empty">Belum ada tata letak. Buat tata letak baru untuk mulai menyusun tayangan.</p>{:else}
			<div class="editor">
				<div class="settings">
					<label class="name">Nama tata letak<input maxlength="60" bind:value={draft.name} aria-invalid={!draft.name.trim()} /></label>
					<fieldset class="orientation"><legend>Orientasi layar</legend>
						{#each orientations as entry (entry.id)}<label><input type="radio" name="orientation" value={entry.id} checked={draft.orientation === entry.id} onchange={() => { if (draft) draft.orientation = entry.id; }} />{entry.label}</label>{/each}
					</fieldset>
					<fieldset class="templates"><legend>Templat</legend>
						{#each templates as entry (entry.id)}<label class="template-option"><input type="radio" name="template" value={entry.id} checked={draft.template === entry.id} onchange={() => pick(entry.id)} />{@render diagram({ template: entry.id, orientation: draft.orientation })}<span>{entry.label}<small>{entry.zones.length} zona</small></span></label>{/each}
						{#if draft.template === 'custom'}<p class="custom-note">Kustom: {draft.areas.length} zona diatur sendiri. Memilih templat mengganti susunan zona.</p>{/if}
					</fieldset>
				</div>
				<div class="preview-wrap">
					<p class="preview-title">Pratinjau layar TV <span>pilih zona sebagai tujuan pustaka; seret untuk menggeser, tarik sudutnya untuk mengubah ukuran</span></p>
					<div class="preview" class:portrait={draft.orientation === 'portrait'} bind:this={previewBox}>
						{#each boxes as box, zone (zone)}<button class="secondary preview-zone" class:target={goal === zone} style={`left:${box.x}%;top:${box.y}%;width:${box.w}%;height:${box.h}%`} aria-pressed={goal === zone} onclick={() => { target = zone; }}
							onpointerdown={(event) => startGesture(event, zone, 'move')} onpointermove={moveGesture} onpointerup={endGesture} onpointercancel={endGesture}
							aria-label={`Zona ${zone + 1}, ${draft.zones[zone].length} konten${goal === zone ? ', zona tujuan' : ''}`}>
							{#if draft.zones[zone][0]}{@render thumb(draft.zones[zone][0], 'zone-thumb')}{/if}
							<span class="zone-label"><strong>Zona {zone + 1}</strong><span>{draft.zones[zone].length} konten</span></span>
							{#if goal === zone}<span class="resize" aria-hidden="true" onpointerdown={(event) => startGesture(event, zone, 'resize')} onpointermove={moveGesture} onpointerup={endGesture} onpointercancel={endGesture}></span>{/if}</button>{/each}
					</div>
					{#if boxes[goal]}
					<fieldset class="zone-tools"><legend>Atur zona {goal + 1}</legend>
						<div class="zone-fields">{#each [['x', 'Kiri'], ['y', 'Atas'], ['w', 'Lebar'], ['h', 'Tinggi']] as [key, label] (key)}<label>{label}<span><input type="number" min={key === 'w' || key === 'h' ? minZone : 0} max={key === 'w' || key === 'h' ? 100 : 100 - minZone} step="1" inputmode="numeric" value={boxes[goal][key as keyof Zone]}
							onchange={(event) => setArea(goal, key as keyof Zone, Number(event.currentTarget.value))} aria-label={`${label} zona ${goal + 1} dalam persen`} />%</span></label>{/each}</div>
						<div class="zone-buttons">
							<button class="secondary small" onclick={() => split(goal, true)} disabled={busy || boxes.length >= maxZones}>Bagi kiri-kanan</button>
							<button class="secondary small" onclick={() => split(goal, false)} disabled={busy || boxes.length >= maxZones}>Bagi atas-bawah</button>
							<button class="secondary small danger" onclick={() => removeZone(goal)} disabled={busy || boxes.length <= 1}>Hapus zona</button>
						</div>
						<p class="zone-size">{zonePixels(boxes[goal], draft.orientation)} di layar {draft.orientation === 'portrait' ? 'tegak' : 'mendatar'}. {boxes.length}/{maxZones} zona.</p>
					</fieldset>
					{/if}
				</div>
			</div>
			<div class="zones">
				{#each draft.zones as items, zone (zone)}
				<section class="zone" class:target={goal === zone} aria-labelledby={`zone-${zone}`}>
					<div class="zone-head"><h3 id={`zone-${zone}`}>Zona {zone + 1}</h3><span>{zonePixels(boxes[zone], draft.orientation)}, {items.length}/{maxItemsPerZone} konten</span>
						{#if goal !== zone}<button class="secondary small" onclick={() => { target = zone; }}>Jadikan tujuan</button>{:else}<span class="pill">Tujuan pustaka</span>{/if}</div>
					<ol class="playlist" ondragover={(event) => dragOver(event, zone, items.length)} ondrop={(event) => { event.preventDefault(); drop(zone, over?.zone === zone ? over.index : items.length); }}>
						{#each items as item, index (`${item.id}:${index}`)}
						<li class:off={!item.enabled} class:dragging={dragging && 'zone' in dragging && dragging.zone === zone && dragging.index === index} class:over={over?.zone === zone && over.index === index} draggable="true"
							ondragstart={(event) => { dragging = { zone, index }; event.dataTransfer?.setData('text/plain', item.id); }}
							ondragover={(event) => { event.stopPropagation(); dragOver(event, zone, index); }} ondrop={(event) => { event.preventDefault(); event.stopPropagation(); drop(zone, index); }} ondragend={() => { dragging = null; over = null; }}>
							<span class="grip" aria-hidden="true"><svg viewBox="0 0 12 20" width="12" height="20"><g fill="currentColor"><circle cx="3" cy="4" r="1.6"/><circle cx="9" cy="4" r="1.6"/><circle cx="3" cy="10" r="1.6"/><circle cx="9" cy="10" r="1.6"/><circle cx="3" cy="16" r="1.6"/><circle cx="9" cy="16" r="1.6"/></g></svg></span>
							<span class="order">{index + 1}</span>
							{@render thumb(item, 'thumb')}
							<div class="item-text"><strong title={item.filename}>{item.filename}</strong><span class="meta">{kindLabel(item)}{playNote(item)}</span></div>
							<div class="item-controls">
								{#if durationRange(item.kind)}<label class="duration">Durasi<span><input type="number" min="5" max={durationRange(item.kind)?.[1]} step="1" inputmode="numeric" value={item.duration ?? ''} aria-invalid={!durationOk(item)}
									oninput={(event) => { const value = event.currentTarget.value; if (draft) draft.zones[zone][index].duration = value === '' ? null : Number(value); }} aria-label={`Durasi ${item.filename} dalam detik`} />detik</span></label>{/if}
								<label class="toggle"><input type="checkbox" bind:checked={draft.zones[zone][index].enabled} aria-label={`Tampilkan ${item.filename}`} />Tampil</label>
								{#if draft.zones.length > 1}<label class="move-zone">Zona<select value={zone} aria-label={`Pindahkan ${item.filename} ke zona`} onchange={(event) => move(zone, index, Number(event.currentTarget.value), Infinity)}>
									{#each draft.zones as _, option (option)}<option value={option}>{option + 1}</option>{/each}</select></label>{/if}
								<span class="moves">
									<button class="secondary icon" onclick={() => move(zone, index, zone, index - 1)} disabled={index === 0} aria-label={`Naikkan ${item.filename}`}><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M5 12l5-5 5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
									<button class="secondary icon" onclick={() => move(zone, index, zone, index + 1)} disabled={index === items.length - 1} aria-label={`Turunkan ${item.filename}`}><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M5 8l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
								</span>
								<button class="secondary small" onclick={() => { if (draft) draft.zones[zone] = draft.zones[zone].filter((_, i) => i !== index); }} aria-label={`Keluarkan ${item.filename} dari zona ${zone + 1}`}>Keluarkan</button>
							</div>
						</li>{/each}
						<li class="drop-end" class:over={over?.zone === zone && over.index === items.length} aria-hidden={items.length > 0}>{items.length ? 'Seret ke sini untuk menaruh di akhir zona' : 'Zona kosong. Seret konten ke sini, atau jadikan tujuan lalu tekan "Tambah ke zona" di pustaka. TV menampilkan logo di zona kosong.'}</li>
					</ol>
				</section>{/each}
			</div>
			{#if problems.length}<ul class="field-error" role="alert">{#each problems as text (text)}<li>{text}</li>{/each}</ul>{/if}
			{#if emptyZones.length && !problems.length}<p class="hint">Zona {emptyZones.join(', ')} kosong; TV menampilkan logo di sana.</p>{/if}
			{#if newer && !changed}<p class="hint">Versi tersimpan ini belum tayang. Terbitkan ke TV agar perubahan tampil.</p>{/if}
			<div class="actions publish">
				<button onclick={save} disabled={busy || !changed || problems.length > 0}>Simpan tata letak</button>
				<button class="secondary" onclick={publish} disabled={busy || changed || !saved}>{publication?.layout_id === draft.id && !newer ? 'Terbitkan ulang ke TV' : 'Terbitkan ke TV'}</button>
				{#if changed && saved}<button class="secondary" onclick={() => { if (saved) draft = copy(saved); clearEditor(); }} disabled={busy}>Batalkan perubahan</button>{/if}
				<button class="secondary danger" onclick={removeLayout} disabled={busy}>Hapus tata letak</button>
				{#if changed}<span class="unsaved">Ada perubahan yang belum disimpan.</span>{/if}
			</div>
			{/if}
		{/if}
	</div>

	<div class="page-panel library-panel">
		<div class="panel-heading"><div><h2>Pustaka</h2><p>Seret kartu ke zona, atau tekan "Tambah ke zona". Konten yang masih dipakai tetap dapat dihapus; konten itu dikeluarkan dulu dari tata letak dan tayangan.</p></div></div>
		{#if libraryProblem}<p role="alert" class="error">{libraryProblem}</p>{/if}{#if libraryMessage}<p role="status" class="success">{libraryMessage}</p>{/if}
		{#if loading && !ready}<p>Memuat pustaka…</p>{:else if ready && !media.length}<p class="empty">Pustaka masih kosong. Unggah video atau gambar di atas.</p>{:else if ready}
		<div class="library-tools">
			<label>Jenis<select bind:value={libraryKind}><option value="">Semua</option><option value="video">Video</option><option value="image">Gambar</option><option value="link">Link</option></select></label>
			<label>Cari nama<input type="search" bind:value={librarySearch} placeholder="Nama konten" /></label>
			<label class="toggle"><input type="checkbox" bind:checked={unusedOnly} />Hanya yang tidak terpakai</label>
			<span class="bulk">{#if chosen.length}<span>{chosen.length} dipilih</span><button class="secondary small" onclick={() => { chosen = []; }} disabled={busy}>Batal pilih</button>{/if}
				<button class="secondary small danger" onclick={removeChosen} disabled={busy || !chosen.length}>Hapus terpilih</button></span>
		</div>
		{#if !shownMedia.length}<p class="empty">Tidak ada konten yang cocok dengan filter.</p>{/if}
		<ul class="media">{#each shownMedia as item (item.id)}<li class:active={item.on_air} draggable={Boolean(draft)} ondragstart={(event) => { dragging = { media: item.id }; event.dataTransfer?.setData('text/plain', item.id); }} ondragend={() => { dragging = null; over = null; }}>
			{#if item.source === 'link' && item.kind === 'video'}<!-- svelte-ignore a11y_media_has_caption: Captions are provided in the linked content when available. -->
			<video controls preload="metadata" poster={logo} src={item.url} aria-label={`Pratinjau ${item.filename}`}></video>
			{:else if item.source === 'link'}{@render thumb(item, 'preview')}
			{:else if item.kind === 'image'}<img src={`/api/portrait-video/${item.id}`} alt={`Pratinjau ${item.filename}`} loading="lazy" />
			{:else}<!-- svelte-ignore a11y_media_has_caption: Captions are provided in the uploaded content when available. -->
			<video controls preload="metadata" poster={logo} src={`/api/portrait-video/${item.id}`} aria-label={`Pratinjau ${item.filename}`}></video>{/if}
			<label class="pick-item"><input type="checkbox" checked={chosen.includes(item.id)} onchange={(event) => { chosen = event.currentTarget.checked ? [...chosen, item.id] : chosen.filter((id) => id !== item.id); }} aria-label={`Pilih ${item.filename}`} /><h3 title={item.filename}>{item.filename}</h3></label>
			<p class="meta">{kindLabel(item)}, {item.source === 'link' ? host(item.url) : size(item.size_bytes ?? 0)}{#if day(item.uploaded_at)}, {day(item.uploaded_at)}{/if}</p>
			{#if item.source === 'link' && item.url}<a class="source" href={item.url} target="_blank" rel="noopener noreferrer">Buka link<span class="visually-hidden">{' '}{item.filename} di tab baru</span></a>{/if}
			{#if item.on_air}<span class="pill">Sedang tayang</span>{/if}
			{#if item.layouts.length}<p class="used" title={item.layouts.join(', ')}>Dipakai di {item.layouts.join(', ')}</p>{/if}
			<div class="card-actions">
				{#if draft}<button onclick={() => add(item)} disabled={busy || draft.zones[goal].length >= maxItemsPerZone} aria-label={`Tambahkan ${item.filename} ke zona ${goal + 1}`}>Tambah ke zona {goal + 1}</button>{/if}
				<button class="secondary danger" onclick={() => remove(item)} disabled={busy} aria-label={`Hapus ${item.filename} dari pustaka`}>Hapus</button>
			</div>
		</li>{/each}</ul>
		{/if}
	</div>
</section></main>
<style>
	:global(body) { margin: 0; background: var(--video-paper); color: var(--video-ink); font-family: 'Safar Manrope', system-ui, sans-serif; }
	section { max-width: 1240px; padding: 40px clamp(20px,4vw,48px); } h1, h2 { font-family: 'Safar Playfair', Georgia, serif; text-wrap: balance; } p { line-height: 1.5; color: var(--video-muted); }
	button { min-height: 44px; padding: 12px 16px; background: var(--video-gold); border: 1px solid var(--video-focus); border-radius: 8px; color: var(--video-ink); font: inherit; cursor: pointer; } button:disabled { opacity: .55; cursor: not-allowed; } button:active { opacity: .8; }
	button:focus-visible, input:focus-visible, select:focus-visible { outline: 3px solid var(--video-focus); outline-offset: 3px; } .secondary { background: var(--video-surface); }
	.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
	/* The file picker reads in Indonesian: a bordered button like the ivory secondary controls, then the chosen file. */
	.picker { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin: 16px 0; }
	.pick { display: inline-flex; align-items: center; min-height: 44px; padding: 8px 16px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fffdf6; color: #202b3a; font-weight: 650; cursor: pointer; }
	.pick:hover:not(.disabled) { background: #f5efe2; }
	.pick.disabled { opacity: .55; cursor: not-allowed; }
	input:focus-visible + .pick { outline: 3px solid var(--video-focus); outline-offset: 3px; }
	.chosen { flex: 1 1 14rem; min-width: 0; margin: 0; overflow-wrap: anywhere; }
	.chosen strong { color: var(--video-ink); }
	.actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
	.progress { display: grid; gap: 6px; margin: 0 0 12px; color: #202b3a; font-weight: 650; font-variant-numeric: tabular-nums; }
	progress { width: 100%; height: 10px; accent-color: #c89116; }
	.notice { padding: 12px 14px; border: 1px solid #e2c873; border-radius: 8px; background: #fdf6e3; color: #4a3a12; }
	.error.error, .success.success { margin: 12px 0 0; padding: 12px 14px; border-radius: 8px; }
	.error.error { border: 1px solid #dca8a8; color: var(--video-error); background: #fff7f7; }
	.success.success { border: 1px solid #a9c5ab; color: #28542e; background: #f4fbf4; }
	.status-panel .success, .status-panel .error, .layouts-panel .success, .layouts-panel .error, .library-panel .success, .library-panel .error { margin: 0 0 16px; }
	/* Template diagrams: the screen in 16:9 with its zones, drawn the same everywhere they appear. */
	.mini { position: relative; flex: none; display: block; width: 56px; aspect-ratio: 16 / 9; border-radius: 4px; background: #2a241c; overflow: hidden; }
	.mini span { position: absolute; box-sizing: border-box; border: 1.5px solid #2a241c; border-radius: 3px; background: #d9b65a; }
	.mini.portrait { width: 32px; aspect-ratio: 9 / 16; }
	/* Status of the screen: green while on air, amber while paused, neutral before the first publish. */
	.on-air { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 16px; margin-bottom: 16px; padding: 14px 16px; border: 1px solid #a9c5ab; border-radius: 12px; background: #f4fbf4; }
	.on-air > div { display: grid; gap: 4px; min-width: 0; }
	.on-air strong { color: var(--video-ink); }
	.on-air span:not(.live) { color: #3d5a40; font-size: .875rem; }
	.on-air .current { display: flex; align-items: center; gap: 10px; }
	.on-air.paused { border-color: #e2c873; background: #fdf6e3; }
	.on-air.paused span:not(.live) { color: #4a3a12; }
	.on-air.idle { border-color: var(--video-border); background: var(--video-surface); }
	.on-air.idle span:not(.live) { color: var(--video-muted); }
	.live { color: #22543a; font-size: .75rem; font-weight: 800; letter-spacing: .04em; text-transform: uppercase; }
	.on-air.paused .live { color: #6b4f1d; } .on-air.idle .live { color: var(--video-muted); }
	/* Saved layouts as selectable cards; the open one is outlined in gold. */
	.layouts-panel { margin-top: 24px; container: layouts / inline-size; }
	.layout-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 10px; margin: 0 0 20px; padding: 0; list-style: none; }
	.layout-card { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 64px; padding: 10px 12px; border: 1px solid var(--video-border); background: var(--video-surface); text-align: left; }
	.layout-list .layout-card.secondary[aria-pressed='true'] { border-color: var(--video-focus); box-shadow: 0 0 0 2px var(--video-focus) inset; background: #fffaf0; }
	.layout-text { display: grid; gap: 2px; flex: 1; min-width: 0; }
	.layout-text strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.layout-text span { color: var(--video-muted); font-size: .8125rem; }
	/* Editor: name and template on the left, the screen preview on the right; stacked on narrow panels. */
	.editor { display: grid; gap: 20px; margin-bottom: 20px; }
	@container layouts (min-width: 860px) { .editor { grid-template-columns: minmax(300px, .9fr) minmax(0, 1.1fr); align-items: start; } }
	.settings { display: grid; gap: 16px; }
	.name { display: grid; gap: 6px; font-weight: 650; }
	.name input { min-height: 44px; padding: 8px 12px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fff; font: inherit; }
	.name input[aria-invalid='true'] { border-color: var(--video-error); }
	.settings { container: settings / inline-size; }
	.templates { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; margin: 0; padding: 0; border: 0; }
	@container settings (min-width: 380px) { .templates { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
	.templates legend { margin-bottom: 6px; padding: 0; font-weight: 650; }
	.template-option { position: relative; display: flex; align-items: center; gap: 10px; min-height: 56px; padding: 8px 10px; border: 1px solid var(--video-border); border-radius: 10px; background: var(--video-surface); cursor: pointer; }
	.template-option input { position: absolute; opacity: 0; pointer-events: none; }
	.template-option:has(input:checked) { border-color: var(--video-focus); box-shadow: 0 0 0 2px var(--video-focus) inset; background: #fffaf0; }
	.template-option:has(input:focus-visible) { outline: 3px solid var(--video-focus); outline-offset: 2px; }
	.template-option > span:last-child { display: grid; font-size: .875rem; font-weight: 650; }
	.template-option small { color: var(--video-muted); font-size: .75rem; font-weight: 500; }
	.preview-title { margin: 0 0 8px; color: var(--video-ink); font-weight: 650; }
	.preview-title span { display: block; color: var(--video-muted); font-size: .8125rem; font-weight: 500; }
	.preview { position: relative; aspect-ratio: 16 / 9; border-radius: 10px; background: var(--video-dark); overflow: hidden; touch-action: none; user-select: none; }
	.preview.portrait { aspect-ratio: 9 / 16; max-height: 560px; margin-inline: auto; }
	.preview-zone .resize { position: absolute; right: 0; bottom: 0; width: 18px; height: 18px; background: #e2b84a; border-top-left-radius: 6px; cursor: nwse-resize; }
	.preview-zone { cursor: move; }
	/* Zone tools: the target zone by number, split or remove. */
	.zone-tools { margin: 12px 0 0; padding: 12px; border: 1px solid var(--video-border); border-radius: 8px; }
	.zone-tools legend { padding: 0 4px; font-weight: 650; }
	.zone-fields { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
	.zone-fields label { display: grid; gap: 4px; font-size: .8125rem; font-weight: 650; }
	.zone-fields span { display: flex; align-items: center; gap: 4px; }
	.zone-fields input { width: 100%; min-width: 0; min-height: 40px; box-sizing: border-box; padding: 6px 8px; border: 1px solid var(--video-border); border-radius: 6px; font: inherit; }
	.zone-buttons { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
	.zone-size, .custom-note { margin: 8px 0 0; font-size: .8125rem; }
	.orientation { display: flex; flex-wrap: wrap; gap: 8px 16px; margin: 0 0 16px; padding: 0; border: 0; }
	.orientation legend { margin-bottom: 6px; padding: 0; font-weight: 650; }
	.orientation label { display: flex; align-items: center; gap: 8px; min-height: 44px; }
	/* Library tools: filters and the selection for deleting several at once. */
	.library-tools { display: flex; flex-wrap: wrap; align-items: end; gap: 12px 16px; margin: 0 0 16px; }
	.library-tools > label:not(.toggle) { display: grid; gap: 4px; font-size: .8125rem; font-weight: 650; }
	.library-tools select, .library-tools input[type="search"] { min-height: 44px; padding: 8px 10px; border: 1px solid var(--video-border); border-radius: 8px; background: var(--video-surface); font: inherit; }
	.library-tools .toggle { min-height: 44px; }
	.bulk { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-left: auto; }
	.pick-item { display: flex; align-items: flex-start; gap: 8px; min-width: 0; }
	.pick-item h3 { min-width: 0; }
	.pick-item input { flex: none; width: 20px; height: 20px; margin: 2px 0 0; }
	/* Zones stay dark like the screen itself (the workspace styles every button light or gold, hence the stronger selector). */
	.preview .preview-zone.secondary, .preview .preview-zone.secondary:hover:not(:disabled) { border: 2px solid var(--video-dark); background: #2a241c; color: #f8f6f0; }
	.preview .preview-zone.secondary.target { border-color: #e2b84a; }
	.preview-zone { position: absolute; box-sizing: border-box; display: grid; place-items: end start; min-height: 0; padding: 0; border: 2px solid var(--video-dark); border-radius: 6px; background: #2a241c; overflow: hidden; }
	.zone-thumb { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: .7; }
	.zone-label { position: relative; display: grid; margin: 6px; padding: 4px 8px; border-radius: 6px; background: rgba(23, 19, 15, .78); color: #f8f6f0; font-size: .75rem; text-align: left; }
	.zone-label span { color: #d8d2c4; }
	.preview-zone.target .zone-label { background: #e2b84a; color: #17130f; } .preview-zone.target .zone-label span { color: #3a2c0c; }
	/* Zone lists: rows as in the playlist; the zone chosen as the library target is outlined. */
	.zones { display: grid; gap: 16px; }
	.zone { padding: 14px; border: 1px solid var(--video-border); border-radius: 12px; background: #fffdf8; container: zone / inline-size; }
	.zone.target { border-color: #d9b65a; }
	.zone-head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; margin-bottom: 10px; }
	.zone-head h3 { margin: 0; font-size: 1rem; }
	.zone-head > span:not(.pill) { flex: 1; color: var(--video-muted); font-size: .8125rem; font-variant-numeric: tabular-nums; }
	.playlist { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
	.playlist li:not(.drop-end) { display: grid; grid-template-columns: auto auto 96px minmax(0, 1fr); align-items: center; gap: 10px 12px; padding: 10px 12px; border: 1px solid var(--video-border); border-radius: 12px; background: var(--video-surface); cursor: grab; }
	.playlist li.dragging { opacity: .5; }
	.playlist li.over { border-color: var(--video-focus); box-shadow: 0 -3px 0 var(--video-focus) inset; }
	.playlist li.off .thumb, .playlist li.off .item-text { opacity: .5; }
	.drop-end { padding: 10px 12px; border: 1px dashed #cfc6b2; border-radius: 10px; color: var(--video-muted); font-size: .8125rem; }
	.drop-end.over { border-color: var(--video-focus); background: #fffaf0; color: var(--video-ink); }
	.grip { color: #8a8476; display: flex; }
	.order { min-width: 1.5em; color: var(--video-muted); font-weight: 700; font-variant-numeric: tabular-nums; text-align: right; }
	.thumb { display: block; width: 96px; aspect-ratio: 16 / 9; object-fit: cover; border-radius: 6px; background: var(--video-dark); }
	.item-text { display: grid; gap: 2px; min-width: 0; }
	.item-text strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.item-controls { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; }
	@container zone (min-width: 760px) { .playlist li:not(.drop-end) { grid-template-columns: auto auto 96px minmax(0, 1fr) auto; } .item-controls { grid-column: auto; justify-content: flex-end; } }
	.duration, .move-zone { display: flex; align-items: center; gap: 6px; font-size: .875rem; font-weight: 650; }
	.duration span { display: flex; align-items: center; gap: 6px; color: var(--video-muted); font-weight: 500; }
	.duration input { width: 4.5em; min-height: 40px; padding: 6px 8px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fff; font: inherit; font-variant-numeric: tabular-nums; }
	.duration input[aria-invalid='true'] { border-color: var(--video-error); }
	.move-zone select { min-height: 40px; padding: 6px 8px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fff; font: inherit; }
	.toggle { display: flex; align-items: center; gap: 6px; min-height: 40px; font-size: .875rem; font-weight: 650; cursor: pointer; }
	.toggle input { width: 18px; height: 18px; accent-color: #9b7110; }
	.moves { display: flex; gap: 4px; }
	.icon { display: grid; place-items: center; width: 40px; min-height: 40px; padding: 0; }
	.small { min-height: 40px; padding: 8px 12px; font-size: .875rem; }
	.field-error { margin: 16px 0 0; padding: 0 0 0 1.2em; color: var(--video-error); font-weight: 650; }
	.publish { margin-top: 16px; }
	.unsaved { color: #6b4f1d; font-size: .875rem; font-weight: 650; }
	.danger { color: var(--video-error); border-color: #dca8a8; }
	.empty { margin: 0 0 16px; }
	.hint { margin: 12px 0 0; font-size: .875rem; }
	/* The library sits under the editor, full width: 16:9 previews, more per row as the panel widens. */
	.library-panel { margin-top: 24px; container: media / inline-size; }
	.media { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px 16px; margin: 0; padding: 0; list-style: none; }
	@container media (min-width: 640px) { .media { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
	@container media (min-width: 900px) { .media { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
	.media li { display: grid; align-content: start; gap: 6px; min-width: 0; }
	.media li[draggable='true'] { cursor: grab; }
	.media li.active :is(video, img) { outline: 3px solid #4f8a5b; outline-offset: 2px; }
	.media :is(video, img) { display: block; width: 100%; height: auto; aspect-ratio: 16 / 9; object-fit: contain; border-radius: 8px; background: var(--video-dark); }
	.media h3 { margin: 4px 0 0; overflow: hidden; font-size: .9375rem; text-overflow: ellipsis; white-space: nowrap; }
	.meta { margin: 0; color: var(--video-muted); font-size: .8125rem; font-variant-numeric: tabular-nums; }
	.used { margin: 0; overflow: hidden; color: #6b4f1d; font-size: .8125rem; text-overflow: ellipsis; white-space: nowrap; }
	.card-actions { display: flex; flex-wrap: wrap; gap: 6px; }
	.card-actions button { min-height: 40px; padding: 8px 12px; font-size: .875rem; }
	/* Adding a link sits under the file upload, separated by a rule. */
	.link-form { display: grid; gap: 10px; margin-top: 24px; padding-top: 20px; border-top: 1px solid var(--video-border); }
	.link-form h3 { margin: 0; font-size: 1rem; }
	.link-form p { margin: 0; }
	.link-help { font-size: .875rem; }
	.link-form label { display: grid; gap: 6px; font-weight: 650; }
	.link-form input { min-height: 44px; padding: 8px 12px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fff; font: inherit; font-weight: 400; min-width: 0; }
	.link-form input[aria-invalid='true'] { border-color: var(--video-error); }
	.optional { color: var(--video-muted); font-weight: 500; }
	.link-read { min-height: 1.5em; font-size: .875rem; }
	.link-read strong { color: var(--video-ink); }
	/* Links without a picture (Vimeo) show their service on the dark tile. */
	.link-tile { display: grid; place-items: center; aspect-ratio: 16 / 9; border-radius: 8px; background: var(--video-dark); color: #d9b65a; font-size: .8125rem; font-weight: 700; }
	.media .preview { display: block; width: 100%; height: auto; aspect-ratio: 16 / 9; object-fit: contain; border-radius: 8px; background: var(--video-dark); }
	.source { justify-self: start; color: #6b4f1d; font-size: .8125rem; font-weight: 650; text-underline-offset: 3px; }
	.source:focus-visible { outline: 3px solid var(--video-focus); outline-offset: 2px; border-radius: 2px; }
	.pill { justify-self: start; padding: 4px 10px; border-radius: 99px; background: #dcefe0; color: #22543a; font-size: .8125rem; font-weight: 700; white-space: nowrap; }
	.pill.muted { background: #f5ead0; color: #6b4f1d; }
</style>
