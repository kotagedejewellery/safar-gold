<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import logo from '#lib/assets/safar-logo.webp';
	import QueueIcon from '#lib/QueueIcon.svelte';
	import { laneNames } from '../../lib/lanes';
	import PasswordInput from '#lib/PasswordInput.svelte';
	import SignaturePad from '#lib/SignaturePad.svelte';
	import CameraStream from '#lib/CameraStream.svelte';
	import { checkKinds, checkStatus, inspectionComparison, inspectionValue, type CheckStatus, type CustomerInspection } from '../../lib/customer-inspection';
	import { displayStage, stageName, stageTrack, type ServiceStage } from '../../lib/service-stage';
	import { watchCustomerSession } from '../../lib/customer-session-refresh';
	import { customerNow } from '../../lib/customer-now';
	import { paymentMethodForCustomer } from '../../lib/payment-method';
	import type { ActionData, PageData } from './$types';
	let { data, form }: { data: PageData; form: ActionData } = $props();
	type Item = { description: string; photos: string[]; inspections: CustomerInspection[] };
	type View = { desk_label: string; cs_name: string | null; lane: string; number: number; service_date: string; service_stage: ServiceStage | null; agreed: boolean; transaction_intent: 'customer_buys' | 'customer_sells' | null; item_count: number | null; items: Item[]; draft_order: { intent: 'customer_buys' | 'customer_sells' | null } | null; inspection_consent_request: { id: string; item_description: string; action_description: string; body: string; decision: 'agree' | 'decline' | null } | null; customer_confirmation: Confirmation; sale_agreement: Agreement | null; device: Device | null;
		payment: { direction: 'receive' | 'pay'; total_rupiah: string; paid: boolean } | null };
	// The shared device in use for this service: which item and check, and its live camera while the camera is ready.
	type Device = { item_index: number; phase: string; kind: 'weight' | 'water' | 'xrf'; label: string; camera: 'off' | 'checking' | 'ready' | 'none'; stream: { url: string; name: string; token: string } | null };
	type Agreement = { id: string; intent: 'customer_buys' | 'customer_sells'; version: number; total_rupiah: string; items: { description: string; amount_rupiah: string; inspections: CustomerInspection[] }[]; akad: string; declaration: string | null; decision: 'agree' | 'decline' | null; payout: { bank: string; account: string; name: string } | null; payment_method: 'cash' | 'transfer' | null };
	type Confirmation = { id: string; status: 'open'; name: string; phone: string; nik_masked: string | null; wording: string } | { id: string; status: 'answered'; identity_correct: boolean; whatsapp_consent: boolean | null; fix_fields: string[] | null } | null;
	type Review = { ticket_id: string; lane: string; number: number; cs_name: string; reviewed: boolean; whatsapp: boolean };
	// The tablet shows the service placed at its desk; with none, the review request for the service just completed there.
	let latest = $state<View | { review: Review } | null>(untrack(() => data.view as View | { review: Review } | null));
	const view = $derived(latest && !('review' in latest) ? latest : null);
	const review = $derived(latest && 'review' in latest ? latest.review : null);
	const ratings = [[1, 'Sangat kurang'], [2, 'Kurang'], [3, 'Cukup'], [4, 'Baik'], [5, 'Sangat baik']] as const;
	let rating = $state(''), comment = $state(''), reviewFor = $state('');
	$effect(() => { const id = review?.ticket_id ?? ''; if (id !== reviewFor) { reviewFor = id; rating = ''; comment = ''; } });
	let offline = $state(false);
	let verifying = $state(false);
	let reconnecting = $state(false);
	// How the customer gets the invoice and handover record (BAST): the CS sends them by WhatsApp only with consent.
	const documentsNote = (whatsapp: boolean) => whatsapp ? 'Invoice dan berita acara serah terima dikirim CS ke WhatsApp Anda.' : 'Minta salinan cetak invoice dan berita acara serah terima kepada CS.';
	function ticketNumber(lane: string, number: number) { return `${lane === 'lm' ? 'LM' : 'P'}-${String(number).padStart(3, '0')}`; }
	const kind = { magnet: 'Magnet', weight: 'Berat', water: 'Timbangan air', xrf: 'XRF' };

	const dateFormat = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
	function longDate(value: string) {
		const date = new Date(`${String(value).slice(0, 10)}T00:00:00Z`);
		return Number.isNaN(date.getTime()) ? value : dateFormat.format(date);
	}
	// The customer's choices on the identity card; they reset when the CS sends a new request.
	let identityChoice = $state(''), whatsappChoice = $state(''), fixChoice = $state<string[]>([]), choiceFor = $state('');
	$effect(() => { const id = view?.customer_confirmation?.id ?? ''; if (id !== choiceFor) { choiceFor = id; identityChoice = ''; whatsappChoice = ''; fixChoice = []; } });
	const fieldNames: Record<string, string> = { name: 'Nama', phone: 'Nomor HP', nik: 'NIK' };
	const fieldList = (fields: string[] | null) => (fields ?? []).map((field) => fieldNames[field] ?? field).join(', ');
	// A refusal is final once sent, so on a touch screen it asks once more; agreeing is already guarded by the signature.
	let declining = $state<'consent' | 'agreement' | null>(null);
	// The tablet shows an active service only, so Selesai never lights here: completing it opens the review screen.
	// When the customer buys, the steps skip Validasi ulang and the item step reads "Pilih barang".
	const stageKeys = $derived(stageTrack(view?.transaction_intent ?? null));
	const stage = $derived(view ? displayStage(view.service_stage, view.agreed, false) : null);
	const stageIndex = $derived(stage ? stageKeys.indexOf(stage) : -1);
	const centered = $derived(verifying || offline || !view);
	// Only what still waits for the customer sits at the top; answers already given become one compact line further down.
	const openConfirmation = $derived(view?.customer_confirmation?.status === 'open' ? view.customer_confirmation : null);
	const openConsent = $derived(view?.inspection_consent_request && !view.inspection_consent_request.decision ? view.inspection_consent_request : null);
	const answeredConfirmation = $derived(view?.customer_confirmation?.status === 'answered' ? view.customer_confirmation : null);
	const decidedConsent = $derived(view?.inspection_consent_request?.decision ? view.inspection_consent_request : null);
	const openAgreement = $derived(view?.sale_agreement && !view.sale_agreement.decision ? view.sale_agreement : null);
	const decidedAgreement = $derived(view?.sale_agreement?.decision ? view.sale_agreement : null);
	// The customer's signature and declaration reset when the CS sends a new request.
	let signature = $state(''), declared = $state(false), agreementFor = $state('');
	$effect(() => { const id = openAgreement?.id ?? ''; if (id !== agreementFor) { agreementFor = id; signature = ''; declared = false; if (declining === 'agreement') declining = null; } });
	// Agreeing to an inspection action is signed too; the signature resets with each new request.
	let consentSignature = $state(''), consentFor = $state('');
	$effect(() => { const id = openConsent?.id ?? ''; if (id !== consentFor) { consentFor = id; consentSignature = ''; if (declining === 'consent') declining = null; } });
	const rupiah = (digits: string) => `Rp ${BigInt(digits).toLocaleString('id-ID')}`;
	// What an amount rests on: the latest validated weight and purity, otherwise the first check's.
	function basisOf(inspections: CustomerInspection[]) {
		const pick = (kind: string, field: 'weight_grams' | 'purity_percent') => (['validation', 'initial'] as const)
			.map((phase) => inspections.find((entry) => entry.phase === phase && entry.kind === kind && entry.status === 'recorded')?.[field]).find((value) => value != null);
		const weight = pick('weight', 'weight_grams'), purity = pick('xrf', 'purity_percent');
		return [weight && `${weight.replace('.', ',')} gram`, purity && `kadar ${purity.replace('.', ',')}%`].filter(Boolean).join(', ');
	}
	// Questions carry personal data and need the server: they wait while the tablet reconnects.
	const waiting = $derived(Boolean(openConfirmation || openConsent || openAgreement) && !reconnecting);
	// Buying from stock has no inspection; the tablet names the chosen items instead.
	const buying = $derived(view?.transaction_intent === 'customer_buys');
	// After the signature: the agreed amount and method, and whether Finance has confirmed the money.
	const agreedDeal = $derived(view?.agreed && decidedAgreement?.decision === 'agree' ? decidedAgreement : null);
	const money = $derived(agreedDeal ? { intent: agreedDeal.intent, total: agreedDeal.total_rupiah, method: agreedDeal.payment_method, paid: view?.payment?.paid === true && view.payment.total_rupiah === agreedDeal.total_rupiah } : null);
	const now = $derived(view ? customerNow(stage, view.items.length, Boolean(openConfirmation || openConsent || openAgreement), view.lane, { intent: view.transaction_intent, ...money }) : null);
	const showService = $derived(!verifying && !offline && Boolean(view));
	function countNote(recorded: number, declared: number) { return recorded === 0 ? 'Belum ada yang dicatat CS' : recorded === declared ? 'Semua sudah dicatat CS' : `${recorded} sudah dicatat CS`; }
	// A result reads as one line: the first check, then the re-check when there is one.
	function phaseText(inspection: CustomerInspection | undefined) {
		if (!inspection) return '';
		if (inspection.status === 'pending') return 'sedang diperiksa';
		const value = inspectionValue(inspection);
		return value === 'Dicatat' ? (inspection.customer_result ?? value) : value;
	}
	const statusText: Record<CheckStatus, string> = { none: 'Belum', active: 'Sedang diperiksa', recorded: 'Tercatat', validated: 'Divalidasi' };
	// A check is under way while a pending note is open or the CS holds a shared device for it.
	const device = $derived(view?.device ?? null);
	const deviceItem = $derived(device ? view?.items[device.item_index] ?? null : null);
	function statusOf(item: Item, index: number, k: CustomerInspection['kind']): CheckStatus {
		return device && device.item_index === index && device.kind === k ? 'active' : checkStatus(item.inspections, k);
	}
	// The check under way, if any, named in one line above the items.
	const active = $derived(device && deviceItem ? `${kind[device.kind]} pada ${deviceItem.description}`
		: view?.items.flatMap((item) => checkKinds.filter((k) => checkStatus(item.inspections, k) === 'active').map((k) => `${kind[k]} pada ${item.description}`))[0] ?? null);
	// Selling shows all four checks with their status; buying (no checks required) shows only what was recorded.
	const allChecks = $derived(view?.transaction_intent !== 'customer_buys');
	// The evidence photo of a check: the re-check's when there is one, otherwise the first check's.
	function evidenceOf(inspections: CustomerInspection[], k: CustomerInspection['kind']) {
		const entry = (['validation', 'initial'] as const).map((phase) => inspections.find((check) => check.kind === k && check.phase === phase)).find((check) => check?.photo_id);
		return entry?.photo_id ? { id: entry.photo_id, label: entry.photo_source === 'camera' ? 'Foto kamera alat' : 'Foto unggahan CS' } : null;
	}
	// Photos open large in a dialog; the tablet fetches them only for the service placed at its desk.
	let photoDialog: HTMLDialogElement;
	let shown = $state<{ id: string; label: string } | null>(null);
	function openPhoto(id: string, label: string) { shown = { id, label }; photoDialog.showModal(); }
	function notes(inspection: CustomerInspection | undefined) { return inspection?.status === 'recorded' && inspectionValue(inspection) !== 'Dicatat' ? inspection.customer_result : null; }
	// Staff sign the tablet out on the device with the tablet account password; customers cannot by a tap.
	let staffDialog: HTMLDialogElement;
	let staffPassword = $state(''), staffError = $state(''), signingOut = $state(false);
	function openStaff() { staffError = ''; staffPassword = ''; staffDialog.showModal(); }
	function closeStaff() { if (signingOut) return; staffPassword = ''; staffError = ''; staffDialog.close(); }
	async function signOut() {
		if (signingOut || !staffPassword) return;
		signingOut = true; staffError = '';
		try {
			const response = await fetch('/api/auth/kiosk-sign-out', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: staffPassword }), signal: AbortSignal.timeout(8000) });
			staffPassword = '';
			if (response.status === 429) { staffError = 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.'; return; }
			if (response.status === 400 || response.status === 401 || response.status === 403) { staffError = 'Kata sandi tidak sesuai atau sesi tablet sudah berakhir. Periksa kembali kata sandi akun tablet.'; return; }
			if (!response.ok) throw new Error('Unavailable');
			window.location.assign('/login');
		} catch { staffPassword = ''; staffError = 'Koneksi belum dapat dipastikan. Periksa koneksi tablet, lalu coba lagi.'; }
		finally { signingOut = false; }
	}
	// The offline screen names when the tablet last had an answer from the server.
	const clockTime = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' });
	let lastUpdate = $state('');
	// The desk tablet always follows its desk: an idle screen picks up the next service by itself.
	onMount(() => {
		lastUpdate = clockTime.format(new Date());
		return watchCustomerSession<View | { review: Review }>((state) => {
			latest = state.view; offline = state.offline; verifying = state.verifying; reconnecting = state.reconnecting;
			if (!state.offline && !state.verifying && !state.reconnecting) lastUpdate = clockTime.format(new Date());
		});
	});
	// While a question waits, the summary and items fold behind one button so the question has the screen.
	let showContext = $state(false);
	$effect(() => { if (!waiting) untrack(() => { showContext = false; }); });
	// The sticky header's height, so the signing column and scrolled-to headings stop just below it.
	let headerHeight = $state(0);
	// A value and its unit stay on one line ("12,44 gram"); longer free text still wraps.
	const keep = (text: string) => text.length <= 24 ? text.replace(/ /g, ' ') : text;
	// Long texts read inside a box of limited height; a note under it asks to scroll while more text is below.
	function readable(node: HTMLElement) {
		const update = () => {
			const more = node.scrollHeight - node.clientHeight > 2;
			node.dataset.overflow = !more ? '' : node.scrollTop + node.clientHeight >= node.scrollHeight - 4 ? 'end' : 'more';
			if (more) node.tabIndex = 0; else node.removeAttribute('tabindex');
		};
		const observer = new ResizeObserver(update);
		observer.observe(node);
		node.addEventListener('scroll', update, { passive: true });
		update();
		return { destroy() { observer.disconnect(); node.removeEventListener('scroll', update); } };
	}
	// Once the customer scrolls, the sticky header shrinks to the number, status and segments. Hysteresis (compact past
	// 200px, full again near the top) keeps the 140px it gives back from flipping it straight back.
	let compact = $state(false);
	function onScroll() { compact = compact ? window.scrollY > 8 : window.scrollY > 200; }
</script>

<svelte:window onscroll={onScroll} />

<svelte:head><title>Pelayanan pelanggan — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main class:centered style:--header-h="{headerHeight}px">
	<img class="watermark" src={logo} alt="" aria-hidden="true" />
	<img class="watermark watermark-top" src={logo} alt="" aria-hidden="true" />
	<!-- Three tiers during a service: a quiet bar (brand, desk, date), the core (number, lane, CS and what happens now)
	     and the steps, so the customer's eye lands on the number and the status line first. -->
	<header class:in-service={showService} class:compact={showService && compact} bind:clientHeight={headerHeight}>
		<div class="bar">
			<div class="brand"><img src={logo} alt="" /><strong>Safar Gold</strong></div>
			{#if showService && view}<p class="where"><span class="desk-name">{view.desk_label}</span><span class="date">{longDate(view.service_date)}</span></p>{/if}
			<button type="button" class="staff-button" onclick={openStaff} aria-label="Petugas" title="Petugas"><QueueIcon name="user" /></button>
		</div>
		{#if showService && view && now}
			<div class="status">
				<div class="ticket"><strong class="number">{ticketNumber(view.lane, view.number)}</strong></div>
				<!-- A question waiting for the customer turns the line champagne: the one moment the service waits on them. -->
				<div class="now" class:ask={now.ask}>
					<p role="status"><span class="visually-hidden">Saat ini: </span><strong class="now-title">{now.title}</strong>{#if now.detail}<span class="now-detail">{now.detail}</span>{/if}</p>
					{#if reconnecting}<span class="reconnecting" role="status">Menyambung ulang…</span>{/if}
				</div>
				<div class="meta">
					<span class="lane" class:lm={view.lane === 'lm'}>{laneNames[view.lane === 'lm' ? 'lm' : 'perhiasan'].full}</span>
					{#if view.cs_name}<span class="cs">Dilayani <strong>{view.cs_name}</strong></span>{/if}
				</div>
			</div>
			<h2 class="visually-hidden">Tahap pelayanan</h2>
			<ol class="stages">
				{#each stageKeys as key, index (key)}
					<li class:done={index < stageIndex} class:current={index === stageIndex} aria-current={index === stageIndex ? 'step' : undefined}>
						<span class="segment" aria-hidden="true"></span>
						<span class="stage-label"><span class="step-no" aria-hidden="true">{#if index < stageIndex}<svg viewBox="0 0 20 20"><path d="M5 10.5l3.2 3.2L15 7" /></svg>{:else}{index + 1}{/if}</span><span class="stage-name">{stageName(key, view.transaction_intent)}{#if index < stageIndex}<span class="visually-hidden"> (selesai)</span>{:else if index === stageIndex}<span class="visually-hidden"> (tahap saat ini)</span>{/if}</span></span>
						{#if index === stageIndex}<span class="stage-now" aria-hidden="true">Sedang berlangsung</span>{/if}
					</li>
				{/each}
			</ol>
			<!-- Portrait tablets and phones: six names do not fit under the segments, so one line names the current step (the list above keeps them for screen readers). -->
			{#if stage}<p class="stage-caption" aria-hidden="true">Tahap {stageIndex + 1} dari {stageKeys.length}: {stageName(stage, view.transaction_intent)}</p>{/if}
		{/if}
	</header>
	<section>
		{#if verifying}
			<div class="notice">
				<h1>Memperbarui informasi</h1>
				<p role="status">Mohon tunggu sebentar, informasi pelayanan sedang diperbarui.</p>
			</div>
		{:else if offline}
			<div class="notice state" role="alert">
				<span class="state-icon"><QueueIcon name="wifi-off" /></span>
				<h1>Koneksi terputus</h1>
				<p>Informasi pelayanan belum dapat diperbarui. Tablet akan mencoba lagi dengan sendirinya; bila berlanjut, beri tahu CS.</p>
				{#if lastUpdate}<p class="state-time">Terakhir diperbarui pukul {lastUpdate} WIB</p>{/if}
			</div>
		{:else if view}
			<div class="service">
				{#if waiting}
					<div class="asks">
						<h2>Perlu jawaban Anda</h2>
					{#if openConfirmation}
						{@const confirmation = openConfirmation}
						{@const missing = !identityChoice ? 'Pilih salah satu jawaban di atas untuk mengirim.' : identityChoice === 'correct' && !whatsappChoice ? 'Pilih Bersedia atau Tidak bersedia untuk mengirim.' : identityChoice === 'fix' && !fixChoice.length ? 'Pilih bagian yang perlu diperbaiki untuk mengirim.' : ''}
							<article class="consent confirm">
								<h3>Periksa data Anda</h3>
								<p>Data ini dicatat CS untuk kunjungan hari ini. Mohon periksa sebelum melanjutkan.</p>
								<dl class="identity">
									<div><dt>Nama</dt><dd>{confirmation.name}</dd></div>
									<div><dt>Nomor HP</dt><dd class="numeric">{confirmation.phone}</dd></div>
									<div><dt>NIK</dt><dd class="numeric">{confirmation.nik_masked ?? 'Tidak dicatat'}</dd></div>
								</dl>
								{#if form?.confirmMessage}<p class="error" role="alert">{form.confirmMessage}</p>{/if}
								<form method="POST" action="?/confirm"><input type="hidden" name="requestId" value={confirmation.id} />
									<fieldset><legend>Apakah data di atas sudah benar?</legend>
										<div class="choices"><label class:chosen={identityChoice === 'correct'}><input type="radio" name="identity" value="correct" bind:group={identityChoice} required />Data saya sudah benar</label><label class:chosen={identityChoice === 'fix'}><input type="radio" name="identity" value="fix" bind:group={identityChoice} />Perlu diperbaiki</label></div>
									</fieldset>
									{#if identityChoice === 'correct'}
										<fieldset><legend>Izin dihubungi lewat WhatsApp</legend>
											<p class="consent-text">{confirmation.wording}</p>
											<div class="choices"><label class:chosen={whatsappChoice === 'yes'}><input type="radio" name="whatsapp" value="yes" bind:group={whatsappChoice} required />Bersedia</label><label class:chosen={whatsappChoice === 'no'}><input type="radio" name="whatsapp" value="no" bind:group={whatsappChoice} />Tidak bersedia</label></div>
										</fieldset>
									{:else if identityChoice === 'fix'}
										<fieldset><legend>Bagian mana yang perlu diperbaiki?</legend>
											<div class="choices fields">{#each ['name', 'phone', 'nik'] as field (field)}<label class:chosen={fixChoice.includes(field)}><input type="checkbox" name="fix" value={field} bind:group={fixChoice} />{fieldNames[field]}</label>{/each}</div>
										</fieldset>
										<p class="decision">CS akan memperbaikinya bersama Anda, lalu meminta Anda memeriksa kembali.</p>
									{/if}
									<button class="send" disabled={Boolean(missing)} aria-describedby={missing ? 'confirm-hint' : undefined}>Kirim jawaban</button>
									{#if missing}<p class="why" id="confirm-hint">{missing}</p>{/if}
								</form>
							</article>
					{/if}
					{#if openConsent}
						{@const request = openConsent}
						<article class="consent split">
							<div class="ask-read">
								<h3>Mohon persetujuan Anda</h3>
								<dl>
									<div><dt>Barang</dt><dd>{request.item_description}</dd></div>
									<div><dt>Tindakan</dt><dd>{request.action_description}</dd></div>
								</dl>
								<div class="consent-text reading" use:readable role="region" aria-label="Penjelasan tindakan">{request.body}</div>
								<p class="read-more" aria-hidden="true">Gulir di dalam kotak untuk membaca seluruh penjelasan.</p>
								<p>Silakan diskusikan penjelasan ini dengan CS. Bila setuju, bubuhkan tanda tangan Anda lalu pilih Saya setuju.</p>
							</div>
							<div class="ask-act">
								{#if form?.message}<p class="error" role="alert">{form.message}</p>{/if}
								<form method="POST" action="?/decide"><input type="hidden" name="requestId" value={request.id} /><input type="hidden" name="signature" value={consentSignature} />
									<h4 class="sign-title">Tanda tangan Anda</h4>
									<SignaturePad id="consent-signature-{request.id}" bind:value={consentSignature} />
									{#if declining === 'consent'}
										<div class="confirm-decline" role="group" aria-labelledby="consent-decline-title"><p id="consent-decline-title"><strong>Yakin tidak setuju?</strong> Tindakan ini tidak akan dilakukan pada barang Anda. Jawaban tidak dapat diubah setelah dikirim.</p>
											<div class="decisions"><button class="secondary" type="button" onclick={() => { declining = null; }}>Kembali</button><button class="refuse" name="decision" value="decline">Ya, saya tidak setuju</button></div></div>
									{:else}
										<div class="decisions"><button name="decision" value="agree" disabled={!consentSignature} aria-describedby={consentSignature ? undefined : 'consent-hint'}>Saya setuju</button><button class="secondary" type="button" onclick={() => { declining = 'consent'; }}>Saya tidak setuju</button></div>
										{#if !consentSignature}<p class="why" id="consent-hint">Bubuhkan tanda tangan untuk mengaktifkan Saya setuju.</p>{/if}
									{/if}
								</form>
							</div>
						</article>
					{/if}
					{#if openAgreement}
						{@const agreement = openAgreement}
						{@const sells = agreement.intent === 'customer_sells'}
						{@const missing = [Boolean(agreement.declaration) && !declared && 'centang pernyataan', !signature && 'bubuhkan tanda tangan'].filter(Boolean).join(' dan ')}
						<article class="consent agreement split">
						<div class="ask-read">
						<h3>Persetujuan transaksi</h3>
							<p>{sells ? 'Anda menjual barang berikut kepada Safar.' : 'Anda membeli barang berikut dari Safar.'} Periksa rinciannya bersama CS.</p>
							<ul class="lines">
								{#each agreement.items as line}
									{@const basis = sells ? basisOf(line.inspections) : ''}
									<li><span class="line-name">{line.description}{#if basis}<span class="sub">{basis}</span>{/if}</span><span class="amount">{rupiah(line.amount_rupiah)}</span></li>
								{/each}
							</ul>
							<p class="grand"><span>{sells ? 'Total yang Safar bayarkan kepada Anda' : 'Total yang Anda bayar'}</span><strong>{rupiah(agreement.total_rupiah)}</strong></p>
							{#if agreement.payment_method}<p class="payout"><span>Cara pembayaran</span><strong>{paymentMethodForCustomer(agreement.payment_method, sells)}</strong></p>{/if}
							{#if sells && agreement.payout}<p class="payout"><span>Dibayarkan ke rekening</span><strong>{agreement.payout.bank} {agreement.payout.account}</strong><span class="sub">atas nama {agreement.payout.name}</span></p>{/if}
							<h4>Akad jual beli</h4>
							<div class="consent-text reading" use:readable role="region" aria-label="Akad jual beli">{agreement.akad}</div>
							<p class="read-more" aria-hidden="true">Gulir di dalam kotak untuk membaca seluruh akad.</p>
							</div>
							<div class="ask-act">
							{#if form?.agreementMessage}<p class="error" role="alert">{form.agreementMessage}</p>{/if}
							<form method="POST" action="?/agree">
								<input type="hidden" name="requestId" value={agreement.id} />
								<input type="hidden" name="signature" value={signature} />
								{#if agreement.declaration}
									<label class="declare" class:chosen={declared}><input type="checkbox" name="declared" value="yes" bind:checked={declared} /><span>{agreement.declaration}</span></label>
								{/if}
								<h4>Tanda tangan Anda</h4>
								<SignaturePad id="signature-{agreement.id}" bind:value={signature} />
								{#if declining === 'agreement'}
									<div class="confirm-decline" role="group" aria-labelledby="agreement-decline-title"><p id="agreement-decline-title"><strong>Yakin tidak setuju?</strong> Transaksi ini tidak dilanjutkan dan CS akan membahasnya kembali bersama Anda. Jawaban tidak dapat diubah setelah dikirim.</p>
										<div class="decisions"><button class="secondary" type="button" onclick={() => { declining = null; }}>Kembali</button><button class="refuse" name="decision" value="decline">Ya, saya tidak setuju</button></div></div>
								{:else}
									<div class="decisions">
										<button name="decision" value="agree" disabled={Boolean(missing)} aria-describedby={missing ? 'agreement-hint' : undefined}>Setuju dan tanda tangani</button>
										<button class="secondary" type="button" onclick={() => { declining = 'agreement'; }}>Tidak setuju</button>
									</div>
									{#if missing}<p class="why" id="agreement-hint">{missing[0].toUpperCase() + missing.slice(1)} untuk mengaktifkan Setuju dan tanda tangani.</p>{/if}
								{/if}
								</form>
								</div>
								</article>
					{/if}
					</div>
				{/if}
				{#if waiting}
					<button type="button" class="context-toggle" aria-expanded={showContext} aria-controls="service-context" onclick={() => { showContext = !showContext; }}>
						<span>{showContext ? 'Sembunyikan ringkasan dan barang' : 'Lihat ringkasan dan barang'}</span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 8l5 5 5-5" /></svg>
					</button>
				{/if}
				<!-- Both columns open with a heading on the same line; a value not yet recorded is quiet, real data is bold. -->
				<div class="columns" id="service-context" hidden={waiting && !showContext}>
				<div class="side">
				<h2 id="summary-title">Ringkasan</h2>
				<aside class="summary" aria-labelledby="summary-title">
					<dl class="facts">
						<div><dt>Keperluan</dt><dd class:unset={!view.transaction_intent}>{view.transaction_intent === 'customer_buys' ? 'Anda membeli' : view.transaction_intent === 'customer_sells' ? 'Anda menjual' : 'Belum ditentukan'}</dd></div>
						{#if !buying}<div><dt>Barang dibawa</dt><dd class:unset={view.item_count === null}>{view.item_count === null ? 'Belum dicatat' : `${view.item_count} barang`}{#if view.item_count !== null}<span class="sub">{countNote(view.items.length, view.item_count)}</span>{/if}</dd></div>{/if}
					</dl>
					{#if money}
						<div class="progress" role="status">
							<h3>Pembayaran {rupiah(money.total)}</h3>
							<ol>
								<li class="done"><QueueIcon name="check" /><span>Rincian disetujui dan ditandatangani{money.method ? ` · ${paymentMethodForCustomer(money.method, money.intent === 'customer_sells')}` : ''}</span></li>
								<li class:done={money.paid} class:current={!money.paid}>{#if money.paid}<QueueIcon name="check" />{:else}<span class="dot" aria-hidden="true"></span>{/if}<span>{money.paid ? (money.intent === 'customer_buys' ? 'Pembayaran Anda sudah diterima' : 'Pembayaran kepada Anda sudah dilakukan') : (money.intent === 'customer_buys' ? 'Menunggu pembayaran Anda dikonfirmasi' : 'Safar sedang memproses pembayaran kepada Anda')}</span></li>
								<li class:current={money.paid}><span class="dot" aria-hidden="true"></span><span>CS menyelesaikan pelayanan</span></li>
							</ol>
						</div>
					{:else if view.draft_order}<p class="hint">Harga dan persetujuan pesanan dibahas bersama CS.</p>{/if}
					{#if answeredConfirmation || decidedConsent || decidedAgreement}
						<div class="answers" role="status">
							<h3>Jawaban Anda</h3>
							<ul>
								{#if answeredConfirmation}<li><QueueIcon name="check" /><span>{answeredConfirmation.identity_correct ? `Data Anda sudah dikonfirmasi. WhatsApp: ${answeredConfirmation.whatsapp_consent ? 'Bersedia' : 'Tidak bersedia'}` : `Data perlu diperbaiki${answeredConfirmation.fix_fields?.length ? `: ${fieldList(answeredConfirmation.fix_fields)}` : ''}. CS akan memperbaikinya bersama Anda.`}</span></li>{/if}
								{#if decidedAgreement}<li><QueueIcon name="check" /><span>Rincian transaksi {rupiah(decidedAgreement.total_rupiah)}: <strong>{decidedAgreement.decision === 'agree' ? 'Disetujui dan ditandatangani' : 'Tidak disetujui'}</strong></span></li>{/if}
								{#if decidedConsent}<li><QueueIcon name="check" /><span>{decidedConsent.action_description} ({decidedConsent.item_description}): <strong>{decidedConsent.decision === 'agree' ? 'Setuju' : 'Tidak setuju'}</strong></span></li>{/if}
							</ul>
						</div>
					{/if}
				</aside>
				<p class="follow">Silakan ikuti arahan CS selama pelayanan.</p>
				</div>
				<div class="items">
					<h2>{buying ? 'Barang yang Anda beli' : 'Barang dan hasil pemeriksaan'}</h2>
					{#if active}<p class="active-check"><span class="pulse" aria-hidden="true"></span>Sedang diperiksa: {active}</p>{/if}
					{#if device && deviceItem && device.camera !== 'off'}
						<section class="live" aria-label="Siaran langsung alat uji">
							<h3>{device.camera === 'ready' ? 'Siaran langsung' : 'Kamera alat'}: {device.label} · {deviceItem.description}</h3>
							{#if device.camera === 'ready' && device.stream}
								<CameraStream address={{ base: device.stream.url, name: device.stream.name, token: device.stream.token }} label={`Siaran langsung ${device.label}`} />
								<p>Anda melihat layar alat secara langsung selama CS memeriksa barang Anda.</p>
							{:else if device.camera === 'checking'}<p>Menyiapkan kamera alat…</p>
							{:else}<p>Pemeriksaan ini berjalan tanpa kamera. Hasilnya tetap dicatat CS dan tampil di bawah.</p>{/if}
						</section>
					{/if}
					{#if view.items.length === 0}<p class="empty">{buying ? 'Belum ada barang yang dipilih. Barang pilihan Anda tampil di sini setelah dicatat CS.' : 'Belum ada barang yang dicatat. Barang Anda tampil di sini setelah dicatat CS.'}</p>{:else}
						<ul class="item-list">
							{#each view.items as item, index}
								<li><h3>{item.description}</h3>
									{#if item.photos.length}
										<div class="thumbs">
											{#each item.photos as id, index (id)}<button type="button" class="thumb" onclick={() => openPhoto(id, `Foto ${item.description} ${index + 1}`)} aria-label={`Perbesar foto ${item.description} ${index + 1}`}><img src="/pelanggan/foto/{id}" alt="" loading="lazy" /></button>{/each}
										</div>
									{/if}
									{#if allChecks}
										<ul class="checks">
											{#each checkKinds as k (k)}
												{@const status = statusOf(item, index, k)}{@const row = inspectionComparison(item.inspections).find((entry) => entry.kind === k)}{@const photo = evidenceOf(item.inspections, k)}
												<li class="check {status}">
													<span class="check-head"><span class="check-name">{kind[k]}</span><span class="check-status">{statusText[status]}</span></span>
													{#if row && status !== 'active' && status !== 'none'}
														<span class="value">{#if row.initial}{keep(phaseText(row.initial))}{#if row.validation} <span class="arrow" aria-hidden="true">→</span> <span class="recheck">{keep(`divalidasi ${phaseText(row.validation)}`)}</span>{/if}{:else}<span class="recheck">{keep(`Divalidasi ${phaseText(row.validation)}`)}</span>{/if}</span>
														{#if notes(row.initial)}<span class="result">{notes(row.initial)}</span>{/if}{#if notes(row.validation)}<span class="result">Validasi: {notes(row.validation)}</span>{/if}
													{/if}
													{#if photo}<button type="button" class="evidence" onclick={() => openPhoto(photo.id, `${photo.label}: ${kind[k]}, ${item.description}`)}><img src="/pelanggan/foto/{photo.id}" alt="" loading="lazy" /><span>{photo.label}</span></button>{/if}
												</li>
											{/each}
										</ul>
									{:else if item.inspections.length === 0}{#if !buying}<p class="pending">Belum ada hasil pemeriksaan.</p>{/if}{:else}
										<dl class="results">
											{#each inspectionComparison(item.inspections) as row (row.kind)}
												{@const note = notes(row.initial)}{@const recheck = notes(row.validation)}
												<div><dt>{kind[row.kind]}</dt><dd><span class="value">{#if row.initial}{keep(phaseText(row.initial))}{#if row.validation} <span class="arrow" aria-hidden="true">→</span> <span class="recheck">{keep(`divalidasi ${phaseText(row.validation)}`)}</span>{/if}{:else}<span class="recheck">{keep(`Divalidasi ${phaseText(row.validation)}`)}</span>{/if}</span>{#if note}<span class="result">{note}</span>{/if}{#if recheck}<span class="result">Validasi: {recheck}</span>{/if}</dd></div>
											{/each}
										</dl>
									{/if}
								</li>
							{/each}
						</ul>
					{/if}
					</div>
					</div>
					</div>
					{:else if review?.reviewed}
			<div class="notice">
				<h1>Terima kasih</h1>
				<p role="status">Penilaian Anda sudah kami terima. Terima kasih telah berkunjung ke Safar Gold.</p>
				<p class="documents">{documentsNote(review.whatsapp)}</p>
			</div>
		{:else if review}
			<article class="consent review">
				<h1>Bagaimana pelayanan kami hari ini?</h1>
				<p>Pelayanan nomor {ticketNumber(review.lane, review.number)} oleh {review.cs_name} sudah selesai. Penilaian Anda membantu kami memperbaiki pelayanan.</p>
				<p class="documents">{documentsNote(review.whatsapp)}</p>
				{#if form?.reviewMessage}<p class="error" role="alert">{form.reviewMessage}</p>{/if}
				<form method="POST" action="?/review">
					<input type="hidden" name="ticketId" value={review.ticket_id} />
					<fieldset><legend>Nilai pelayanan</legend>
						<div class="ratings">
							{#each ratings as [value, label] (value)}
								<label class:chosen={rating === String(value)}><input type="radio" name="rating" value={String(value)} bind:group={rating} /><strong>{value}</strong><span>{label}</span></label>
							{/each}
						</div>
					</fieldset>
					<label class="comment-label" for="review-comment">Komentar (tidak wajib)</label>
					<textarea id="review-comment" name="comment" rows="3" maxlength="500" bind:value={comment}></textarea>
					<div class="decisions">
						<button disabled={!rating} aria-describedby={rating ? undefined : 'rating-hint'}>Kirim penilaian</button>
							<button class="secondary" name="skip" value="yes" formnovalidate>Lewati</button>
						</div>
						{#if !rating}<p class="why" id="rating-hint">Pilih nilai 1 sampai 5 untuk mengirim penilaian.</p>{/if}
				</form>
			</article>
		{:else if data.desk}
			<div class="idle notice">
				<h1>Selamat datang di Safar Gold</h1>
				<p class="desk">{data.desk}</p>
				<p role="status">Silakan duduk. CS akan segera melayani Anda, dan informasi pelayanan tampil di layar ini.</p>
			</div>
		{:else}
			<div class="notice">
				<h1>Tablet belum ditempatkan</h1>
				<p role="status">Tablet ini belum terhubung ke meja pelayanan. Hubungi admin Safar Gold.</p>
			</div>
		{/if}
	</section>
</main>

<dialog class="photo-view" bind:this={photoDialog} onclose={() => { shown = null; }} aria-label={shown?.label ?? 'Foto'}>
	{#if shown}<img src="/pelanggan/foto/{shown.id}" alt={shown.label} />{/if}
	<form method="dialog"><button>Tutup</button></form>
</dialog>
<dialog bind:this={staffDialog} oncancel={(event) => { event.preventDefault(); closeStaff(); }} aria-labelledby="staff-title">
	<form onsubmit={(event) => { event.preventDefault(); void signOut(); }}>
		<h2 id="staff-title">Keluar dari tablet</h2>
		<p>Khusus petugas. Masukkan kata sandi akun tablet ini untuk mengakhiri sesi perangkat. Setelah keluar, tablet perlu masuk kembali agar dapat menampilkan pelayanan.</p>
		<div class="dialog-field"><PasswordInput label="Kata sandi tablet" bind:value={staffPassword} required disabled={signingOut} /></div>
		{#if staffError}<p class="error" role="alert">{staffError}</p>{/if}
		<div class="dialog-actions"><button type="button" class="secondary" disabled={signingOut} onclick={closeStaff}>Batal</button><button type="submit" disabled={signingOut || !staffPassword}>{signingOut ? 'Memproses…' : 'Keluar dari tablet'}</button></div>
	</form>
</dialog>

<style>
	@font-face { font-family: 'Safar Playfair'; src: url('../../lib/assets/fonts/playfair-display-latin.woff2') format('woff2'); font-style: normal; font-weight: 600 700; font-display: swap; }
	@font-face { font-family: 'Safar Manrope'; src: url('../../lib/assets/fonts/manrope-latin.woff2') format('woff2'); font-style: normal; font-weight: 400 700; font-display: swap; }
	:global(*) { box-sizing: border-box; }
	:global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	:global(::selection) { background: #e7c77f; color: #182332; }
	main { position: relative; isolation: isolate; overflow-x: clip; min-height: 100dvh; }
	main.centered { display: flex; flex-direction: column; }
	main.centered section { display: flex; align-items: center; justify-content: center; flex: 1 0 auto; width: 100%; }
	.watermark { position: fixed; z-index: -1; right: -70px; bottom: -85px; width: clamp(240px, 29vw, 400px); height: auto; opacity: .065; pointer-events: none; user-select: none; }
	.watermark-top { right: auto; bottom: auto; left: -35px; top: 105px; width: clamp(150px, 17vw, 225px); opacity: .04; }
	/* Navy header. Idle: brand and staff button. During a service three tiers: a quiet bar (brand, desk, date),
	   the core (number, lane, CS beside the status line) and the steps, separated by hairlines. */
	header { padding: 12px clamp(20px, 3vw, 40px); border-bottom: 1px solid #a78a4d; background: #152534; color: #fff9ef; }
	header.in-service { position: sticky; top: 0; z-index: 3; padding: 8px clamp(20px, 3vw, 40px) 0; box-shadow: 0 6px 16px rgb(21 37 52 / .18); }
	.bar { display: flex; align-items: center; gap: 12px 24px; max-width: 1600px; margin: 0 auto; }
	/* Staff only: a quiet icon with the full 44px touch area, so it does not read as the customer's account. */
	.staff-button { display: inline-grid; place-items: center; flex: none; width: 44px; min-height: 44px; margin-left: auto; padding: 0; border: 0; border-radius: 10px; background: transparent; color: #9aa6b2; }
	.staff-button:hover { background: #2d3c48; color: #e5d7bf; } .staff-button :global(svg) { width: 20px; height: 20px; }
	.where + .staff-button { margin-left: 0; }
	header.in-service .brand img { width: 38px; height: 38px; }
	dialog { width: min(440px, calc(100% - 32px)); padding: 28px; border: 1px solid #e0d5c1; border-radius: 16px; background: #fffcf6; color: #202b3a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	dialog::backdrop { background: rgb(15 23 35 / .6); }
	dialog h2 { margin-bottom: 10px; } dialog p { font-size: 1rem; }
	.dialog-field { margin-top: 18px; }
	.dialog-actions { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 10px; margin-top: 22px; }
	.dialog-actions button { min-height: 48px; padding: 10px 18px; border-radius: 8px; font-size: 1rem; }
	.dialog-actions button:disabled { opacity: .55; cursor: not-allowed; }
	.brand { display: flex; align-items: center; gap: 14px; min-width: 0; } .brand img { width: 44px; height: 44px; object-fit: contain; }
	.brand strong { font-family: 'Safar Playfair', Georgia, serif; font-size: clamp(1.25rem, 1.7vw, 1.55rem); font-weight: 700; white-space: nowrap; }
	section { max-width: 1680px; margin: 0 auto; padding: clamp(24px, 4vw, 48px) clamp(20px, 3vw, 40px) 48px; }
	h1 { margin: 0; color: #202b3a; font: 700 clamp(2.2rem, 5vw, 4.25rem)/1.12 'Safar Playfair', Georgia, serif; letter-spacing: -.02em; text-wrap: balance; }
	h2 { margin: 0 0 14px; color: #202b3a; font: 700 clamp(1.35rem, 2vw, 1.7rem)/1.2 'Safar Playfair', Georgia, serif; }
	h3 { margin: 0; color: #202b3a; font-size: 1.2rem; overflow-wrap: anywhere; }
	p { margin: 0; color: #475467; font-size: 1.1rem; line-height: 1.55; }
	.notice { display: grid; gap: 18px; justify-items: center; max-width: 760px; text-align: center; }
	.notice p { font-size: clamp(1.1rem, 1.8vw, 1.4rem); max-width: 40ch; text-wrap: balance; }
	.notice.state { gap: 14px; }
	.notice.state h1 { font-size: clamp(1.9rem, 3.4vw, 2.6rem); }
	.state-icon { display: grid; place-items: center; width: 72px; height: 72px; border-radius: 50%; background: #f3eee3; color: #9b7110; }
	.state-icon :global(svg) { width: 34px; height: 34px; }
	.notice p.state-time { color: #5b6472; font-size: 1rem; font-variant-numeric: tabular-nums; }
	.idle .desk { padding: 10px 28px; border: 1px solid #c7a65d; border-radius: 999px; background: #fffcf6; color: #202b3a; font-size: clamp(1.2rem, 2.2vw, 1.7rem); font-weight: 700; }

	.consent { margin-bottom: clamp(24px, 3vw, 36px); padding: clamp(22px, 3vw, 32px); border: 1px solid #c7a65d; border-radius: 16px; background: #fffcf6; box-shadow: 0 10px 28px rgb(32 43 58 / .1); animation: arrive .6s cubic-bezier(.16, 1, .3, 1); }
	.consent h3 { margin: 0 0 14px; color: #202b3a; font: 700 clamp(1.6rem, 2.6vw, 2.2rem)/1.2 'Safar Playfair', Georgia, serif; }
	.consent dl { display: flex; flex-wrap: wrap; gap: 12px 40px; margin: 0 0 16px; }
	.consent dt { color: #5b6472; font-size: .95rem; } .consent dd { margin: 2px 0 0; color: #202b3a; font-size: 1.2rem; font-weight: 700; overflow-wrap: anywhere; }
	.consent-text { margin-bottom: 16px; max-width: 70ch; color: #1a1a1a; white-space: pre-wrap; overflow-wrap: anywhere; }
	.consent dl.identity { margin: 18px 0 6px; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); gap: 12px 32px; }
	.numeric { font-variant-numeric: tabular-nums; letter-spacing: .02em; }
	fieldset { margin: 18px 0 0; padding: 0; border: 0; } legend { margin-bottom: 10px; color: #202b3a; font-size: 1.2rem; font-weight: 700; }
	fieldset .consent-text { margin-bottom: 12px; }
	.choices { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
	.choices label { display: flex; align-items: center; gap: 14px; min-height: 68px; padding: 12px 18px; border: 1px solid #b9ad94; border-radius: 12px; background: #fff; color: #202b3a; font-size: clamp(1.1rem, 1.7vw, 1.3rem); font-weight: 700; cursor: pointer; }
	.choices label.chosen { border-color: #182332; background: #182332; color: #fff9ef; }
	.choices input { flex: none; width: 24px; height: 24px; margin: 0; accent-color: #c89116; }
	.choices label:has(input:focus-visible) { outline: 3px solid #9b7110; outline-offset: 3px; }
	.send { width: 100%; margin-top: 20px; }
	.send:disabled { opacity: .5; cursor: not-allowed; }
	.agreement h4, .sign-title { margin: 22px 0 8px; color: #202b3a; font-size: 1.2rem; }
	.consent form .decisions { margin-top: 20px; }
	.lines { display: grid; margin: 16px 0 0; padding: 0; list-style: none; border-top: 1px solid #ebe5d8; }
	.lines li { display: flex; justify-content: space-between; align-items: baseline; gap: 16px; padding: 12px 0; border-bottom: 1px solid #ebe5d8; }
	.line-name { color: #202b3a; font-size: 1.15rem; font-weight: 700; overflow-wrap: anywhere; }
	.line-name .sub { display: block; color: #475467; font-size: 1rem; font-weight: 600; }
	.amount { flex: none; color: #202b3a; font-size: 1.15rem; font-weight: 700; font-variant-numeric: tabular-nums; }
	.grand { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 8px 16px; max-width: none; padding: 14px 0 0; color: #202b3a; font-weight: 700; }
	.grand strong { font-size: clamp(1.5rem, 2.4vw, 1.9rem); font-variant-numeric: tabular-nums; }
	.declare { display: flex; align-items: flex-start; gap: 14px; margin: 6px 0 0; padding: 16px 18px; border: 1px solid #b9ad94; border-radius: 12px; background: #fff; color: #1a1a1a; font-size: 1.1rem; line-height: 1.5; cursor: pointer; }
	.declare span { white-space: pre-wrap; overflow-wrap: anywhere; }
	.declare.chosen { border-color: #182332; box-shadow: inset 0 0 0 1px #182332; }
	.declare input { flex: none; width: 26px; height: 26px; margin: 2px 0 0; accent-color: #c89116; }
	.declare:has(input:focus-visible) { outline: 3px solid #9b7110; outline-offset: 3px; }
	.agreement .decisions { margin-top: 20px; }
	.decisions button:disabled { opacity: .5; cursor: not-allowed; }
	.decision { margin-top: 4px; padding: 12px 16px; border-radius: 10px; background: #f3eee3; color: #202b3a; }
	form { margin-top: 18px; }
	.decisions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
	button { min-height: 72px; padding: 14px 24px; border: 0; border-radius: 12px; background: #c89116; color: #1a1a1a; font: inherit; font-size: clamp(1.15rem, 1.8vw, 1.4rem); font-weight: 700; cursor: pointer; }
	button:hover { background: #b78310; } button:active { transform: scale(.99); }
	.secondary { border: 1px solid #8f8778; background: #fff; color: #202b3a; } .secondary:hover { background: #f3eee3; }
	button:focus-visible { outline: 3px solid #9b7110; outline-offset: 3px; }
	.review { width: 100%; max-width: 900px; margin: 0; }
	.review h1 { margin-bottom: 12px; font-size: clamp(1.9rem, 3.6vw, 3rem); }
	.ratings { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; }
	.ratings label { position: relative; display: grid; justify-items: center; align-content: center; gap: 4px; min-height: 104px; padding: 12px 8px; border: 1px solid #b9ad94; border-radius: 12px; background: #fff; color: #202b3a; text-align: center; cursor: pointer; }
	.ratings label strong { font-size: clamp(1.8rem, 3vw, 2.4rem); line-height: 1; font-variant-numeric: tabular-nums; }
	.ratings label span { font-size: 1rem; font-weight: 600; }
	.ratings label.chosen { border-color: #182332; background: #182332; color: #fff9ef; }
	.ratings input { position: absolute; opacity: 0; pointer-events: none; }
	.ratings label:has(input:focus-visible) { outline: 3px solid #9b7110; outline-offset: 3px; }
	.comment-label { display: block; margin: 20px 0 8px; color: #202b3a; font-size: 1.2rem; font-weight: 700; }
	textarea { box-sizing: border-box; width: 100%; padding: 14px 16px; border: 1px solid #b9ad94; border-radius: 12px; background: #fff; color: #1a1a1a; font: inherit; font-size: 1.1rem; line-height: 1.5; resize: vertical; }
	textarea:focus-visible { outline: 3px solid #9b7110; outline-offset: 3px; }
	.error { margin-top: 12px; padding: 12px 16px; border: 1px solid #dca8a8; border-radius: 10px; color: #8e1e1e; background: #fff7f7; }

	.where { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 16px; min-width: 0; margin: 0 0 0 auto; color: #b9c2cc; font-size: .95rem; }
	.desk-name { padding: 4px 14px; border: 1px solid #c7a65d; border-radius: 999px; color: #fff9ef; font-size: 1.05rem; font-weight: 700; }
	/* The core in three columns: the number, what is happening now, and on the right the lane and the CS serving. */
	.status { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 12px clamp(20px, 3vw, 32px); max-width: 1600px; margin: 8px auto 0; padding: 14px 0; border-top: 1px solid #2c3d4d; border-bottom: 1px solid #2c3d4d; }
	.ticket { padding-right: clamp(20px, 3vw, 32px); border-right: 1px solid #3d4f60; }
	.meta { display: grid; justify-items: end; gap: 8px; min-width: 0; text-align: right; }
	.number { color: #fff9ef; font-size: clamp(2.1rem, 3vw, 2.6rem); line-height: 1; font-weight: 800; font-variant-numeric: tabular-nums; letter-spacing: -.02em; }
	.lane { display: inline-flex; align-items: center; gap: 8px; padding: 3px 12px 3px 10px; border-radius: 999px; background: rgb(143 176 238 / .16); color: #c9d7f2; font-size: .95rem; font-weight: 700; }
	.lane::before { content: ''; width: 8px; height: 8px; border-radius: 50%; background: #8fb0ee; }
	.lane.lm { background: rgb(231 199 127 / .16); color: #f0d79c; } .lane.lm::before { background: #e7c77f; }
	.cs { color: #b9c2cc; font-size: 1rem; } .cs strong { color: #e5d7bf; font-size: 1.15rem; font-weight: 700; overflow-wrap: anywhere; }
	.now { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; min-width: 0; border-radius: 12px; }
	.now p { display: grid; gap: 4px; max-width: 48ch; color: #fff9ef; line-height: 1.35; }
	.now-title { font-size: clamp(1.25rem, 2vw, 1.55rem); font-weight: 700; text-wrap: balance; }
	.now-detail { color: #c9d0d8; font-size: clamp(1.05rem, 1.5vw, 1.15rem); font-weight: 500; }
	.now.ask { padding: 14px 18px; background: #f0d79c; } .now.ask p, .now.ask .now-detail { color: #152534; }
	.now.ask .reconnecting { background: #152534; }
	/* Steps as a segmented bar: one segment per step, gold once passed, champagne with a soft ring for the current one,
	   the number and name under each segment. Count-agnostic so the bar follows stageKeys. */
	.stages { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 10px; max-width: 1600px; margin: 0 auto; padding: 18px 0 20px; list-style: none; }
	.stages li { display: grid; align-content: start; gap: 8px; min-width: 0; color: #93a0ad; font-size: clamp(.9rem, 1.2vw, 1rem); font-weight: 500; line-height: 1.3; }
	.segment { height: 6px; border-radius: 999px; background: #5f7387; }
	.stage-label { display: flex; align-items: baseline; gap: 8px; min-width: 0; }
	.step-no { flex: none; font-variant-numeric: tabular-nums; font-weight: 700; }
	.step-no svg { width: 16px; height: 16px; vertical-align: -2px; fill: none; stroke: currentColor; stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; }
	.stages li.done { color: #d9cbb1; } .stages li.done .segment { background: #c7a65d; }
	.stages li.current { color: #fff9ef; font-weight: 700; } .stages li.current .segment { background: #e7c77f; box-shadow: 0 0 0 3px rgb(231 199 127 / .25); }
	.stage-now { color: #e7c77f; font-size: .85rem; font-weight: 600; }
	.reconnecting { padding: 2px 10px; border-radius: 999px; background: #3d4f60; color: #f0d79c; font-size: .9rem; font-weight: 700; }
	.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

	/* Landscape tablets: summary on the left, items on the right; questions and the closing line span both. */
	.service { display: grid; gap: clamp(20px, 3vw, 28px); max-width: 1600px; margin: 0 auto; }
	.asks { grid-column: 1 / -1; }
	.asks > h2 { margin-bottom: 12px; }
	.asks .consent:last-child { margin-bottom: 0; }
	.summary { align-self: start; padding: 20px 22px; border: 1px solid #e3dccd; border-radius: 14px; background: #fffcf6; }
	.side > h2, .items > h2 { margin-bottom: 12px; font-size: clamp(1.25rem, 1.8vw, 1.5rem); }
	.side { display: grid; align-content: start; }
	.facts { display: grid; margin: 0; }
	.facts div { display: grid; grid-template-columns: 120px minmax(0, 1fr); gap: 4px 12px; padding: 12px 0; border-top: 1px solid #ebe5d8; }
	.facts dt { color: #5b6472; font-size: 1rem; }
	.facts dd { margin: 0; color: #202b3a; font-size: 1.2rem; font-weight: 800; }
	.facts div:first-child { border-top: 0; padding-top: 0; }
	.facts dd.unset { color: #5b6472; font-size: 1.1rem; font-weight: 500; }
	.facts .sub { display: block; margin-top: 2px; color: #475467; font-size: 1rem; font-weight: 600; }
	.hint { margin-top: 4px; font-size: 1rem; }
	.items > h2 { margin-bottom: 12px; }
	.item-list { display: grid; gap: 14px; margin: 0; padding: 0; list-style: none; }
	.item-list > li { padding: 20px 24px; border: 1px solid #e3dccd; border-radius: 14px; background: #fff; }
	.item-list h3 { margin-bottom: 10px; }
	.pending { color: #5b6472; }
	/* The check under way, the item photos and one card per check with its status and evidence photo. */
	/* Live picture of the device screen while the CS uses it for this service. */
	.live { margin: 0 0 16px; padding: 16px; border: 1px solid #e0d5c1; border-radius: 16px; background: #fffcf6; }
	.live h3 { margin: 0 0 12px; }
	.live p { margin-top: 10px; font-size: 1rem; }
	.active-check { display: flex; align-items: center; gap: 10px; margin: 0 0 14px; padding: 12px 16px; border: 1px solid #e7c77f; border-radius: 12px; background: #fdf6e3; color: #5b430f; font-size: 1.1rem; font-weight: 700; }
	.pulse { flex: none; width: 10px; height: 10px; border-radius: 50%; background: #c89116; animation: pulse 1.6s ease-in-out infinite; }
	@keyframes pulse { 50% { opacity: .35; } }
	.thumbs { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 14px; }
	button.thumb { min-height: 0; width: 96px; height: 96px; padding: 0; overflow: hidden; border: 1px solid #e3dccd; border-radius: 10px; background: #f6f1e6; }
	button.thumb:hover { background: #f6f1e6; }
	.thumb img { display: block; width: 100%; height: 100%; object-fit: cover; }
	.checks { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; gap: 10px; margin: 0; padding: 0; list-style: none; }
	.check { display: grid; align-content: start; gap: 6px; min-width: 0; padding: 14px 16px; border: 1px solid #e3dccd; border-radius: 12px; background: #fffcf6; }
	.check-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 4px 10px; }
	.check-name { color: #5b6472; font-size: 1.05rem; font-weight: 700; }
	.check-status { padding: 2px 10px; border-radius: 999px; background: #eceef1; color: #475467; font-size: .9rem; font-weight: 700; }
	.check.active { border-color: #e7c77f; } .check.active .check-status { background: #f1e3bd; color: #5b430f; }
	.check.recorded .check-status { background: #e6ebf2; color: #1f3a5c; }
	.check.validated .check-status { background: #e2f0e5; color: #1d5b2c; }
	.check .value { color: #202b3a; font-size: 1.15rem; }
	button.evidence { display: flex; align-items: center; gap: 10px; justify-self: start; min-height: 0; margin-top: 4px; padding: 6px 12px 6px 6px; border: 1px solid #e3dccd; border-radius: 10px; background: #fff; color: #202b3a; font-size: .95rem; font-weight: 650; }
	button.evidence:hover { background: #f6f1e6; }
	.evidence img { width: 64px; height: 48px; border-radius: 6px; object-fit: cover; }
	.payout { display: grid; gap: 2px; margin: 0; padding: 12px 0 0; color: #202b3a; }
	.payout strong { font-size: 1.2rem; font-variant-numeric: tabular-nums; } .payout .sub { color: #475467; font-weight: 600; }
	dialog.photo-view { width: min(960px, calc(100% - 32px)); padding: 16px; }
	.photo-view img { display: block; width: 100%; max-height: 72vh; object-fit: contain; border-radius: 10px; background: #f6f1e6; }
	.photo-view form { display: flex; justify-content: flex-end; margin-top: 12px; }
	.photo-view button { min-height: 56px; }
	@media (prefers-reduced-motion: reduce) { .pulse { animation: none; } }
	.results { display: grid; margin: 0; }
	.results div { display: grid; grid-template-columns: minmax(110px, 160px) minmax(0, 1fr); gap: 4px 16px; padding: 12px 0; border-top: 1px solid #ebe5d8; }
	.results dt { color: #5b6472; font-size: 1.05rem; font-weight: 600; }
	.results dd { margin: 0; color: #202b3a; font-size: 1.15rem; }
	.value { font-weight: 700; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
	.arrow { margin: 0 .4em; color: #9b7110; } .recheck { color: #202b3a; }
	.result { display: block; margin-top: 4px; color: #475467; font-size: 1.05rem; white-space: pre-wrap; overflow-wrap: anywhere; }
	.answers { margin-top: 14px; padding-top: 14px; border-top: 1px solid #ebe5d8; }
	.answers h3 { margin-bottom: 8px; color: #5b6472; font-size: 1rem; }
	.answers ul { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
	.answers li { display: flex; align-items: flex-start; gap: 10px; color: #202b3a; font-size: 1.05rem; font-weight: 600; overflow-wrap: anywhere; }
	.answers li :global(svg) { flex: none; width: 20px; height: 20px; margin-top: 3px; color: #9b7110; }
	.empty { padding: 20px 24px; border: 1px solid #e3dccd; border-radius: 14px; background: #fffcf6; }
	/* After the signature: where the money stands, as three short steps. */
	.progress { margin-top: 14px; padding-top: 14px; border-top: 1px solid #ebe5d8; }
	.progress h3 { margin-bottom: 8px; color: #202b3a; font-size: 1.1rem; font-variant-numeric: tabular-nums; }
	.progress ol { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
	.progress li { display: flex; align-items: flex-start; gap: 10px; color: #5b6472; font-size: 1.05rem; line-height: 1.4; }
	.progress li.done, .progress li.current { color: #202b3a; font-weight: 600; }
	.progress li :global(svg) { flex: none; width: 20px; height: 20px; margin-top: 2px; color: #9b7110; }
	.progress .dot { flex: none; width: 12px; height: 12px; margin: 6px 4px 0; border: 2px solid #b9ad94; border-radius: 50%; }
	.progress li.current .dot { border-color: #c89116; background: #c89116; }
	/* A refusal asks once more before it is sent. */
	.confirm-decline { display: grid; gap: 14px; margin-top: 20px; padding: 16px 18px; border: 1px solid #d9b4a6; border-radius: 12px; background: #fdf4f0; }
	.confirm-decline p { margin: 0; color: #4a2a20; font-size: 1.05rem; line-height: 1.5; }
	.confirm-decline .decisions { margin-top: 0; }
	button.refuse { background: #8e2a1e; color: #fff; } button.refuse:hover { background: #a3362a; }
	.choices.fields { grid-template-columns: repeat(3, minmax(0, 1fr)); }
	.notice p.documents, .review p.documents { color: #5b6472; font-size: 1.05rem; }
	.follow { margin-top: 14px; color: #5b6472; font-size: 1rem; }

	@keyframes arrive { from { transform: translateY(10px); box-shadow: 0 0 0 rgb(32 43 58 / 0); } }
	@media (prefers-reduced-motion: reduce) { .consent { animation: none; } }
	.columns { display: grid; gap: clamp(20px, 3vw, 28px); } .columns[hidden] { display: none; }
	@media (min-width: 1000px) { .columns { grid-template-columns: minmax(340px, 400px) minmax(0, 1fr); } }
	/* While a question waits, one quiet full-width button opens the summary and the items below it. */
	button.context-toggle { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; min-height: 60px; padding: 12px 20px; border: 1px solid #e3dccd; border-radius: 14px; background: #fffcf6; color: #202b3a; font-size: 1.1rem; }
	button.context-toggle:hover { background: #f3eee3; }
	.context-toggle svg { flex: none; width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; transition: transform .2s ease; }
	.context-toggle[aria-expanded='true'] svg { transform: rotate(180deg); }
	/* Long texts read in a box of limited height so the signature and the decision stay close. */
	.reading { max-width: none; max-height: min(16em, 34dvh); overflow-y: auto; overscroll-behavior: contain; margin-bottom: 0; padding: 14px 16px; border: 1px solid #e3dccd; border-radius: 12px; background: #fff; }
	.reading:focus-visible { outline: 3px solid #9b7110; outline-offset: 3px; }
	.reading + .read-more { display: none; margin: 6px 0 0; color: #5b430f; font-size: 1rem; font-weight: 600; }
	.reading:global([data-overflow='more']) + .read-more { display: block; }
	.split .ask-read > p:last-child { margin-top: 16px; }
	/* Why a button is still unavailable, under it; it goes once the answer is complete. */
	.why { margin-top: 10px; color: #5b430f; font-size: 1rem; font-weight: 600; }
	/* Landscape tablets: what to read on the left, the signature and the decision on the right, held in view. */
	@media (min-width: 1000px) {
		.split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(380px, 460px); align-items: start; gap: 24px clamp(28px, 3vw, 40px); }
		.split .ask-act { position: sticky; top: calc(var(--header-h, 0px) + 16px); }
		.split .ask-act form { margin-top: 0; }
		.split .ask-act .sign-title, .split .ask-act h4:first-of-type { margin-top: 0; }
		.split .ask-act .declare { margin: 0 0 16px; }
		.split .reading { max-height: min(18em, 40dvh); }
	}
	@media (prefers-reduced-motion: reduce) { .context-toggle svg { transition: none; } }
	.stage-caption { display: none; }
	/* Section headings stop below the compact sticky header when scrolled to. */
	section h2 { scroll-margin-top: 150px; }
	/* Scrolled: only the number, the status title, lane and CS, and the bare segments stay (about 110px instead of 250px). */
	@media (min-width: 761px) {
		header.in-service.compact .bar, header.in-service.compact .now-detail, header.in-service.compact .stage-now { display: none; }
		header.in-service.compact .status { margin-top: 0; padding: 10px 0; border-top: 0; }
		header.in-service.compact .number { font-size: 2rem; }
		header.in-service.compact .now.ask { padding: 8px 14px; }
		header.in-service.compact .stages { padding: 10px 0 12px; }
		header.in-service.compact .stage-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
	}
	/* Short landscape screens (800px tall and less): the same three tiers, tighter, so a question keeps most of the screen. */
	@media (min-width: 761px) and (max-height: 820px) {
		header.in-service { padding-top: 4px; }
		header.in-service .brand img { width: 32px; height: 32px; } header.in-service .brand strong { font-size: 1.25rem; }
		header.in-service .staff-button { min-height: 40px; }
		.status { margin-top: 4px; padding: 8px 0; }
		.number { font-size: 2rem; }
		.now.ask { padding: 8px 16px; }
		.now-title { font-size: 1.25rem; } .now-detail { font-size: 1rem; }
		.stages { padding: 10px 0 12px; } .stages li { gap: 6px; }
		.stage-now { display: none; }
	}
	@media (min-width: 761px) and (max-height: 640px) { .now-detail, .where .date { display: none; } }
	/* Narrower tablets: the bold champagne name already marks the current step, so its note would only wrap. */
	@media (max-width: 1000px) { .stage-now { display: none; } }
	/* Portrait tablets and phones: six names would wrap under the segments, so the segments stay and the names move
	   into one caption line naming the current step. */
	@media (max-width: 900px) {
		.stages { gap: 6px; padding: 14px 0; }
		.stage-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
		.stage-now { display: none; }
		.stage-caption { display: block; max-width: 1600px; margin: -4px auto 0; padding-bottom: 14px; color: #e7c77f; font-size: .95rem; font-weight: 700; }
	}
	@media (max-width: 760px) {
		.where { flex-basis: 100%; order: 3; margin: 2px 0 0; } .where + .staff-button { margin-left: auto; }
		.bar { flex-wrap: wrap; }
		.status { grid-template-columns: auto minmax(0, 1fr); grid-template-areas: 'ticket meta' 'now now'; }
		.ticket { grid-area: ticket; } .meta { grid-area: meta; justify-items: start; text-align: left; } .now { grid-area: now; }
		header.in-service { position: static; } /* on phones the tall header scrolls away instead of covering half the screen */
	}
	@media (max-width: 600px) {
		.ratings { gap: 8px; } .ratings label { min-height: 88px; } .ratings label span { font-size: .85rem; }
		.choices { grid-template-columns: 1fr; }
		.watermark { display: none; }
		header { padding: 10px 14px; } .brand img { width: 36px; height: 36px; }
		.decisions { grid-template-columns: 1fr; } button { min-height: 64px; }
		.item-list > li { padding: 18px 16px; }
		.facts div { grid-template-columns: 1fr; }
		.results div { grid-template-columns: 1fr; }
		.checks { grid-template-columns: 1fr; }
	}
</style>
