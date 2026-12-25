<script lang="ts">
	import { onMount } from 'svelte';
	import DeviceStatus from './DeviceStatus.svelte';
	import { serviceDate as day } from '../../lib/customer-format';
	import { displayStage, serviceStages, stageName, type Intent } from '../../lib/service-stage';
	const stageLabel = (service: { service_stage: keyof typeof serviceStages | null; agreed: boolean; lane: 'lm' | 'perhiasan'; transaction_intent?: Intent }) => { const shown = displayStage(service.service_stage, service.agreed, false, service.lane); return shown ? stageName(shown, service.transaction_intent ?? null) : 'Belum dimulai'; };
	// Store-wide services in progress: the CS desk's "Pelayanan aktif" for every CS, without customer identity.
	type Lane = 'lm' | 'perhiasan';
	type Service = { ticket_id: string; lane: Lane; number: number; service_date: string; cs_name: string | null; session_started: boolean; desk_label: string | null; tablet_connected: boolean; service_stage: keyof typeof serviceStages | null; agreed: boolean; transaction_intent: Intent; since: string | null };
	// Pengalihan sesi shows the list without device status and asks for a refresh after a transfer.
	let { onTransfer, devices = true, refresh = 0 }: { onTransfer: (request: { date: string; lane: Lane; number: number }) => void; devices?: boolean; refresh?: number } = $props();
	let services = $state<Service[]>([]), truncated = $state(false), loading = $state(true), error = $state(false), refreshing = false;
	let now = $state(Date.now()), showAll = $state(false);
	const preview = 6;
	const laneNames: Record<Lane, string> = { lm: 'Logam mulia', perhiasan: 'Perhiasan' };
	const number = (item: { lane: Lane; number: number }) => `${item.lane === 'lm' ? 'LM' : 'P'}-${String(item.number).padStart(3, '0')}`;
	const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
	// A called number whose session has not started after this long is marked, like a long-waiting payment for Finance.
	const longWait = 15;
	const minutesSince = (since: string | null) => since ? Math.max(0, Math.floor((now - Date.parse(since)) / 60000)) : 0;
	function elapsed(since: string | null) {
		if (!since) return null;
		const minutes = minutesSince(since);
		return minutes < 60 ? `${minutes} mnt` : `${Math.floor(minutes / 60)} j ${minutes % 60} mnt`;
	}
	async function load(background = false) {
		if (background) { if (refreshing || loading) return; refreshing = true; } else loading = true;
		try {
			const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(8000), body: JSON.stringify({ query: '{ adminActiveServices { services { ticket_id lane number service_date cs_name session_started desk_label tablet_connected service_stage agreed transaction_intent since } truncated } }' }) });
			const result = await response.json();
			if (!response.ok || result.errors || !result.data?.adminActiveServices) throw new Error('Unavailable');
			({ services, truncated } = result.data.adminActiveServices); error = false; now = Date.now();
		} catch { services = []; error = true; }
		finally { if (background) refreshing = false; else loading = false; }
	}
	onMount(() => {
		void load();
		const refresh = () => { if (!document.hidden) void load(true); };
		const timer = setInterval(refresh, 10000);
		document.addEventListener('visibilitychange', refresh);
		return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
	});
	$effect(() => { if (refresh) void load(true); });
</script>

<section class="running" aria-labelledby="running-title">
	<div class="sec"><h2 id="running-title">Pelayanan berjalan</h2><small>Semua CS, tanpa data pelanggan. Diperbarui otomatis setiap 10 detik.</small></div>
	{#if error}<div class="state error" role="alert"><p>Pelayanan berjalan tidak dapat dimuat. Periksa koneksi atau sesi Anda.</p><button class="secondary" onclick={() => load()}>Coba lagi</button></div>
	{:else if loading}<p class="state" role="status">Memuat pelayanan berjalan…</p>
	{:else if services.length === 0}<p class="state">Tidak ada pelayanan yang sedang berjalan.</p>
	{:else}
		<ul>
			{#each showAll ? services : services.slice(0, preview) as service (service.ticket_id)}
				<li class="service">
					<div class="num"><strong>{number(service)}</strong><small>{laneNames[service.lane]}{service.service_date !== today() ? `, ${day(service.service_date)}` : ''}</small></div>
					<div class="detail">
						<span class="cs">{service.cs_name ?? 'CS tidak diketahui'}</span>
						<div class="chips">
							{#if !service.session_started}<span class="chip warn">Dipanggil, sesi belum dimulai</span>{:else}
								<span class="chip">{service.desk_label ?? 'Belum di meja'}</span>
								{#if service.desk_label}<span class="chip" class:ok={service.tablet_connected} class:warn={!service.tablet_connected}>{service.tablet_connected ? 'Tablet terhubung' : 'Tablet belum terhubung'}</span>{/if}
								<span class="chip">Tahap: {stageLabel(service)}</span>
							{/if}
							{#if elapsed(service.since)}<span class="chip" class:late={!service.session_started && minutesSince(service.since) >= longWait}>{service.session_started ? 'Berjalan' : 'Menunggu'} {elapsed(service.since)}</span>{/if}
						</div>
					</div>
					{#if service.session_started}<button class="secondary" onclick={() => onTransfer({ date: service.service_date, lane: service.lane, number: service.number })} aria-label={`Alihkan sesi ${number(service)} dari ${service.cs_name ?? 'CS'}`}>Alihkan</button>{/if}
				</li>
			{/each}
		</ul>
		{#if services.length > preview}<button class="secondary toggle" aria-expanded={showAll} onclick={() => showAll = !showAll}>{showAll ? 'Tampilkan lebih sedikit' : `Tampilkan semua (${services.length}${truncated ? '+' : ''})`}</button>{/if}
		{#if showAll && truncated}<p class="more">Menampilkan 50 pelayanan terbaru.</p>{/if}
	{/if}
	{#if devices}<DeviceStatus admin />{/if}
</section>

<style>
	.running { margin-top: 28px; }
	.sec { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 4px 16px; margin: 0 0 12px; }
	h2 { margin: 0; color: #182332; font: 700 1.3rem/1.25 'Safar Playfair', Georgia, serif; }
	.sec small { color: #526070; font-size: .82rem; }
	ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 520px), 1fr)); gap: 10px; margin: 0; padding: 0; list-style: none; }
	.service { display: grid; grid-template-columns: minmax(6.5rem, auto) minmax(0, 1fr) auto; align-items: center; gap: 16px; padding: 14px 18px; border: 1px solid #e9e1d2; border-radius: 14px; background: #fffcf6; }
	.num { display: grid; } .num strong { color: #182332; font-size: 1.3rem; font-variant-numeric: tabular-nums; } .num small { color: #526070; font-size: .78rem; font-weight: 600; }
	.detail { display: grid; gap: 6px; min-width: 0; } .cs { color: #182332; font-weight: 700; overflow-wrap: anywhere; }
	.chips { display: flex; flex-wrap: wrap; gap: 6px; }
	.chip { padding: 4px 10px; border-radius: 99px; background: #efe9da; color: #3f4b5a; font-size: .78rem; font-weight: 700; }
	.chip.ok { background: #dcefe0; color: #22543a; } .chip.warn { background: #f8e2c2; color: #7a4b06; } .chip.late { background: #f6dede; color: #6e1a1a; }
	.secondary { min-height: 44px; padding: 10px 16px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fffcf6; color: #182332; font: inherit; font-weight: 650; cursor: pointer; }
	.secondary:hover { border-color: #9b7110; }
	.secondary:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.state { margin: 0; padding: 14px 16px; border: 1px dashed #d8cbb0; border-radius: 10px; background: rgba(255, 252, 246, .7); color: #526070; line-height: 1.5; }
	.state.error { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; border: 1px solid #dca8a8; background: #fff7f7; color: #8e1e1e; } .state.error p { margin: 0; }
	.toggle { margin-top: 12px; }
	.more { margin: 10px 0 0; color: #526070; font-size: .85rem; }
	@media (max-width: 600px) { .service { grid-template-columns: 1fr auto; } .detail { grid-column: 1 / -1; grid-row: 2; } }
</style>
