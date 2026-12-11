<script lang="ts">
	import { sessionReadonly } from '../../../lib/session-readonly';
	const readonly = sessionReadonly();
	import { onMount, untrack } from 'svelte';
	import { displayStage, displayStages, serviceStages, type DisplayStage, type ServiceStage } from '../../../lib/service-stage';
	let { ticketId, graphql, revision = 0 }: { ticketId: string; graphql: (query: string, variables?: Record<string, unknown>) => Promise<any>; revision?: number } = $props();
	type Pending = { id: string; stage: ServiceStage; version: number };
	let stage = $state<ServiceStage | null>(null);
	let version = $state(0), ready = $state(false), loading = $state(true), busy = $state(false), storageError = $state(false);
	let auto = $state(false), agreed = $state(false), completed = $state(false), correcting = $state(false);
	let pending = $state<Pending | null>(null), message = $state(''), error = $state(''), loadFailed = $state(false);
	let key = $derived(`safar-service-stage-${ticketId}`);
	const stageKeys = Object.keys(serviceStages) as ServiceStage[];
	// The track shows six steps; Persetujuan and Selesai come from the signed agreement and completion, never from Koreksi.
	const trackKeys = Object.keys(displayStages) as DisplayStage[];
	const shown = $derived(displayStage(stage, agreed, completed));
	const stageIndex = $derived(shown ? trackKeys.indexOf(shown) : -1);
	// The stage follows saves from other tabs and automatic advances (desk tablet, items, inspections) by itself; a failed load is the only time a manual reload is offered.
	async function refresh(quiet = false) {
		if (!quiet) loading = true;
		try {
			const state = (await graphql('query($ticketId: ID!) { serviceStage(ticketId: $ticketId) { stage version auto agreed completed } }', { ticketId })).serviceStage;
			if (!state) throw new Error('Unavailable');
			if (ready && state.version !== version && !busy) message = '';
			stage = state.stage; version = state.version; auto = state.auto; agreed = state.agreed; completed = state.completed; ready = true;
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
			if (result.status === 'saved') correcting = false;
			message = result.status === 'saved' ? 'Tersimpan' : 'Tahap sudah berubah lebih dulu, dari tab lain atau dari pencatatan otomatis. Periksa tahap terbaru, lalu pilih kembali bila perlu.';
		} catch { error = 'Hasil perubahan belum dapat dipastikan. Gunakan Coba lagi.'; }
		finally { busy = false; }
	}
	// Saves elsewhere in the session (desk, confirmation, items, checks) may have moved the stage: read it again now.
	let seen = untrack(() => revision);
	$effect(() => { if (revision !== seen) { seen = revision; if (!busy && !pending && !loading) void refresh(true); } });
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

<!-- The stage runs by itself from the CS's work; the steps only show it. "Koreksi" opens the four steps for the rare
     case the CS must set it by hand, and closes again once the correction is saved. -->
<div class="stage" data-unsaved={Boolean(pending)}>
	<span class="title" id="stage-title-{ticketId}">Tahap pelayanan</span>
	<ol class="track" aria-labelledby="stage-title-{ticketId}">
		{#each trackKeys as value, index (value)}
			<li class:done={index < stageIndex} class:current={index === stageIndex} aria-current={index === stageIndex ? 'step' : undefined}>
				<span class="marker" aria-hidden="true">{#if index < stageIndex}<svg viewBox="0 0 20 20"><path d="M5 10.5l3.2 3.2L15 7" /></svg>{:else}{index + 1}{/if}</span>
				<span class="name">{displayStages[value]}</span>{#if index < stageIndex}<span class="visually-hidden"> (selesai)</span>{:else if index === stageIndex}<span class="visually-hidden"> (tahap saat ini)</span>{/if}
			</li>
		{/each}
	</ol>
	{#if shown}<span class="caption" aria-hidden="true">Tahap {stageIndex + 1} dari {trackKeys.length}: {displayStages[shown]}</span>{/if}
	<span class="state" role="status">{#if loading}Memuat tahap…{:else if busy}Menyimpan…{:else if message}{message}{:else if ready && !shown}Belum dimulai{:else if ready && shown === 'agreement'}dari tanda tangan pelanggan{:else if ready && shown === 'done'}pelayanan diselesaikan{:else if ready}<span class="source" class:manual={!auto}>{auto ? 'otomatis' : 'manual'}</span>{/if}</span>
	{#if ready && !readonly() && !agreed && !completed}<button type="button" class="secondary link" aria-expanded={correcting} aria-controls="stage-fix-{ticketId}" disabled={busy || !!pending || storageError} onclick={() => { correcting = !correcting; message = ''; }}>{correcting ? 'Tutup koreksi' : 'Koreksi'}</button>{/if}
	{#if correcting && !agreed && !completed}
		<div class="steps" id="stage-fix-{ticketId}" role="group" aria-label="Koreksi tahap pelayanan" aria-describedby="stage-hint-{ticketId}">
			{#each stageKeys as value (value)}
				<button type="button" class="secondary" aria-pressed={stage === value} class:sending={busy && pending?.stage === value} disabled={busy || loading || !!pending || !ready || storageError || readonly()} onclick={() => save(value)}>{serviceStages[value]}</button>
			{/each}
		</div>
		<span class="hint" id="stage-hint-{ticketId}">Tahap biasanya berjalan sendiri dari pencatatan barang dan pemeriksaan. Pilih tahap hanya untuk mengoreksi. Tahap tetap maju saat ada pencatatan berikutnya, tetapi tidak dimundurkan dari pilihan Anda. Penanda ini bukan bukti persetujuan, pemeriksaan selesai, atau pembayaran.</span>
	{/if}
	{#if pending && !busy}<p class="error" role="alert">Hasil permintaan tahap {serviceStages[pending.stage]} belum dipastikan. <button type="button" class="secondary retry" disabled={storageError || readonly()} onclick={() => save()}>Coba lagi</button></p>
	{:else if error}<p class="error" role="alert">{error}{#if loadFailed} <button type="button" class="secondary retry" disabled={loading} onclick={() => refresh()}>Muat ulang tahap</button>{/if}</p>{/if}
</div>

<style>
	/* A read-only stepper in the session header; corrections open on demand. */
	.stage { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; margin-top: 12px; padding-top: 12px; border-top: 1px solid #ece4d3; }
	.title { color: #526070; font-size: .8rem; font-weight: 700; }
	.track { display: flex; flex-wrap: wrap; align-items: center; row-gap: 8px; margin: 0; padding: 0; list-style: none; }
	.caption { display: none; }
	.track li { display: flex; align-items: center; gap: 6px; color: #66707c; font-size: .9rem; font-weight: 600; white-space: nowrap; }
	.track li:not(:last-child)::after { content: ''; width: 22px; height: 2px; margin: 0 8px; background: #ddd3bf; }
	.track li.done:not(:last-child)::after { background: #b08a3c; }
	.marker { display: grid; place-items: center; flex: none; width: 24px; height: 24px; border: 2px solid #cfc6b3; border-radius: 50%; background: #fff; font-size: .75rem; font-variant-numeric: tabular-nums; }
	.marker svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; }
	.track li.done { color: #3f4b5a; } .track li.done .marker { border-color: #b08a3c; background: #b08a3c; color: #fff; }
	.track li.current { color: #182332; font-weight: 800; } .track li.current .marker { border-color: #182332; background: #182332; color: #e7c77f; }
	.state { color: #526070; font-size: .85rem; }
	.source { padding: 2px 8px; border-radius: 999px; background: #f1e3bd; color: #5b430f; font-size: .75rem; font-weight: 700; }
	.source.manual { background: #e6e9ee; color: #3f4b5a; }
	/* button.secondary: outranks the admin workspace's shared secondary button (bordered, light fill). */
	.stage button.secondary.link { min-height: 36px; padding: 4px 10px; border: 0; background: transparent; color: #71520b; font: inherit; font-size: .85rem; font-weight: 700; text-decoration: underline; text-underline-offset: 4px; cursor: pointer; }
	.stage button.secondary.link:hover:not(:disabled) { background: transparent; color: #182332; }
	.stage button.secondary.link:disabled { opacity: .55; cursor: not-allowed; }
	.steps { display: inline-flex; flex-wrap: wrap; gap: 4px; padding: 3px; border: 1px solid #e2d9c6; border-radius: 10px; background: #f6f1e6; }
	.stage .steps button.secondary { min-height: 40px; padding: 6px 12px; border: 0; border-radius: 7px; background: transparent; color: #3f4b5a; font: inherit; font-size: .9rem; font-weight: 650; cursor: pointer; white-space: nowrap; }
	.stage .steps button.secondary:hover:not(:disabled) { background: #ece3cf; color: #182332; }
	.stage .steps button.secondary[aria-pressed='true'] { background: #182332; color: #fff9ef; }
	.stage .steps button.secondary.sending { background: #ece3cf; color: #182332; }
	.stage .steps button.secondary:disabled { cursor: not-allowed; } .stage .steps button.secondary:disabled:not([aria-pressed='true']) { opacity: .6; }
	.hint { flex-basis: 100%; color: #526070; font-size: .8rem; }
	.error { flex-basis: 100%; margin: 0; padding: 10px 12px; border: 1px solid #dca8a8; border-radius: 8px; color: #8e1e1e; background: #fff7f7; }
	.stage .retry { min-height: 36px; margin-left: 6px; padding: 4px 12px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fff; color: #182332; font: inherit; font-weight: 650; cursor: pointer; }
	button:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	@media (max-width: 600px) {
		.track { flex-basis: 100%; }
		.track li { flex-direction: column; gap: 4px; flex: 1 1 0; position: relative; font-size: .75rem; white-space: normal; text-align: center; }
		.track { flex-wrap: nowrap; }
		.track li:not(:last-child)::after { position: absolute; z-index: 0; top: 11px; left: calc(50% + 16px); right: calc(-50% + 16px); width: auto; margin: 0; }
		/* Six names do not fit under the markers: one line names the current step (the list keeps them for screen readers). */
		.track .name { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
		.caption { display: block; flex-basis: 100%; color: #182332; font-size: .85rem; font-weight: 700; }
		.steps { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); width: 100%; }
	}
	.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
