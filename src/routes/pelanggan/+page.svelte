<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import logo from '#lib/assets/safar-logo.webp';
	import QueueIcon from '#lib/QueueIcon.svelte';
	import PasswordInput from '#lib/PasswordInput.svelte';
	import { inspectionComparison, inspectionValue, type CustomerInspection } from '../../lib/customer-inspection';
	import { serviceStages, type ServiceStage } from '../../lib/service-stage';
	import { watchCustomerSession } from '../../lib/customer-session-refresh';
	import type { ActionData, PageData } from './$types';
	let { data, form }: { data: PageData; form: ActionData } = $props();
	type Item = { description: string; inspections: CustomerInspection[] };
	type View = { desk_label: string; lane: string; number: number; service_date: string; service_stage: ServiceStage | null; transaction_intent: 'customer_buys' | 'customer_sells' | null; item_count: number | null; items: Item[]; draft_order: { intent: 'customer_buys' | 'customer_sells' | null } | null; inspection_consent_request: { id: string; item_description: string; action_description: string; body: string; decision: 'agree' | 'decline' | null } | null; customer_confirmation: Confirmation };
	type Confirmation = { id: string; status: 'open'; name: string; phone: string; nik_masked: string | null; wording: string } | { id: string; status: 'answered'; identity_correct: boolean; whatsapp_consent: boolean | null } | null;
	let view = $state<View | null>(untrack(() => data.view));
	let offline = $state(false);
	let verifying = $state(false);
	function ticketNumber(lane: string, number: number) { return `${lane === 'lm' ? 'LM' : 'P'}-${String(number).padStart(3, '0')}`; }
	const kind = { magnet: 'Magnet', weight: 'Berat', water: 'Timbangan air', xrf: 'XRF' };
	const stageKeys = Object.keys(serviceStages) as ServiceStage[];
	const dateFormat = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
	function longDate(value: string) {
		const date = new Date(`${String(value).slice(0, 10)}T00:00:00Z`);
		return Number.isNaN(date.getTime()) ? value : dateFormat.format(date);
	}
	// The customer's choices on the identity card; they reset when the CS sends a new request.
	let identityChoice = $state(''), whatsappChoice = $state(''), choiceFor = $state('');
	$effect(() => { const id = view?.customer_confirmation?.id ?? ''; if (id !== choiceFor) { choiceFor = id; identityChoice = ''; whatsappChoice = ''; } });
	const stageIndex = $derived(view?.service_stage ? stageKeys.indexOf(view.service_stage) : -1);
	const centered = $derived(verifying || offline || !view);
	// One plain sentence per stage, in the customer's words; the CS dashboard keeps the staff wording.
	const stageSentence: Record<ServiceStage, string> = {
		welcome: 'CS sedang menyambut Anda dan mencatat keperluan Anda.',
		inspection: 'CS sedang memeriksa barang Anda. Hasilnya tampil di bawah setelah dicatat.',
		validation: 'CS sedang memeriksa ulang barang untuk memastikan hasilnya.',
		review: 'Silakan tinjau informasi di layar ini bersama CS sebelum melanjutkan.'
	};
	// Only what still waits for the customer sits at the top; answers already given become one compact line further down.
	const openConfirmation = $derived(view?.customer_confirmation?.status === 'open' ? view.customer_confirmation : null);
	const openConsent = $derived(view?.inspection_consent_request && !view.inspection_consent_request.decision ? view.inspection_consent_request : null);
	const answeredConfirmation = $derived(view?.customer_confirmation?.status === 'answered' ? view.customer_confirmation : null);
	const decidedConsent = $derived(view?.inspection_consent_request?.decision ? view.inspection_consent_request : null);
	function countNote(recorded: number, declared: number) { return recorded === 0 ? 'Belum ada yang dicatat CS' : recorded === declared ? 'Semua sudah dicatat CS' : `${recorded} sudah dicatat CS`; }
	// A result reads as one line: the first check, then the re-check when there is one.
	function phaseText(inspection: CustomerInspection | undefined) {
		if (!inspection) return '';
		if (inspection.status === 'pending') return 'sedang diperiksa';
		const value = inspectionValue(inspection);
		return value === 'Dicatat' ? (inspection.customer_result ?? value) : value;
	}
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
	// The desk tablet always follows its desk: an idle screen picks up the next service by itself.
	onMount(() => {
		return watchCustomerSession<View>((state) => { view = state.view; offline = state.offline; verifying = state.verifying; });
	});
</script>

<svelte:head><title>Pelayanan pelanggan — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main class:centered>
	<img class="watermark" src={logo} alt="" aria-hidden="true" />
	<img class="watermark watermark-top" src={logo} alt="" aria-hidden="true" />
	<header><div class="brand"><img src={logo} alt="" /><strong>Safar Gold</strong></div><div class="header-tools"><span>Pelayanan pelanggan</span><button type="button" class="staff-button" onclick={openStaff}><QueueIcon name="user" /> Petugas</button></div></header>
	<section>
		{#if verifying}
			<div class="notice">
				<h1>Memperbarui informasi</h1>
				<p role="status">Mohon tunggu sebentar, informasi pelayanan sedang diperbarui.</p>
			</div>
		{:else if offline}
			<div class="notice">
				<h1>Koneksi terputus</h1>
				<p role="alert">Informasi pelayanan belum dapat diperbarui. Tablet akan mencoba lagi dengan sendirinya; bila berlanjut, beri tahu CS.</p>
			</div>
		{:else if view}
			<div class="progress">
				<p class="where"><strong class="number">{ticketNumber(view.lane, view.number)}</strong><span class="lane" class:lm={view.lane === 'lm'}>{view.lane === 'lm' ? 'Logam mulia' : 'Perhiasan'}</span><span class="desk-name">{view.desk_label}</span><span class="date">{longDate(view.service_date)}</span></p>
				<h2 class="visually-hidden">Tahap pelayanan</h2>
				<ol class="stages">
					{#each stageKeys as key, index (key)}
						<li class:done={index < stageIndex} class:current={index === stageIndex} aria-current={index === stageIndex ? 'step' : undefined}>
							<span class="marker" aria-hidden="true">{#if index < stageIndex}<svg viewBox="0 0 20 20"><path d="M5 10.5l3.2 3.2L15 7" /></svg>{:else}{index + 1}{/if}</span>
							<span class="stage-name">{serviceStages[key]}{#if index < stageIndex}<span class="visually-hidden"> (selesai)</span>{:else if index === stageIndex}<span class="visually-hidden"> (tahap saat ini)</span>{/if}</span>
						</li>
					{/each}
				</ol>
			</div>
			<div class="service">
				{#if openConfirmation || openConsent}
					<div class="asks">
						<h2>Perlu jawaban Anda</h2>
					{#if openConfirmation}
						{@const confirmation = openConfirmation}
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
									{:else if identityChoice === 'fix'}<p class="decision">Sampaikan bagian yang perlu diperbaiki kepada CS. Setelah diperbaiki, CS akan meminta Anda memeriksa kembali.</p>{/if}
									<button class="send" disabled={!identityChoice || (identityChoice === 'correct' && !whatsappChoice)}>Kirim jawaban</button>
								</form>
							</article>
					{/if}
					{#if openConsent}
						{@const request = openConsent}
						<article class="consent">
							<h3>Mohon persetujuan Anda</h3>
							<dl>
								<div><dt>Barang</dt><dd>{request.item_description}</dd></div>
								<div><dt>Tindakan</dt><dd>{request.action_description}</dd></div>
							</dl>
							<p class="consent-text">{request.body}</p>
							<p>Silakan diskusikan penjelasan ini dengan CS, lalu pilih keputusan Anda.</p>
							{#if form?.message}<p class="error" role="alert">{form.message}</p>{/if}
							<form method="POST" action="?/decide"><input type="hidden" name="requestId" value={request.id} /><div class="decisions"><button name="decision" value="agree">Saya setuju</button><button class="secondary" name="decision" value="decline">Saya tidak setuju</button></div></form>
						</article>
					{/if}
					</div>
				{/if}
				<div class="now">
					<h2>Saat ini</h2>
					<p class="sentence" role="status">{view.service_stage ? stageSentence[view.service_stage] : 'CS akan memulai pelayanan sebentar lagi.'}</p>
				</div>
				<dl class="facts">
					<div><dt>Keperluan</dt><dd>{view.transaction_intent === 'customer_buys' ? 'Anda membeli' : view.transaction_intent === 'customer_sells' ? 'Anda menjual' : 'Belum ditentukan'}</dd></div>
					<div><dt>Barang dibawa</dt><dd>{view.item_count === null ? 'Belum dicatat' : `${view.item_count} barang`}</dd>{#if view.item_count !== null}<dd class="sub">{countNote(view.items.length, view.item_count)}</dd>{/if}</div>
				</dl>
				{#if view.draft_order}<p class="hint">Harga dan persetujuan pesanan dibahas bersama CS.</p>{/if}
				{#if answeredConfirmation || decidedConsent}
					<div class="answers" role="status">
						<h2>Jawaban Anda</h2>
						<ul>
							{#if answeredConfirmation}<li><QueueIcon name="check" /><span>{answeredConfirmation.identity_correct ? `Data Anda sudah dikonfirmasi · WhatsApp: ${answeredConfirmation.whatsapp_consent ? 'Bersedia' : 'Tidak bersedia'}` : 'Data perlu diperbaiki · CS akan memperbaikinya bersama Anda'}</span></li>{/if}
							{#if decidedConsent}<li><QueueIcon name="check" /><span>{decidedConsent.action_description} · {decidedConsent.item_description}: <strong>{decidedConsent.decision === 'agree' ? 'Setuju' : 'Tidak setuju'}</strong></span></li>{/if}
						</ul>
					</div>
				{/if}
				<div class="items">
					<h2>Barang dan hasil pemeriksaan</h2>
					{#if view.items.length === 0}<p class="empty">Belum ada barang yang dicatat. Barang Anda tampil di sini setelah dicatat CS.</p>{:else}
						<ul class="item-list">
							{#each view.items as item}
								<li><h3>{item.description}</h3>
									{#if item.inspections.length === 0}<p class="pending">Belum ada hasil pemeriksaan.</p>{:else}
										<dl class="results">
											{#each inspectionComparison(item.inspections) as row (row.kind)}
												{@const note = notes(row.initial)}{@const recheck = notes(row.validation)}
												<div><dt>{kind[row.kind]}</dt><dd><span class="value">{#if row.initial}{phaseText(row.initial)}{#if row.validation} <span class="arrow" aria-hidden="true">→</span> <span class="recheck">divalidasi {phaseText(row.validation)}</span>{/if}{:else}<span class="recheck">Divalidasi {phaseText(row.validation)}</span>{/if}</span>{#if note}<span class="result">{note}</span>{/if}{#if recheck}<span class="result">Validasi: {recheck}</span>{/if}</dd></div>
											{/each}
										</dl>
									{/if}
								</li>
							{/each}
						</ul>
					{/if}
				</div>
				<p class="follow">Silakan ikuti arahan CS selama pelayanan.</p>
			</div>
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
	header { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 14px clamp(20px, 4vw, 56px); border-bottom: 1px solid #a78a4d; background: #152534; color: #fff9ef; }
	header span { color: #e5d7bf; font-size: .95rem; }
	.header-tools { display: flex; align-items: center; gap: 16px; }
	.staff-button { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 8px 14px; border: 1px solid #ad9b78; border-radius: 8px; background: transparent; color: #fff9ef; font-size: .9rem; font-weight: 600; }
	.staff-button:hover { background: #2d3c48; } .staff-button :global(svg) { width: 18px; height: 18px; }
	dialog { width: min(440px, calc(100% - 32px)); padding: 28px; border: 1px solid #e0d5c1; border-radius: 16px; background: #fffcf6; color: #202b3a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	dialog::backdrop { background: rgb(15 23 35 / .6); }
	dialog h2 { margin-bottom: 10px; } dialog p { font-size: 1rem; }
	.dialog-field { margin-top: 18px; }
	.dialog-actions { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 10px; margin-top: 22px; }
	.dialog-actions button { min-height: 48px; padding: 10px 18px; border-radius: 8px; font-size: 1rem; }
	.dialog-actions button:disabled { opacity: .55; cursor: not-allowed; }
	.brand { display: flex; align-items: center; gap: 14px; min-width: 0; } .brand img { width: 48px; height: 48px; object-fit: contain; }
	.brand strong { font-family: 'Safar Playfair', Georgia, serif; font-size: clamp(1.3rem, 1.8vw, 1.65rem); font-weight: 700; white-space: nowrap; }
	section { max-width: 1320px; margin: 0 auto; padding: clamp(24px, 4vw, 48px) clamp(20px, 4vw, 56px) 48px; }
	section:has(> .progress) { max-width: none; padding-top: 0; }
	section > .progress { margin: 0 calc(-1 * clamp(20px, 4vw, 56px)) clamp(24px, 3vw, 36px); }
	h1 { margin: 0; color: #202b3a; font: 700 clamp(2.2rem, 5vw, 4.25rem)/1.12 'Safar Playfair', Georgia, serif; letter-spacing: -.02em; text-wrap: balance; }
	h2 { margin: 0 0 14px; color: #202b3a; font: 700 clamp(1.35rem, 2vw, 1.7rem)/1.2 'Safar Playfair', Georgia, serif; }
	h3 { margin: 0; color: #202b3a; font-size: 1.2rem; overflow-wrap: anywhere; }
	p { margin: 0; color: #475467; font-size: 1.1rem; line-height: 1.55; }
	.notice { display: grid; gap: 18px; justify-items: center; max-width: 760px; text-align: center; }
	.notice p { font-size: clamp(1.1rem, 1.8vw, 1.4rem); max-width: 40ch; text-wrap: balance; }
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
	.decision { margin-top: 4px; padding: 12px 16px; border-radius: 10px; background: #f3eee3; color: #202b3a; }
	form { margin-top: 18px; }
	.decisions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
	button { min-height: 72px; padding: 14px 24px; border: 0; border-radius: 12px; background: #c89116; color: #1a1a1a; font: inherit; font-size: clamp(1.15rem, 1.8vw, 1.4rem); font-weight: 700; cursor: pointer; }
	button:hover { background: #b78310; } button:active { transform: scale(.99); }
	.secondary { border: 1px solid #8f8778; background: #fff; color: #202b3a; } .secondary:hover { background: #f3eee3; }
	button:focus-visible { outline: 3px solid #9b7110; outline-offset: 3px; }
	.error { margin-top: 12px; padding: 12px 16px; border: 1px solid #dca8a8; border-radius: 10px; color: #8e1e1e; background: #fff7f7; }

	/* Ticket line and stepper continue the header band and stay in view while the customer scrolls. */
	.progress { position: sticky; top: 0; z-index: 2; padding: 14px clamp(20px, 4vw, 56px) 18px; background: #152534; color: #fff9ef; box-shadow: 0 6px 16px rgb(21 37 52 / .18); }
	.where { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 14px; max-width: 880px; margin: 0 auto 14px; color: #e5d7bf; font-size: 1.05rem; }
	.where .number { color: #fff9ef; font-size: clamp(1.9rem, 3.4vw, 2.5rem); line-height: 1; font-weight: 800; font-variant-numeric: tabular-nums; letter-spacing: -.02em; }
	.lane { display: inline-flex; align-items: center; gap: 8px; color: #c9d7f2; font-weight: 700; }
	.lane::before { content: ''; width: 10px; height: 10px; border-radius: 50%; background: #8fb0ee; }
	.lane.lm { color: #f0d79c; } .lane.lm::before { background: #e7c77f; }
	.desk-name { color: #fff9ef; font-weight: 700; }
	.date { margin-left: auto; }
	.stages { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); max-width: 880px; margin: 0 auto; padding: 0; list-style: none; }
	.stages li { position: relative; display: grid; justify-items: center; gap: 8px; color: #b9c2cc; font-size: clamp(.95rem, 1.6vw, 1.1rem); font-weight: 600; text-align: center; }
	.stages li:not(:last-child)::after { content: ''; position: absolute; z-index: -1; top: 17px; left: calc(50% + 24px); right: calc(-50% + 24px); height: 2px; background: #3d4f60; }
	.stages li.done:not(:last-child)::after { background: #c7a65d; }
	.marker { display: grid; place-items: center; width: 36px; height: 36px; border: 2px solid #5a6a79; border-radius: 50%; background: #152534; font-size: 1rem; font-variant-numeric: tabular-nums; }
	.marker svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
	.stages li.done { color: #e5d7bf; } .stages li.done .marker { border-color: #c7a65d; background: #c7a65d; color: #152534; }
	.stages li.current { color: #fff9ef; font-weight: 800; } .stages li.current .marker { border-color: #e7c77f; background: #e7c77f; color: #152534; box-shadow: 0 0 0 5px rgb(231 199 127 / .28); }
	.stages { isolation: isolate; }
	.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

	.service { display: grid; gap: clamp(22px, 3vw, 32px); max-width: 880px; margin: 0 auto; }
	.asks > h2 { margin-bottom: 12px; }
	.asks .consent:last-child { margin-bottom: 0; }
	.now { padding: clamp(20px, 3vw, 28px); border-radius: 16px; background: #fffcf6; box-shadow: 0 8px 24px rgb(32 43 58 / .08); }
	.now h2 { margin-bottom: 8px; font-size: 1.15rem; font-family: inherit; color: #5b6472; }
	.sentence { color: #202b3a; font-size: clamp(1.3rem, 2.4vw, 1.7rem); line-height: 1.4; font-weight: 700; text-wrap: pretty; }
	.facts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin: 0; }
	.facts div { padding: 16px 20px; border: 1px solid #e3dccd; border-radius: 14px; background: #fff; }
	.facts dt { color: #5b6472; font-size: 1rem; } .facts dd.sub { margin-top: 2px; color: #475467; font-size: 1rem; font-weight: 600; } .facts dd { margin: 4px 0 0; color: #202b3a; font-size: clamp(1.2rem, 2vw, 1.45rem); font-weight: 800; }
	.hint { margin-top: -12px; font-size: 1rem; }
	.items > h2 { margin-bottom: 12px; }
	.item-list { display: grid; gap: 14px; margin: 0; padding: 0; list-style: none; }
	.item-list > li { padding: 20px 24px; border: 1px solid #e3dccd; border-radius: 14px; background: #fff; }
	.item-list h3 { margin-bottom: 10px; }
	.pending { color: #5b6472; }
	.results { display: grid; margin: 0; }
	.results div { display: grid; grid-template-columns: minmax(110px, 160px) minmax(0, 1fr); gap: 4px 16px; padding: 12px 0; border-top: 1px solid #ebe5d8; }
	.results dt { color: #5b6472; font-size: 1.05rem; font-weight: 600; }
	.results dd { margin: 0; color: #202b3a; font-size: 1.15rem; }
	.value { font-weight: 700; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
	.arrow { margin: 0 .4em; color: #9b7110; } .recheck { color: #202b3a; }
	.result { display: block; margin-top: 4px; color: #475467; font-size: 1.05rem; white-space: pre-wrap; overflow-wrap: anywhere; }
	.answers { padding: 16px 20px; border: 1px solid #e3dccd; border-radius: 14px; background: #fff; }
	.answers h2 { margin-bottom: 8px; font-family: inherit; font-size: 1rem; color: #5b6472; }
	.answers ul { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
	.answers li { display: flex; align-items: flex-start; gap: 10px; color: #202b3a; font-size: 1.1rem; font-weight: 600; overflow-wrap: anywhere; }
	.answers li :global(svg) { flex: none; width: 20px; height: 20px; margin-top: 3px; color: #9b7110; }
	.empty { padding: 20px 24px; border: 1px dashed #c9bea8; border-radius: 14px; }
	.follow { text-align: center; }

	@keyframes arrive { from { transform: translateY(10px); box-shadow: 0 0 0 rgb(32 43 58 / 0); } }
	@media (prefers-reduced-motion: reduce) { .consent { animation: none; } }
	@media (max-width: 600px) {
		.choices { grid-template-columns: 1fr; }
		.watermark { display: none; }
		header { padding: 12px 16px; } header span { display: none; } .brand img { width: 40px; height: 40px; }
		.decisions { grid-template-columns: 1fr; } button { min-height: 64px; }
		.item-list > li { padding: 18px 16px; }
		.facts { grid-template-columns: 1fr; } .where .date { margin-left: 0; flex-basis: 100%; }
		.results div { grid-template-columns: 1fr; }
		.progress { padding: 12px 12px 14px; } .stages li { padding: 0 2px; font-size: .8rem; line-height: 1.25; }
	}
</style>
