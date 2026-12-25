<script lang="ts" module>
	import type { Snippet } from 'svelte';
	/**
	 * How a check can get its photo from a device now (owner, 2026-12-25: the device's camera first, a manual photo when
	 * it is not there or in trouble). none: the shop has no such device; free: ask for one; busy: every unit is in use,
	 * so this desk joins the line; waiting: in line for this check; other: this CS holds or awaits a device for another
	 * check; ready: held here with its camera working; checking: held, camera not answered yet; blind: held, no camera.
	 */
	export type DeviceState = 'none' | 'free' | 'busy' | 'waiting' | 'other' | 'ready' | 'checking' | 'blind';
	export type DeviceTools = {
		state: (itemId: string, phase: string, kind: string) => DeviceState;
		use: (itemId: string, phase: string, kind: string) => Promise<void>;
		/** What the device in use (or waited for) is for, so its panel is drawn at that check; null when there is none for this session. */
		target: { itemId: string; phase: string; kind: string } | null;
		busy: string;
		/** The device in use or waited for: preview, camera check, offer and release. */
		panel: Snippet;
		/** Every unit with who holds it, one short line each. */
		status: Snippet;
		/** Asking for a kind or a certain unit, for the item and phase picked in the manual form. */
		units: Snippet;
	};
</script>

<script lang="ts">
	// Shared inspection devices for this session: who holds each one, and for the CS who holds one, the camera check,
	// the live preview and the release. The checklist draws these parts (children): the device in use sits at the check it
	// is for. Recording that check's result frees the device on the server.
	import { onMount } from 'svelte';
	import { deviceKindOf } from '../../../lib/customer-inspection';
	import CameraStream from '../../../lib/CameraStream.svelte';
	import { takeFrame, type CameraAddress } from '../../../lib/camera-pilot';

	type Reservation = { id: string; ticket_id: string; item_id: string; phase: string; desk_label: string | null; camera: 'off' | 'checking' | 'ready' | 'none'; no_camera_reason: string | null; started_at: string; cs_name: string | null; ticket_label: string; mine: boolean; token: string | null };
	type Device = { id: string; label: string; kind: 'weight' | 'water' | 'xrf'; camera: boolean; camera_url: string | null; camera_stream: string | null; reservation: Reservation | null };
	type QueueKind = { kind: string; waiting: number; units: number; held_by: string[] };
	type Place = { id: string; kind: string; item_id: string; phase: string; offered_device_id: string | null; offered_label: string | null; offer_seconds: number | null; position: number };
	export type Held = { reservationId: string; itemId: string; phase: string; kind: string; address: CameraAddress | null };
	let { ticketId, items, graphql, itemId, phase, single = false, readonly, onreserved, held = $bindable(null), children }: {
		ticketId: string; items: { id: string; description: string }[]; graphql: (query: string, variables?: Record<string, unknown>) => Promise<any>;
		itemId: string; phase: string; single?: boolean; readonly: boolean; onreserved: (use: { itemId: string; phase: string; kind: string }) => void; held?: Held | null; children: Snippet<[DeviceTools]>;
	} = $props();

	const kinds: Record<string, string> = { weight: 'Berat', water: 'Timbangan air', xrf: 'XRF' };
	const reasons: Record<string, string> = { camera_down: 'Kamera mati atau tidak tampil', network: 'Jaringan bermasalah', other: 'Lainnya' };
	const fields = 'id label kind camera camera_url camera_stream reservation { id ticket_id item_id phase desk_label camera no_camera_reason started_at cs_name ticket_label mine token }';
	let devices = $state<Device[]>([]), loaded = $state(false), loadError = $state(false);
	let busy = $state(''), message = $state(''), error = $state('');
	let checking = $state(false), cameraFailed = $state(false), reason = $state(''), reasonNote = $state('');
	let now = $state(Date.now());
	// The lines per kind (specs/modul-cs-pelanggan.md, bagian 5): ask for a kind, wait in line, take the unit offered.
	let queueKinds = $state<QueueKind[]>([]), place = $state<Place | null>(null), offerEnds = $state(0);
	const placeFields = 'id kind item_id phase offered_device_id offered_label offer_seconds position';
	const queueFields = `kinds { kind waiting units held_by } mine { ${placeFields} }`;
	const offerLeft = $derived(place?.offered_device_id ? Math.max(0, Math.ceil((offerEnds - now) / 1000)) : 0);
	const waitingFor = (kind: string) => queueKinds.find((entry) => entry.kind === kind)?.waiting ?? 0;

	const mine = $derived(devices.find((device) => device.reservation?.mine) ?? null);
	const here = $derived(mine && mine.reservation?.ticket_id === ticketId ? mine : null);
	const addressOf = (device: Device | null): CameraAddress | null => device?.camera_url && device.camera_stream && device.reservation?.token ? { base: device.camera_url, name: device.camera_stream, token: device.reservation.token } : null;
	$effect(() => {
		const r = here?.reservation;
		held = here && r ? { reservationId: r.id, itemId: r.item_id, phase: r.phase, kind: here.kind, address: r.camera === 'ready' ? addressOf(here) : null } : null;
	});
	const describe = (id: string) => items.find((item) => item.id === id)?.description ?? 'barang';
	const phaseName = (value: string) => single && value === 'initial' ? 'pemeriksaan' : value === 'initial' ? 'pemeriksaan awal' : 'validasi emas';
	const minutes = (since: string) => Math.max(0, Math.floor((now - Date.parse(since)) / 60000));

	export async function load() {
		try {
			const before = mine?.reservation ? { id: mine.reservation.id, label: mine.label } : null;
			// Logam mulia is not weighed or tested in water, so its session offers the XRF units only (and a device still held).
			devices = ((await graphql(`{ inspectionDevices { ${fields} } }`)).inspectionDevices as Device[]).filter((device) => !single || device.kind === 'xrf' || device.reservation?.mine);
			setQueue((await graphql(`{ inspectionDeviceQueue { ${queueFields} } }`)).inspectionDeviceQueue);
			loadError = false;
			if (before && !devices.some((device) => device.reservation?.id === before.id)) await explainEnd(before);
		}
		catch { loadError = true; }
		finally { loaded = true; }
	}

	// The device this CS held left the list. Saving a result or Lepas alat explain themselves; otherwise the server says
	// why it ended, so the CS is not left wondering: an administrator released it, it lapsed, or the session ended.
	async function explainEnd(before: { id: string; label: string }) {
		try {
			const end = (await graphql('query($id: ID!) { inspectionDeviceRelease(id: $id) { reason note } }', { id: before.id })).inspectionDeviceRelease;
			if (end?.reason === 'admin') message = `${before.label} dilepas admin${end.note ? `. Alasan: ${end.note}` : ''}. Pakai alat lagi bila masih diperlukan.`;
			else if (end?.reason === 'expired') message = `Pemakaian ${before.label} berakhir karena tidak aktif lebih dari 2 menit. Pakai alat lagi bila masih diperlukan.`;
			else if (end?.reason === 'session_ended') message = `Pemakaian ${before.label} berakhir karena sesi ini dialihkan, dibatalkan atau selesai.`;
		} catch { /* the list already shows the device free */ }
	}

	function setQueue(state: { kinds: QueueKind[]; mine: Place | null }) {
		now = Date.now();
		queueKinds = state.kinds.filter((entry) => !single || entry.kind === 'xrf');
		// An offer that ran out while this screen only polled (not after Ambil alat or Tidak jadi, which set busy).
		const before = place;
		if (before?.offered_device_id && !state.mine && !busy) message = `Waktu mengambil ${before.offered_label ?? 'alat'} habis; alat ditawarkan ke meja berikutnya. Minta alat lagi bila masih diperlukan.`;
		place = state.mine;
		offerEnds = place?.offer_seconds != null ? now + place.offer_seconds * 1000 : 0;
	}

	async function afterReserved(use: { itemId: string; phase: string; kind: string }, camera: string | undefined) {
		onreserved(use);
		await load();
		if (camera === 'checking') await checkCamera();
	}

	// The state of a check's device for the checklist row; the weight is read on the water scale.
	function deviceState(forItem: string, forPhase: string, check: string): DeviceState {
		const kind = deviceKindOf(check), units = devices.filter((device) => device.kind === kind);
		const r = here?.reservation;
		if (r && here!.kind === kind && r.item_id === forItem && r.phase === forPhase) return r.camera === 'ready' ? 'ready' : r.camera === 'checking' ? 'checking' : 'blind';
		if (!units.length) return 'none';
		if (place && place.kind === kind && place.item_id === forItem && place.phase === forPhase) return 'waiting';
		if (mine || place) return 'other';
		return units.some((device) => !device.reservation) && !waitingFor(kind) ? 'free' : 'busy';
	}
	const target = $derived(here?.reservation ? { itemId: here.reservation.item_id, phase: here.reservation.phase, kind: here.kind } : place ? { itemId: place.item_id, phase: place.phase, kind: place.kind } : null);

	// Asks for any unit of a kind: a free one is taken at once; otherwise this desk joins the line for that kind.
	async function request(kind: string, use = { itemId, phase }) {
		const { itemId, phase } = use;
		if (busy || readonly) return;
		if (!itemId) { error = 'Pilih barang pada formulir di bawah, lalu pilih alat.'; return; }
		busy = kind; message = ''; error = ''; cameraFailed = false;
		try {
			const result = (await graphql(`mutation($id: ID!, $kind: String!, $ticketId: ID!, $itemId: ID!, $phase: String!) { requestInspectionDevice(id: $id, kind: $kind, ticketId: $ticketId, itemId: $itemId, phase: $phase) { status reservation { camera } queue { ${placeFields} } } }`,
				{ id: crypto.randomUUID(), kind, ticketId, itemId, phase })).requestInspectionDevice;
			if (result.status === 'reserved') await afterReserved({ itemId, phase, kind }, result.reservation?.camera);
			else if (result.status === 'holding') message = 'Anda masih memakai alat lain. Lepas alat itu dulu.';
			else { await load(); message = `Semua ${kinds[kind]} sedang dipakai. Anda masuk antrean; alat yang selesai dipakai ditawarkan ke Anda sesuai urutan.`; }
		} catch { error = 'Permintaan alat belum terkirim. Coba lagi.'; await load(); }
		finally { busy = ''; }
	}

	async function claim() {
		const entry = place;
		if (!entry?.offered_device_id || busy) return;
		busy = entry.id; message = ''; error = ''; cameraFailed = false;
		try {
			const result = (await graphql('mutation($entryId: ID!, $reservationId: ID!) { claimDeviceOffer(entryId: $entryId, reservationId: $reservationId) { status reservation { camera } } }',
				{ entryId: entry.id, reservationId: crypto.randomUUID() })).claimDeviceOffer;
			if (result.status === 'reserved') await afterReserved({ itemId: entry.item_id, phase: entry.phase, kind: entry.kind }, result.reservation?.camera);
			else if (result.status === 'missed') { message = `Waktu mengambil ${entry.offered_label ?? 'alat'} habis; alat ditawarkan ke meja berikutnya. Minta alat lagi bila masih diperlukan.`; await load(); }
			else if (result.status === 'holding') message = 'Anda masih memakai alat lain. Lepas alat itu dulu.';
			else await load();
		} catch { error = 'Alat belum dapat diambil. Coba lagi.'; await load(); }
		finally { busy = ''; }
	}

	async function leave() {
		const entry = place;
		if (!entry || busy) return;
		busy = entry.id; error = '';
		try { await graphql('mutation($id: ID!) { leaveDeviceQueue(id: $id) }', { id: entry.id }); message = `Anda keluar dari antrean ${kinds[entry.kind]}.`; await load(); }
		catch { error = 'Belum dapat keluar dari antrean. Coba lagi.'; }
		finally { busy = ''; }
	}

	async function reserve(device: Device) {
		if (busy || readonly) return;
		if (!itemId) { error = 'Pilih barang pada formulir di bawah, lalu pilih Pakai alat.'; return; }
		busy = device.id; message = ''; error = ''; cameraFailed = false;
		try {
			const result = (await graphql('mutation($id: ID!, $deviceId: ID!, $ticketId: ID!, $itemId: ID!, $phase: String!) { reserveInspectionDevice(id: $id, deviceId: $deviceId, ticketId: $ticketId, itemId: $itemId, phase: $phase) { status holder { desk_label cs_name } reservation { camera } } }',
				{ id: crypto.randomUUID(), deviceId: device.id, ticketId, itemId, phase })).reserveInspectionDevice;
			if (result.status === 'busy' && waitingFor(device.kind)) message = `${device.label} sedang ditawarkan ke meja yang lebih dulu mengantre. Pilih Minta ${kinds[device.kind]} untuk ikut antrean.`;
			else if (result.status === 'busy') message = result.holder ? `${device.label} sedang dipakai ${result.holder.desk_label ?? 'meja lain'} (${result.holder.cs_name ?? 'CS lain'}). Tunggu sampai dilepas.` : `${device.label} baru saja dipakai meja lain.`;
			else if (result.status === 'holding') message = 'Anda masih memakai alat lain. Lepas alat itu dulu.';
			else if (result.status === 'reserved') await afterReserved({ itemId, phase, kind: device.kind }, result.reservation?.camera);
		} catch { error = 'Alat belum dapat dipakai. Muat ulang daftar alat dan coba lagi.'; await load(); }
		finally { busy = ''; }
	}

	// The CS screen fetches one still frame within 3 seconds; only then does the tablet get the live picture.
	async function checkCamera() {
		const address = addressOf(here);
		if (!here?.reservation || !address) return;
		checking = true; cameraFailed = false; error = '';
		try {
			await takeFrame(address, AbortSignal.timeout(3000));
			await graphql('mutation($id: ID!) { setInspectionDeviceCamera(id: $id, ready: true) }', { id: here.reservation.id });
			await load();
		} catch { cameraFailed = true; }
		finally { checking = false; }
	}

	async function withoutCamera() {
		if (!here?.reservation || !reason) { error = 'Pilih alasan tanpa kamera.'; return; }
		busy = here.id; error = '';
		try {
			await graphql('mutation($id: ID!, $reason: String, $note: String) { setInspectionDeviceCamera(id: $id, ready: false, reason: $reason, note: $note) }', { id: here.reservation.id, reason, note: reasonNote.trim() || null });
			cameraFailed = false; reason = ''; reasonNote = '';
			await load();
		} catch { error = 'Pilihan tanpa kamera belum tersimpan. Coba lagi.'; }
		finally { busy = ''; }
	}

	async function release() {
		if (!mine?.reservation) return;
		busy = mine.id; error = '';
		try { await graphql('mutation($id: ID!) { releaseInspectionDevice(id: $id) }', { id: mine.reservation.id }); message = `${mine.label} dilepas.`; cameraFailed = false; await load(); }
		catch { error = 'Alat belum dapat dilepas. Coba lagi.'; }
		finally { busy = ''; }
	}

	onMount(() => {
		void load();
		const refresh = () => { if (!document.hidden) void load(); };
		// Every 10 seconds; every 5 while waiting in line, so an offer is seen soon after a unit comes free.
		let ticks = 0;
		const poll = setInterval(() => { ticks++; if (place || ticks % 2 === 0) refresh(); }, 5000);
		// Sign of life every 30 seconds; a reservation without one for 2 minutes is freed for other desks.
		const beat = setInterval(async () => {
			const r = mine?.reservation;
			if (!r) return;
			try {
				const alive = (await graphql('mutation($id: ID!) { touchInspectionDevice(id: $id) }', { id: r.id })).touchInspectionDevice;
				if (!alive) { message = 'Pemakaian alat berakhir karena tidak aktif lebih dari 2 menit atau sesi berubah. Pakai alat lagi bila masih diperlukan.'; await load(); }
			} catch { /* the next beat tries again */ }
		}, 30000);
		const queueBeat = setInterval(async () => {
			const entry = place;
			if (!entry) return;
			try {
				const alive = (await graphql('mutation($id: ID!) { touchDeviceQueue(id: $id) }', { id: entry.id })).touchDeviceQueue;
				if (!alive) { message = 'Antrean alat berakhir karena tidak aktif lebih dari 2 menit atau sesi berubah. Minta alat lagi bila masih diperlukan.'; await load(); }
			} catch { /* the next beat tries again */ }
		}, 30000);
		// Each second while an offer runs (for the countdown), otherwise every 30 seconds.
		const clock = setInterval(() => { if (place?.offered_device_id || Date.now() - now >= 30000) now = Date.now(); }, 1000);
		document.addEventListener('visibilitychange', refresh);
		return () => { clearInterval(poll); clearInterval(beat); clearInterval(queueBeat); clearInterval(clock); document.removeEventListener('visibilitychange', refresh); };
	});
</script>

{@render children({ state: deviceState, use: (forItem, forPhase, check) => request(deviceKindOf(check), { itemId: forItem, phase: forPhase }), target, busy, panel, status, units })}

{#snippet notices()}
	{#if error}<p class="error" role="alert">{error}</p>{/if}
	{#if message}<p class="notice" role="status">{message}</p>{/if}
{/snippet}

{#snippet status()}
	{#if loaded && (devices.length || loadError)}
		<div class="devices" role="group" aria-labelledby="devices-title-{ticketId}">
			<span class="devices-title" id="devices-title-{ticketId}">Alat uji</span>
			{#if loadError}<p class="error" role="alert">Daftar alat tidak dapat dimuat. Periksa koneksi; daftar dicoba lagi otomatis.</p>{/if}
			<ul>
				{#each devices as device (device.id)}
					{@const r = device.reservation}
					<li class:free={!r} class:mine={r?.mine}><strong>{device.label}</strong>
						{#if !r}<span>Siap{device.camera ? ' · berkamera' : ''}</span>
						{:else if r.mine}<span>Dipakai Anda</span>
						{:else}<span>Dipakai {r.desk_label ?? 'meja lain'} · {r.cs_name ?? 'CS lain'} · {minutes(r.started_at)} mnt</span>{/if}</li>
				{/each}
			</ul>
		</div>
		{#if !target}{@render notices()}{/if}
	{/if}
	{#if mine?.reservation && !here}
		<div class="held"><p>Anda sedang memakai {mine.label} untuk nomor {mine.reservation.ticket_label}. Lepas alat itu dulu sebelum memakai alat untuk sesi ini.</p>
			<div class="actions"><button type="button" class="secondary" onclick={release} disabled={!!busy}>Lepas {mine.label}</button></div></div>
	{/if}
{/snippet}

{#snippet panel()}
	<div class="in-use">
		{@render notices()}
		{#if here?.reservation}
			{@const r = here.reservation}
			<div class="held">
				<p><strong>Anda memakai {here.label}</strong> untuk {describe(r.item_id)}, {phaseName(r.phase)}. Simpan hasilnya; alat dilepas otomatis{r.camera === 'ready' ? ' dan foto kamera alat diambil sebagai foto bukti' : ''}.</p>
				{#if minutes(r.started_at) >= 3 && waitingFor(here.kind)}
					<p class="reminder" role="status">{waitingFor(here.kind)} meja menunggu {kinds[here.kind]}. Simpan hasil atau lepas alat bila belum dipakai.</p>
				{/if}
				{#if r.camera === 'ready'}
					{@const address = addressOf(here)}
					{#if address}<div class="preview"><CameraStream {address} label={`Pratinjau kamera ${here.label}`} /></div>{/if}
					<p class="hint">Tayangan ini juga tampil di tablet pelanggan.</p>
				{:else if r.camera === 'checking'}
					{#if checking}<p role="status">Memeriksa kamera…</p>
					{:else}
						<p class={cameraFailed ? 'error' : ''} role={cameraFailed ? 'alert' : undefined}>{cameraFailed ? 'Kamera tidak menjawab dalam 3 detik.' : 'Kamera belum diperiksa.'}</p>
						<div class="actions">
							<button type="button" class="secondary" onclick={checkCamera} disabled={!!busy}>{cameraFailed ? 'Coba lagi' : 'Periksa kamera'}</button>
						</div>
						<fieldset class="no-camera" disabled={!!busy}>
							<legend>Lanjut tanpa kamera</legend>
							<label>Alasan<select bind:value={reason}><option value="">Pilih alasan</option>{#each Object.entries(reasons) as [value, text] (value)}<option {value}>{text}</option>{/each}</select></label>
							<label>Keterangan (opsional)<input maxlength="200" bind:value={reasonNote} /></label>
							<button type="button" class="secondary" onclick={withoutCamera}>Lanjut tanpa kamera</button>
						</fieldset>
					{/if}
				{:else if r.camera === 'none'}
					<p>Tanpa kamera: {reasons[r.no_camera_reason ?? 'other']}. Ambil foto manual layar alat sebelum menyimpan hasil. Tablet pelanggan menampilkan bahwa pemeriksaan berjalan tanpa kamera.</p>
				{:else}
					<p class="hint">Alat ini tidak memakai kamera. Ambil foto manual layar alat sebelum menyimpan hasil.</p>
				{/if}
				<div class="actions"><button type="button" class="secondary" onclick={release} disabled={!!busy}>Lepas alat tanpa hasil</button></div>
			</div>
		{/if}
		{#if place}
			{@const left = offerLeft}
			<div class="held place" aria-live="polite">
				{#if place.offered_device_id}
					<p><strong>{place.offered_label ?? kinds[place.kind]} siap untuk Anda</strong> untuk {describe(place.item_id)}, {phaseName(place.phase)}. Ambil dalam {left} detik; setelah itu alat ditawarkan ke meja berikutnya.</p>
					<div class="actions">
						<button type="button" onclick={claim} disabled={!!busy || left === 0}>{busy === place.id ? 'Mengambil…' : 'Ambil alat'}</button>
						<button type="button" class="secondary" onclick={leave} disabled={!!busy}>Tidak jadi</button>
					</div>
				{:else}
					<p><strong>Menunggu {kinds[place.kind]}, urutan ke-{place.position}</strong> untuk {describe(place.item_id)}, {phaseName(place.phase)}. Halaman ini memberi tahu saat alat siap; biarkan tetap terbuka.</p>
					<div class="actions"><button type="button" class="secondary" onclick={leave} disabled={!!busy}>Keluar antrean</button></div>
				{/if}
			</div>
		{/if}
	</div>
{/snippet}

{#snippet units()}
	{#if loaded && devices.length && !mine && !place && !readonly}
		<div class="device-units">
			<h4>Pilih alat sendiri</h4>
			<p class="hint">Untuk barang dan jenis pada formulir di bawah. Minta alat memakai unit mana pun yang siap; Pakai alat memilih unit tertentu.</p>
			{#if queueKinds.some((entry) => entry.units)}
				<div class="kinds">
					{#each queueKinds.filter((entry) => entry.units) as entry (entry.kind)}
						<div class="kind-row">
							<span class="name"><strong>{kinds[entry.kind]}</strong> <span class="kind">{entry.units} unit{entry.held_by.length ? ` · dipakai ${entry.held_by.join(', ')}` : ''}{entry.waiting ? ` · ${entry.waiting} menunggu` : ''}</span></span>
							<button type="button" class="secondary" onclick={() => request(entry.kind)} disabled={!!busy || !itemId} aria-label={`Minta ${kinds[entry.kind]} untuk ${itemId ? describe(itemId) : 'barang terpilih'}, ${phaseName(phase)}`}>{busy === entry.kind ? 'Meminta…' : `Minta ${kinds[entry.kind]}`}</button>
						</div>
					{/each}
				</div>
			{/if}
			<div class="kinds">
				{#each devices.filter((device) => !device.reservation) as device (device.id)}
					<div class="kind-row"><span class="name"><strong>{device.label}</strong> <span class="kind">{kinds[device.kind]}{device.camera ? ' · berkamera' : ''}</span></span>
						<button type="button" class="secondary" onclick={() => reserve(device)} disabled={!!busy || !itemId} aria-label={`Pakai ${device.label} untuk ${itemId ? describe(itemId) : 'barang terpilih'}, ${phaseName(phase)}`}>{busy === device.id ? 'Memesan…' : 'Pakai alat'}</button></div>
				{/each}
			</div>
		</div>
	{/if}
{/snippet}

<style>
	/* One quiet line of units above the checklist: ready ones green, the one in use here gold. */
	.devices { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; margin: 14px 0 0; }
	.devices-title { color: #526070; font-size: .85rem; font-weight: 700; }
	.devices ul { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; padding: 0; list-style: none; }
	.devices li { padding: 5px 12px; border-radius: 99px; background: #ece9e2; color: #4c4a45; font-size: .85rem; }
	.devices li.free { background: #e2efe3; color: #28542e; }
	.devices li.mine { background: #f6ead0; color: #6b4b06; }
	h4 { margin: 0; color: #182332; font-size: 1rem; }
	p { margin: 8px 0 0; color: #526070; line-height: 1.5; }
	.hint { font-size: .925rem; }
	.name { flex: 1 1 14rem; min-width: 0; overflow-wrap: anywhere; }
	.kind { color: #526070; font-size: .9rem; }
	.in-use { display: grid; gap: 10px; }
	.held { margin-top: 10px; padding: 14px; border-radius: 10px; background: #f9edcf; }
	.in-use .held { margin-top: 0; }
	.held p, .held p:first-child { color: #3d3a32; } .held p:first-child { margin-top: 0; }
	.reminder { padding: 8px 12px; border-radius: 8px; background: #fff; font-weight: 600; }
	.device-units { display: grid; gap: 4px; margin-top: 20px; }
	.kinds { display: grid; gap: 4px; margin-top: 8px; }
	.kind-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; padding: 8px 0; border-top: 1px solid #ece6d8; }
	.preview { max-width: 480px; margin-top: 10px; }
	.actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 10px; }
	.no-camera { display: grid; gap: 10px; margin: 12px 0 0; padding: 12px 0 0; border: 0; border-top: 1px solid #e3cf9f; }
	.no-camera legend { float: left; width: 100%; padding: 0; font-weight: 650; } .no-camera legend + * { clear: both; }
	label { display: grid; gap: 6px; font-weight: 600; }
	select, input { width: 100%; min-height: 44px; padding: 8px 12px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fff; font: inherit; }
	button { min-height: 44px; padding: 8px 16px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-weight: 650; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	.secondary { background: #fff; border: 1px solid #c9c5bb; }
	button:focus-visible, select:focus-visible, input:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	p.error, .held p.error { margin: 0; padding: 10px 12px; border: 1px solid #dca8a8; border-radius: 8px; color: #8e1e1e; background: #fff7f7; }
	.notice { margin: 0; }
</style>
