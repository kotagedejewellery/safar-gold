<script lang="ts">
	import { sessionReadonly } from '../../../lib/session-readonly';
	const readonly = sessionReadonly();
	import { karatChoices, karatChoiceText, karatOf } from '../../../lib/karat';
	import { belowK6, priceProblemText } from '../../../lib/item-price';
	import { belowK6Reason, pmvMismatchReason } from '../../../lib/intake-options';
	import { deviceKindOf, pmvMatch, pmvMismatch } from '../../../lib/customer-inspection';
	import type { DeviceTools } from './InspectionDevices.svelte';

	// One card per item for the open phase (specs/modul-cs-pelanggan.md, bagian 3), in the desk's order: tick magnet, type
	// the weight from the water scale with two decimals, tick XRF and the water test, then one purity per item ("Estimasi kadar awal" or "Kadar final"). The
	// purity opens once the checklist is done; a jewelry item's Kadar final is picked as a karat from Harga acuan's rows
	// (owner, 2026-12-24). The card shows the karat and the price Harga acuan gives, which the customer tablet shows too. Ticks go through the notes form (onTick), so a held device still gives its photo.
	// Logam mulia (single) is checked once (owner, 2026-12-25): its weight as printed on the packaging or certificate, XRF
	// with its percent, then PMV with its verdict. Its price follows the buyback category, so no purity is typed apart.
	type Item = { id: string; description: string; buyback_label?: string | null };
	type Note = { id: string; item_id: string; phase: string; kind: string; status: string; note: string; weight_grams?: string | null; purity_percent?: string | null; customer_result?: string | null; created_at: string };
	type Price = { ok: boolean; label: string | null; karat: number | null; per_gram: string | null; amount: string | null; problem: string | null };
	type PhasePrice = { weight: string | null; purity: string | null; karat: string | null; checklist_complete: boolean | null; price: Price };
	type Pricing = { publication: { id: string; published_at: string } | null; fixed: boolean; newer: boolean; items: { item_id: string; rejected: boolean; initial: PhasePrice; validation: PhasePrice }[] };
	let { ticketId, items, notes, phase, single = false, busy, graphql, onTick, cameraFor, tools, consents = {}, onChanged, onProgress, onReject }: {
		ticketId: string; items: Item[]; notes: Note[]; phase: 'initial' | 'validation'; single?: boolean; busy: boolean;
		graphql: (query: string, variables?: Record<string, unknown>) => Promise<any>;
		onTick: (itemId: string, kind: string, values: { weight?: string; purity?: string; result?: string }, photo?: File) => Promise<string | null>; onChanged: () => void;
		/** Whether saving this check takes the held device's camera frame; otherwise the water-scale and XRF rows need a photo of the device screen. */
		cameraFor: (itemId: string, kind: string) => boolean;
		/** The shared devices: a check asks for its device from its own row, and the one in use is drawn there. */
		tools: DeviceTools;
		/** The customer's answer to the cut per item (agree, decline, waiting, none), shown before the second check. */
		consents?: Record<string, string>;
		/** How many items have every check of this phase recorded (as the customer tablet counts them), for the tab's bottom bar. */
		onProgress?: (progress: { phase: 'initial' | 'validation'; done: number }) => void;
		/** Takes an item below K6, or logam mulia PMV finds not matching, out of the transaction (Safar does not buy it); resolves once the lists are reloaded. */
		onReject?: (itemId: string) => Promise<void>;
	} = $props();

	// The desk's order (owner, 2026-12-24): the weight is read dry from the water scale before XRF, the water test after it.
	const kinds = $derived(single ? [{ kind: 'weight', label: 'Berat (kemasan atau sertifikat)' }, { kind: 'xrf', label: 'XRF' }, { kind: 'pmv', label: 'PMV' }]
		: [{ kind: 'magnet', label: 'Magnet' }, { kind: 'weight', label: 'Berat (timbangan air)' }, { kind: 'xrf', label: 'XRF' }, { kind: 'water', label: 'Timbangan air (uji air)' }]);
	// A weight counts once recorded with its grams; an older water-scale result carrying the weight made that weight note too.
	function rowNote(itemId: string, kind: string) {
		const note = latest(itemId, kind);
		return kind === 'weight' && note?.status === 'recorded' && !note.weight_grams ? { ...note, status: 'weight_missing' } : note;
	}
	// The order is guided, never locked (owner, 2026-12-24): the first row of the item not yet done is marked "Berikutnya".
	// A row is done once recorded or waiting with a reason, the rule of checklist_complete.
	const nextKind = (itemId: string) => kinds.find(({ kind }) => { const note = rowNote(itemId, kind); return !(note?.status === 'recorded' || (note?.status === 'pending' && note.note.trim())); })?.kind ?? null;
	const latest = (itemId: string, kind: string) => notes.filter((n) => n.item_id === itemId && n.phase === phase && n.kind === kind).sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id))[0] ?? null;
	const twoDecimals = /^\d+[.,]\d{2}$/;
	const purityPattern = /^(\d{1,3})(?:[.,](\d{1,2}))?$/;
	const purityValid = (value: string) => { const m = purityPattern.exec(value.trim()); return Boolean(m) && Number(m![1]) * 100 + Number((m![2] ?? '').padEnd(2, '0')) <= 10000; };
	const rupiah = (digits: string | null) => digits ? `Rp ${BigInt(digits).toLocaleString('id-ID')}` : '—';
	const shown = (value: string | null) => value ? value.replace('.', ',') : '—';
	const purityLabel = $derived(phase === 'validation' ? 'Kadar final' : 'Estimasi kadar awal');
	const wib = (value: string) => `${new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'long', timeStyle: 'short' })} WIB`;

	const jakartaDay = (value: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(value);
	const publishedToday = (value: string) => jakartaDay(new Date(value)) === jakartaDay(new Date());
	const consentText: Record<string, { label: string; tone: string } | undefined> = { agree: { label: 'Setuju dipotong', tone: 'agree' }, decline: { label: 'Tidak setuju dipotong', tone: 'decline' }, waiting: { label: 'Menunggu persetujuan potong', tone: 'waiting' }, none: { label: 'Persetujuan potong belum diminta', tone: 'waiting' } };
	const deviceGuide: Record<string, string> = {
		free: 'Pakai alatnya agar foto bukti diambil otomatis oleh kameranya. Foto manual hanya bila alat atau kameranya bermasalah.',
		busy: 'Alat sedang dipakai meja lain. Ikut antrean, atau ambil foto manual bila perlu.',
		waiting: 'Menunggu giliran alat. Foto manual hanya bila alat bermasalah.',
		other: 'Alat lain masih Anda pakai atau antre. Selesaikan dulu, atau ambil foto manual.',
		checking: 'Kamera sedang diperiksa. Bila tidak tampil, pilih Lanjut tanpa kamera lalu ambil foto manual.',
		blind: 'Kamera alat tidak dipakai, jadi foto manual layar alat wajib.',
		none: 'Belum ada alat berkamera untuk pemeriksaan ini, jadi foto manual layar alat wajib.',
		ready: ''
	};

	let pricing = $state<Pricing | null>(null), loadError = $state('');
	let weights = $state<Record<string, string>>({}), purities = $state<Record<string, string>>({});
	// Logam mulia: the XRF percent and the PMV verdict typed in their own rows.
	let percents = $state<Record<string, string>>({}), verdicts = $state<Record<string, string>>({});
	let saving = $state(''), message = $state(''), loadProblem = $state('');
	// What is wrong is said in the row it is about (`itemId:kind`, or `itemId:purity`), not at the top of a long page
	// (UAT 2026-12-25, T3). messageFor: the item a success message is about.
	let problems = $state<Record<string, string>>({}), messageFor = $state('');
	// The photo of the device screen chosen for a row (`itemId:kind`), required when the device camera is not used (UAT poin 4).
	let screens = $state<Record<string, File>>({});
	const needsScreen = (itemId: string, kind: string) => kind !== 'magnet' && !(single && kind === 'weight') && !cameraFor(itemId, kind);
	// A check whose device is there asks for it first; the manual photo is for a device that is missing, busy or in trouble.
	const deviceNames: Record<string, string> = { water: 'timbangan air', xrf: 'XRF', weight: 'timbangan' };
	const deviceOf = (itemId: string, kind: string) => kind === 'magnet' || kind === 'pmv' || (single && kind === 'weight') ? 'none' as const : tools.state(itemId, phase, kind);
	// The row that carries the panel of the device in use: its item and phase, the first of its checks not recorded yet
	// (the water scale serves the weight, then the water test).
	const useRow = $derived.by(() => {
		const use = tools.target;
		if (!use || use.phase !== phase || !items.some((item) => item.id === use.itemId)) return null;
		const rows = kinds.filter(({ kind }) => deviceKindOf(kind) === use.kind);
		const row = rows.find(({ kind }) => rowNote(use.itemId, kind)?.status !== 'recorded') ?? rows[0];
		return row ? `${use.itemId}:${row.kind}` : null;
	});
	// The checklist of each phase starts without the other phase's message.
	$effect(() => { void phase; message = ''; problems = {}; loadProblem = ''; });
	// A purity request kept for "Coba lagi" with the same id, so a lost answer never saves the purity twice.
	let retry = $state<{ id: string; itemId: string; purity: string } | null>(null);
	// Kadar final of jewelry: a karat from the list, not a typed percent.
	const picksKarat = $derived(phase === 'validation');
	// An item below K6, or logam mulia PMV finds not matching, is not bought: its card says so and offers to take it out,
	// after a second click.
	let rejecting = $state<string | null>(null), removing = $state(false);
	async function reject(itemId: string) {
		if (!onReject || removing) return;
		removing = true;
		try { await onReject(itemId); } finally { removing = false; rejecting = null; }
	}

	async function load() {
		loadError = '';
		try { pricing = (await graphql(`query($ticketId: ID!) { sessionPricing(ticketId: $ticketId) { publication { id published_at } fixed newer items { item_id rejected
			initial { weight purity karat checklist_complete price { ok label karat per_gram amount problem } } validation { weight purity karat checklist_complete price { ok label karat per_gram amount problem } } } } }`, { ticketId })).sessionPricing; }
		catch { loadError = 'Perkiraan harga tidak dapat dimuat. Muat ulang pemeriksaan.'; }
	}
	// Reload whenever the notes change (a tick, a weight or a note saved below).
	$effect(() => { void notes; void items; void load(); });

	const phaseOf = (itemId: string) => pricing?.items.find((entry) => entry.item_id === itemId)?.[phase] ?? null;
	const refusal = (itemId: string) => {
		if (single) return pricing?.items.find((entry) => entry.item_id === itemId)?.rejected ? { why: 'Hasil PMV tidak sesuai', reason: pmvMismatchReason } : null;
		const entry = phaseOf(itemId);
		return entry && belowK6(entry.price) ? { why: 'Kadar di bawah K6', reason: belowK6Reason } : null;
	};
	// An item has finished the phase once every check of it is recorded, the rule the customer tablet uses for "selesai dicek".
	$effect(() => { if (pricing) onProgress?.({ phase, done: items.filter((item) => Boolean(phaseOf(item.id)?.checklist_complete)).length }); });
	async function tick(itemId: string, kind: string) {
		const row = `${itemId}:${kind}`;
		const say = (text: string) => { problems[row] = text; };
		problems = {}; message = '';
		const photo = needsScreen(itemId, kind) ? screens[row] : undefined;
		const value = (weights[itemId] ?? '').trim();
		if (kind === 'weight' && (!twoDecimals.test(value) || !/[1-9]/.test(value))) { say('Isi berat dengan dua angka di belakang koma, misalnya 3,55.'); return; }
		const percent = (percents[itemId] ?? '').trim(), verdict = verdicts[itemId] ?? '';
		if (single && kind === 'xrf' && !purityValid(percent)) { say('Isi kadar XRF dalam persen dengan paling banyak dua angka di belakang koma, misalnya 99,99.'); return; }
		if (kind === 'pmv' && !verdict) { say('Pilih hasil PMV: sesuai atau tidak sesuai.'); return; }
		if (needsScreen(itemId, kind) && !photo) { say(['free', 'busy'].includes(deviceOf(itemId, kind)) ? 'Pakai alatnya dulu agar foto diambil otomatis, atau ambil foto manual bila alat bermasalah.' : 'Ambil foto manual layar alat dulu sebagai foto bukti.'); return; }
		const refused = await onTick(itemId, kind, kind === 'weight' ? { weight: value } : kind === 'pmv' ? { result: verdict } : single ? { purity: percent } : {}, photo);
		if (refused) say(refused);
		else { delete screens[row]; if (kind === 'weight') weights[itemId] = ''; if (kind === 'xrf') percents[itemId] = ''; if (kind === 'pmv') verdicts[itemId] = ''; }
	}
	async function savePurity(itemId: string) {
		const say = (text: string) => { problems[`${itemId}:purity`] = text; };
		problems = {}; message = ''; messageFor = itemId;
		const value = (purities[itemId] ?? '').trim();
		const karat = picksKarat;
		if (!retry || retry.itemId !== itemId || retry.purity !== value) {
			if (karat ? !karatChoices.some((choice) => choice.value === value) : !purityValid(value)) { say(karat ? 'Pilih karat kadar final dari daftar.' : 'Isi kadar dalam persen dengan paling banyak dua angka di belakang koma, misalnya 71,05.'); return; }
			retry = { id: crypto.randomUUID(), itemId, purity: value };
		}
		saving = itemId;
		try {
			const result = (await graphql('mutation($ticketId: ID!, $input: ItemPurityInput!) { saveItemPurity(ticketId: $ticketId, input: $input) { status } }',
				{ ticketId, input: karat ? { id: retry.id, itemId, phase, karat: value } : { id: retry.id, itemId, phase, purity: value } })).saveItemPurity;
			retry = null;
			if (result.status === 'checklist_incomplete') { say('Lengkapi checklist barang ini dulu: berat dicatat dari timbangan air, magnet, XRF dan uji air dicentang atau tertunda dengan alasan.'); await load(); return; }
			purities[itemId] = '';
			message = phase === 'validation' ? 'Kadar final tersimpan.' : 'Estimasi kadar awal tersimpan dan tampil di tablet pelanggan.';
			onChanged();
			await load();
		} catch { say('Kadar belum dapat dipastikan tersimpan. Tekan Simpan kadar lagi untuk mengirim isian yang sama.'); }
		finally { saving = ''; }
	}
	async function useLatest() {
		loadProblem = ''; message = ''; messageFor = '';
		try { await graphql('mutation($ticketId: ID!) { useLatestPrices(ticketId: $ticketId) }', { ticketId }); message = 'Harga memakai Harga acuan terbaru.'; onChanged(); await load(); }
		catch { loadProblem = 'Harga acuan terbaru belum dapat dipakai. Coba lagi.'; }
	}
</script>

<section class="checklists" aria-label={single ? 'Checklist pemeriksaan logam mulia' : phase === 'validation' ? 'Checklist validasi' : 'Checklist pemeriksaan awal'}>
	<!-- The price behind the estimates; a publication from an earlier day is called out, because the CS quotes from it (UAT 2026-12-25). -->
	{#if pricing?.publication}
		{@const stale = !publishedToday(pricing.publication.published_at)}
		<p class="source" class:stale role={stale ? 'alert' : undefined}>{#if stale}<strong>Harga acuan belum diperbarui hari ini.</strong>{' '}{/if}Harga acuan terbitan {wib(pricing.publication.published_at)}{pricing.fixed ? ', dikunci untuk sesi ini' : ''}.{#if stale && !pricing.newer}{' '}Pastikan harganya ke admin sebelum menyebut harga kepada pelanggan.{/if}
			{#if pricing.newer && !readonly()}<button type="button" class="link" onclick={useLatest}>Pakai harga acuan terbaru</button>{/if}</p>
	{:else if pricing}<p class="source stale" role="alert">Belum ada Harga acuan terbit; perkiraan harga belum tersedia. Minta admin menerbitkannya.</p>{/if}
	{#if loadError}<p class="error" role="alert">{loadError}</p>{/if}
	{#if loadProblem}<p class="error" role="alert">{loadProblem}</p>{/if}
	{#if message && !messageFor}<p role="status">{message}</p>{/if}
	{#if tools.target && !useRow}{@render tools.panel()}{/if}
	{#each items as item, index (item.id)}
		{@const entry = phaseOf(item.id)}
		{@const refused = refusal(item.id)}
		{@const next = readonly() ? null : nextKind(item.id)}
		{@const consent = phase === 'validation' ? consentText[consents[item.id] ?? ''] : undefined}
		<article class="card">
			<h5>{index + 1}. {item.description}{#if entry?.checklist_complete && (single || entry.purity)}<span class="chip agree">Selesai</span>{/if}{#if consent}<span class="chip {consent.tone}">{consent.label}</span>{/if}</h5>
			{#if consents[item.id] === 'decline' && phase === 'validation'}<p class="caution">Pelanggan tidak setuju barang ini dipotong. Validasi tanpa pemotongan, atau keluarkan barang dari transaksi di tab Cek emas.</p>{/if}
			<div class="grid">
				<ul class="checks">
					{#each kinds as { kind, label } (kind)}
						{@const note = rowNote(item.id, kind)}
						{@const row = `${item.id}:${kind}`}
						{@const device = deviceOf(item.id, kind)}
						<!-- While a device can still give the photo, saving steps back so the device button leads. -->
						{@const early = needsScreen(item.id, kind) && !screens[row] && device !== 'none'}
						<li class:current={next === kind}>
							<span class="state" class:done={note?.status === 'recorded'} class:waiting={note?.status === 'pending'} aria-hidden="true">{note?.status === 'recorded' ? '✓' : note?.status === 'pending' ? '…' : ''}</span>
							<span class="name">{label}</span>{#if next === kind}<span class="next">Berikutnya</span>{/if}
							{#if note?.status === 'recorded'}<span class="value">{kind === 'weight' ? `${shown(note.weight_grams ?? null)} gram` : kind === 'pmv' ? note.customer_result : single && note.purity_percent ? `${shown(note.purity_percent)}%` : 'Dicentang'}</span>
							{:else if note?.status === 'weight_missing'}<span class="value muted">Dicatat tanpa gram</span>
							{:else if note?.status === 'pending'}<span class="value muted">Tertunda{note.note ? `: ${note.note}` : ' tanpa alasan'}</span>{/if}
							{#if note?.status !== 'recorded' && !readonly()}
								<!-- The row's controls stay together at the right and wrap below the name as one group when the card is narrow. -->
								<span class="actions">
								{#if needsScreen(item.id, kind)}
									{@const chosen = screens[row]}
									{#if !chosen && (device === 'free' || device === 'busy')}<button type="button" class="device" disabled={busy || !!tools.busy} onclick={() => { problems = {}; void tools.use(item.id, phase, kind); }} aria-label={`${device === 'free' ? 'Pakai' : 'Antre'} ${deviceNames[deviceKindOf(kind)]} untuk ${label}, ${item.description}`}>{device === 'free' ? `Pakai ${deviceNames[deviceKindOf(kind)]}` : `Antre ${deviceNames[deviceKindOf(kind)]}`}</button>{/if}
									<label class="screen" class:chosen class:quiet={device === 'free' || device === 'busy' || device === 'waiting' || device === 'checking'} class:disabled={busy}>{chosen ? 'Ganti foto' : 'Foto manual'}<input type="file" accept="image/*" capture="environment" class="visually-hidden" disabled={busy} aria-label={`Foto layar alat ${label} untuk ${item.description}`} onchange={(event) => { const file = event.currentTarget.files?.[0]; if (file) { screens[row] = file; delete problems[row]; } event.currentTarget.value = ''; }} /></label>
									{#if chosen}<span class="screen-state ready">Foto siap</span>{/if}
								{:else if device === 'ready'}<span class="screen-state ready">Kamera siap</span>{/if}
								{#if kind === 'weight'}
									<label class="inline"><span class="visually-hidden">Berat {item.description} dalam gram</span><input inputmode="decimal" placeholder="0,00" maxlength="12" bind:value={weights[item.id]} disabled={busy} /><span>gram</span></label>
									<button type="button" class="small" class:secondary={early} disabled={busy} onclick={() => tick(item.id, kind)}>Simpan berat</button>
								{:else if single && kind === 'xrf'}
									<label class="inline"><span class="visually-hidden">Kadar XRF {item.description} dalam persen</span><input inputmode="decimal" placeholder="00,00" maxlength="6" bind:value={percents[item.id]} disabled={busy} /><span>%</span></label>
									<button type="button" class="small" class:secondary={early} disabled={busy} onclick={() => tick(item.id, kind)}>Simpan kadar</button>
								{:else if kind === 'pmv'}
									<label class="inline"><span class="visually-hidden">Hasil PMV {item.description}</span><select bind:value={verdicts[item.id]} disabled={busy}><option value="">Pilih hasil</option><option value={pmvMatch}>{pmvMatch}</option><option value={pmvMismatch}>{pmvMismatch}</option></select></label>
									<button type="button" class="small" class:secondary={early} disabled={busy} onclick={() => tick(item.id, kind)}>Simpan hasil</button>
								{:else}
									<button type="button" class="small" class:secondary={early} disabled={busy} onclick={() => tick(item.id, kind)} aria-label={`Centang ${label} untuk ${item.description}`}>Centang</button>
								{/if}
								</span>
								{#if needsScreen(item.id, kind) && !screens[row] && next === kind}<p class="guide">{deviceGuide[device]}</p>{/if}
							{/if}
							{#if useRow === row}<div class="row-panel">{@render tools.panel()}</div>{/if}
							{#if problems[row]}<p class="error row-error" role="alert">{problems[row]}</p>{/if}
						</li>
					{/each}
				</ul>
				<div class="estimate">
					{#if single}<p class="hint">Harga = berat × harga buyback per gram kategorinya. Kadar XRF dan hasil PMV dicatat sebagai bukti dan tidak mengubah harga.</p>
					{:else}
						<p class="label">{purityLabel}{#if entry?.karat}{' '}<strong>{karatChoiceText(entry.karat)}</strong>{:else if entry?.purity}{' '}<strong>{shown(entry.purity)}%</strong>{/if}</p>
						{#if !readonly()}
							<div class="purity">
								{#if picksKarat}
									<label class="inline"><span class="visually-hidden">{purityLabel} {item.description}</span><select bind:value={purities[item.id]} disabled={!entry?.checklist_complete || saving === item.id}>
										<option value="">Pilih karat</option>
										{#each karatChoices as choice (choice.value)}<option value={choice.value}>{choice.label}</option>{/each}
									</select></label>
								{:else}
								<label class="inline"><span class="visually-hidden">{purityLabel} {item.description} dalam persen</span><input inputmode="decimal" placeholder="00,00" maxlength="6" bind:value={purities[item.id]} disabled={!entry?.checklist_complete || saving === item.id} /><span>%</span></label>
								{/if}
								<button type="button" class="small" disabled={!entry?.checklist_complete || saving === item.id || !(purities[item.id] ?? '').trim()} onclick={() => savePurity(item.id)}>{saving === item.id ? 'Menyimpan…' : entry?.purity ? 'Ganti kadar' : 'Simpan kadar'}</button>
							</div>
							{#if problems[`${item.id}:purity`]}<p class="error row-error" role="alert">{problems[`${item.id}:purity`]}</p>{/if}
							{#if message && messageFor === item.id}<p class="saved" role="status">{message}</p>{/if}
							{#if entry && !entry.checklist_complete}<p class="hint">Catat magnet, berat, XRF dan uji air untuk mengisi kadar.</p>{/if}
							{#if !picksKarat && (purities[item.id] ?? '').trim() && purityValid(purities[item.id])}<p class="hint">Karat {karatOf(purities[item.id]) ? `${karatOf(purities[item.id])} karat` : 'di bawah K6'}.</p>{/if}
						{/if}
					{/if}
					<dl>
						{#if single}<div><dt>Kategori</dt><dd>{item.buyback_label ?? '—'}</dd></div><div><dt>Kadar XRF</dt><dd>{entry?.purity ? `${shown(entry.purity)}%` : '—'}</dd></div>{:else}<div><dt>Karat</dt><dd>{entry?.karat ? karatChoiceText(entry.karat) : entry?.price.karat ? `${entry.price.karat} karat` : '—'}</dd></div>{/if}
						<div><dt>Harga acuan per gram</dt><dd>{rupiah(entry?.price.per_gram ?? null)}</dd></div>
						<div class="price"><dt>{single ? 'Harga' : phase === 'validation' ? 'Harga final' : 'Perkiraan harga'}</dt><dd>{refused ? 'Rp 0' : rupiah(entry?.price.amount ?? null)}</dd></div>
					</dl>
					{#if refused}
						<div class="rejected" role="status">
							<p><strong>Tidak diterima.</strong> {refused.why}: Safar tidak membeli barang ini dan harganya Rp 0. Keluarkan barang dari transaksi untuk melanjutkan.</p>
							{#if onReject && !readonly()}
								{#if rejecting === item.id}
									<p>Keluarkan {item.description} dengan alasan "{refused.reason}"? Catatan pemeriksaan dan fotonya tetap tersimpan.</p>
									<div class="reject-actions"><button type="button" class="danger" disabled={removing} onclick={() => reject(item.id)}>{removing ? 'Mengeluarkan…' : 'Ya, keluarkan barang'}</button><button type="button" class="secondary" disabled={removing} onclick={() => { rejecting = null; }}>Batal</button></div>
								{:else}<button type="button" class="danger" disabled={removing || busy} onclick={() => { rejecting = item.id; }}>Keluarkan barang</button>{/if}
							{/if}
						</div>
					{:else if entry && !entry.price.ok && entry.price.problem && entry.price.problem !== 'no_weight' && entry.price.problem !== 'no_purity'}<p class="hint">{priceProblemText[entry.price.problem as keyof typeof priceProblemText]}</p>{/if}
				</div>
			</div>
		</article>
	{/each}
</section>

<style>
	.checklists { display: grid; gap: 14px; margin: 14px 0 0; }
	.source, .hint, .guide { margin: 0; color: #5f6672; font-size: .9rem; line-height: 1.5; }
	.source.stale { padding: 10px 14px; border-radius: 8px; background: #f8e2c2; color: #5c3a04; }
	/* Items share the step's card, one under the other, each opened by a rule and its name. */
	.card { padding-top: 18px; border-top: 2px solid #e2d6bd; }
	h5 { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin: 0 0 10px; font: 700 1.15rem 'Safar Playfair', Georgia, serif; color: #182332; }
	.chip { padding: 3px 10px; border-radius: 99px; font: 700 .78rem/1.4 'Safar Manrope', system-ui, sans-serif; }
	.chip.agree { background: #e3f0e6; color: #22543a; } .chip.waiting { background: #f8e2c2; color: #7a4b06; } .chip.decline { background: #f6dede; color: #6e1a1a; }
	.caution { margin: 0 0 10px; padding: 10px 14px; border-radius: 8px; background: #f6dede; color: #6e1a1a; line-height: 1.5; }
	/* The checks take the card's width, so each stays on one line; the kadar comes under them, beside them only on a wide card. */
	.checklists { container-type: inline-size; }
	.grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
	@container (min-width: 1060px) { .grid { grid-template-columns: minmax(0, 1fr) 300px; } }
	.checks { display: grid; align-content: start; margin: 0; padding: 0; list-style: none; }
	.checks li { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; min-height: 52px; padding: 6px 0; border-top: 1px solid #ece6d8; }
	.checks li:first-child { border-top: 0; }
	.checks li.current { margin-inline: -12px; padding-inline: 12px; border-radius: 10px; background: #fbf3df; }
	.row-panel, .row-error, .guide { flex-basis: 100%; }
	.row-error { padding: 8px 12px; border-radius: 8px; background: #fff1f0; font-weight: 600; }
	.saved { margin: 0; color: #1f5f3a; font-size: .9rem; font-weight: 600; }
	.state { display: inline-grid; place-items: center; width: 24px; height: 24px; border: 2px solid #cfc5b1; border-radius: 6px; font-weight: 700; font-size: .85rem; }
	.state.done { border-color: #1f6b46; background: #1f6b46; color: #fff; }
	.state.waiting { border-color: #c89116; color: #8a5f00; }
	.name { color: #182332; font-weight: 700; }
	.next { padding: 2px 10px; border-radius: 999px; background: #f8e2c2; color: #7a4b06; font-size: .8rem; font-weight: 700; }
	.value { color: #182332; } .value.muted { color: #8a5f00; }
	.inline { display: inline-flex; align-items: center; gap: 6px; }
	.actions { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 8px; margin-left: auto; }
	.inline input { width: 110px; min-height: 40px; padding: 6px 10px; border: 1px solid #cfc5b1; border-radius: 8px; font: 700 1rem inherit; text-align: right; }
	.inline input:disabled, .inline select:disabled { background: #eee9de; }
	.inline select { width: 100%; min-width: 0; min-height: 40px; padding: 6px 10px; border: 1px solid #cfc5b1; border-radius: 8px; background: #fff; font: 700 1rem inherit; color: #182332; }
	.estimate { display: grid; align-content: start; gap: 8px; padding: 14px; border-radius: 10px; background: #f6f1e6; }
	.label { margin: 0; color: #182332; font-weight: 700; }
	/* The karat list takes the free width and the button wraps below it when the panel is narrow. */
	.purity { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; } .purity .inline:has(select) { flex: 1 1 160px; min-width: 0; }
	dl { display: grid; margin: 0; } dl div { display: flex; justify-content: space-between; gap: 8px; padding: 5px 0; border-bottom: 1px solid #e3dccb; }
	dt { color: #5f6672; } dd { margin: 0; color: #182332; font-weight: 700; } .price dd { font: 700 1.15rem 'Safar Playfair', Georgia, serif; }
	.checklists button { min-height: 40px; padding: 6px 14px; border: 1px solid #c89116; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-size: .9rem; font-weight: 700; white-space: nowrap; cursor: pointer; }
	.checklists button:disabled { opacity: .45; cursor: not-allowed; }
	.checklists button.link { min-height: 0; padding: 0; border: 0; background: none; color: #8a5f00; text-decoration: underline; }
	/* Photo of the device screen, a secondary action beside the row's save button. */
	.screen { display: inline-flex; align-items: center; min-height: 40px; padding: 6px 14px; border: 1px solid #c89116; border-radius: 8px; background: #fffcf5; color: #6b4a00; font-size: .9rem; font-weight: 700; white-space: nowrap; cursor: pointer; }
	.screen:focus-within { outline: 3px solid #182332; outline-offset: 2px; }
	/* The device leads; the manual photo steps back to a text action while a device can still give the photo. */
	.checklists.checklists.checklists button.device { border-color: #182332; background: #182332; color: #fffcf5; } .checklists.checklists.checklists button.device:hover:not(:disabled) { border-color: #2b3a4e; background: #2b3a4e; }
	.screen.quiet:not(.chosen) { padding-inline: 8px; border-color: transparent; background: none; text-decoration: underline; text-underline-offset: 4px; }
	.screen.chosen { border-color: #1f6b46; color: #1f6b46; }
	.screen.disabled { opacity: .45; cursor: not-allowed; }
	.screen-state { color: #8a5f00; font-size: .85rem; } .screen-state.ready { color: #1f6b46; font-weight: 700; }
	.screen { position: relative; }
	.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
	.error { margin: 0; color: #a12b2b; }
	/* An item below K6 or refused by PMV: not bought, taken out after a second click. */
	.rejected { display: grid; gap: 8px; padding: 12px; border: 1px solid #dca8a8; border-radius: 8px; background: #fff7f7; color: #8e1e1e; font-size: .9rem; }
	.rejected p { margin: 0; }
	.reject-actions { display: flex; flex-wrap: wrap; gap: 8px; }
	.checklists button.danger { border-color: #8e1e1e; background: #8e1e1e; color: #fff; }
	.checklists button.secondary { border-color: #cfc5b1; background: #fff; color: #182332; }
</style>
