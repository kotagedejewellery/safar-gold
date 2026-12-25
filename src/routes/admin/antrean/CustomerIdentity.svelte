<script lang="ts">
	import { sessionReadonly } from '../../../lib/session-readonly';
	const readonly = sessionReadonly();
	import { getContext } from 'svelte';
	const confirmAction = getContext<(message: string) => Promise<boolean>>('safar-admin-confirm');
	import { onMount, untrack } from 'svelte';
	import { intentLabels, serviceDate, ticketNumber } from '../../../lib/customer-format';
	import { whatsappConsentWording } from '../../../lib/whatsapp-consent';
	import { nikProblem } from '../../../lib/nik';
	import type { Snippet } from 'svelte';
	import StepHeading, { type StepStatus } from './StepHeading.svelte';
	type Visit = { ticket_id: string; lane: 'lm' | 'perhiasan'; number: number; service_date: string; transaction_intent: string | null; cancelled: boolean };
	// Two steps of the Pelanggan tab live here because they share the identity: "Identitas pelanggan" first and
	// "Konfirmasi di tablet" last. The tab's own steps in between (Pertanyaan awal, Rekening) come in as children.
	let { ticketId, onDirtyChange, onNameChange, open, onConfirmationRequested, onConfirmationChanged, step, confirmStep, onStatusChange, children }: {
		ticketId: string; onDirtyChange: (dirty: boolean) => void; onNameChange?: (name: string) => void; open: (ticketId: string) => void; onConfirmationRequested?: () => void; onConfirmationChanged?: () => void;
		step: number; confirmStep: number; onStatusChange?: (status: { identity: boolean; confirmed: boolean }) => void; children?: Snippet;
	} = $props();
	let visits = $state<Visit[] | null>(null), moreVisits = $state(false);
	let previousWhatsapp = $state<{ consent: boolean; recorded_at: string; service_date: string } | null>(null);
	type ConsentEntry = { consent: boolean | null; recorded_at: string; recorded_by: string; wording_version: string | null; on_tablet: boolean };
	let history = $state<ConsentEntry[]>([]);
	// consent: 'yes' | 'no' | '' (not asked yet). Name and phone are mandatory when saving.
	let name = $state(''), phone = $state(''), nik = $state(''), address = $state(''), consent = $state(''), consentAt = $state<string | null>(null);
	let version = $state<number | null>(null), busy = $state(false), message = $state('');
	let saved = $state({ name: '', phone: '', nik: '', address: '', consent: '' });
	const changed = () => name !== saved.name || phone !== saved.phone || nik !== saved.nik || address !== saved.address || consent !== saved.consent;
	const phoneDigits = (value: string) => { const digits = value.replace(/\D/g, ''); return digits.startsWith('0') ? `62${digits.slice(1)}` : digits.startsWith('8') ? `62${digits}` : digits; };
	// Field errors appear once a save was tried and follow the input live, so fixing a field clears its message.
	let attempted = $state(false);
	let nameInput = $state<HTMLInputElement>(), phoneInput = $state<HTMLInputElement>(), nikInput = $state<HTMLInputElement>();
	const fieldErrors = () => ({
		name: name.trim() ? '' : 'Nama wajib diisi.',
		phone: !phone.trim() ? 'Nomor HP wajib diisi.' : /^\d{9,15}$/.test(phoneDigits(phone)) ? '' : 'Periksa nomor HP. Contoh: 0812 3456 7890 atau +62 812 3456 7890.',
		nik: nikProblem(nik) ?? ''
	});
	let errors = $derived(attempted ? fieldErrors() : { name: '', phone: '', nik: '' });
	let failure = '';
	/** The reason the last save failed, for the tab's save bar. */
	export function problem() { return failure; }
	const recordedAt = (value: string) => new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
	let url = $derived(`/api/customer-identity?ticketId=${encodeURIComponent(ticketId)}`);
	$effect(() => { onDirtyChange(version !== null && changed()); });
	$effect(() => { onNameChange?.(saved.name); });

	export async function load(confirmDiscard = false) {
		if (busy) return;
		if (confirmDiscard && changed() && !(await confirmAction('Isian belum disimpan. Muat ulang data dan buang perubahan?'))) return;
		busy = true; message = '';
		try {
			const response = await fetch(url, { cache: 'no-store' });
			if (!response.ok) throw new Error();
			const data = await response.json();
			name = data.name ?? ''; phone = data.phone ?? ''; nik = data.nik ?? ''; address = data.address ?? ''; version = data.version;
			consent = data.whatsapp_consent === true ? 'yes' : data.whatsapp_consent === false ? 'no' : ''; consentAt = data.whatsapp_consent_at;
			saved = { name, phone, nik, address, consent }; history = data.whatsapp_history ?? []; attempted = false;
			void loadVisits();
		} catch { version = null; name = ''; phone = ''; nik = ''; address = ''; message = 'Data pelanggan tidak dapat dimuat. Periksa koneksi atau akses sesi, lalu coba lagi.'; }
		finally { busy = false; }
	}
	// Only the consent history is refreshed (after a save, or when the CS opens it), so unsaved input is kept.
	async function loadHistory() {
		try {
			const response = await fetch(url, { cache: 'no-store' });
			if (response.ok) history = (await response.json()).whatsapp_history ?? [];
		} catch { /* the last loaded history stays on screen */ }
	}
	const answerLabel = (value: boolean | null) => value === true ? 'Bersedia' : value === false ? 'Tidak bersedia' : 'Kembali ke belum ditanyakan';
	// Saved from the tab's save bar: 'skipped' when nothing changed, 'failed' with the reason shown in this section.
	export async function save(): Promise<'saved' | 'skipped' | 'failed'> {
		if (busy) return 'failed';
		if (version === null || !changed()) return 'skipped';
		failure = ''; message = '';
		const found = fieldErrors();
		if (found.name || found.phone || found.nik) {
			// Each wrong field is outlined with its reason beneath it, and the first one takes focus.
			attempted = true;
			failure = [found.name, found.phone, found.nik].filter(Boolean).join(' ');
			(found.name ? nameInput : found.phone ? phoneInput : nikInput)?.focus();
			return 'failed';
		}
		busy = true;
		try {
			const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, phone, nik, address, version, whatsapp_consent: consent === 'yes' ? true : consent === 'no' ? false : null }) });
			if (!response.ok) throw new Error();
			version = (await response.json()).version;
			if (consent !== saved.consent) consentAt = consent ? new Date().toISOString() : null;
			name = name.trim(); phone = phone.trim(); address = address.trim(); saved = { name, phone, nik, address, consent }; attempted = false;
			void loadVisits(); void loadHistory();
			return 'saved';
		} catch { message = 'Identitas pelanggan belum dapat dipastikan tersimpan atau data telah berubah. Buang perubahan untuk memuat data terbaru, lalu periksa sebelum menyimpan kembali.'; failure = 'Data mungkin telah berubah; lihat keterangan pada identitas pelanggan.'; return 'failed'; }
		finally { busy = false; }
	}
	// Earlier sessions of this customer (same NIK or phone) that the same CS handled.
	async function loadVisits() {
		try {
			const response = await fetch(`/api/customer-identity/visits?ticketId=${encodeURIComponent(ticketId)}`, { cache: 'no-store' });
			if (!response.ok) throw new Error();
			const result = await response.json();
			visits = result.visits; moreVisits = result.more; previousWhatsapp = result.previous_whatsapp;
		} catch { visits = null; previousWhatsapp = null; }
	}
	// Confirmation on the customer tablet: the customer checks the saved identity and answers the WhatsApp question.
	type Confirmation = { state: 'pending' | 'confirmed' | 'needs_fix' | 'stale' | 'changed'; whatsapp_consent: boolean | null; answered_at: string | null; requested_at: string; fix_fields?: string[] | null } | null;
	let confirmation = $state<Confirmation>(null), confirmBusy = $state(false), confirmMessage = $state('');
	let confirmUrl = $derived(`/api/customer-identity/confirmation?ticketId=${encodeURIComponent(ticketId)}`);
	let lastState: string | null | undefined = undefined;
	async function loadConfirmation() {
		try {
			const response = await fetch(confirmUrl, { cache: 'no-store' });
			if (!response.ok) return;
			const status = await response.json();
			// The customer answering (or a save outdating the answer) changes what the agreement may send, so the page reloads it.
			const state = status.confirmation?.state ?? null;
			if (lastState !== undefined && state !== lastState) onConfirmationChanged?.();
			lastState = state;
			confirmation = status.confirmation;
			// A tablet answer moves the identity version on; refresh the form unless the CS is editing it.
			if (version !== null && status.version !== version) {
				if (changed()) confirmMessage = 'Pelanggan menjawab di tablet dan data berubah. Muat ulang sebelum menyimpan.';
				else await load();
			}
		} catch { /* the next poll tries again */ }
	}
	// Also called from Tinjau & akad, so the CS need not go back to this tab; the outcome comes back as a message.
	export async function requestConfirmation(): Promise<{ sent: boolean; message: string }> {
		if (confirmBusy) return { sent: false, message: 'Permintaan sedang dikirim.' };
		if (version === null || !saved.name || !saved.phone) return { sent: false, message: 'Simpan nama dan nomor HP pelanggan di tab Pelanggan terlebih dahulu.' };
		if (changed()) { confirmMessage = 'Simpan perubahan identitas pelanggan terlebih dahulu, lalu minta konfirmasi.'; return { sent: false, message: confirmMessage }; }
		confirmBusy = true; confirmMessage = '';
		try {
			const response = await fetch(confirmUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: crypto.randomUUID(), version }) });
			const body = await response.json().catch(() => null);
			if (!response.ok) { confirmMessage = body?.message ?? 'Permintaan belum dapat dikirim. Coba lagi.'; return { sent: false, message: confirmMessage }; }
			confirmation = body.confirmation; lastState = body.confirmation?.state ?? null; onConfirmationRequested?.();
			return { sent: true, message: 'Data pelanggan tampil di tablet. Tunggu pelanggan memeriksa dan menjawab.' };
		} catch { confirmMessage = 'Hasil belum dapat dipastikan. Periksa status di bawah sebelum mengirim ulang.'; await loadConfirmation(); return { sent: false, message: confirmMessage }; }
		finally { confirmBusy = false; }
	}
	onMount(() => {
		void load();
		const timer = setInterval(() => { if (confirmation?.state === 'pending' && document.visibilityState === 'visible') void loadConfirmation(); }, 5000);
		return () => clearInterval(timer);
	});
	// After every identity save the status is read again, because the saved data may no longer match the confirmation.
	$effect(() => { if (version !== null) void untrack(() => loadConfirmation()); });
	const confirmationText = (value: NonNullable<Confirmation>) => ({
		pending: 'Menunggu jawaban pelanggan di tablet.',
		confirmed: `Dikonfirmasi pelanggan${value.answered_at ? ` ${recordedAt(value.answered_at)}` : ''}. Izin WhatsApp: ${value.whatsapp_consent ? 'Bersedia' : 'Tidak bersedia'}.`,
		needs_fix: `Pelanggan meminta perbaikan ${value.fix_fields?.length ? value.fix_fields.map((field) => ({ name: 'nama', phone: 'nomor HP', nik: 'NIK', account: 'rekening' })[field] ?? field).join(', ') : 'data'}. Perbaiki bersama pelanggan, simpan, lalu minta konfirmasi ulang.`,
		stale: 'Permintaan sebelumnya tidak berlaku lagi karena data atau tablet berubah. Minta konfirmasi ulang.',
		changed: 'Data berubah setelah dikonfirmasi pelanggan. Minta konfirmasi ulang.'
	})[value.state];
	const identityChanged = () => name !== saved.name || phone !== saved.phone || nik !== saved.nik || address !== saved.address;
	const identityStatus = $derived<StepStatus>(version === null ? { label: 'Wajib', tone: 'warn' }
		: identityChanged() ? { label: 'Belum disimpan', tone: 'warn' }
		: saved.name && saved.phone ? { label: 'Lengkap', tone: 'ok' } : { label: 'Wajib · belum lengkap', tone: 'warn' });
	const confirmStatus = $derived<StepStatus>(!confirmation ? { label: 'Wajib · belum diminta', tone: 'warn' } : ({
		confirmed: { label: 'Dikonfirmasi', tone: 'ok' }, pending: { label: 'Menunggu pelanggan', tone: 'warn' }, needs_fix: { label: 'Perlu perbaikan', tone: 'warn' },
		stale: { label: 'Perlu konfirmasi ulang', tone: 'warn' }, changed: { label: 'Perlu konfirmasi ulang', tone: 'warn' }
	} as const)[confirmation.state]);
	$effect(() => { onStatusChange?.({ identity: identityStatus.tone === 'ok', confirmed: confirmation?.state === 'confirmed' }); });
	// The customer answers the WhatsApp question on the tablet; the CS records a spoken answer only as a fallback,
	// folded away, and the fold opens by itself while such an answer is still unsaved.
	let fallbackOpen = $state(false);
	$effect(() => { if (consent !== saved.consent) fallbackOpen = true; });
	const latest = $derived(history[0] ?? null);
</script>

<section class="identity" aria-labelledby="identity-heading">
	<StepHeading {step} title="Identitas pelanggan" id="identity-heading" status={identityStatus}>
		{#snippet extra()}{#if visits && visits.length}<span class="badge">Pelanggan kembali</span>{/if}{/snippet}
	</StepHeading>
	<p>Nama dan nomor HP wajib diisi; NIK opsional. Data ini hanya tersedia bagi CS penanggung jawab sesi. Kunjungan sebelumnya dicocokkan dari NIK atau nomor HP yang sama pada sesi Anda.</p>
	{#if visits && visits.length}
		<div class="visits"><strong>Kunjungan sebelumnya</strong><ol>{#each visits.slice(0, 5) as visit (visit.ticket_id)}<li><span class="ticket">{ticketNumber(visit)}</span><span>{serviceDate(visit.service_date)}</span><span>{visit.transaction_intent ? intentLabels[visit.transaction_intent] : 'Keperluan belum dicatat'}{#if visit.cancelled}<span class="cancelled-pill">Dibatalkan</span>{/if}</span><button type="button" class="secondary" disabled={busy} onclick={() => open(visit.ticket_id)} aria-label={`Buka sesi ${ticketNumber(visit)} tanggal ${serviceDate(visit.service_date)}`}>Buka sesi</button></li>{/each}</ol>{#if moreVisits || visits.length > 5}<p>Kunjungan lainnya ada di menu Pelanggan.</p>{/if}</div>
	{/if}
	{#if message}<p role="status">{message}</p>{/if}
	{#if version !== null}
	<form onsubmit={(event) => event.preventDefault()}>
		<div class="fields">
			<div><label><span>Nama <span class="req">(wajib)</span></span><input bind:this={nameInput} bind:value={name} required maxlength="200" autocomplete="off" disabled={busy || readonly()} aria-invalid={errors.name ? 'true' : undefined} aria-describedby={errors.name ? 'name-error' : undefined} /></label>
			{#if errors.name}<p id="name-error" class="field-error">{errors.name}</p>{/if}</div>
			<div><label><span>Nomor HP <span class="req">(wajib)</span></span><input bind:this={phoneInput} bind:value={phone} required type="tel" maxlength="32" autocomplete="off" disabled={busy || readonly()} aria-invalid={errors.phone ? 'true' : undefined} aria-describedby={errors.phone ? 'phone-error' : undefined} /></label>
			{#if errors.phone}<p id="phone-error" class="field-error">{errors.phone}</p>{/if}</div>
			<div><label>NIK<input bind:this={nikInput} bind:value={nik} inputmode="numeric" pattern={'[1-9][0-9]{15}'} maxlength="16" autocomplete="off" disabled={busy || readonly()} aria-invalid={errors.nik ? 'true' : undefined} aria-describedby="nik-help" /></label>
			<p id="nik-help" class:field-error={errors.nik}>{errors.nik || 'Jika diisi, masukkan 16 digit NIK sesuai KTP.'}</p></div>
			<div class="address"><label>Alamat<textarea bind:value={address} rows="2" maxlength="300" autocomplete="off" disabled={busy || readonly()} aria-describedby="address-help"></textarea></label>
			<p id="address-help">Opsional. Dicetak pada invoice; tidak ditampilkan di tablet.</p></div>
		</div>
	</form>
	{:else}<button type="button" class="secondary" disabled={busy} onclick={() => load()}>{busy ? 'Memuat…' : 'Coba muat ulang'}</button>{/if}
</section>

{@render children?.()}

<section class="confirm-step" aria-labelledby="confirm-heading">
	<StepHeading step={confirmStep} title="Konfirmasi di tablet" id="confirm-heading" status={confirmStatus} />
	<p>Langkah penutup tab ini. Pelanggan memeriksa nama, nomor HP dan NIK di tablet, lalu menjawab sendiri pertanyaan izin WhatsApp. Konfirmasi ini wajib sebelum persetujuan transaksi dikirim.</p>
	{#if version !== null}
		<div class="tablet-confirm" aria-live="polite">
			<div>
				<p class:ok={confirmation?.state === 'confirmed'} class:warn={confirmation && confirmation.state !== 'confirmed' && confirmation.state !== 'pending'}>{confirmation ? confirmationText(confirmation) : 'Belum diminta.'}</p>
				{#if confirmMessage}<p class="note">{confirmMessage}</p>{:else if !readonly() && (!saved.name || !saved.phone)}<p class="note">Simpan identitas pelanggan (nama dan nomor HP) dulu untuk meminta konfirmasi di tablet.</p>{:else if !readonly() && changed()}<p class="note">Simpan perubahan identitas dulu, lalu minta konfirmasi di tablet.</p>{/if}
			</div>
			<button type="button" class="secondary" disabled={confirmBusy || busy || readonly() || !saved.name || !saved.phone} onclick={requestConfirmation}>{confirmBusy ? 'Mengirim…' : confirmation?.state === 'pending' ? 'Kirim ulang ke tablet' : 'Minta konfirmasi di tablet'}</button>
		</div>
		<p class="wa-now">Izin WhatsApp: <strong>{saved.consent === 'yes' ? 'Bersedia' : saved.consent === 'no' ? 'Tidak bersedia' : 'Belum dijawab'}</strong>{#if saved.consent && latest && latest.consent === (saved.consent === 'yes')}<span>{' · '}{latest.on_tablet ? 'dijawab pelanggan di tablet' : `dicatat ${latest.recorded_by}`}, {recordedAt(latest.recorded_at)}</span>{:else if saved.consent && consentAt}<span>{' · '}dicatat {recordedAt(consentAt)}</span>{/if}</p>
		<details class="consent-fallback" bind:open={fallbackOpen}>
			<summary>Catat jawaban WhatsApp secara lisan</summary>
		<fieldset class="consent" disabled={busy || readonly()}>
			<legend>Bersedia dihubungi lewat WhatsApp?</legend>
			<p>Pakai hanya bila pelanggan tidak dapat menjawab di tablet. Bacakan pertanyaan ini, catat jawabannya, lalu simpan. Jawaban dicatat beserta waktu, nama CS dan versi kalimat.</p>
			<blockquote>{whatsappConsentWording.text}</blockquote>
			<div class="choices"><label><input type="radio" bind:group={consent} value="yes" /> Bersedia</label><label><input type="radio" bind:group={consent} value="no" /> Tidak bersedia</label><label><input type="radio" bind:group={consent} value="" /> Belum ditanyakan</label></div>
			{#if previousWhatsapp}<p class="previous">Jawaban pada kunjungan sebelumnya ({previousWhatsapp.service_date}): <strong>{previousWhatsapp.consent ? 'Bersedia' : 'Tidak bersedia'}</strong>. Tetap tanyakan dan catat jawaban untuk kunjungan ini.</p>{/if}
			{#if consentAt && consent === saved.consent && consent}<p class="recorded">Dicatat {recordedAt(consentAt)}</p>{/if}
			{#if history.length}
				<details class="history" ontoggle={(event) => { if ((event.currentTarget as HTMLDetailsElement).open) void loadHistory(); }}>
					<summary>Riwayat jawaban sesi ini ({history.length}{history.length === 20 ? ' terbaru' : ''})</summary>
					<ol>{#each history as entry, index (index)}<li><strong>{answerLabel(entry.consent)}</strong><span>{recordedAt(entry.recorded_at)}</span><span>{entry.on_tablet ? 'Dijawab pelanggan di tablet' : `Dicatat ${entry.recorded_by}`}{entry.wording_version ? `, kalimat versi ${entry.wording_version}` : ''}</span></li>{/each}</ol>
				</details>
			{/if}
		</fieldset>
		</details>
	{/if}
</section>

<style>
	/* Both steps are cards like the tab's other steps; what sits inside them is flat or tinted, never another card. */
	.identity, .confirm-step { margin-top: 24px; padding: 26px; border: 1px solid #e9e1d2; border-radius: 16px; background: #fffcf6; }
	.identity { container-type: inline-size; }
	.identity > p, .confirm-step > p { margin: 0 0 14px; }
	.tablet-confirm { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 20px; padding: 14px 16px; border-radius: 10px; background: #f7f1e3; }
	.tablet-confirm > div { flex: 1 1 280px; } .tablet-confirm p { margin: 0; color: #3f4b5a; font-weight: 600; } .tablet-confirm p + p { margin-top: 4px; font-weight: 500; font-size: .9rem; }
	.tablet-confirm p.ok { color: #22543a; } .tablet-confirm p.warn { color: #7a4b06; }
	.wa-now { margin: 14px 0 0; color: #3f4b5a; } .wa-now strong { color: #182332; } .wa-now span { font-size: .9rem; }
	.consent-fallback { margin-top: 4px; border-top: 1px solid #e9e1d2; }
	.consent-fallback summary { min-height: 44px; padding: 12px 0; box-sizing: border-box; color: #182332; font-weight: 650; cursor: pointer; }
	.consent-fallback summary:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; border-radius: 4px; }
	/* Nama, nomor HP and NIK share one row on wide screens. */
	.fields { display: grid; gap: 12px 16px; align-items: start; } .fields > div { display: grid; gap: 6px; } .fields #nik-help { margin: 0; font-size: .85rem; }
	@container (min-width: 720px) { .fields { grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1fr); } .fields .address { grid-column: 1 / -1; } }
	.fields #address-help { margin: 0; font-size: .85rem; }
	textarea { width: 100%; min-height: 72px; padding: 10px 12px; border: 1px solid #c9c5bb; border-radius: 8px; font: inherit; resize: vertical; box-sizing: border-box; }
	.req { color: #7a4b06; font-size: .8rem; font-weight: 600; }
	.consent { display: grid; gap: 8px; margin: 0 0 4px; padding: 0; border: 0; min-width: 0; } .consent legend { padding: 0 0 6px; font-weight: 700; } .consent p { margin: 0; font-size: .875rem; }
	.choices { display: flex; flex-wrap: wrap; gap: 8px 20px; } .choices label { display: flex; align-items: center; gap: 8px; min-height: 44px; font-weight: 600; } .choices input { width: 20px; min-height: 0; height: 20px; accent-color: #c89116; } .recorded { color: #526070; } .consent .previous { color: #3f4b5a; }
	.history summary { min-height: 44px; padding: 12px 0; box-sizing: border-box; color: #182332; font-size: .875rem; font-weight: 650; cursor: pointer; }
	.history summary:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; border-radius: 4px; }
	.history ol { margin: 0; padding: 0; list-style: none; }
	.history li { display: grid; grid-template-columns: minmax(8rem, auto) minmax(9rem, auto) minmax(0, 1fr); gap: 4px 12px; padding: 6px 0; border-top: 1px dashed #e9e1d2; color: #526070; font-size: .85rem; }
	.history li strong { color: #182332; }
	@media (max-width: 600px) { .history li { grid-template-columns: 1fr; } }
	.consent blockquote { margin: 0; padding: 10px 14px; border-radius: 8px; background: #f7f1e3; color: #182332; font-size: .95rem; line-height: 1.5; }
	.badge { padding: 3px 10px; border-radius: 99px; background: #f6e7b4; color: #5c4208; font-size: .78rem; font-weight: 700; }
	.visits { margin: 0 0 16px; padding: 14px 16px; border-radius: 10px; background: #f7f1e3; }
	.visits strong { font-size: .9rem; } .visits ol { margin: 6px 0 0; padding: 0; list-style: none; } .visits p { margin: 8px 0 0; font-size: .85rem; }
	.visits li { display: grid; grid-template-columns: 4.5rem 6.5rem minmax(0, 1fr) auto; align-items: center; gap: 10px; padding: 6px 0; border-top: 1px dashed #e9e1d2; color: #526070; font-size: .875rem; }
	.visits .cancelled-pill { margin-left: 8px; padding: 2px 9px; border-radius: 99px; background: #f6dcdc; color: #8e1e1e; font-size: .75rem; font-weight: 700; }
	.visits .ticket { color: #182332; font-weight: 700; font-variant-numeric: tabular-nums; } .visits button { min-height: 40px; padding: 6px 12px; }
	@media (max-width: 600px) { .visits li { grid-template-columns: auto 1fr; } .visits li span:nth-child(3) { grid-column: 1 / -1; } .identity, .confirm-step { padding: 18px; } }
	p { color: #606060; line-height: 1.5; }
	form, label { display: grid; gap: 12px; }
	label { gap: 6px; font-weight: 600; }
	input { width: 100%; min-height: 48px; padding: 10px 12px; border: 1px solid #c9c5bb; border-radius: 8px; font: inherit; }
	input[aria-invalid='true'] { border: 2px solid #b42318; background: #fff8f7; }
	.fields .field-error, .fields #nik-help.field-error { margin: 0; color: #8e1e1e; font-size: .85rem; font-weight: 600; }
	button { min-height: 48px; padding: 10px 18px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-weight: 650; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	.secondary { background: #fff; border: 1px solid #c9c5bb; }
	button:focus-visible, input:focus-visible, textarea:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
</style>
