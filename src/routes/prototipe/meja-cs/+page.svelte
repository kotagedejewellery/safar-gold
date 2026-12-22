<script lang="ts">
	import { page } from '$app/state';
	import '#lib/tablet/tablet.css';
	import QueueIcon from '#lib/QueueIcon.svelte';
	import AkadView from '#lib/tablet/AkadView.svelte';
	import { akadParts } from '../../../lib/akad';
	import { karatOf } from '../../../lib/karat';
	import { cancelReasons, discoveryOptions } from '../../../lib/tablet/prototype-data';

	// The CS session workspace in four steps that match the tablet, with mock data. ?tab= picks the step; ?dialog=batal
	// opens the cancellation with its reasons.
	const tabs = [['pelanggan', 'Pelanggan'], ['cek', 'Cek emas'], ['validasi', 'Validasi'], ['tinjau', 'Tinjau & akad']] as const;
	type Tab = (typeof tabs)[number][0];
	const tab = $derived((tabs.find(([id]) => id === page.url.searchParams.get('tab'))?.[0] ?? 'cek') as Tab);
	const tabletScreen: Record<Tab, string> = { pelanggan: 'sambutan', cek: 'cek', validasi: 'validasi', tinjau: 'akad' };
	const perGram: Record<number, number> = { 17: 1306000, 16: 1229000, 15: 1153000 };

	// The item being checked: four ticks, the weight with two decimals, then one estimated purity.
	let checks = $state({ magnet: true, weight: true, water: false, xrf: false });
	let weight = $state('1,32'), purity = $state('');
	const weightValid = $derived(/^\d{1,4},\d{2}$/.test(weight.trim()));
	const karat = $derived(karatOf(purity));
	const estimate = $derived(karat && weightValid ? Math.round(Number(weight.replace(',', '.')) * 100) * perGram[karat] / 100 : null);
	const allChecked = $derived(Object.values(checks).every(Boolean));
	const rupiah = (value: number | string) => `Rp ${BigInt(Math.round(Number(value))).toLocaleString('id-ID')}`;

	type Unit = { name: string; holder: string | null };
	const devices: { kind: string; units: Unit[]; queue: number }[] = [
		{ kind: 'Timbangan digital', units: [{ name: 'Meja 2', holder: null }], queue: 0 },
		{ kind: 'Timbangan air', units: [{ name: 'Unit 1', holder: 'Meja 1 · Dimas' }, { name: 'Unit 2', holder: null }], queue: 0 },
		{ kind: 'XRF', units: [{ name: 'Unit 1', holder: 'Meja 3 · Sari' }, { name: 'Unit 2', holder: 'Meja 4 · Bayu' }], queue: 1 }
	];
	let cancelDialog: HTMLDialogElement;
	let reason = $state(''), reasonDetail = $state('');
	$effect(() => { if (page.url.searchParams.get('dialog') === 'batal') cancelDialog?.showModal(); });
	let source = $state('Organik Instagram'), ownership = $state(''), asking = $state('ownership');
	const akad = akadParts({ salutation: 'Ibu', items: [{ description: 'gelang', weight: '3.54', karat: 17 }, { description: 'cincin', weight: '1.32', karat: 16 }], total: '6245520', method: 'transfer', payout: { bank: 'BCA', name: 'Nissa Rahmawati' } });
</script>

<svelte:head><title>Prototipe meja CS — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>

<div class="tablet-ui cs">
	<header class="session">
		<div class="title-row">
			<a class="back" href="?tab={tab}">← Daftar antrean</a>
			<h1><span class="number">P-014</span>Nissa Rahmawati</h1>
			<span class="lane">Perhiasan</span>
			<span class="desk"><span class="ok-dot" aria-hidden="true"></span>Meja 2 · tablet terhubung</span>
			<button type="button" class="cancel" onclick={() => cancelDialog.showModal()}>Pelanggan batal</button>
		</div>
		<nav class="tabs" aria-label="Langkah pelayanan">
			{#each tabs as [id, label], index (id)}
				<a href="?tab={id}" aria-current={tab === id ? 'page' : undefined} class:done={tabs.findIndex(([t]) => t === tab) > index}><span>{index + 1}</span>{label}</a>
			{/each}
		</nav>
	</header>

	<div class="layout">
		<main>
			{#if tab === 'pelanggan'}
				<section class="panel">
					<header><h2>Pertanyaan untuk pelanggan</h2><p>Tanyakan langsung. Pertanyaan yang sedang ditanyakan tampil di tablet bersama semua pilihannya.</p></header>
					{#each [{ id: 'source', label: 'Dari mana mengenal Safar Gold?', options: discoveryOptions }, { id: 'ownership', label: 'Emas ini milik siapa?', options: ['Milik pribadi', 'Warisan', 'Hadiah atau pemberian', 'Milik keluarga, dibawa atas izin', 'Lainnya'] }] as q (q.id)}
						<fieldset class="question" class:asking={asking === q.id}>
							<legend>{q.label}</legend>
							<button type="button" class="show" aria-pressed={asking === q.id} onclick={() => { asking = q.id; }}><QueueIcon name="eye" />{asking === q.id ? 'Tampil di tablet' : 'Tampilkan di tablet'}</button>
							<div class="chips">
								{#each q.options as option (option)}
									{@const chosen = (q.id === 'source' ? source : ownership) === option}
									<label class:chosen><input type="radio" name={q.id} value={option} checked={chosen} onchange={() => { if (q.id === 'source') source = option; else ownership = option; }} />{option}</label>
								{/each}
							</div>
						</fieldset>
					{/each}
				</section>
			{:else if tab === 'cek' || tab === 'validasi'}
				{@const validation = tab === 'validasi'}
				<section class="devices" aria-label="Alat pemeriksaan">
					{#each devices as device (device.kind)}
						{@const free = device.units.find((unit) => !unit.holder)}
						<div class="device">
							<div class="device-head"><strong>{device.kind}</strong>{#if free}<span class="free">{free.name} kosong</span>{:else}<span class="busy">Semua dipakai{device.queue ? ` · ${device.queue} antre` : ''}</span>{/if}</div>
							<ul>{#each device.units as unit (unit.name)}<li class:held={unit.holder}><span>{unit.name}</span><span>{unit.holder ?? 'Kosong'}</span></li>{/each}</ul>
							<button type="button" class={free ? 'primary small' : 'secondary small'}>{free ? `Pakai ${free.name}` : 'Masuk antrean'}</button>
						</div>
					{/each}
				</section>

				<article class="item done-item">
					<header><h2>1. Gelang</h2><span class="tag ok">{validation ? 'Divalidasi' : 'Selesai diperiksa'}</span></header>
					<p class="summary">Berat <strong>3,55 g</strong>{#if validation}{' '}→ <strong>3,54 g</strong>{/if} · {validation ? 'Kadar final' : 'Estimasi kadar'} <strong>71,05%</strong> · Golongan <strong>17K</strong> · {validation ? 'Harga' : 'Perkiraan'} <strong>{validation ? 'Rp 4.623.240' : 'Rp 4.636.300'}</strong></p>
				</article>

				<article class="item">
					<header><h2>2. Cincin</h2><span class="tag now">{validation ? 'Sedang divalidasi' : 'Sedang diperiksa'}</span></header>
					<div class="item-grid">
						<fieldset class="checklist">
							<legend>{validation ? 'Checklist validasi (setelah dipotong)' : 'Checklist pemeriksaan awal'}</legend>
							<label class="check"><input type="checkbox" bind:checked={checks.magnet} /><span>Magnet</span></label>
							<div class="check with-input">
								<label><input type="checkbox" bind:checked={checks.weight} /><span>Berat</span></label>
								{#if checks.weight}<label class="inline"><span class="visually-hidden">Berat dalam gram</span><input inputmode="decimal" bind:value={weight} aria-invalid={!weightValid} placeholder="0,00" /><span>gram</span></label>{/if}
								{#if checks.weight && !weightValid}<p class="field-error">Isi dengan dua angka di belakang koma, misalnya 1,32.</p>{/if}
							</div>
							<label class="check"><input type="checkbox" bind:checked={checks.water} /><span>Timbangan air</span><small>Foto dari kamera alat (opsional)</small></label>
							<label class="check"><input type="checkbox" bind:checked={checks.xrf} /><span>XRF</span><small>Foto dari kamera alat (opsional)</small></label>
						</fieldset>
						<div class="estimate">
							<label class="purity"><span>{validation ? 'Kadar final' : 'Estimasi kadar awal'}</span><span class="input-unit"><input inputmode="decimal" bind:value={purity} placeholder="00,00" disabled={!allChecked} /><span>%</span></span></label>
							{#if !allChecked}<p class="hint">Centang keempat pemeriksaan untuk mengisi kadar.</p>{/if}
							<dl>
								<div><dt>Golongan</dt><dd>{karat ? `${karat}K` : '—'}</dd></div>
								<div><dt>Harga acuan per gram</dt><dd>{karat ? rupiah(perGram[karat] ?? 0) : '—'}</dd></div>
								<div class="price"><dt>{validation ? 'Harga final' : 'Perkiraan harga'}</dt><dd>{estimate ? rupiah(estimate) : '—'}</dd></div>
							</dl>
							<p class="hint">Harga acuan terbitan 18 Desember 2026, 09.00 WIB. Tampil juga di tablet.</p>
						</div>
					</div>
				</article>
				<div class="actions">
					{#if validation}<button type="button" class="primary">Lanjut ke Tinjau & akad</button>
					{:else}<button type="button" class="primary">Minta persetujuan potong</button>{/if}
				</div>
			{:else}
				<section class="panel">
					<header><h2>Harga final</h2><p>Dari berat dan kadar validasi, dengan harga acuan terbitan 18 Desember 2026, 09.00 WIB.</p></header>
					<table class="final">
						<thead><tr><th>Barang</th><th>Berat</th><th>Kadar</th><th>Golongan</th><th>@Harga</th><th>Harga</th></tr></thead>
						<tbody>
							<tr><td>Gelang</td><td>3,54 g</td><td>71,05%</td><td>17K</td><td>1.306.000</td><td>4.623.240</td></tr>
							<tr><td>Cincin</td><td>1,32 g</td><td>69,58%</td><td>16K</td><td>1.229.000</td><td>1.622.280</td></tr>
						</tbody>
						<tfoot><tr><td colspan="5">Total dibayarkan ke pelanggan</td><td>Rp 6.245.520</td></tr></tfoot>
					</table>
					<fieldset class="pay"><legend>Cara pembayaran</legend><label><input type="radio" name="pay" />Tunai di tempat</label><label><input type="radio" name="pay" checked />Transfer ke BCA 2528 0699 37 a.n. Nissa Rahmawati</label></fieldset>
				</section>
				<section class="panel">
					<header><h2>Akad untuk dibacakan</h2><p>Isian diambil dari rincian yang dikirim ke tablet. Sapaan: <label class="salutation"><select><option>Ibu</option><option>Bapak</option><option>Bapak/Ibu</option></select></label></p></header>
					<div class="akad-box"><AkadView parts={akad} /></div>
					<div class="actions"><button type="button" class="primary">Kirim ke tablet</button><p class="status"><span class="pulse" aria-hidden="true"></span>Menunggu pelanggan: pernyataan asal barang, lalu tanda tangan</p></div>
				</section>
			{/if}
		</main>
		<aside class="mirror" aria-label="Yang dilihat pelanggan">
			<h2>Yang dilihat pelanggan</h2>
			<div class="frame"><iframe title="Layar tablet pelanggan" src="/prototipe/tablet?layar={tabletScreen[tab]}&bersih" tabindex="-1"></iframe></div>
			<p>Tablet Meja 2 · diperbarui otomatis</p>
		</aside>
	</div>
	<dialog bind:this={cancelDialog} aria-labelledby="cancel-title" class="cancel-dialog">
		<form method="dialog">
			<h2 id="cancel-title">Pelanggan batal</h2>
			<p>Pilih alasan pelanggan. Sesi ditutup dan hanya dapat dilihat.</p>
			<fieldset>
				<legend class="visually-hidden">Alasan batal</legend>
				{#each cancelReasons as option (option)}<label class:chosen={reason === option}><input type="radio" name="reason" value={option} bind:group={reason} />{option}</label>{/each}
			</fieldset>
			{#if reason === 'Lainnya'}<label class="detail">Alasan lain<input bind:value={reasonDetail} maxlength="180" /></label>{/if}
			<div class="dialog-actions"><button class="secondary" value="cancel">Kembali</button><button class="danger" value="ok" disabled={!reason || (reason === 'Lainnya' && reasonDetail.trim().length < 3)}>Batalkan pelayanan</button></div>
		</form>
	</dialog>
</div>



<style>
	:global(body) { margin: 0; }
	.cs { --navy: #182332; background: #f8f6f0; }
	.session { position: sticky; top: 0; z-index: 4; padding: 12px 28px 0; border-bottom: 1px solid var(--t-line); background: #fffcf5; }
	.title-row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 18px; }
	.back { color: var(--t-muted); font-weight: 600; text-decoration: none; } .back:hover { color: var(--t-ink); }
	h1 { display: flex; align-items: baseline; gap: 12px; margin: 0; color: var(--t-ink); font: 700 1.35rem var(--t-sans); }
	.number { font: 700 1.6rem var(--t-serif); }
	.lane { padding: 3px 12px; border-radius: 999px; background: #dbe4f5; color: #1f3a6b; font-size: .85rem; font-weight: 700; }
	.desk { display: inline-flex; align-items: center; gap: 8px; color: var(--t-muted); font-size: .9rem; }
	.ok-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--t-ok); }
	.cancel { margin-left: auto; padding: 6px 0; border: 0; background: none; color: #a12b2b; font: 700 .95rem var(--t-sans); cursor: pointer; }
	.tabs { display: flex; gap: 4px; margin-top: 10px; }
	.tabs a { display: inline-flex; align-items: center; gap: 8px; min-height: 46px; padding: 8px 14px; border-bottom: 3px solid transparent; color: var(--t-muted); font-weight: 700; text-decoration: none; }
	.tabs a span { display: grid; place-items: center; width: 22px; height: 22px; border: 1px solid currentColor; border-radius: 50%; font-size: .78rem; }
	.tabs a.done span { border-color: var(--t-gold); background: var(--t-gold-soft); color: var(--t-gold-ink); }
	.tabs a[aria-current='page'] { border-bottom-color: var(--t-gold); color: var(--t-ink); } .tabs a[aria-current='page'] span { border-color: var(--t-ink); background: var(--t-ink); color: #fff; }
	.layout { display: grid; grid-template-columns: minmax(0, 1fr) 360px; align-items: start; gap: 24px; max-width: 1560px; margin: 0 auto; padding: 20px 28px 48px; }
	main { display: grid; gap: 16px; }
	h2 { margin: 0; color: var(--t-ink); font: 700 1.15rem var(--t-sans); }
	.panel, .item { display: grid; gap: 14px; padding: 20px 22px; border: 1px solid var(--t-line); border-radius: var(--t-radius); background: var(--t-card); }
	.panel > header p { margin: 4px 0 0; color: var(--t-muted); }
	.question { position: relative; display: grid; gap: 10px; margin: 0; padding: 14px 0 0; border: 0; border-top: 1px solid var(--t-line); }
	.question legend { float: left; padding: 0; color: var(--t-ink); font-weight: 700; }
	.question .show { position: absolute; top: 10px; right: 0; display: inline-flex; align-items: center; gap: 6px; min-height: 36px; padding: 4px 12px; border: 1px solid var(--t-line); border-radius: 999px; background: none; color: var(--t-muted); font: 600 .85rem var(--t-sans); cursor: pointer; }
	.question .show[aria-pressed='true'] { border-color: var(--t-gold); background: var(--t-gold-soft); color: var(--t-gold-ink); }
	.chips { clear: both; display: flex; flex-wrap: wrap; gap: 8px; }
	.chips label { display: inline-flex; align-items: center; min-height: 40px; padding: 6px 14px; border: 1px solid var(--t-line); border-radius: 999px; color: var(--t-text); font-weight: 600; cursor: pointer; }
	.chips label.chosen { border-color: var(--t-ink); background: var(--t-ink); color: #fff; }
	.chips input { position: absolute; opacity: 0; } .chips label:has(input:focus-visible) { outline: 3px solid var(--t-gold-ink); outline-offset: 2px; }
	.devices { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
	.device { display: grid; gap: 8px; padding: 14px 16px; border: 1px solid var(--t-line); border-radius: var(--t-radius); background: var(--t-card); }
	.device-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; } .device-head strong { color: var(--t-ink); }
	.free { color: var(--t-ok); font-size: .85rem; font-weight: 700; } .busy { color: var(--t-gold-ink); font-size: .85rem; font-weight: 700; }
	.device ul { display: grid; gap: 4px; margin: 0; padding: 0; list-style: none; font-size: .88rem; }
	.device li { display: flex; justify-content: space-between; color: var(--t-muted); } .device li.held span:last-child { color: var(--t-text); font-weight: 600; }
	.item > header { display: flex; justify-content: space-between; align-items: center; }
	.tag { padding: 3px 10px; border-radius: 999px; font-size: .82rem; font-weight: 700; }
	.tag.ok { background: var(--t-ok-soft); color: var(--t-ok); } .tag.now { background: var(--t-gold-soft); color: var(--t-gold-ink); }
	.done-item { padding: 14px 22px; } .summary { margin: 0; color: var(--t-muted); } .summary strong { color: var(--t-ink); }
	.item-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(280px, 340px); gap: 20px; }
	.checklist { display: grid; gap: 0; margin: 0; padding: 0; border: 0; }
	.checklist legend { margin-bottom: 8px; color: var(--t-muted); font-size: .9rem; font-weight: 700; }
	.check { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; min-height: 56px; padding: 8px 0; border-top: 1px solid var(--t-line); }
	.check > label { display: flex; align-items: center; gap: 14px; }
	label.check { cursor: pointer; }
	.check input[type='checkbox'] { width: 24px; height: 24px; margin: 0; accent-color: var(--navy); }
	.check span { color: var(--t-ink); font-weight: 700; } .check small { margin-left: auto; color: var(--t-quiet); }
	.inline { display: inline-flex; align-items: center; gap: 8px; margin-left: auto; }
	.inline input, .input-unit input { width: 120px; min-height: 44px; padding: 8px 12px; border: 1px solid #cfc5b1; border-radius: 10px; font: 700 1.1rem var(--t-sans); text-align: right; }
	.inline input[aria-invalid='true'] { border-color: #a12b2b; }
	.field-error { flex-basis: 100%; margin: 0; color: #a12b2b; font-size: .88rem; text-align: right; }
	.estimate { display: grid; align-content: start; gap: 10px; padding: 16px; border-radius: 12px; background: var(--t-tint); }
	.purity { display: grid; gap: 6px; color: var(--t-ink); font-weight: 700; }
	.input-unit { display: flex; align-items: center; gap: 8px; } .input-unit input { width: 100%; } .input-unit input:disabled { background: #eee9de; }
	.estimate dl { display: grid; margin: 0; } .estimate dl div { display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid var(--t-line); }
	.estimate dt { color: var(--t-muted); } .estimate dd { margin: 0; color: var(--t-ink); font-weight: 700; }
	.estimate .price dd { font: 700 1.25rem var(--t-serif); }
	.hint { margin: 0; color: var(--t-muted); font-size: .88rem; }
	.actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
	button.primary, button.secondary, button.danger { min-height: 48px; padding: 10px 18px; border: 1px solid transparent; border-radius: 10px; font: 700 1rem var(--t-sans); cursor: pointer; }
	.primary { background: var(--t-gold); color: var(--t-ink); } .primary:hover { background: #b78310; }
	.secondary { border-color: #cfc5b1 !important; background: var(--t-card); color: var(--t-ink); } .secondary:hover { background: var(--t-tint); }
	.danger { background: #a12b2b; color: #fff; } button:disabled { opacity: .45; cursor: not-allowed; }
	button.small { min-height: 40px; padding: 6px 12px; font-size: .9rem; }
	.final { width: 100%; border-collapse: collapse; } .final th, .final td { padding: 10px 8px; border-bottom: 1px solid var(--t-line); text-align: right; }
	.final th:first-child, .final td:first-child { text-align: left; } .final th { color: var(--t-muted); font-size: .82rem; }
	.final tfoot td { border: 0; color: var(--t-ink); font-weight: 700; } .final tfoot td:last-child { font: 700 1.3rem var(--t-serif); }
	.pay { display: grid; gap: 8px; margin: 0; padding: 0; border: 0; } .pay legend { margin-bottom: 6px; color: var(--t-ink); font-weight: 700; }
	.pay label { display: flex; align-items: center; gap: 10px; }
	.akad-box { padding: 20px 24px; border: 1px solid var(--t-line); border-radius: 12px; background: #fffdf8; }
	.salutation select { min-height: 36px; margin-left: 4px; border: 1px solid #cfc5b1; border-radius: 8px; font: 600 .9rem var(--t-sans); }
	.status { display: flex; align-items: center; gap: 8px; margin: 0; color: var(--t-gold-ink); font-weight: 600; }
	.pulse { width: 10px; height: 10px; border-radius: 50%; background: var(--t-gold); animation: pulse 1.4s ease-in-out infinite; }
	.mirror { position: sticky; top: 140px; display: grid; gap: 10px; padding: 16px; border: 1px solid var(--t-line); border-radius: var(--t-radius); background: var(--t-card); }
	.mirror h2 { font-size: 1rem; } .mirror p { margin: 0; color: var(--t-muted); font-size: .85rem; }
	.frame { position: relative; aspect-ratio: 16 / 10; overflow: hidden; border: 6px solid #1c232d; border-radius: 14px; background: #000; }
	.frame iframe { position: absolute; top: 0; left: 0; width: 1280px; height: 800px; border: 0; transform: scale(calc(316 / 1280)); transform-origin: 0 0; pointer-events: none; }
	.cancel-dialog { width: min(480px, calc(100% - 32px)); padding: 24px; border: 1px solid var(--t-line); border-radius: 16px; background: #fffcf6; font-family: var(--t-sans); }
	.cancel-dialog::backdrop { background: rgb(15 23 35 / .55); }
	.cancel-dialog h2 { font-size: 1.3rem; } .cancel-dialog > form > p { color: var(--t-muted); }
	.cancel-dialog fieldset { display: grid; gap: 8px; margin: 14px 0 0; padding: 0; border: 0; }
	.cancel-dialog fieldset label { display: flex; align-items: center; gap: 12px; min-height: 52px; padding: 8px 14px; border: 1px solid var(--t-line); border-radius: 12px; font-weight: 600; cursor: pointer; }
	.cancel-dialog fieldset label.chosen { border-color: var(--t-ink); box-shadow: inset 0 0 0 1px var(--t-ink); }
	.cancel-dialog input[type='radio'] { width: 20px; height: 20px; margin: 0; accent-color: var(--navy); }
	.detail { display: grid; gap: 6px; margin-top: 12px; font-weight: 600; } .detail input { min-height: 44px; padding: 8px 12px; border: 1px solid #cfc5b1; border-radius: 10px; font: inherit; }
	.dialog-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 18px; }
	@keyframes pulse { 50% { opacity: .35; } }
	@media (max-width: 1200px) { .layout { grid-template-columns: 1fr; } .mirror { position: static; max-width: 420px; } .devices { grid-template-columns: 1fr; } }
	@media (max-width: 760px) { .item-grid { grid-template-columns: 1fr; } .session { padding: 10px 16px 0; } .layout { padding: 16px; } .tabs { overflow-x: auto; } }
</style>
