<script lang="ts">
	import { sessionReadonly } from '../../../lib/session-readonly';
	const readonly = sessionReadonly();
	import { getContext, onMount } from 'svelte';
	import { serviceStages, type ServiceStage } from '../../../lib/service-stage';
	let { ticketId, graphql }: { ticketId: string; graphql: (query: string, variables?: Record<string, unknown>) => Promise<any> } = $props();
	type Pending = { id: string; stage: ServiceStage; version: number };
	let stage = $state<ServiceStage | null>(null), choice = $state<ServiceStage | ''>('');
	let version = $state(0), ready = $state(false), loading = $state(true), busy = $state(false), storageError = $state(false);
	let pending = $state<Pending | null>(null), message = $state(''), error = $state('');
	const confirmAction = getContext<(message: string) => Promise<boolean>>('safar-admin-confirm');
	let key = $derived(`safar-service-stage-${ticketId}`);
	async function refresh(confirmDiscard = false) {
		if (confirmDiscard && !pending && choice !== (stage ?? '') && !(await confirmAction('Pilihan tahap belum disimpan. Muat ulang dan buang perubahan?'))) return;
		loading = true; error = '';
		try {
			const state = (await graphql('query($ticketId: ID!) { serviceStage(ticketId: $ticketId) { stage version } }', { ticketId })).serviceStage;
			if (!state) throw new Error('Unavailable');
			stage = state.stage; version = state.version; ready = true;
			if (!pending) choice = stage ?? '';
		} catch { ready = false; error = 'Tahap tidak dapat dimuat. Periksa koneksi atau sesi Anda, lalu coba lagi.'; }
		finally { loading = false; }
	}
	async function save() {
		if (busy || storageError || loading || (!pending && (!ready || !choice))) return;
		error = ''; message = '';
		try {
			if (!pending) {
				const next = { id: crypto.randomUUID(), stage: choice as ServiceStage, version };
				sessionStorage.setItem(key, JSON.stringify(next)); pending = next;
			}
		} catch { error = 'Penyimpanan browser tidak tersedia. Perubahan belum dikirim.'; return; }
		busy = true;
		try {
			const result = (await graphql('mutation($ticketId: ID!, $id: ID!, $stage: ServiceStage!, $version: Int!) { saveServiceStage(ticketId: $ticketId, id: $id, stage: $stage, version: $version) { status stage version } }', { ticketId, ...pending })).saveServiceStage;
			if (!['saved', 'conflict'].includes(result.status)) throw new Error('Invalid result');
			sessionStorage.removeItem(key); pending = null;
			await refresh();
			message = result.status === 'saved' ? 'Tahap pelayanan tersimpan.' : 'Tahap berubah di tab lain. Periksa tahap terbaru sebelum menyimpan kembali.';
		} catch { error = 'Hasil perubahan belum dapat dipastikan. Gunakan Coba lagi pada tab ini.'; }
		finally { busy = false; }
	}
	onMount(() => {
		try {
			const saved = sessionStorage.getItem(key);
			if (saved) {
				const value = JSON.parse(saved);
				if (typeof value.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.id) || typeof value.stage !== 'string' || !Object.hasOwn(serviceStages, value.stage) || !Number.isInteger(value.version) || value.version < 0 || value.version >= 2147483647) throw new Error('Invalid pending stage');
				pending = value; choice = value.stage;
			}
		} catch { storageError = true; error = 'Permintaan tahap sebelumnya tidak dapat dibaca. Hubungi administrator.'; }
		void refresh();
	});
</script>

<div class="stage" data-unsaved={Boolean(pending || (ready && choice !== (stage ?? '')))}>
	<h2>Tahap pelayanan</h2>
	<p>Penanda ini membantu menjelaskan kegiatan saat ini kepada pelanggan. Penanda bukan bukti persetujuan, pemeriksaan selesai, atau pembayaran.</p>
	{#if error}<p class="error" role="alert">{error}</p>{/if}
	{#if message}<p role="status">{message}</p>{/if}
	{#if loading}<p>Memuat tahap…</p>{:else if ready}<p>Tahap saat ini: <strong>{stage ? serviceStages[stage] : 'Belum ditentukan'}</strong></p>{/if}
	{#if pending}<p>Hasil permintaan sebelumnya belum dipastikan. Gunakan Coba lagi pada tab ini.</p>{/if}
	<form onsubmit={(event) => { event.preventDefault(); void save(); }}>
		<label>Tahap yang ditampilkan<select bind:value={choice} disabled={busy || !!pending || !ready || storageError || readonly()}><option value="" disabled>Pilih tahap</option>{#each Object.entries(serviceStages) as [value, label]}<option {value}>{label}</option>{/each}</select></label>
		<div class="actions"><button disabled={busy || loading || storageError || readonly() || (!pending && (!ready || !choice || choice === stage))}>{pending ? 'Coba lagi' : 'Simpan tahap'}</button><button type="button" class="secondary" disabled={busy || loading} onclick={() => refresh(true)}>Muat ulang tahap</button></div>
	</form>
</div>

<style>
	.stage { margin-top: 24px; padding: 20px; border: 1px solid #e8e4d8; border-radius: 12px; background: #fff; }
	h2 { margin: 0; font: 1.25rem 'Safar Playfair', Georgia, serif; }
	p { color: #606060; line-height: 1.5; }
	form, label { display: grid; gap: 12px; }
	label { gap: 6px; font-weight: 600; }
	select { width: 100%; min-height: 48px; padding: 10px 12px; border: 1px solid #c9c5bb; border-radius: 8px; font: inherit; }
	.actions { display: flex; flex-wrap: wrap; gap: 12px; }
	button { min-height: 48px; padding: 10px 18px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-weight: 650; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	.secondary { background: #fff; border: 1px solid #c9c5bb; }
	button:focus-visible, select:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.error { padding: 12px; border: 1px solid #dca8a8; border-radius: 8px; color: #8e1e1e; background: #fff7f7; }
</style>
