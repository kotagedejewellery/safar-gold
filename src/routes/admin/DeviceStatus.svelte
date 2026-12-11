<script lang="ts">
	// Who is using each shared inspection device, refreshed every 10 seconds. CS see it on their dashboard before they
	// get up; an administrator can also free a device someone forgot, with a reason. Shows nothing while no device exists.
	import { onMount } from 'svelte';
	type Device = { id: string; label: string; kind: 'weight' | 'water' | 'xrf'; reservation: { id: string; desk_label: string | null; cs_name: string | null; ticket_label: string; started_at: string; mine: boolean } | null };
	let { admin = false }: { admin?: boolean } = $props();
	const kinds = { weight: 'Berat', water: 'Timbangan air', xrf: 'XRF' };
	let devices = $state<Device[]>([]), failed = $state(false), now = $state(Date.now());
	let releasing = $state<string | null>(null), note = $state(''), busy = $state(false), error = $state(''), message = $state('');
	const minutes = (since: string) => Math.max(0, Math.floor((now - Date.parse(since)) / 60000));

	async function graphql(query: string, variables: Record<string, unknown> = {}) {
		const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(8000), body: JSON.stringify({ query, variables }) });
		const result = await response.json();
		if (!response.ok || result.errors) throw new Error('Unavailable');
		return result.data;
	}
	async function load() {
		try { devices = (await graphql('{ inspectionDevices { id label kind reservation { id desk_label cs_name ticket_label started_at mine } } }')).inspectionDevices; failed = false; now = Date.now(); }
		catch { failed = true; }
	}
	async function release(device: Device) {
		if (!device.reservation || busy) return;
		if (!note.trim()) { error = 'Isi alasan melepas alat.'; return; }
		busy = true; error = '';
		try {
			const done = (await graphql('mutation($id: ID!, $note: String!) { adminReleaseInspectionDevice(id: $id, note: $note) }', { id: device.reservation.id, note: note.trim() })).adminReleaseInspectionDevice;
			message = done ? `${device.label} dilepas.` : `${device.label} sudah tidak dipakai.`;
			releasing = null; note = '';
			await load();
		} catch { error = 'Alat belum dapat dilepas. Coba lagi.'; }
		finally { busy = false; }
	}
	onMount(() => {
		void load();
		const refresh = () => { if (!document.hidden) void load(); };
		const timer = setInterval(refresh, 10000);
		document.addEventListener('visibilitychange', refresh);
		return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
	});
</script>

{#if devices.length || failed}
	<div class="devices" aria-label="Status alat uji">
		<h3>Alat uji</h3>
		{#if failed}<p class="note error" role="alert">Status alat tidak dapat dimuat; dicoba lagi otomatis.</p>{/if}
		{#if error}<p class="note error" role="alert">{error}</p>{/if}
		{#if message}<p class="note" role="status">{message}</p>{/if}
		<ul>
			{#each devices as device (device.id)}
				{@const r = device.reservation}
				<li>
					<span class="name"><strong>{device.label}</strong> <small>{kinds[device.kind]}</small></span>
					{#if !r}<span class="state free">Siap</span>
					{:else}<span class="state busy">{r.mine ? 'Dipakai Anda' : `Dipakai ${r.desk_label ?? 'meja lain'} · ${r.cs_name ?? 'CS lain'}`} · {r.ticket_label} · {minutes(r.started_at)} mnt</span>{/if}
					{#if admin && r}
						{#if releasing === device.id}
							<form class="release" onsubmit={(event) => { event.preventDefault(); void release(device); }}>
								<label>Alasan melepas<input maxlength="200" bind:value={note} required /></label>
								<button disabled={busy}>Lepaskan alat</button>
								<button type="button" class="secondary" onclick={() => { releasing = null; note = ''; error = ''; }}>Batal</button>
							</form>
						{:else}<button type="button" class="secondary" onclick={() => { releasing = device.id; note = ''; error = ''; message = ''; }} aria-label={`Lepaskan ${device.label}`}>Lepaskan</button>{/if}
					{/if}
				</li>
			{/each}
		</ul>
	</div>
{/if}

<style>
	.devices { margin-top: 16px; }
	h3 { margin: 0 0 8px; font-size: 1rem; }
	ul { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
	li { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; padding: 10px 14px; border: 1px solid #e7dcc6; border-radius: 10px; background: #fffcf6; }
	.name { flex: 1 1 12rem; min-width: 0; overflow-wrap: anywhere; }
	small { color: #526070; }
	.state { padding: 3px 10px; border-radius: 99px; font-size: .85rem; font-weight: 700; }
	.free { background: #e2efe3; color: #28542e; }
	.busy { background: #f6ead0; color: #6b4b06; }
	.note { margin: 0 0 8px; color: #526070; }
	.note.error { padding: 10px 12px; border: 1px solid #dca8a8; border-radius: 8px; background: #fff7f7; color: #8e1e1e; }
	.release { display: flex; flex-wrap: wrap; align-items: end; gap: 8px; flex-basis: 100%; }
	label { display: grid; gap: 4px; flex: 1 1 14rem; font-weight: 600; font-size: .9rem; }
	input { min-height: 40px; padding: 6px 10px; border: 1px solid #c9c5bb; border-radius: 8px; font: inherit; }
	button { min-height: 40px; padding: 6px 14px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-weight: 650; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	.secondary { background: #fff; border: 1px solid #c9c5bb; }
	button:focus-visible, input:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
</style>
