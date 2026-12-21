<script lang="ts">
	import { page } from '$app/state';
	import '#lib/tablet/tablet.css';
	import TabletHeader from '#lib/tablet/TabletHeader.svelte';
	import ItemResults, { type ResultRow } from '#lib/tablet/ItemResults.svelte';
	import CheckStrip from '#lib/tablet/CheckStrip.svelte';
	import DevicePanel from '#lib/tablet/DevicePanel.svelte';
	import TotalCard from '#lib/tablet/TotalCard.svelte';
	import AkadView from '#lib/tablet/AkadView.svelte';
	import ChoicePanel from '#lib/tablet/ChoicePanel.svelte';
	import SignaturePad from '#lib/SignaturePad.svelte';
	import QueueIcon from '#lib/QueueIcon.svelte';
	import { akadParts } from '../../../lib/akad';
	import { discoveryOptions } from '../../../lib/tablet/prototype-data';

	// Every tablet screen of the sell journey with mock data. ?layar= picks one; ?bersih hides the switcher.
	const screens = [
		['sambutan', 'Selamat datang'], ['cek', 'Cek emas'], ['antre', 'Cek emas · menunggu alat'], ['potong', 'Persetujuan potong'],
		['validasi', 'Validasi emas'], ['hasil', 'Hasil validasi'], ['dokumen', 'Dokumen'], ['akad', 'Akad'], ['tanda-tangan', 'Tanda tangan'], ['selesai', 'Selesai']
	] as const;
	type Screen = (typeof screens)[number][0];
	const screen = $derived((screens.find(([id]) => id === page.url.searchParams.get('layar'))?.[0] ?? 'sambutan') as Screen);
	const clean = $derived(page.url.searchParams.has('bersih'));
	const steps = ['Selamat datang', 'Cek emas', 'Persetujuan potong', 'Validasi emas', 'Tinjau & akad', 'Selesai'];
	const stepOf: Record<Screen, number> = { sambutan: 0, cek: 1, antre: 1, potong: 2, validasi: 3, hasil: 4, dokumen: 4, akad: 4, 'tanda-tangan': 4, selesai: 5 };

	const checking: ResultRow[] = [
		{ description: 'Gelang', status: 'checked', weight: { initial: '3.55' }, purity: { initial: '71.05' }, price: null },
		{ description: 'Cincin', status: 'checking', weight: { initial: '1.32' }, purity: { initial: null }, price: null }
	];
	const validating: ResultRow[] = [
		{ description: 'Gelang', status: 'validated', weight: { initial: '3.55', validation: '3.54' }, purity: { initial: '71.05', validation: '71.05' } },
		{ description: 'Cincin', status: 'validating', weight: { initial: '1.32', validation: '1.32' }, purity: { initial: '69.10', validation: null } }
	];
	const final: ResultRow[] = [
		{ description: 'Gelang', status: 'validated', weight: { initial: '3.55', validation: '3.54' }, purity: { initial: '71.05', validation: '71.05' }, price: '4623240' },
		{ description: 'Cincin', status: 'validated', weight: { initial: '1.32', validation: '1.32' }, purity: { initial: '69.10', validation: '69.58' }, price: '1622280' }
	];
	const total = '6245520';
	const payout = { bank: 'BCA', account: '2528 0699 37', name: 'Nissa Rahmawati' };
	const akad = akadParts({ salutation: 'Ibu', items: [{ description: 'gelang', weight: '3.54', karat: 17 }, { description: 'cincin', weight: '1.32', karat: 16 }], total, method: 'transfer', payout });
	const lines = final.map((row) => ({ label: `${row.description} · ${row.weight.validation!.replace('.', ',')} g`, value: `Rp ${BigInt(row.price!).toLocaleString('id-ID')}` }));
	let signature = $state(''), declared = $state(false);
</script>

<svelte:head><title>Prototipe tablet pelanggan — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>

{#snippet lcd(value: string)}
	<div class="lcd" role="img" aria-label="Layar alat menunjukkan {value}"><span>{value}</span></div>
{/snippet}
{#snippet itemPhoto(label: string)}
	<section class="photo-card" aria-label="Foto barang"><header><h3>Foto barang</h3><span>{label}</span></header><div class="photo-fill"><span>Foto {label.toLowerCase()}</span></div></section>
{/snippet}

<div class="tablet-ui">
	<TabletHeader desk="Meja 2" cs="Rina" {steps} current={stepOf[screen]} customer="Nissa Rahmawati" ticket="P-014" time="19.20" onStaff={() => {}} />
	<main class="screen {screen}">
		{#if screen === 'sambutan'}
			<div class="welcome">
				<div class="hello">
					<h1>Selamat datang,<span>Nissa</span></h1>
					<p class="lead">Terima kasih telah mempercayakan emas Anda kepada Safar Gold. Seluruh pemeriksaan dilakukan di hadapan Anda, dan hasilnya tampil langsung di layar ini.</p>
					<h2>Yang akan kita lakukan</h2>
					<ol class="journey">
						<li><strong>Cek emas</strong><span>Magnet, berat, timbangan air dan XRF</span></li>
						<li><strong>Persetujuan potong</strong><span>Bila perhiasan perlu dipotong untuk diperiksa</span></li>
						<li><strong>Validasi emas</strong><span>Pemeriksaan ulang untuk kadar final</span></li>
						<li><strong>Tinjau & akad</strong><span>Harga final, dokumen dan tanda tangan</span></li>
					</ol>
				</div>
				<ChoicePanel questions={[
					{ question: 'Dari mana Anda mengenal Safar Gold?', options: discoveryOptions, selected: 'Organik Instagram' },
					{ question: 'Emas ini milik siapa?', options: ['Milik pribadi', 'Warisan', 'Hadiah atau pemberian', 'Milik keluarga, dibawa atas izin', 'Lainnya'], selected: null, asking: true },
					{ question: 'Jumlah barang yang dibawa', options: ['1', '2', '3', '4', '5 atau lebih'], selected: '2' }
				]} />
			</div>
		{:else if screen === 'cek' || screen === 'antre' || screen === 'validasi'}
			{@const validation = screen === 'validasi'}
			<div class="title"><h1>{validation ? 'Emas Anda sedang divalidasi' : 'Emas Anda sedang diperiksa'}</h1><p>{validation ? '2 barang · 1 selesai divalidasi' : '2 barang · 1 selesai diperiksa'}</p></div>
			<ItemResults rows={validation ? validating : checking} {validation} current={1} />
			<CheckStrip item="Cincin" checks={validation
				? [{ label: 'Magnet', state: 'done' }, { label: 'Berat', state: 'done', value: '1,32 g' }, { label: 'Timbangan air', state: 'done' }, { label: 'XRF', state: 'active' }]
				: [{ label: 'Magnet', state: 'done' }, { label: 'Berat', state: 'done', value: '1,32 g' }, { label: 'Timbangan air', state: screen === 'antre' ? 'waiting' : 'active' }, { label: 'XRF', state: 'waiting' }]} />
			<div class="work">
				{@render itemPhoto('Cincin')}
				{#if screen === 'antre'}
					<DevicePanel title="Timbangan air" state={{ kind: 'queued', position: 1, note: 'Kedua unit sedang dipakai Meja 1 dan Meja 3' }} />
				{:else if validation}
					<DevicePanel title="XRF" unit="Unit 2" state={{ kind: 'live', note: 'Penembakan titik 2 dari 3' }}>{@render lcd('69,58%')}</DevicePanel>
				{:else}
					<DevicePanel title="Timbangan air" unit="Unit 1" state={{ kind: 'live', note: 'Menimbang dalam air' }}>{@render lcd('0,09 g')}</DevicePanel>
				{/if}
				{#if validation}
					<DevicePanel title="Timbangan digital" state={{ kind: 'fixed', value: '1,32 gram', photo: null }} />
				{:else}
					<TotalCard label="Perkiraan harga" amount="4636300" estimate note="Gelang 17K · berat 3,55 g. Cincin menyusul setelah kadarnya diperkirakan." rows={[{ label: 'Gelang · 3,55 g · 17K', value: 'Rp 4.636.300' }]} />
				{/if}
			</div>
		{:else if screen === 'potong'}
			<div class="split">
				<div class="read">
					<h1>Persetujuan potong</h1>
					<dl class="facts"><div><dt>Barang</dt><dd>Gelang</dd></div><div><dt>Tindakan</dt><dd>Dipotong untuk memastikan kadar bagian dalam</dd></div><div><dt>Perkiraan harga saat ini</dt><dd>Rp 4.636.300</dd></div></dl>
					<div class="reading">Untuk memastikan kadar emas, petugas perlu memotong sebagian kecil perhiasan Anda. Potongan tetap menjadi milik Anda bila transaksi tidak dilanjutkan. Bentuk perhiasan dapat berubah setelah dipotong dan tidak dapat dikembalikan seperti semula.</div>
					<p class="hint">Silakan tanyakan kepada petugas bila ada yang kurang jelas.</p>
				</div>
				<div class="act">
					<h2>Tanda tangan Anda</h2>
					<SignaturePad id="proto-consent" bind:value={signature} />
					<div class="buttons"><button class="primary" disabled={!signature}>Saya setuju</button><button class="secondary">Tidak setuju</button></div>
					{#if !signature}<p class="why">Bubuhkan tanda tangan untuk mengaktifkan Saya setuju.</p>{/if}
				</div>
			</div>
		{:else if screen === 'hasil'}
			<div class="title"><h1>Hasil validasi emas Anda</h1><p>Harga final dihitung dari berat dan kadar validasi, mengikuti harga acuan Safar hari ini.</p></div>
			<div class="result-grid">
				<ItemResults rows={final} validation />
				<TotalCard label="Total dibayarkan ke Anda" amount={total} note="2 barang · berat bersih 4,86 g" rows={lines} />
			</div>
		{:else if screen === 'dokumen'}
			<div class="split doc">
				<section class="document" aria-label="Pratinjau invoice">
					<header><strong>Safar Gold</strong><span>Nota pembelian · INV/2026/12/018</span></header>
					<table><thead><tr><th>Barang</th><th>Berat</th><th>@Harga</th><th>Total</th></tr></thead>
						<tbody><tr><td>Gelang · perhiasan 17K</td><td>3,54</td><td>1.306.000</td><td>4.623.240</td></tr><tr><td>Cincin · perhiasan 16K</td><td>1,32</td><td>1.229.000</td><td>1.622.280</td></tr></tbody></table>
					<h3>Ketentuan</h3>
					<ol><li>Barang yang telah dijual tidak dapat dikembalikan.</li><li>Penjual menyetujui barang dicek, dipotong, atau dibongkar untuk pemeriksaan.</li><li>Penjual menyatakan barang adalah milik sah dan bukan hasil tindak pidana.</li></ol>
				</section>
				<div class="act">
					<TotalCard label="Total dibayarkan ke Anda" amount={total} note="2 barang · berat bersih 4,86 g" rows={[{ label: 'Bank', value: payout.bank }, { label: 'Nomor rekening', value: payout.account }, { label: 'Atas nama', value: payout.name }]} words={false} />
					<p class="hint">Rekening diisi petugas. Beri tahu petugas bila ada yang tidak sesuai.</p>
					<label class="declare" class:chosen={declared}><input type="checkbox" bind:checked={declared} /><span>Saya menyatakan emas ini milik pribadi, diperoleh secara sah, dan bukan hasil tindak pidana.</span></label>
					<button class="primary" disabled={!declared}>Lanjut ke akad</button>
				</div>
			</div>
		{:else if screen === 'akad'}
			<div class="split akad-screen">
				<div class="read"><AkadView parts={akad} /></div>
				<div class="act">
					<TotalCard label="Total dibayarkan ke Anda" amount={total} rows={[{ label: 'Barang', value: 'Gelang, cincin' }, { label: 'Berat bersih', value: '4,86 gram' }, { label: 'Golongan', value: '17K dan 16K' }]} />
					<p class="reading-now"><span class="pulse" aria-hidden="true"></span>Petugas sedang membacakan akad</p>
					<p class="hint">Dengarkan akad dari petugas. Bila setuju, jawab "Iya", lalu tekan tombol di bawah untuk menandatangani.</p>
					<button class="primary">Saya setuju, lanjut tanda tangan</button>
				</div>
			</div>
		{:else if screen === 'tanda-tangan'}
			<div class="sign">
				<div class="sign-head"><h1>Tanda tangan Anda</h1><p>Menjual gelang dan cincin kepada Safar Gold seharga <strong>Rp 6.245.520</strong></p></div>
				<div class="pad"><SignaturePad id="proto-sign" bind:value={signature} /><p class="signer"><strong>Nissa Rahmawati</strong><span>18 Desember 2026</span></p></div>
				<div class="buttons"><button class="secondary">Kembali ke akad</button><button class="primary" disabled={!signature}>Tanda tangani</button></div>
				{#if !signature}<p class="why">Tanda tangan di dalam kotak. Tekan Hapus tanda tangan untuk mengulang.</p>{/if}
			</div>
		{:else if screen === 'selesai'}
			<div class="done">
				<span class="done-mark"><QueueIcon name="check" /></span>
				<h1>Terima kasih, Nissa</h1>
				<p>Akad sudah ditandatangani. Safar sedang memproses pembayaran <strong>Rp 6.245.520</strong> ke rekening BCA Anda.</p>
				<ol class="progress"><li class="ok">Akad ditandatangani · 19.24</li><li class="now">Pembayaran diproses Finance</li><li>Petugas menyelesaikan pelayanan</li></ol>
			</div>
		{/if}
	</main>
	{#if !clean}
		<nav class="switcher" aria-label="Layar prototipe">{#each screens as [id, label] (id)}<a href="?layar={id}" aria-current={screen === id ? 'page' : undefined}>{label}</a>{/each}</nav>
	{/if}
</div>

<style>
	:global(body) { margin: 0; }
	.screen { display: grid; align-content: start; gap: 18px; max-width: 1440px; margin: 0 auto; padding: 22px clamp(16px, 2.5vw, 32px) 96px; }
	h1 { margin: 0; color: var(--t-ink); font: 700 clamp(1.7rem, 2.6vw, 2.2rem)/1.15 var(--t-serif); letter-spacing: -.01em; }
	h2 { margin: 0; color: var(--t-ink); font: 700 1.2rem/1.2 var(--t-serif); }
	h3 { margin: 0; color: var(--t-ink); font-size: 1rem; }
	p { margin: 0; }
	.title { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 6px 20px; }
	.title p, .hint { color: var(--t-muted); }
	.hint { font-size: .95rem; line-height: 1.5; }
	/* Welcome: the greeting on the left, the questions the CS asks on the right. */
	.welcome { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(360px, .9fr); gap: clamp(24px, 4vw, 56px); padding-top: 12px; }
	.hello { display: grid; align-content: start; gap: 16px; }
	.hello h1 { font-size: clamp(2.4rem, 4.4vw, 3.6rem); }
	.hello h1 span { display: block; color: var(--t-gold-ink); }
	.lead { max-width: 46ch; color: var(--t-muted); font-size: 1.1rem; line-height: 1.6; }
	.hello h2 { margin-top: 10px; font: 700 .95rem var(--t-sans); color: var(--t-muted); }
	.journey { display: grid; gap: 0; margin: 0; padding: 0; list-style: none; counter-reset: step; }
	.journey li { display: grid; grid-template-columns: 36px 1fr; column-gap: 14px; padding: 12px 0; border-top: 1px solid var(--t-line); counter-increment: step; }
	.journey li::before { content: counter(step); grid-row: span 2; display: grid; place-items: center; width: 32px; height: 32px; border-radius: 50%; background: var(--t-ink); color: #fff; font-weight: 700; font-size: .9rem; }
	.journey strong { color: var(--t-ink); } .journey span { color: var(--t-muted); font-size: .92rem; }
	/* Check and validation: table, the strip of four checks, then photo, live device and the price or fixed result. */
	.work { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr) minmax(0, 1fr); gap: 16px; min-height: 300px; }
	.photo-card { display: grid; grid-template-rows: auto 1fr; border: 1px solid var(--t-line); border-radius: var(--t-radius); background: var(--t-card); overflow: hidden; }
	.photo-card header { display: flex; justify-content: space-between; align-items: center; padding: 12px 16px; border-bottom: 1px solid var(--t-line); }
	.photo-card header span { color: var(--t-muted); font-size: .85rem; }
	.photo-fill { display: grid; place-items: center; min-height: 220px; background: repeating-linear-gradient(135deg, #f3eee3 0 12px, #efe8da 12px 24px); color: var(--t-muted); font-weight: 600; }
	.lcd { display: grid; place-items: center; background: radial-gradient(ellipse at center, #2a3a33 0%, #141b18 75%); }
	.lcd span { padding: 10px 22px; border-radius: 8px; background: #b9c8a6; color: #17211a; font: 700 clamp(2.2rem, 4vw, 3.2rem)/1 ui-monospace, 'Consolas', monospace; letter-spacing: .04em; box-shadow: inset 0 2px 8px rgb(0 0 0 / .25); }
	.result-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(320px, 400px); align-items: start; gap: 18px; }
	/* Reading on the left, the decision on the right. */
	.split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(360px, 440px); align-items: start; gap: clamp(20px, 3vw, 40px); }
	.read { display: grid; align-content: start; gap: 16px; }
	.act { position: sticky; top: 92px; display: grid; gap: 14px; padding: 20px; border: 1px solid var(--t-line); border-radius: 18px; background: var(--t-card); }
	.doc .act, .akad-screen .act { padding: 0; border: 0; background: none; }
	.facts { display: grid; grid-template-columns: repeat(3, auto); justify-content: start; gap: 8px 36px; margin: 0; }
	.facts dt { color: var(--t-muted); font-size: .85rem; } .facts dd { margin: 2px 0 0; color: var(--t-ink); font-weight: 700; }
	.reading { max-width: 64ch; padding: 18px 20px; border: 1px solid var(--t-line); border-radius: var(--t-radius); background: var(--t-card); font-size: 1.1rem; line-height: 1.65; }
	.akad-screen .read { padding: 28px 32px; border: 1px solid var(--t-line); border-radius: 18px; background: var(--t-card); }
	.reading-now { display: flex; align-items: center; gap: 10px; color: var(--t-ok); font-weight: 700; }
	.pulse { width: 10px; height: 10px; border-radius: 50%; background: var(--t-ok); animation: pulse 1.4s ease-in-out infinite; }
	.document { display: grid; gap: 14px; padding: 28px 32px; border: 1px solid var(--t-line); border-radius: 18px; background: var(--t-card); font-size: .95rem; }
	.document header { display: flex; justify-content: space-between; align-items: baseline; padding-bottom: 12px; border-bottom: 2px solid var(--t-ink); }
	.document header strong { font: 700 1.3rem var(--t-serif); color: var(--t-ink); } .document header span { color: var(--t-muted); }
	.document table { width: 100%; border-collapse: collapse; }
	.document th, .document td { padding: 8px 6px; border-bottom: 1px solid var(--t-line); text-align: right; } .document th:first-child, .document td:first-child { text-align: left; }
	.document th { color: var(--t-muted); font-size: .8rem; }
	.document ol { margin: 0; padding-left: 20px; color: var(--t-muted); line-height: 1.6; }
	.declare { display: flex; gap: 12px; padding: 14px 16px; border: 1px solid var(--t-line); border-radius: 12px; background: var(--t-card); line-height: 1.5; cursor: pointer; }
	.declare.chosen { border-color: var(--t-ink); box-shadow: inset 0 0 0 1px var(--t-ink); }
	.declare input { flex: none; width: 24px; height: 24px; margin: 0; accent-color: var(--t-gold); }
	/* Signature gets the screen: the line, the signer's name and the date under it. */
	.sign { display: grid; gap: 16px; max-width: 1080px; width: 100%; margin: 0 auto; }
	.sign-head { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 8px 20px; } .sign-head p { color: var(--t-muted); }
	.sign-head strong { color: var(--t-ink); }
	.pad { padding: 18px 20px 14px; border: 1px solid var(--t-line); border-radius: 18px; background: var(--t-card); }
	.pad :global(.signature) { max-width: 900px; margin: 0 auto; }
	.signer { display: flex; justify-content: space-between; margin-top: 10px; padding-top: 10px; border-top: 1px dashed var(--t-line); color: var(--t-muted); } .signer strong { color: var(--t-ink); }
	.buttons { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
	.sign .buttons { grid-template-columns: 1fr 2fr; }
	button { min-height: 60px; padding: 12px 20px; border: 1px solid transparent; border-radius: 12px; font: 700 1.1rem var(--t-sans); cursor: pointer; }
	.primary { background: var(--t-gold); color: var(--t-ink); } .primary:hover:not(:disabled) { background: #b78310; }
	.secondary { border-color: #cfc5b1; background: var(--t-card); color: var(--t-ink); } .secondary:hover { background: var(--t-tint); }
	button:disabled { opacity: .45; cursor: not-allowed; }
	.why { color: var(--t-gold-ink); font-size: .95rem; font-weight: 600; }
	.done { display: grid; justify-items: center; gap: 16px; max-width: 640px; margin: 40px auto 0; text-align: center; }
	.done-mark { display: grid; place-items: center; width: 72px; height: 72px; border-radius: 50%; background: var(--t-ok-soft); color: var(--t-ok); }
	.done-mark :global(svg) { width: 36px; height: 36px; stroke-width: 2.2; }
	.done h1 { font-size: clamp(2.2rem, 4vw, 3rem); } .done p { color: var(--t-muted); font-size: 1.15rem; line-height: 1.6; } .done strong { color: var(--t-ink); }
	.progress { display: grid; gap: 10px; margin: 8px 0 0; padding: 18px 22px; border: 1px solid var(--t-line); border-radius: 16px; background: var(--t-card); list-style: none; text-align: left; }
	.progress li { display: flex; align-items: center; gap: 10px; color: var(--t-quiet); font-weight: 600; }
	.progress li::before { content: ''; width: 12px; height: 12px; border: 2px solid currentColor; border-radius: 50%; }
	.progress li.ok { color: var(--t-ok); } .progress li.ok::before { background: currentColor; }
	.progress li.now { color: var(--t-gold-ink); } .progress li.now::before { background: var(--t-gold); border-color: var(--t-gold); animation: pulse 1.4s ease-in-out infinite; }
	.switcher { position: fixed; left: 50%; bottom: 12px; z-index: 10; display: flex; flex-wrap: wrap; justify-content: center; gap: 4px; max-width: calc(100% - 24px); padding: 6px; border-radius: 14px; background: rgb(24 35 50 / .92); transform: translateX(-50%); }
	.switcher a { padding: 6px 10px; border-radius: 8px; color: #e5d7bf; font-size: .8rem; text-decoration: none; }
	.switcher a[aria-current='page'] { background: #e7c77f; color: #182332; font-weight: 700; }
	@keyframes pulse { 50% { opacity: .35; } }
	@media (max-width: 1100px) {
		.welcome, .result-grid, .split { grid-template-columns: 1fr; } .act { position: static; }
		.facts { grid-template-columns: 1fr 1fr; }
	}
	@media (max-width: 960px) { .work { grid-template-columns: 1fr 1fr; } .work > :global(:last-child) { grid-column: 1 / -1; } }
	@media (max-width: 700px) { .work { grid-template-columns: 1fr; } .buttons, .sign .buttons { grid-template-columns: 1fr; } }
</style>
