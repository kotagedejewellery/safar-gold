<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import logo from '#lib/assets/safar-logo.webp';
	import { inspectionComparison, inspectionValue, type CustomerInspection } from '../../lib/customer-inspection';
	import { serviceStages, type ServiceStage } from '../../lib/service-stage';
	import { watchCustomerSession } from '../../lib/customer-session-refresh';
	import type { ActionData, PageData } from './$types';
	let { data, form }: { data: PageData; form: ActionData } = $props();
	type Item = { description: string; inspections: CustomerInspection[] };
	type View = { desk_label: string; lane: string; number: number; service_date: string; service_stage: ServiceStage | null; items: Item[]; draft_order: { intent: 'customer_buys' | 'customer_sells' | null } | null; inspection_consent_request: { id: string; item_description: string; action_description: string; body: string; decision: 'agree' | 'decline' | null } | null };
	let view = $state<View | null>(untrack(() => data.view));
	let offline = $state(false);
	let verifying = $state(false);
	function ticketNumber(lane: string, number: number) { return `${lane === 'lm' ? 'LM' : 'P'}-${String(number).padStart(3, '0')}`; }
	const kind = { magnet: 'Magnet', weight: 'Berat', water: 'Timbangan air', xrf: 'XRF' };
	// The desk tablet always follows its desk: an idle screen picks up the next service by itself.
	onMount(() => {
		return watchCustomerSession<View>((state) => { view = state.view; offline = state.offline; verifying = state.verifying; });
	});
</script>

<svelte:head><title>Pelayanan pelanggan — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main>
	<header><div class="brand"><img src={logo} alt="" /><strong>Safar Gold</strong></div><span>Pelayanan pelanggan</span></header>
	<section>
		{#if verifying}
			<h1>Memeriksa sesi</h1>
			<p role="status">Mohon tunggu, informasi pelayanan sedang diperbarui.</p>
		{:else if offline}
			<h1>Koneksi terputus</h1>
			<p role="alert">Informasi pelayanan belum dapat diperbarui. Periksa koneksi; tablet akan mencoba kembali.</p>
		{:else if view}
			<h1>Selamat datang</h1>
			<p>Anda terhubung dengan sesi pelayanan di {view.desk_label}.</p>
			<div class="ticket"><span>Nomor antrean</span><strong>{ticketNumber(view.lane, view.number)}</strong><span>{view.lane === 'lm' ? 'Logam mulia' : 'Perhiasan'} · {view.service_date}</span></div>
			<h2>Tahap pelayanan</h2>
			<p>{view.service_stage ? serviceStages[view.service_stage] : 'Belum ditentukan oleh CS.'}</p>
			{#if view.inspection_consent_request}
				<h2>Penjelasan pemeriksaan</h2>
				<article><p><strong>Barang:</strong> {view.inspection_consent_request.item_description}</p><p><strong>Tindakan:</strong> {view.inspection_consent_request.action_description}</p><p class="consent-text">{view.inspection_consent_request.body}</p>
					{#if view.inspection_consent_request.decision}<p role="status">Keputusan Anda: {view.inspection_consent_request.decision === 'agree' ? 'Setuju' : 'Tidak setuju'}. Silakan lanjutkan bersama CS.</p>
					{:else}<p>Diskusikan penjelasan ini dengan CS, lalu pilih keputusan Anda.</p>
						{#if form?.message}<p class="error" role="alert">{form.message}</p>{/if}
						<form method="POST" action="?/decide"><input type="hidden" name="requestId" value={view.inspection_consent_request.id} /><div class="decisions"><button name="decision" value="agree">Saya setuju</button><button class="secondary" name="decision" value="decline">Saya tidak setuju</button></div></form>
					{/if}
				</article>
			{/if}
			{#if view.draft_order}
				<h2>Ringkasan draf order</h2>
				<article>
					<p><strong>Keperluan:</strong> {view.draft_order.intent === 'customer_buys' ? 'Anda membeli' : view.draft_order.intent === 'customer_sells' ? 'Anda menjual' : 'Belum ditentukan'}</p>
					<p>Daftar barang mengikuti data pelayanan dan masih dapat berubah. Harga dan persetujuan belum tersedia.</p>
					{#if view.items.length === 0}<p>Belum ada barang yang dicatat.</p>{:else}<ul>{#each view.items as item}<li>{item.description}</li>{/each}</ul>{/if}
				</article>
			{/if}
			<h2>Pemeriksaan barang</h2>
			{#if view.items.length === 0}<p>Belum ada barang yang dicatat.</p>{:else}
				{#each view.items as item}
					<article><h3>{item.description}</h3>
						{#if item.inspections.length === 0}<p>Belum ada pemeriksaan yang dicatat.</p>{:else}
							<div class="comparison"><table><thead><tr><th scope="col">Jenis</th><th scope="col">Awal</th><th scope="col">Validasi ulang</th></tr></thead><tbody>
								{#each inspectionComparison(item.inspections) as row (row.kind)}<tr><th scope="row">{kind[row.kind]}</th><td><strong>{inspectionValue(row.initial)}</strong>{#if row.initial?.customer_result}<span class="result">{row.initial.customer_result}</span>{/if}</td><td><strong>{inspectionValue(row.validation)}</strong>{#if row.validation?.customer_result}<span class="result">{row.validation.customer_result}</span>{/if}</td></tr>{/each}
							</tbody></table></div>
						{/if}
					</article>
				{/each}
			{/if}
			<p>Silakan ikuti arahan CS selama pelayanan.</p>
		{:else if data.desk}
			<div class="idle">
				<h1>Selamat datang di Safar Gold</h1>
				<p class="desk">{data.desk}</p>
				<p role="status">Silakan duduk. CS akan segera melayani Anda, dan informasi pelayanan tampil di layar ini.</p>
			</div>
		{:else}
			<h1>Tablet belum ditempatkan</h1>
			<p role="status">Tablet ini belum terhubung ke meja pelayanan. Hubungi admin Safar Gold.</p>
		{/if}
	</section>
</main>

<style>
	:global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: system-ui, sans-serif; }
	:global(*) { box-sizing: border-box; }
	header { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 16px clamp(20px, 4vw, 48px); background: #182332; color: #fff9ef; border-bottom: 1px solid #354255; }
	header span { color: #e5d7bf; font-size: .875rem; } .brand { display: flex; align-items: center; gap: 12px; } .brand img { width: 40px; height: 40px; object-fit: contain; }
	section { max-width: 900px; margin: auto; padding: clamp(32px, 6vw, 64px) clamp(20px, 4vw, 48px); }
	h1 { margin: 0; color: #202b3a; font: 700 2rem system-ui, sans-serif; }
	p { color: #606060; line-height: 1.5; }
	form { display: grid; gap: 12px; }
	input { width: 100%; min-height: 52px; padding: 12px; border: 1px solid #c9c5bb; border-radius: 8px; font: inherit; }
	button { justify-self: start; min-height: 52px; padding: 12px 20px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-weight: 650; cursor: pointer; }
	.secondary { background: #fff; border: 1px solid #c9c5bb; }
	.idle { display: grid; gap: 8px; padding-top: clamp(24px, 8vh, 96px); text-align: center; justify-items: center; }
	.idle .desk { margin: 0; padding: 6px 18px; border: 1px solid #d9c9a3; border-radius: 999px; background: #f3eee3; color: #202b3a; font-weight: 650; }
	.decisions { display: flex; flex-wrap: wrap; gap: 12px; }
	input:focus-visible, button:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.ticket { display: grid; gap: 6px; padding: 24px; margin: 24px 0; border: 1px solid #dfd0b3; border-radius: 12px; background: #fffaf0; }
	.ticket strong { font-size: 2rem; font-variant-numeric: tabular-nums; }
	h2 { margin-top: 32px; color: #202b3a; font: 700 1.5rem system-ui, sans-serif; }
	h3 { margin: 0; font-size: 1.1rem; overflow-wrap: anywhere; }
	article { margin: 16px 0; padding: 20px; border: 1px solid #e8e4d8; border-radius: 12px; background: #fff; }
	.comparison { overflow-x: auto; margin-top: 12px; }
	table { width: 100%; table-layout: fixed; border-collapse: collapse; text-align: left; }
	th, td { padding: 10px 12px 10px 0; border-bottom: 1px solid #e8e4d8; vertical-align: top; overflow-wrap: anywhere; }
	thead th { color: #606060; font-size: .875rem; }
	tbody th { font-weight: 600; }
	td strong { font-variant-numeric: tabular-nums; }
	.result { display: block; margin-top: 6px; white-space: pre-wrap; overflow-wrap: anywhere; }
	.consent-text { white-space: pre-wrap; overflow-wrap: anywhere; color: #1a1a1a; }
	.error { padding: 12px; border: 1px solid #dca8a8; border-radius: 8px; color: #8e1e1e; background: #fff7f7; }
</style>
