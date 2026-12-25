<script lang="ts">
	import { getContext, onMount } from 'svelte';
	import DeviceStatus from './DeviceStatus.svelte';
	import { ABSENT_AFTER_RECALLS, REMIND_SECONDS, callRefusalText, callSummary, waitedSeconds } from '../../lib/queue-call';
	import { goto } from '$app/navigation';
	import { takeClosedService, type ClosedService } from '../../lib/closed-service';
	const confirmAction = getContext<(message: string) => Promise<boolean>>('safar-admin-confirm');
	import { displayStage, serviceStages, stageName, type Intent } from '../../lib/service-stage';
	const stageLabel = (service: { service_stage: keyof typeof serviceStages | null; agreed: boolean; lane: 'lm' | 'perhiasan'; transaction_intent?: Intent }) => { const shown = displayStage(service.service_stage, service.agreed, false, service.lane); return shown ? stageName(shown, service.transaction_intent ?? null) : 'Belum dimulai'; };
	type Lane = 'lm' | 'perhiasan';
	type DeskLane = { lane: Lane; waiting: number; next_id: string | null; next_number: number | null };
	type Service = { ticket_id: string; lane: Lane; number: number; service_date: string; call_name: string | null; session_started: boolean; desk_label: string | null; called_desk: string | null; tablet_connected: boolean; service_stage: keyof typeof serviceStages | null; agreed: boolean; transaction_intent: Intent; identity_complete: boolean; recall_count: number | null; called_seconds_ago: number | null };
	type Absent = { ticket_id: string; lane: Lane; number: number };
	type Session = { ticket_id: string; lane: Lane; number: number; service_date: string; cancelled: boolean; completed: boolean };
	type Inspection = { id: string; ticket_id: string; lane: Lane; number: number; service_date: string; description: string; phase: 'initial' | 'revalidation'; kind: string };
	type Availability = { state: 'no_desk' | 'paused' | 'soon' | 'ready' | 'awaiting' | 'serving'; accepting: boolean; ready_in: number | null };
	type Called = { ticket_id: string; label: string; desk: string | null };
	type ServiceDesk = { id: string; label: string; has_tablet: boolean; held_by: string | null; showing: string | null };

	const query = `{ myQueueDesk { lanes { lane waiting next_id next_number } active { ticket_id lane number service_date call_name session_started desk_label called_desk tablet_connected service_stage agreed transaction_intent identity_complete recall_count called_seconds_ago } absent { ticket_id lane number } availability { state accepting ready_in } }
		myServiceSessions { sessions { ticket_id lane number service_date cancelled completed } nextCursor }
		myPendingInspections { inspections { id ticket_id lane number service_date description phase kind } nextCursor } }`;
	const kinds: Record<string, string> = { magnet: 'Magnet', weight: 'Berat', water: 'Timbangan air', xrf: 'XRF', pmv: 'PMV' };
	const laneNames: Record<Lane, string> = { lm: 'Logam mulia', perhiasan: 'Perhiasan' };

	let lanes = $state<DeskLane[] | null>(null), active = $state<Service[]>([]), absent = $state<Absent[]>([]), sessions = $state<Session[]>([]), inspections = $state<Inspection[]>([]);
	let moreSessions = $state(false), moreInspections = $state(false);
	let loading = $state(true), loadError = $state(false), inFlight = false;
	let availability = $state<Availability | null>(null), availabilityBusy = $state(false), closed = $state<ClosedService | null>(null);
	let startingId = $state<string | null>(null);
	let called = $state<Called | null>(null), actionError = $state('');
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
			// A number the queue just assigned to this CS is announced here as on the TV.
			const fresh = lanes && (data.myQueueDesk.active as Service[]).find((service) => !service.session_started && !active.some((known) => known.ticket_id === service.ticket_id) && !absent.some((known) => known.ticket_id === service.ticket_id));
			if (fresh) { called = { ticket_id: fresh.ticket_id, label: number(fresh), desk: fresh.called_desk }; closed = null; queueMessage = ''; actionError = ''; }
			availability = data.myQueueDesk.availability;
			lanes = data.myQueueDesk.lanes; active = data.myQueueDesk.active; absent = data.myQueueDesk.absent; loadedAt = Date.now();
			sessions = data.myServiceSessions.sessions; moreSessions = Boolean(data.myServiceSessions.nextCursor);
			inspections = data.myPendingInspections.inspections; moreInspections = Boolean(data.myPendingInspections.nextCursor);
			loadError = false;
		} catch {
			// Never show stale numbers: a CS could otherwise call a ticket that is no longer next.
			lanes = null; availability = null; active = []; absent = []; sessions = []; inspections = []; loadError = true;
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
			await load();
			deskSaved = deskInfo?.desk ? `Anda bekerja di ${deskInfo.desk.label}.` : 'Meja dilepas.';
		} catch (error) {
			deskError = error instanceof Error && error.message === 'DESK_AWAITING_CUSTOMER'
				? 'Meja ini masih menunggu pelanggan yang dipanggil CS lain. Pilih meja lain, atau tunggu sampai CS tersebut memulai sesi atau menandai nomornya tidak hadir.'
				: 'Meja ini sedang dipakai CS lain untuk pelayanan. Pilih meja lain atau minta CS tersebut melepasnya.';
			await loadDesk();
		}
		finally { deskBusy = false; }
	}

	let loadedAt = $state(Date.now()), clock = $state(Date.now());
	// Taking numbers or pausing. While the CS is ready the server calls the next number to their desk by itself.
	const nextIn = $derived(availability?.state === 'soon' ? Math.max(0, (availability.ready_in ?? 0) - Math.floor(Math.max(0, clock - loadedAt) / 1000)) : 0);
	const readyText = $derived.by(() => {
		const state = availability?.state, desk = deskInfo?.desk?.label ?? 'meja Anda', after = availability?.accepting ? 'Nomor berikutnya dipanggil setelah pelayanan ini selesai.' : 'Setelah ini Anda jeda dan tidak menerima nomor baru.';
		if (state === 'no_desk') return { title: 'Meja belum dipilih', detail: 'Pilih meja di atas untuk mulai menerima antrean.' };
		if (state === 'soon') return { title: `Nomor berikutnya dalam ${nextIn} detik`, detail: `Nomor yang menunggu dipanggil otomatis ke ${desk}.` };
		if (state === 'ready') return { title: 'Siap menerima antrean', detail: `Nomor berikutnya dipanggil otomatis ke ${desk}.` };
		if (state === 'awaiting') return { title: 'Menunggu pelanggan tiba', detail: after };
		if (state === 'serving') return { title: 'Sedang melayani', detail: after };
		return { title: 'Jeda', detail: 'Nomor baru tidak dipanggil ke meja Anda.' };
	});
	async function setAccepting(accepting: boolean) {
		if (availabilityBusy) return;
		availabilityBusy = true; actionError = '';
		try { availability = (await graphql('mutation($accepting: Boolean!) { setQueueAvailability(accepting: $accepting) { state accepting ready_in } }', { accepting })).setQueueAvailability; }
		catch (error) { actionError = callRefusalText[error instanceof Error ? error.message : ''] ?? 'Status belum dapat disimpan. Periksa koneksi, lalu coba lagi.'; }
		finally { availabilityBusy = false; }
		await load();
	}

	// A called customer who has not come: the row turns amber and suggests a recall, then offers the absence.
	const late = (service: Service) => !service.session_started && (waitedSeconds(service.called_seconds_ago, loadedAt, clock) ?? 0) >= REMIND_SECONDS;
	const callLine = (service: Service) => callSummary(service.recall_count, waitedSeconds(service.called_seconds_ago, loadedAt, clock));
	// Recall and absence reuse the request id kept in the tab (shared with the Antrean page), so a retry after a lost
	// answer never calls twice.
	const recallKey = 'safar-queue-recall-pending', absenceKey = 'safar-queue-absence-pending';
	const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
	let pendingRecall = $state<{ ticketId: string; requestId: string } | null>(null);
	let pendingAbsence = $state<{ ticketId: string; requestId: string; action: 'absent' | 'restore' } | null>(null);
	let queueBusy = $state<string | null>(null), queueMessage = $state('');
	function readPending() {
		try {
			const recall = JSON.parse(sessionStorage.getItem(recallKey) ?? 'null');
			pendingRecall = recall && uuid.test(recall.ticketId) && uuid.test(recall.requestId) ? recall : null;
			const absence = JSON.parse(sessionStorage.getItem(absenceKey) ?? 'null');
			pendingAbsence = absence && uuid.test(absence.ticketId) && uuid.test(absence.requestId) && ['absent', 'restore'].includes(absence.action) ? absence : null;
		} catch { pendingRecall = null; pendingAbsence = null; }
	}
	async function recall(service: Service) {
		if (queueBusy || (pendingRecall && pendingRecall.ticketId !== service.ticket_id)) return;
		const label = number(service);
		actionError = ''; called = null; queueMessage = '';
		try {
			if (!pendingRecall) { pendingRecall = { ticketId: service.ticket_id, requestId: crypto.randomUUID() }; sessionStorage.setItem(recallKey, JSON.stringify(pendingRecall)); }
		} catch { actionError = 'Penyimpanan browser tidak tersedia. Panggilan ulang belum dikirim.'; pendingRecall = null; return; }
		queueBusy = service.ticket_id;
		try {
			await graphql('mutation($ticketId: ID!, $requestId: ID!) { recallTicket(ticketId: $ticketId, requestId: $requestId) { id } }', pendingRecall);
			sessionStorage.removeItem(recallKey); pendingRecall = null;
			queueMessage = `${label} dipanggil ulang${service.called_desk ? ` ke ${service.called_desk}` : ''} dan dibacakan lagi di TV.`;
		} catch { actionError = `Panggilan ulang ${label} belum dapat dipastikan. Tekan Panggil ulang lagi untuk mengirim permintaan yang sama.`; }
		finally { queueBusy = null; await load(); }
	}
	async function changeAbsence(ticketId: string, label: string, action: 'absent' | 'restore') {
		if (queueBusy || (pendingAbsence && (pendingAbsence.ticketId !== ticketId || pendingAbsence.action !== action))) return;
		if (!pendingAbsence && !(await confirmAction(action === 'absent'
			? `Tandai ${label} tidak hadir? Nomor keluar dari Pelayanan aktif dan dapat dipulihkan bila pelanggan datang.`
			: `Pulihkan ${label} ke status dipanggil? Nomor kembali ke Pelayanan aktif tanpa dibacakan di TV.`))) return;
		actionError = ''; called = null; queueMessage = '';
		try {
			if (!pendingAbsence) { pendingAbsence = { ticketId, requestId: crypto.randomUUID(), action }; sessionStorage.setItem(absenceKey, JSON.stringify(pendingAbsence)); }
		} catch { actionError = 'Penyimpanan browser tidak tersedia. Perubahan belum dikirim.'; pendingAbsence = null; return; }
		queueBusy = ticketId;
		try {
			await graphql('mutation($ticketId: ID!, $requestId: ID!, $action: AbsenceAction!) { setAbsence(ticketId: $ticketId, requestId: $requestId, action: $action) { status } }', pendingAbsence);
			sessionStorage.removeItem(absenceKey); pendingAbsence = null;
			queueMessage = action === 'absent' ? `${label} ditandai tidak hadir.` : `${label} kembali ke Pelayanan aktif.`;
		} catch { actionError = `Perubahan status ${label} belum dapat dipastikan, atau sesi sudah dimulai. Coba lagi atau periksa halaman Antrean.`; }
		finally { queueBusy = null; await load(); }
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
		closed = takeClosedService();
		void load(); void loadDesk(); readPending();
		const timer = setInterval(() => { if (!document.hidden && !availabilityBusy && !startingId && !queueBusy) void load(); }, 5000);
		const ticking = setInterval(() => { clock = Date.now(); if (availability?.state === 'soon' && nextIn === 0 && !document.hidden && !availabilityBusy) void load(); }, 1000);
		const visible = () => { if (!document.hidden) void load(); };
		document.addEventListener('visibilitychange', visible);
		return () => { clearInterval(timer); clearInterval(ticking); document.removeEventListener('visibilitychange', visible); };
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
		<div class="sec"><h2 id="desk-call-title">Antrean</h2><small>Nomor dipanggil ke meja Anda selama dashboard ini terbuka</small></div>
		{#if loadError}
			<div class="state error" role="alert"><p>Antrean belum dapat dimuat. Nomor disembunyikan sampai data terbaru tersedia.</p><button class="secondary" onclick={() => { loading = true; void load(); }} disabled={loading}>Coba lagi</button></div>
		{:else if loading || !lanes}
			<p class="state" role="status">Memuat antrean…</p>
		{:else}
			{#if availability}
				<div class="ready {availability.state}">
					<div><strong>{readyText.title}</strong><span>{readyText.detail}</span></div>
					<div class="ready-actions">
						{#if availability.state === 'soon'}<button class="go" disabled={availabilityBusy} onclick={() => setAccepting(true)}>Siap sekarang</button>{/if}
						{#if availability.state !== 'no_desk'}
							{#if availability.accepting && availability.state !== 'paused'}<button class="secondary" disabled={availabilityBusy} onclick={() => setAccepting(false)}>{availability.state === 'awaiting' || availability.state === 'serving' ? 'Jeda setelah ini' : 'Jeda'}</button>
							{:else}<button class="go" disabled={availabilityBusy} onclick={() => setAccepting(true)}>Siap menerima antrean</button>{/if}
						{/if}
					</div>
				</div>
			{/if}
			<div class="lanes">
				{#each lanes as lane (lane.lane)}
					<div class="lane lane-{lane.lane}" class:empty={!lane.next_id}>
						<span class="mark" aria-hidden="true">{lane.lane === 'lm' ? 'LM' : 'P'}</span>
						<div class="lane-text"><strong>{laneNames[lane.lane]}</strong><span><b>{lane.waiting}</b> menunggu{#if lane.next_number !== null}{' '}<span class="next">, berikutnya {number({ lane: lane.lane, number: lane.next_number })}</span>{/if}</span></div>
						{#if !lane.next_id}<span class="none">Belum ada antrean</span>{/if}
					</div>
				{/each}
			</div>
		{/if}
		{#if closed}
			<div class="toast" role="status"><span><strong>Pelayanan {closed.label} {closed.outcome === 'completed' ? 'selesai' : 'dibatalkan'}.</strong> Meja dan tablet sudah dilepas.</span><a href={`${sessionHref(closed.ticket_id)}&tab=draft`}>{closed.outcome === 'completed' ? 'Buka dokumen' : 'Lihat sesi'}</a></div>
		{/if}
		<!-- One call announces the number with the CS's desk; the session is started from Pelayanan aktif below. -->
		{#if called}
			<div class="toast" role="status"><span><strong>{called.label} dipanggil{called.desk ? ` ke ${called.desk}` : ''}</strong> dan tampil di TV. Mulai sesi dari Pelayanan aktif saat pelanggan tiba di meja.</span></div>
		{/if}
		{#if queueMessage}<div class="toast" role="status"><span><strong>{queueMessage}</strong></span></div>{/if}
		{#if unplaced}<p class="state error" role="alert"><span>Sesi {unplaced.label} sudah dibuka, tetapi belum tampil di tablet {unplaced.desk}. <a href={sessionHref(unplaced.ticket_id)}>Buka sesi {unplaced.label}</a>, lalu tekan "Tampilkan di {unplaced.desk}".</span></p>{/if}
		{#if actionError}<p class="state error" role="alert">{actionError}</p>{/if}
	</section>

	<section aria-labelledby="desk-active-title">
		<div class="sec"><h2 id="desk-active-title">Pelayanan aktif</h2><small>Nomor yang Anda panggil hari ini dan sesi Anda yang menempati meja</small></div>
		{#if !loadError && !loading}
			{#if active.length === 0}
				<p class="state">Belum ada pelayanan aktif. Nomor yang dipanggil ke meja Anda tampil di sini; mulai sesi saat pelanggan tiba.</p>
			{:else}
				<ul class="active">
					{#each active as service (service.ticket_id)}
						<li class="service" class:mine={atMyDesk(service)} class:late={late(service)}>
							<div class="num"><strong>{number(service)}</strong>{#if service.call_name}<span class="greet">Sapa: <b>{service.call_name}</b></span>{/if}<small>{laneNames[service.lane]}, {day(service.service_date)}</small></div>
							<div class="chips">
								{#if !service.session_started}<span class="chip warn">Sesi belum dimulai</span>{#if service.called_desk}<span class="chip">Dipanggil ke {service.called_desk}</span>{/if}<span class="chip">{callLine(service)}</span>
									{#if late(service)}<span class="late-hint">Belum datang? Panggil ulang agar dibacakan lagi di TV.</span>{/if}{:else}
									{#if atMyDesk(service)}<span class="chip here">Di meja Anda</span>{/if}
									<span class="chip">{service.desk_label ?? 'Belum di meja'}</span>
									{#if service.desk_label}<span class="chip" class:ok={service.tablet_connected} class:warn={!service.tablet_connected}>{service.tablet_connected ? 'Tablet terhubung' : 'Tablet belum terhubung'}</span>{/if}
									<span class="chip">Tahap: {stageLabel(service)}</span>
									{#if !service.identity_complete}<span class="chip warn">Identitas belum lengkap</span>{/if}
								{/if}
							</div>
							{#if service.session_started}<a class="go" class:quiet={!atMyDesk(service)} href={sessionHref(service.ticket_id)}>Lanjutkan pelayanan</a>
							{:else}<div class="row-actions">
								{#if (service.recall_count ?? 0) >= ABSENT_AFTER_RECALLS}<button class="text-action" disabled={queueBusy !== null || startingId !== null || (pendingAbsence !== null && pendingAbsence.ticketId !== service.ticket_id)} onclick={() => changeAbsence(service.ticket_id, number(service), 'absent')}>Tandai tidak hadir</button>{/if}
								<button class="recall" class:urgent={late(service)} disabled={queueBusy !== null || startingId !== null || (pendingRecall !== null && pendingRecall.ticketId !== service.ticket_id)} onclick={() => recall(service)} aria-label={`Panggil ulang ${number(service)}`}>{queueBusy === service.ticket_id ? 'Memanggil…' : 'Panggil ulang'}</button>
								<button class="go" disabled={startingId !== null || queueBusy !== null} onclick={() => start(service.ticket_id, number(service))}>{startingId === service.ticket_id ? 'Membuka…' : 'Mulai sesi'}</button>
							</div>{/if}
						</li>
					{/each}
				</ul>
			{/if}
		{/if}
		{#if !loadError && !loading && absent.length}
			<div class="absent" role="group" aria-label="Nomor tidak hadir hari ini">
				<span>Tidak hadir hari ini:</span>
				{#each absent as ticket (ticket.ticket_id)}<span class="absent-item"><strong>{number(ticket)}</strong><button class="text-action" disabled={queueBusy !== null || (pendingAbsence !== null && pendingAbsence.ticketId !== ticket.ticket_id)} onclick={() => changeAbsence(ticket.ticket_id, number(ticket), 'restore')} aria-label={`Pulihkan ${number(ticket)}`}>Pulihkan</button></span>{/each}
			</div>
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
	.ready { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 20px; margin-bottom: 12px; padding: 16px 20px; border: 1px solid #e2c873; border-radius: 14px; background: #fdf6e3; }
	.ready > div:first-child { display: grid; gap: 2px; } .ready strong { color: #182332; font-size: 1.1rem; font-variant-numeric: tabular-nums; } .ready span { color: #3f4b5a; font-size: .9rem; }
	.ready.ready:not(.paused, .soon, .awaiting, .serving, .no_desk) { border-color: #a9d3b6; background: #eef7f0; }
	.ready.awaiting, .ready.serving { border-color: #e9e1d2; background: #fffcf6; }
	.ready-actions { display: flex; flex-wrap: wrap; gap: 8px; }
	.toast a { color: #f0d79c; font-weight: 700; text-underline-offset: 4px; }
	.none { color: #3f4b5a; font-size: .95rem; font-weight: 650; white-space: nowrap; }
	.lane.empty { padding-block: 14px; } .lane.empty .mark { width: 44px; height: 44px; }
	.toast { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; margin-top: 12px; padding: 14px 18px; border-radius: 12px; background: #182332; color: #fffcf6; }
	.state { margin: 12px 0 0; padding: 14px 16px; border: 1px dashed #d8cbb0; border-radius: 10px; background: rgba(255, 252, 246, .7); color: #526070; line-height: 1.5; }
	.state.error { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; border: 1px solid #dca8a8; background: #fff7f7; color: #8e1e1e; } .state.error p { margin: 0; } .state.error a { color: inherit; font-weight: 700; text-underline-offset: 3px; }
	.secondary { min-height: 44px; padding: 10px 16px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fffcf6; color: #182332; font: inherit; font-weight: 650; cursor: pointer; }
	.active { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
	.service { display: grid; grid-template-columns: minmax(9rem, auto) minmax(0, 1fr) auto; align-items: center; gap: 16px; padding: 14px 18px; border: 1px solid #e9e1d2; border-radius: 14px; background: #fffcf6; }
	.num { display: grid; } .num strong { color: #182332; font-size: 1.3rem; font-variant-numeric: tabular-nums; } .num small { color: #526070; font-size: .78rem; font-weight: 600; } .num .greet { color: #182332; font-size: .9rem; overflow-wrap: anywhere; } .num .greet b { font-weight: 750; }
	.chips { display: flex; flex-wrap: wrap; gap: 6px; }
	.chip { padding: 4px 10px; border-radius: 99px; background: #efe9da; color: #3f4b5a; font-size: .78rem; font-weight: 700; }
	.chip.ok { background: #dcefe0; color: #22543a; } .chip.here { background: #182332; color: #f0d79c; }
	.service.mine { border-color: #c89116; background: #fdf6e3; box-shadow: 0 0 0 1px #c89116; } .chip.warn { background: #f8e2c2; color: #7a4b06; }
	.go { display: inline-flex; align-items: center; min-height: 44px; padding: 10px 16px; border: 0; border-radius: 9px; background: #c89116; color: #182332; font: inherit; font-size: .875rem; font-weight: 800; text-decoration: none; white-space: nowrap; cursor: pointer; } .go:hover:not(:disabled) { background: #d9a42e; } .go:disabled { opacity: .6; cursor: not-allowed; }
	/* A called customer who has not come for two minutes: an amber row and a recall that steps forward. */
	.service.late { border-color: #e2b25c; background: #fdf3e1; }
	.late-hint { flex-basis: 100%; color: #7a4b06; font-size: .82rem; font-weight: 700; }
	.row-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 8px; }
	.recall { min-height: 44px; padding: 10px 16px; border: 1px solid #c9c5bb; border-radius: 9px; background: #fffcf6; color: #182332; font: inherit; font-size: .875rem; font-weight: 800; white-space: nowrap; cursor: pointer; }
	.recall:hover:not(:disabled) { background: #f3eee3; } .recall:disabled { opacity: .6; cursor: not-allowed; }
	.recall.urgent { border-color: #b7791f; background: #f8e2c2; color: #5c3a05; } .recall.urgent:hover:not(:disabled) { background: #f3d4a6; }
	.text-action { min-height: 44px; padding: 8px 10px; border: 0; background: none; color: #8e1e1e; font: inherit; font-size: .85rem; font-weight: 700; text-decoration: underline; text-underline-offset: 4px; cursor: pointer; }
	.text-action:disabled { opacity: .55; cursor: not-allowed; }
	.absent { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 14px; margin-top: 10px; padding: 8px 14px; border: 1px dashed #d8cbb0; border-radius: 10px; color: #526070; font-size: .875rem; }
	.absent-item { display: inline-flex; align-items: center; gap: 2px; } .absent-item strong { color: #182332; font-variant-numeric: tabular-nums; }
	.absent .text-action { color: #71520b; }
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
		.service { grid-template-columns: 1fr; gap: 10px; } .go { justify-self: start; } .row-actions { justify-content: flex-start; }
	}
	@container desk (max-width: 600px) {
		.mydesk form { display: grid; } .mydesk select { min-width: 0; width: 100%; }
	}
	@container desk (max-width: 420px) {
		.lane { grid-template-columns: auto minmax(0, 1fr); } .none { grid-column: 1 / -1; }
		.panel li { grid-template-columns: 1fr auto; } .panel li span { grid-column: 1 / -1; grid-row: 2; }
	}
</style>
