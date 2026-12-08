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
	type View = { desk_label: string; lane: string; number: number; service_date: string; service_stage: ServiceStage | null; items: Item[]; draft_order: { intent: 'customer_buys' | 'customer_sells' | null } | null; inspection_consent_request: { id: string; item_description: string; action_description: string; body: string; decision: 'agree' | 'decline' | null } | null; customer_confirmation: Confirmation };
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
			{#if view.customer_confirmation}
				{@const confirmation = view.customer_confirmation}
				{#if confirmation.status === 'open'}
					<article class="consent confirm">
						<h2>Periksa data Anda</h2>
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
				{:else}
					<article class="consent decided"><h2>Terima kasih</h2><p class="decision" role="status">{confirmation.identity_correct ? `Data Anda sudah dikonfirmasi. Izin WhatsApp: ${confirmation.whatsapp_consent ? 'Bersedia' : 'Tidak bersedia'}.` : 'Jawaban tercatat. CS akan memperbaiki data Anda bersama Anda.'}</p></article>
				{/if}
			{/if}
			{#if view.inspection_consent_request}
				{@const request = view.inspection_consent_request}
				<article class="consent" class:decided={request.decision}>
					<h2>{request.decision ? 'Keputusan Anda sudah tercatat' : 'Mohon persetujuan Anda'}</h2>
					<dl>
						<div><dt>Barang</dt><dd>{request.item_description}</dd></div>
						<div><dt>Tindakan</dt><dd>{request.action_description}</dd></div>
					</dl>
					<p class="consent-text">{request.body}</p>
					{#if request.decision}
						<p class="decision" role="status">Keputusan Anda: <strong>{request.decision === 'agree' ? 'Setuju' : 'Tidak setuju'}</strong>. Silakan lanjutkan bersama CS.</p>
					{:else}
						<p>Silakan diskusikan penjelasan ini dengan CS, lalu pilih keputusan Anda.</p>
						{#if form?.message}<p class="error" role="alert">{form.message}</p>{/if}
						<form method="POST" action="?/decide"><input type="hidden" name="requestId" value={request.id} /><div class="decisions"><button name="decision" value="agree">Saya setuju</button><button class="secondary" name="decision" value="decline">Saya tidak setuju</button></div></form>
					{/if}
				</article>
			{/if}
			<div class="service">
				<div class="summary">
					<p class="desk-line">Anda sedang dilayani di <strong>{view.desk_label}</strong></p>
					<div class="ticket">
						<span class="ticket-label">Nomor antrean</span>
						<strong class="number">{ticketNumber(view.lane, view.number)}</strong>
						<span class="lane" class:lm={view.lane === 'lm'}>{view.lane === 'lm' ? 'Logam mulia' : 'Perhiasan'}</span>
						<span class="date">{longDate(view.service_date)}</span>
					</div>
					<h2>Tahap pelayanan</h2>
					<ol class="stages">
						{#each stageKeys as key, index (key)}
							<li class:done={index < stageIndex} class:current={index === stageIndex} aria-current={index === stageIndex ? 'step' : undefined}>
								<span class="marker" aria-hidden="true">{#if index < stageIndex}<svg viewBox="0 0 20 20"><path d="M5 10.5l3.2 3.2L15 7" /></svg>{:else}{index + 1}{/if}</span>
								<span>{serviceStages[key]}{#if index === stageIndex}<span class="visually-hidden"> (tahap saat ini)</span>{/if}</span>
							</li>
						{/each}
					</ol>
					{#if stageIndex < 0}<p class="stage-note">CS akan memulai pelayanan sebentar lagi.</p>{/if}
				</div>
				<div class="details">
					{#if view.draft_order}
						<article>
							<h2>Ringkasan pesanan</h2>
							<p class="intent">{view.draft_order.intent === 'customer_buys' ? 'Anda membeli' : view.draft_order.intent === 'customer_sells' ? 'Anda menjual' : 'Keperluan belum ditentukan'}</p>
							{#if view.items.length === 0}<p>Belum ada barang yang dicatat.</p>{:else}<ul>{#each view.items as item}<li>{item.description}</li>{/each}</ul>{/if}
							<p class="hint">Daftar ini masih dapat berubah. Harga dan persetujuan pesanan dibahas bersama CS.</p>
						</article>
					{/if}
					<h2>Barang dan hasil pemeriksaan</h2>
					{#if view.items.length === 0}<p class="empty">Belum ada barang yang dicatat. Barang Anda tampil di sini setelah dicatat CS.</p>{:else}
						{#each view.items as item}
							<article><h3>{item.description}</h3>
								{#if item.inspections.length === 0}<p>Belum ada hasil pemeriksaan.</p>{:else}
									<div class="comparison"><table><thead><tr><th scope="col">Pemeriksaan</th><th scope="col">Awal</th><th scope="col">Validasi ulang</th></tr></thead><tbody>
										{#each inspectionComparison(item.inspections) as row (row.kind)}<tr><th scope="row">{kind[row.kind]}</th><td><strong>{inspectionValue(row.initial)}</strong>{#if row.initial?.customer_result}<span class="result">{row.initial.customer_result}</span>{/if}</td><td><strong>{inspectionValue(row.validation)}</strong>{#if row.validation?.customer_result}<span class="result">{row.validation.customer_result}</span>{/if}</td></tr>{/each}
									</tbody></table></div>
								{/if}
							</article>
						{/each}
					{/if}
					<p class="follow">Silakan ikuti arahan CS selama pelayanan.</p>
				</div>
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
	h1 { margin: 0; color: #202b3a; font: 700 clamp(2.2rem, 5vw, 4.25rem)/1.12 'Safar Playfair', Georgia, serif; letter-spacing: -.02em; text-wrap: balance; }
	h2 { margin: 0 0 14px; color: #202b3a; font: 700 clamp(1.35rem, 2vw, 1.7rem)/1.2 'Safar Playfair', Georgia, serif; }
	h3 { margin: 0; color: #202b3a; font-size: 1.2rem; overflow-wrap: anywhere; }
	p { margin: 0; color: #475467; font-size: 1.1rem; line-height: 1.55; }
	.notice { display: grid; gap: 18px; justify-items: center; max-width: 760px; text-align: center; }
	.notice p { font-size: clamp(1.1rem, 1.8vw, 1.4rem); max-width: 40ch; text-wrap: balance; }
	.idle .desk { padding: 10px 28px; border: 1px solid #c7a65d; border-radius: 999px; background: #fffcf6; color: #202b3a; font-size: clamp(1.2rem, 2.2vw, 1.7rem); font-weight: 700; }

	.consent { margin-bottom: clamp(24px, 3vw, 36px); padding: clamp(22px, 3vw, 32px); border: 1px solid #c7a65d; border-radius: 16px; background: #fffcf6; box-shadow: 0 10px 28px rgb(32 43 58 / .1); animation: arrive .6s cubic-bezier(.16, 1, .3, 1); }
	.consent.decided { box-shadow: none; animation: none; }
	.consent h2 { font-size: clamp(1.6rem, 2.6vw, 2.2rem); }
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

	.service { display: grid; gap: clamp(24px, 3vw, 40px); }
	.desk-line { margin-bottom: 14px; font-size: 1.15rem; } .desk-line strong { color: #202b3a; }
	.ticket { display: grid; justify-items: center; gap: 4px; margin-bottom: 28px; padding: 24px 24px 28px; border: 1px solid #c7a65d; border-top: 12px solid #182332; border-radius: 16px; background: #fffcf6; text-align: center; }
	.ticket-label { color: #5b6472; font-size: 1rem; font-weight: 600; }
	.number { color: #202b3a; font-size: clamp(3.5rem, 7vw, 6rem); line-height: 1.05; font-weight: 800; font-variant-numeric: tabular-nums; letter-spacing: -.02em; overflow-wrap: anywhere; }
	.lane { display: inline-flex; align-items: center; gap: 8px; color: #2f4f8f; font-size: 1.25rem; font-weight: 700; }
	.lane::before { content: ''; width: 12px; height: 12px; border-radius: 50%; background: #2f4f8f; }
	.lane.lm { color: #765713; } .lane.lm::before { background: #c89116; }
	.date { color: #475467; font-size: 1.05rem; }
	.stages { display: grid; gap: 0; margin: 0; padding: 0; list-style: none; }
	.stages li { position: relative; display: flex; align-items: center; gap: 14px; min-height: 56px; color: #5b6472; font-size: 1.15rem; font-weight: 600; }
	.stages li:not(:last-child)::after { content: ''; position: absolute; left: 17px; top: 46px; width: 2px; height: 20px; background: #d6ccb8; }
	.stages li.done:not(:last-child)::after { background: #9b7110; }
	.marker { display: grid; place-items: center; flex: none; width: 36px; height: 36px; border: 2px solid #c9bea8; border-radius: 50%; background: #fffcf6; font-size: 1rem; font-variant-numeric: tabular-nums; }
	.marker svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
	.stages li.done { color: #202b3a; } .done .marker { border-color: #9b7110; background: #9b7110; color: #fffcf6; }
	.stages li.current { color: #202b3a; font-weight: 800; } .current .marker { border-color: #182332; background: #182332; color: #fff9ef; box-shadow: 0 0 0 5px #e7c77f; }
	.stage-note { margin-top: 10px; }
	.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

	.details > h2 { margin-top: 4px; }
	.details article { margin-bottom: 16px; padding: 22px 24px; border: 1px solid #e3dccd; border-radius: 14px; background: #fff; }
	.details article h2 { font-size: 1.35rem; }
	.intent { color: #202b3a; font-size: 1.25rem; font-weight: 700; }
	.details ul { margin: 10px 0; padding-left: 1.2em; color: #202b3a; font-size: 1.1rem; line-height: 1.6; }
	.hint { margin-top: 8px; font-size: 1rem; }
	.empty { padding: 20px 24px; border: 1px dashed #c9bea8; border-radius: 14px; }
	.follow { margin-top: 8px; }
	.comparison { overflow-x: auto; margin-top: 12px; }
	table { width: 100%; table-layout: fixed; border-collapse: collapse; text-align: left; font-size: 1.05rem; }
	th, td { padding: 12px 12px 12px 0; border-bottom: 1px solid #ebe5d8; vertical-align: top; overflow-wrap: anywhere; }
	thead th { color: #5b6472; font-size: .95rem; font-weight: 600; }
	tbody th { color: #202b3a; font-weight: 700; }
	tbody tr:last-child > * { border-bottom: 0; }
	td strong { color: #202b3a; font-variant-numeric: tabular-nums; }
	.result { display: block; margin-top: 6px; color: #475467; white-space: pre-wrap; overflow-wrap: anywhere; }

	@keyframes arrive { from { transform: translateY(10px); box-shadow: 0 0 0 rgb(32 43 58 / 0); } }
	@media (prefers-reduced-motion: reduce) { .consent { animation: none; } }
	@media (min-width: 960px) {
		.service { grid-template-columns: minmax(300px, 380px) minmax(0, 1fr); align-items: start; }
		.summary { position: sticky; top: 24px; }
	}
	@media (max-width: 600px) {
		.choices { grid-template-columns: 1fr; }
		.watermark { display: none; }
		header { padding: 12px 16px; } header span { display: none; } .brand img { width: 40px; height: 40px; }
		.decisions { grid-template-columns: 1fr; } button { min-height: 64px; }
		.details article { padding: 18px 16px; }
	}
</style>
