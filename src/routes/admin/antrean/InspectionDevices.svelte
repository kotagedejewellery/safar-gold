<script lang="ts">
	// Shared inspection devices for this session: who holds each one, and for the CS who holds one, the camera check,
	// the live preview and the release. The form below records the result; recording it frees the device on the server.
	import { onMount } from 'svelte';
	import CameraStream from '../../../lib/CameraStream.svelte';
	import { takeFrame, type CameraAddress } from '../../../lib/camera-pilot';

	type Reservation = { id: string; ticket_id: string; item_id: string; phase: string; desk_label: string | null; camera: 'off' | 'checking' | 'ready' | 'none'; no_camera_reason: string | null; started_at: string; cs_name: string | null; ticket_label: string; mine: boolean; token: string | null };
	type Device = { id: string; label: string; kind: 'weight' | 'water' | 'xrf'; camera: boolean; camera_url: string | null; camera_stream: string | null; reservation: Reservation | null };
	export type Held = { reservationId: string; itemId: string; phase: string; kind: string; address: CameraAddress | null };
	let { ticketId, items, graphql, itemId, phase, readonly, onreserved, held = $bindable(null) }: {
		ticketId: string; items: { id: string; description: string }[]; graphql: (query: string, variables?: Record<string, unknown>) => Promise<any>;
		itemId: string; phase: string; readonly: boolean; onreserved: (use: { itemId: string; phase: string; kind: string }) => void; held?: Held | null;
	} = $props();

	const kinds: Record<string, string> = { weight: 'Berat', water: 'Timbangan air', xrf: 'XRF' };
	const reasons: Record<string, string> = { camera_down: 'Kamera mati atau tidak tampil', network: 'Jaringan bermasalah', other: 'Lainnya' };
	const fields = 'id label kind camera camera_url camera_stream reservation { id ticket_id item_id phase desk_label camera no_camera_reason started_at cs_name ticket_label mine token }';
	let devices = $state<Device[]>([]), loaded = $state(false), loadError = $state(false);
	let busy = $state(''), message = $state(''), error = $state('');
	let checking = $state(false), cameraFailed = $state(false), reason = $state(''), reasonNote = $state('');
	let now = $state(Date.now());

	const mine = $derived(devices.find((device) => device.reservation?.mine) ?? null);
	const here = $derived(mine && mine.reservation?.ticket_id === ticketId ? mine : null);
	const addressOf = (device: Device | null): CameraAddress | null => device?.camera_url && device.camera_stream && device.reservation?.token ? { base: device.camera_url, name: device.camera_stream, token: device.reservation.token } : null;
	$effect(() => {
		const r = here?.reservation;
		held = here && r ? { reservationId: r.id, itemId: r.item_id, phase: r.phase, kind: here.kind, address: r.camera === 'ready' ? addressOf(here) : null } : null;
	});
	const describe = (id: string) => items.find((item) => item.id === id)?.description ?? 'barang';
	const phaseName = (value: string) => value === 'initial' ? 'pemeriksaan awal' : 'validasi ulang';
	const minutes = (since: string) => Math.max(0, Math.floor((now - Date.parse(since)) / 60000));

	export async function load() {
		try { devices = (await graphql(`{ inspectionDevices { ${fields} } }`)).inspectionDevices; loadError = false; now = Date.now(); }
		catch { loadError = true; }
		finally { loaded = true; }
	}

	async function reserve(device: Device) {
		if (busy || readonly) return;
		if (!itemId) { error = 'Pilih barang dan tahap pada formulir di bawah, lalu pilih Pakai alat.'; return; }
		busy = device.id; message = ''; error = ''; cameraFailed = false;
		try {
			const result = (await graphql('mutation($id: ID!, $deviceId: ID!, $ticketId: ID!, $itemId: ID!, $phase: String!) { reserveInspectionDevice(id: $id, deviceId: $deviceId, ticketId: $ticketId, itemId: $itemId, phase: $phase) { status holder { desk_label cs_name } reservation { camera } } }',
				{ id: crypto.randomUUID(), deviceId: device.id, ticketId, itemId, phase })).reserveInspectionDevice;
			if (result.status === 'busy') message = result.holder ? `${device.label} sedang dipakai ${result.holder.desk_label ?? 'meja lain'} (${result.holder.cs_name ?? 'CS lain'}). Tunggu sampai dilepas.` : `${device.label} baru saja dipakai meja lain.`;
			else if (result.status === 'holding') message = 'Anda masih memakai alat lain. Lepas alat itu dulu.';
			else if (result.status === 'reserved') {
				onreserved({ itemId, phase, kind: device.kind });
				await load();
				if (result.reservation?.camera === 'checking') await checkCamera();
			}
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
		const poll = setInterval(refresh, 10000);
		// Sign of life every 30 seconds; a reservation without one for 2 minutes is freed for other desks.
		const beat = setInterval(async () => {
			const r = mine?.reservation;
			if (!r) return;
			try {
				const alive = (await graphql('mutation($id: ID!) { touchInspectionDevice(id: $id) }', { id: r.id })).touchInspectionDevice;
				if (!alive) { message = 'Pemakaian alat berakhir karena tidak aktif lebih dari 2 menit atau sesi berubah. Pakai alat lagi bila masih diperlukan.'; await load(); }
			} catch { /* the next beat tries again */ }
		}, 30000);
		const clock = setInterval(() => (now = Date.now()), 30000);
		document.addEventListener('visibilitychange', refresh);
		return () => { clearInterval(poll); clearInterval(beat); clearInterval(clock); document.removeEventListener('visibilitychange', refresh); };
	});
</script>

{#if loaded && (devices.length || loadError)}
	<section class="devices" aria-labelledby="devices-title">
		<h4 id="devices-title">Alat uji</h4>
		{#if loadError}<p class="error" role="alert">Daftar alat tidak dapat dimuat. Periksa koneksi; daftar dicoba lagi otomatis.</p>{/if}
		{#if error}<p class="error" role="alert">{error}</p>{/if}
		{#if message}<p role="status">{message}</p>{/if}

		{#if here?.reservation}
			{@const r = here.reservation}
			<div class="held">
				<p><strong>Anda memakai {here.label}</strong> untuk {describe(r.item_id)}, {phaseName(r.phase)}. Isi hasil pada formulir di bawah lalu simpan; alat dilepas otomatis{r.camera === 'ready' ? ' dan foto kamera alat diambil sebagai foto bukti' : ''}.</p>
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
					<p>Tanpa kamera: {reasons[r.no_camera_reason ?? 'other']}. Tablet pelanggan menampilkan bahwa pemeriksaan berjalan tanpa kamera.</p>
				{:else}
					<p class="hint">Alat ini tidak memakai kamera.</p>
				{/if}
				<div class="actions"><button type="button" class="secondary" onclick={release} disabled={!!busy}>Lepas alat tanpa hasil</button></div>
			</div>
		{:else if mine?.reservation}
			<p>Anda sedang memakai {mine.label} untuk nomor {mine.reservation.ticket_label}. Lepas alat itu dulu sebelum memakai alat untuk sesi ini.</p>
			<div class="actions"><button type="button" class="secondary" onclick={release} disabled={!!busy}>Lepas {mine.label}</button></div>
		{/if}

		<ul>
			{#each devices as device (device.id)}
				{@const r = device.reservation}
				<li>
					<span class="name"><strong>{device.label}</strong> <span class="kind">{kinds[device.kind]}{device.camera ? ' · berkamera' : ''}</span></span>
					{#if !r}<span class="state free">Siap</span>
					{:else if r.mine}<span class="state mine">Dipakai Anda</span>
					{:else}<span class="state busy">Dipakai {r.desk_label ?? 'meja lain'} · {r.cs_name ?? 'CS lain'} · {minutes(r.started_at)} mnt</span>{/if}
					{#if !r && !mine && !readonly}<button type="button" onclick={() => reserve(device)} disabled={!!busy || !itemId} aria-label={`Pakai ${device.label} untuk ${itemId ? describe(itemId) : 'barang terpilih'}, ${phaseName(phase)}`}>{busy === device.id ? 'Memesan…' : 'Pakai alat'}</button>{/if}
				</li>
			{/each}
		</ul>
		{#if !mine && !readonly}<p class="hint">Pilih barang dan tahap pada formulir di bawah, lalu Pakai alat. Alat lain tetap dapat dipakai meja lain.</p>{/if}
	</section>
{/if}

<style>
	.devices { margin-top: 20px; padding: 16px; border: 1px solid #e8e4d8; border-radius: 12px; background: #fffdf8; }
	h4 { margin: 0 0 8px; font-size: 1rem; }
	p { margin: 8px 0 0; color: #606060; line-height: 1.5; }
	.hint { font-size: .925rem; }
	ul { display: grid; gap: 8px; margin: 12px 0 0; padding: 0; list-style: none; }
	li { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; padding: 10px 12px; border: 1px solid #ebe6da; border-radius: 10px; background: #fff; }
	.name { flex: 1 1 14rem; min-width: 0; overflow-wrap: anywhere; }
	.kind { color: #606060; font-size: .9rem; }
	.state { padding: 3px 10px; border-radius: 99px; font-size: .85rem; font-weight: 700; }
	.free { background: #e2efe3; color: #28542e; }
	.mine { background: #f6ead0; color: #6b4b06; }
	.busy { background: #ece9e2; color: #4c4a45; }
	.held { margin-top: 10px; padding: 12px; border: 1px solid #e3cf9f; border-radius: 10px; background: #fdf7e9; }
	.held p:first-child { margin-top: 0; color: #3d3d3d; }
	.preview { max-width: 480px; margin-top: 10px; }
	.actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 10px; }
	.no-camera { display: grid; gap: 10px; margin: 12px 0 0; padding: 12px; border: 1px solid #e8e4d8; border-radius: 10px; }
	.no-camera legend { padding: 0 4px; font-weight: 650; }
	label { display: grid; gap: 6px; font-weight: 600; }
	select, input { width: 100%; min-height: 44px; padding: 8px 12px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fff; font: inherit; }
	button { min-height: 44px; padding: 8px 16px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-weight: 650; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	.secondary { background: #fff; border: 1px solid #c9c5bb; }
	button:focus-visible, select:focus-visible, input:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.error { padding: 10px 12px; border: 1px solid #dca8a8; border-radius: 8px; color: #8e1e1e; background: #fff7f7; }
</style>
