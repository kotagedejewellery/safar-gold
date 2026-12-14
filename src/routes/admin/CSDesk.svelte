<script lang="ts">
	import { getContext, onMount } from 'svelte';
	import DeviceStatus from './DeviceStatus.svelte';
	import { goto } from '$app/navigation';
	const confirmAction = getContext<(message: string) => Promise<boolean>>('safar-admin-confirm');
	import { displayStage, displayStages, serviceStages } from '../../lib/service-stage';
	const stageLabel = (service: { service_stage: keyof typeof serviceStages | null; agreed: boolean }) => { const shown = displayStage(service.service_stage, service.agreed, false); return shown ? displayStages[shown] : 'Belum dimulai'; };
	type Lane = 'lm' | 'perhiasan';
	type DeskLane = { lane: Lane; waiting: number; next_id: string | null; next_number: number | null };
	type Service = { ticket_id: string; lane: Lane; number: number; service_date: string; session_started: boolean; desk_label: string | null; called_desk: string | null; tablet_connected: boolean; service_stage: keyof typeof serviceStages | null; agreed: boolean; identity_complete: boolean };
	type Session = { ticket_id: string; lane: Lane; number: number; service_date: string; cancelled: boolean; completed: boolean };
	type Inspection = { id: string; ticket_id: string; lane: Lane; number: number; service_date: string; description: string; phase: 'initial' | 'revalidation'; kind: string };
	type Called = { ticket_id: string; label: string; desk: string | null };
	type ServiceDesk = { id: string; label: string; has_tablet: boolean; held_by: string | null; showing: string | null };

	const query = `{ myQueueDesk { lanes { lane waiting next_id next_number } active { ticket_id lane number service_date session_started desk_label called_desk tablet_connected service_stage agreed identity_complete } }
		myServiceSessions { sessions { ticket_id lane number service_date cancelled completed } nextCursor }
		myPendingInspections { inspections { id ticket_id lane number service_date description phase kind } nextCursor } }`;
	const kinds: Record<string, string> = { magnet: 'Magnet', weight: 'Berat', water: 'Timbangan air', xrf: 'XRF' };
	const laneNames: Record<Lane, string> = { lm: 'Logam mulia', perhiasan: 'Perhiasan' };

	let lanes = $state<DeskLane[] | null>(null), active = $state<Service[]>([]), sessions = $state<Session[]>([]), inspections = $state<Inspection[]>([]);
	let moreSessions = $state(false), moreInspections = $state(false);
	let loading = $state(true), loadError = $state(false), inFlight = false;
	let callingId = $state<string | null>(null), startingId = $state<string | null>(null);
	let called = $state<Called | null>(null), notice = $state(''), actionError = $state('');
	let unplaced = $state<{ ticket_id: string; label: string; desk: string } | null>(null);
	let deskInfo = $state<{ desk: ServiceDesk | null; desks: ServiceDesk[] } | null>(null), deskChoice = $state(''), deskBusy = $state(false), deskError = $state(''), deskSaved = $state('');
	const deskQuery = 'desk { id label has_tablet held_by showing } desks { id label has_tablet held_by }';

	const number = (item: { lane: Lane; number: number }) => `${item.lane === 'lm' ? 'LM' : 'P'}-${String(item.number).padStart(3, '0')}`;
	const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
	function day(date: string) {
		const now = today(), yesterday = new Date(`${now}T00:00:00Z`); yesterday.setUTCDate(yesterday.getUTCDate() - 1);
		return date === now ? 'hari ini' : date === yesterday.toISOString().slice(0, 10) ? 'kemarin'
			: new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
	}
	const phases = { initial: 'pemeriksaan awal', revalidation: 'validasi ulang' } as const;
	const sessionHref = (ticketId: string) => `/admin/antrean?sesi=${ticketId}`;
	// Sesi saya lists only what Pelayanan aktif does not already show.
	const otherSessions = $derived(sessions.filter((session) => !active.some((service) => service.ticket_id === session.ticket_id)));
	// The service on this CS's desk tablet leads Pelayanan aktif; other rows step back to a secondary action.
	const atMyDesk = (service: Service) => service.session_started && deskInfo?.desk?.showing === number(service);

	async function graphql(source: string, variables: Record<string, unknown> = {}) {
		const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(8000), body: JSON.stringify({ query: source, variables }) });
		const result = await response.json();
		if (!response.ok || result.errors || !result.data) throw new Error(result.errors?.[0]?.extensions?.code ?? 'Unavailable');
		return result.data;
	}

	async function load() {
		if (inFlight) return;
		inFlight = true;
		try {
			const data = await graphql(query);
			lanes = data.myQueueDesk.lanes; active = data.myQueueDesk.active;
			sessions = data.myServiceSessions.sessions; moreSessions = Boolean(data.myServiceSessions.nextCursor);
			inspections = data.myPendingInspections.inspections; moreInspections = Boolean(data.myPendingInspections.nextCursor);
			loadError = false;
		} catch {
			// Never show stale numbers: a CS could otherwise call a ticket that is no longer next.
			lanes = null; active = []; sessions = []; inspections = []; loadError = true;
		} finally { inFlight = false; loading = false; }
	}

	// The desk this CS works at: services started by this CS show on that desk's customer tablet.
	async function loadDesk() {
		try { deskInfo = (await graphql(`{ myDesk { ${deskQuery} } }`)).myDesk; deskChoice = deskInfo?.desk?.id ?? ''; deskError = ''; }
		catch { deskInfo = null; deskError = 'Meja belum dapat dimuat. Muat ulang halaman untuk mencoba lagi.'; }
	}
	async function saveDesk(event: SubmitEvent) {
		event.preventDefault();
		if (deskBusy) return;
		// Leaving a desk empties its tablet, so a service still shown there is confirmed first.
		const leaving = deskInfo?.desk;
		if (leaving?.showing && deskChoice !== leaving.id && !(await confirmAction(`${leaving.showing} masih tampil di tablet ${leaving.label}. Pindah meja dan kosongkan tablet tersebut? Data sesi tetap tersimpan; tampilkan lagi dari halaman sesi bila perlu.`))) return;
		deskBusy = true; deskError = ''; deskSaved = '';
		try {
			deskInfo = (await graphql(`mutation($deskId: ID) { selectMyDesk(deskId: $deskId) { ${deskQuery} } }`, { deskId: deskChoice || null })).selectMyDesk;
			deskChoice = deskInfo?.desk?.id ?? '';
			deskSaved = deskInfo?.desk ? `Anda bekerja di ${deskInfo.desk.label}.` : 'Meja dilepas.';
		} catch (error) {
			deskError = error instanceof Error && error.message === 'DESK_AWAITING_CUSTOMER'
				? 'Meja ini masih menunggu pelanggan yang dipanggil CS lain. Pilih meja lain, atau tunggu sampai CS tersebut memulai sesi atau menandai nomornya tidak hadir.'
				: 'Meja ini sedang dipakai CS lain untuk pelayanan. Pilih meja lain atau minta CS tersebut melepasnya.';
			await loadDesk();
		}
		finally { deskBusy = false; }
	}

	async function call(lane: DeskLane) {
		if (callingId || !lane.next_id || lane.next_number === null) return;
		const id = lane.next_id, label = number({ lane: lane.lane, number: lane.next_number });
		callingId = id; notice = ''; actionError = ''; called = null;
		try {
			const result = await graphql('mutation($id: ID!) { callTicket(id: $id) { id desk_label } }', { id });
			called = { ticket_id: id, label, desk: result.callTicket.desk_label ?? null };
			await load();
		} catch {
			await load();
			// The response may have been lost after the call succeeded; the refreshed list tells us which case happened.
			const mine = active.find((service) => service.ticket_id === id);
			if (mine) called = { ticket_id: id, label, desk: mine.called_desk };
			else if (lanes && lanes.find((entry) => entry.lane === lane.lane)?.next_id !== id) {
				const next = lanes.find((entry) => entry.lane === lane.lane);
				notice = `${label} sudah dipanggil petugas lain. Daftar diperbarui${next?.next_number != null ? `; nomor berikutnya ${number({ lane: lane.lane, number: next.next_number })}` : ''}.`;
			} else actionError = `Pemanggilan ${label} belum dapat dipastikan. Periksa koneksi, lalu coba lagi.`;
		} finally { callingId = null; }
	}

	async function start(ticketId: string, label: string) {
		if (startingId) return;
		startingId = ticketId; actionError = ''; unplaced = null;
		try {
			const result = await graphql('mutation($ticketId: ID!) { openServiceSession(ticketId: $ticketId) { ticket_id unplaced_desk } }', { ticketId });
			// The session opened but could not be shown at the CS's desk: say so here instead of opening it silently.
			if (result.openServiceSession.unplaced_desk) { unplaced = { ticket_id: ticketId, label, desk: result.openServiceSession.unplaced_desk }; await load(); return; }
			await goto(sessionHref(ticketId));
		} catch {
			actionError = `Sesi ${label} belum dapat dibuka. Periksa koneksi dan pastikan Anda CS yang memanggil nomor ini, lalu coba lagi.`;
			await load();
		} finally { startingId = null; }
	}

	onMount(() => {
		void load(); void loadDesk();
		const timer = setInterval(() => { if (!document.hidden && !callingId && !startingId) void load(); }, 10000);
		const visible = () => { if (!document.hidden) void load(); };
		document.addEventListener('visibilitychange', visible);
		return () => { clearInterval(timer); document.removeEventListener('visibilitychange', visible); };
	});
</script>

<div class="desk">
	<!-- Until a desk is chosen the card is highlighted; it carries the only reminder about the tablet and the TV call. -->
	<section class="mydesk" class:needs={deskInfo !== null && !deskInfo.desk && deskInfo.desks.length > 0} aria-labelledby="desk-mine-title">
		<h2 id="desk-mine-title">Meja saya</h2>
		{#if deskInfo && deskInfo.desks.length === 0}
			<p>Admin belum menambahkan meja pelayanan.</p>
		{:else if deskInfo}
			<form onsubmit={saveDesk}>
				<label class="sr-only" for="my-desk">Meja tempat Anda bekerja</label>
				<select id="my-desk" bind:value={deskChoice} disabled={deskBusy}><option value="">Belum memilih meja</option>{#each deskInfo.desks as desk (desk.id)}<option value={desk.id}>{desk.label}{desk.has_tablet ? '' : ', tanpa tablet'}{desk.held_by ? `, dipakai ${desk.held_by}` : ''}</option>{/each}</select>
				<button class="secondary" disabled={deskBusy || deskChoice === (deskInfo.desk?.id ?? '')}>{deskBusy ? 'Menyimpan…' : 'Simpan meja'}</button>
			</form>
			<p>{#if deskInfo.desk}Pelayanan yang Anda mulai tampil otomatis di {deskInfo.desk.has_tablet ? `tablet pelanggan ${deskInfo.desk.label}` : `${deskInfo.desk.label} (belum ada tablet pelanggan)`}.{:else}Pilih meja agar pelayanan yang Anda mulai tampil otomatis di tablet pelanggan dan panggilan di TV menyebut meja Anda. Tanpa meja, TV meminta pelanggan menuju petugas.{/if}{#if deskInfo.desk?.showing}{' '}Sedang tampil: <strong>{deskInfo.desk.showing}</strong>.{/if}</p>
		{/if}
		{#if deskSaved}<p class="ok-text" role="status">{deskSaved}</p>{/if}
		{#if deskError}<p class="state error" role="alert">{deskError}</p>{/if}
	</section>

	<section aria-labelledby="desk-call-title">
		<div class="sec"><h2 id="desk-call-title">Panggil berikutnya</h2><small>Diperbarui otomatis setiap 10 detik</small></div>
		{#if loadError}
			<div class="state error" role="alert"><p>Antrean belum dapat dimuat. Nomor disembunyikan sampai data terbaru tersedia.</p><button class="secondary" onclick={() => { loading = true; void load(); }} disabled={loading}>Coba lagi</button></div>
		{:else if loading || !lanes}
			<p class="state" role="status">Memuat antrean…</p>
		{:else}
			<div class="lanes">
				{#each lanes as lane (lane.lane)}
					<div class="lane lane-{lane.lane}" class:empty={!lane.next_id}>
						<span class="mark" aria-hidden="true">{lane.lane === 'lm' ? 'LM' : 'P'}</span>
						<div class="lane-text"><strong>{laneNames[lane.lane]}</strong><span><b>{lane.waiting}</b> menunggu{#if lane.next_number !== null}{' '}<span class="next">, berikutnya {number({ lane: lane.lane, number: lane.next_number })}</span>{/if}</span></div>
						{#if lane.next_id && lane.next_number !== null}
							<button class="call" disabled={callingId !== null} onclick={() => call(lane)}>{callingId === lane.next_id ? 'Memanggil…' : `Panggil ${number({ lane: lane.lane, number: lane.next_number })}`}</button>
						{:else}
							<span class="none">Belum ada antrean</span>
						{/if}
					</div>
				{/each}
			</div>
		{/if}
		<!-- One call announces the number with the CS's desk; the session is started from Pelayanan aktif below. -->
		{#if called}
			<div class="toast" role="status"><span><strong>{called.label} dipanggil{called.desk ? ` ke ${called.desk}` : ''}</strong> dan tampil di TV. Mulai sesi dari Pelayanan aktif saat pelanggan tiba di meja.</span></div>
		{/if}
		{#if notice}<p class="state" role="status">{notice}</p>{/if}
		{#if unplaced}<p class="state error" role="alert"><span>Sesi {unplaced.label} sudah dibuka, tetapi belum tampil di tablet {unplaced.desk}. <a href={sessionHref(unplaced.ticket_id)}>Buka sesi {unplaced.label}</a>, lalu tekan "Tampilkan di {unplaced.desk}".</span></p>{/if}
		{#if actionError}<p class="state error" role="alert">{actionError}</p>{/if}
	</section>

	<section aria-labelledby="desk-active-title">
		<div class="sec"><h2 id="desk-active-title">Pelayanan aktif</h2><small>Nomor yang Anda panggil hari ini dan sesi Anda yang menempati meja</small></div>
		{#if !loadError && !loading}
			{#if active.length === 0}
				<p class="state">Belum ada pelayanan aktif. Panggil nomor lalu mulai sesi; pelayanan tampil di tablet meja Anda.</p>
			{:else}
				<ul class="active">
					{#each active as service (service.ticket_id)}
						<li class="service" class:mine={atMyDesk(service)}>
							<div class="num"><strong>{number(service)}</strong><small>{laneNames[service.lane]}, {day(service.service_date)}</small></div>
							<div class="chips">
								{#if !service.session_started}<span class="chip warn">Sesi belum dimulai</span>{#if service.called_desk}<span class="chip">Dipanggil ke {service.called_desk}</span>{/if}{:else}
									{#if atMyDesk(service)}<span class="chip here">Di meja Anda</span>{/if}
									<span class="chip">{service.desk_label ?? 'Belum di meja'}</span>
									{#if service.desk_label}<span class="chip" class:ok={service.tablet_connected} class:warn={!service.tablet_connected}>{service.tablet_connected ? 'Tablet terhubung' : 'Tablet belum terhubung'}</span>{/if}
									<span class="chip">Tahap: {stageLabel(service)}</span>
									{#if !service.identity_complete}<span class="chip warn">Identitas belum lengkap</span>{/if}
								{/if}
							</div>
							{#if service.session_started}<a class="go" class:quiet={!atMyDesk(service)} href={sessionHref(service.ticket_id)}>Lanjutkan pelayanan</a>
							{:else}<button class="go" disabled={startingId !== null} onclick={() => start(service.ticket_id, number(service))}>{startingId === service.ticket_id ? 'Membuka…' : 'Mulai sesi'}</button>{/if}
						</li>
					{/each}
				</ul>
			{/if}
		{/if}
		<DeviceStatus />
	</section>

	{#if !loadError && !loading}
		<div class="cols">
			<section class="panel" aria-labelledby="desk-sessions-title">
				<div class="panel-head"><h2 id="desk-sessions-title">Sesi saya</h2><a href="/admin/antrean#sesi-saya">Lihat semua</a></div>
				{#if sessions.length === 0}<p class="empty">Belum ada sesi yang Anda mulai.</p>{:else if otherSessions.length === 0}<p class="empty">Semua sesi Anda sedang aktif di atas.</p>{:else}
					<ul>{#each otherSessions.slice(0, 4) as session (session.ticket_id)}<li><strong>{number(session)}</strong><span>{laneNames[session.lane]}, {day(session.service_date)}{#if session.cancelled}{' '}<em class="pill bad">Dibatalkan</em>{:else if session.completed}{' '}<em class="pill done">Selesai</em>{/if}</span><a href={sessionHref(session.ticket_id)} aria-label={`Buka sesi ${number(session)} tanggal ${session.service_date}`}>Buka</a></li>{/each}</ul>
					{#if moreSessions || otherSessions.length > 4}<p class="more">Sesi lainnya ada di halaman Antrean.</p>{/if}
				{/if}
			</section>
			<section class="panel" aria-labelledby="desk-inspections-title">
				<div class="panel-head"><h2 id="desk-inspections-title">Pemeriksaan tertunda</h2><a href="/admin/antrean#pemeriksaan-tertunda">Lihat semua</a></div>
				{#if inspections.length === 0}<p class="empty">Tidak ada catatan pemeriksaan tertunda.</p>{:else}
					<ul>{#each inspections.slice(0, 4) as inspection (inspection.id)}<li><strong>{number(inspection)}</strong><span>{kinds[inspection.kind] ?? inspection.kind} pada {inspection.description}, {phases[inspection.phase]}</span><a href={sessionHref(inspection.ticket_id)} aria-label={`Buka sesi ${number(inspection)} tanggal ${inspection.service_date}`}>Buka</a></li>{/each}</ul>
					{#if moreInspections || inspections.length > 4}<p class="more">Pemeriksaan lainnya ada di halaman Antrean.</p>{/if}
				{/if}
			</section>
		</div>
	{/if}
</div>

<style>
	.desk { container: desk / inline-size; display: grid; gap: 8px; }
	.mydesk { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 8px 16px; padding: 14px 18px; border: 1px solid #e9e1d2; border-radius: 14px; background: #fffcf6; }
	.mydesk.needs { border-color: #e2c873; background: #f6ecd0; } .mydesk.needs > p { color: #4d3808; }
	.mydesk h2 { font-size: 1.1rem; } .mydesk form { display: flex; flex-wrap: wrap; gap: 8px; }
	.mydesk select { min-width: 14rem; min-height: 44px; padding: 8px 12px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fff; font: inherit; }
	.mydesk > p, .mydesk > .state { grid-column: 1 / -1; margin: 0; color: #526070; font-size: .875rem; } .mydesk .ok-text { color: #22543a; font-weight: 650; }
	.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
	select:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.sec { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 4px 16px; margin: 20px 0 12px; }
	h2 { margin: 0; color: #182332; font: 700 1.3rem/1.25 'Safar Playfair', Georgia, serif; }
	.sec small { color: #526070; font-size: .82rem; }
	.lanes { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
	.lane { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 16px; padding: 20px 22px; border-radius: 16px; }
	.lane-lm { background: #f6e7b4; } .lane-perhiasan { background: #dbe4f5; }
	.mark { display: grid; place-items: center; width: 54px; height: 54px; border-radius: 50%; font-weight: 800; font-size: .9rem; }
	.lane-lm .mark { background: #c89116; color: #182332; } .lane-perhiasan .mark { background: #2f4f8f; color: #fffcf6; }
	.lane-text { display: grid; gap: 2px; min-width: 0; } .lane-text strong { color: #182332; font-size: 1.05rem; }
	.lane-text span { color: #3f4b5a; font-size: .875rem; } .lane-text .next { white-space: nowrap; } .lane-text b { margin-right: 4px; color: #182332; font-size: 1.5rem; font-variant-numeric: tabular-nums; }
	.call { min-height: 54px; padding: 12px 20px; border: 0; border-radius: 10px; font: inherit; font-weight: 800; white-space: nowrap; cursor: pointer; }
	.lane-lm .call { background: #c89116; color: #182332; } .lane-lm .call:hover:not(:disabled) { background: #d9a42e; }
	.lane-perhiasan .call { background: #2f4f8f; color: #fffcf6; } .lane-perhiasan .call:hover:not(:disabled) { background: #3b5ea3; }
	.call:disabled { cursor: not-allowed; opacity: .6; }
	.none { color: #3f4b5a; font-size: .95rem; font-weight: 650; white-space: nowrap; }
	.lane.empty { padding-block: 14px; } .lane.empty .mark { width: 44px; height: 44px; }
	.toast { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; margin-top: 12px; padding: 14px 18px; border-radius: 12px; background: #182332; color: #fffcf6; }
	.state { margin: 12px 0 0; padding: 14px 16px; border: 1px dashed #d8cbb0; border-radius: 10px; background: rgba(255, 252, 246, .7); color: #526070; line-height: 1.5; }
	.state.error { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; border: 1px solid #dca8a8; background: #fff7f7; color: #8e1e1e; } .state.error p { margin: 0; } .state.error a { color: inherit; font-weight: 700; text-underline-offset: 3px; }
	.secondary { min-height: 44px; padding: 10px 16px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fffcf6; color: #182332; font: inherit; font-weight: 650; cursor: pointer; }
	.active { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
	.service { display: grid; grid-template-columns: minmax(9rem, auto) minmax(0, 1fr) auto; align-items: center; gap: 16px; padding: 14px 18px; border: 1px solid #e9e1d2; border-radius: 14px; background: #fffcf6; }
	.num { display: grid; } .num strong { color: #182332; font-size: 1.3rem; font-variant-numeric: tabular-nums; } .num small { color: #526070; font-size: .78rem; font-weight: 600; }
	.chips { display: flex; flex-wrap: wrap; gap: 6px; }
	.chip { padding: 4px 10px; border-radius: 99px; background: #efe9da; color: #3f4b5a; font-size: .78rem; font-weight: 700; }
	.chip.ok { background: #dcefe0; color: #22543a; } .chip.here { background: #182332; color: #f0d79c; }
	.service.mine { border-color: #c89116; background: #fdf6e3; box-shadow: 0 0 0 1px #c89116; } .chip.warn { background: #f8e2c2; color: #7a4b06; }
	.go { display: inline-flex; align-items: center; min-height: 44px; padding: 10px 16px; border: 0; border-radius: 9px; background: #c89116; color: #182332; font: inherit; font-size: .875rem; font-weight: 800; text-decoration: none; white-space: nowrap; cursor: pointer; } .go:hover:not(:disabled) { background: #d9a42e; } .go:disabled { opacity: .6; cursor: not-allowed; }
	.go.quiet { border: 1px solid #c9c5bb; background: #fffcf6; color: #182332; } .go.quiet:hover { background: #f3eee3; }
	.cols { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; gap: 16px; margin-top: 16px; }
	.panel { padding: 18px 20px; border: 1px solid #e9e1d2; border-radius: 14px; background: #fffcf6; }
	.panel-head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; margin-bottom: 8px; } .panel h2 { font-size: 1.1rem; }
	.panel ul { margin: 0; padding: 0; list-style: none; }
	.panel li { display: grid; grid-template-columns: minmax(0, auto) minmax(0, 1fr) auto; align-items: baseline; gap: 12px; padding: 10px 0; border-top: 1px solid #eee7d9; font-size: .875rem; overflow-wrap: anywhere; }
	.panel li span { color: #526070; } .panel a { color: #71520b; font-size: .85rem; font-weight: 700; text-underline-offset: 4px; }
	.panel .empty { margin: 0; padding: 10px 0 0; border-top: 1px solid #eee7d9; color: #526070; font-size: .875rem; }
	.more { margin: 8px 0 0; color: #526070; font-size: .82rem; }
	.pill { margin-left: 6px; padding: 2px 8px; border-radius: 99px; font-size: .75rem; font-style: normal; font-weight: 700; white-space: nowrap; }
	.pill.done { background: #dcefe0; color: #22543a; } .pill.bad { background: #f8dada; color: #8e1e1e; }
	button:focus-visible, a:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	@container desk (max-width: 760px) {
		.lanes, .cols, .mydesk { grid-template-columns: 1fr; }
		.service { grid-template-columns: 1fr; gap: 10px; } .go { justify-self: start; }
	}
	@container desk (max-width: 600px) {
		.mydesk form { display: grid; } .mydesk select { min-width: 0; width: 100%; }
	}
	@container desk (max-width: 420px) {
		.lane { grid-template-columns: auto minmax(0, 1fr); } .call, .none { grid-column: 1 / -1; } .call { width: 100%; }
		.panel li { grid-template-columns: 1fr auto; } .panel li span { grid-column: 1 / -1; grid-row: 2; }
	}
</style>
