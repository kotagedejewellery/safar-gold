<script lang="ts">
	import { sessionReadonly } from '../../../lib/session-readonly';
	const readonly = sessionReadonly();
	import { onMount } from 'svelte';
	import { serviceStages, type ServiceStage } from '../../../lib/service-stage';
	let { ticketId, graphql }: { ticketId: string; graphql: (query: string, variables?: Record<string, unknown>) => Promise<any> } = $props();
	type Pending = { id: string; stage: ServiceStage; version: number };
	let stage = $state<ServiceStage | null>(null);
	let version = $state(0), ready = $state(false), loading = $state(true), busy = $state(false), storageError = $state(false);
	let pending = $state<Pending | null>(null), message = $state(''), error = $state(''), loadFailed = $state(false);
	let key = $derived(`safar-service-stage-${ticketId}`);
	const stageKeys = Object.keys(serviceStages) as ServiceStage[];
	// The stage follows saves from other tabs by itself; a failed load is the only time a manual reload is offered.
	async function refresh(quiet = false) {
		if (!quiet) loading = true;
		try {
			const state = (await graphql('query($ticketId: ID!) { serviceStage(ticketId: $ticketId) { stage version } }', { ticketId })).serviceStage;
			if (!state) throw new Error('Unavailable');
			stage = state.stage; version = state.version; ready = true;
			if (loadFailed) { loadFailed = false; error = ''; }
		} catch { if (!quiet || !ready) { ready = false; loadFailed = true; error = 'Tahap tidak dapat dimuat. Periksa koneksi atau sesi Anda, lalu muat ulang.'; } }
		finally { loading = false; }
	}
	async function save(choice?: ServiceStage) {
		if (busy || storageError || loading || (!pending && (!ready || !choice || choice === stage))) return;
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
			await refresh(true);
			message = result.status === 'saved' ? 'Tersimpan' : 'Tahap sudah diubah di tab lain. Periksa tahap terbaru, lalu pilih kembali bila perlu.';
		} catch { error = 'Hasil perubahan belum dapat dipastikan. Gunakan Coba lagi.'; }
		finally { busy = false; }
	}
	onMount(() => {
		try {
			const saved = sessionStorage.getItem(key);
			if (saved) {
				const value = JSON.parse(saved);
				if (typeof value.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.id) || typeof value.stage !== 'string' || !Object.hasOwn(serviceStages, value.stage) || !Number.isInteger(value.version) || value.version < 0 || value.version >= 2147483647) throw new Error('Invalid pending stage');
				pending = value;
			}
		} catch { storageError = true; error = 'Permintaan tahap sebelumnya tidak dapat dibaca. Hubungi administrator.'; }
		void refresh();
		const timer = setInterval(() => { if (document.visibilityState === 'visible' && !busy && !pending && !loading) void refresh(true); }, 10000);
		return () => clearInterval(timer);
	});
</script>

<div class="stage" data-unsaved={Boolean(pending)}>
	<span class="title" id="stage-title-{ticketId}">Tahap pelayanan</span>
	<div class="steps" role="group" aria-labelledby="stage-title-{ticketId}" aria-describedby="stage-hint-{ticketId}">
		{#each stageKeys as value, index (value)}
			<button type="button" class="secondary" aria-pressed={stage === value} class:sending={busy && pending?.stage === value} disabled={busy || loading || !!pending || !ready || storageError || readonly()} onclick={() => save(value)}><span class="num" aria-hidden="true">{index + 1}</span>{serviceStages[value]}</button>
		{/each}
	</div>
	<span class="visually-hidden" id="stage-hint-{ticketId}">Tahap tampil di tablet pelanggan dan tersimpan saat dipilih. Penanda ini bukan bukti persetujuan, pemeriksaan selesai, atau pembayaran.</span>
	<span class="state" role="status">{#if loading}Memuat tahap…{:else if busy}Menyimpan…{:else if message}{message}{:else if ready && !stage}Belum ditentukan{/if}</span>
	{#if pending && !busy}<p class="error" role="alert">Hasil permintaan tahap {serviceStages[pending.stage]} belum dipastikan. <button type="button" class="secondary retry" disabled={storageError || readonly()} onclick={() => save()}>Coba lagi</button></p>
	{:else if error}<p class="error" role="alert">{error}{#if loadFailed} <button type="button" class="secondary retry" disabled={loading} onclick={() => refresh()}>Muat ulang tahap</button>{/if}</p>{/if}
</div>

<style>
	/* A strip in the session header: one tap saves the stage shown on the customer tablet. */
	.stage { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin-top: 12px; padding-top: 12px; border-top: 1px solid #ece4d3; }
	.title { color: #526070; font-size: .8rem; font-weight: 700; }
	.steps { display: inline-flex; flex-wrap: wrap; gap: 4px; padding: 3px; border: 1px solid #e2d9c6; border-radius: 10px; background: #f6f1e6; }
	.stage .steps button { display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding: 6px 12px; border: 0; border-radius: 7px; background: transparent; color: #3f4b5a; font: inherit; font-size: .9rem; font-weight: 650; cursor: pointer; white-space: nowrap; }
	.stage .steps button:hover:not(:disabled) { background: #ece3cf; color: #182332; }
	.stage .steps button[aria-pressed='true'] { background: #182332; color: #fff9ef; }
	.stage .steps button[aria-pressed='true'] .num { background: #e7c77f; color: #182332; }
	.stage .steps button.sending { background: #ece3cf; color: #182332; }
	.stage .steps button:disabled { cursor: not-allowed; } .stage .steps button:disabled:not([aria-pressed='true']) { opacity: .6; }
	.num { display: inline-grid; place-items: center; width: 20px; height: 20px; border-radius: 50%; background: #e4dccb; font-size: .75rem; font-variant-numeric: tabular-nums; }
	.state { color: #526070; font-size: .85rem; }
	.error { flex-basis: 100%; margin: 0; padding: 10px 12px; border: 1px solid #dca8a8; border-radius: 8px; color: #8e1e1e; background: #fff7f7; }
	.stage .retry { min-height: 36px; margin-left: 6px; padding: 4px 12px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fff; color: #182332; font: inherit; font-weight: 650; cursor: pointer; }
	button:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	@media (max-width: 600px) { .steps { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); width: 100%; } }
	.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
