<script lang="ts">
	import '#lib/admin-workspace.css';
	import { onMount } from 'svelte';
	import { intentLabels, ticketNumber } from '../../../lib/customer-format';
	type Visit = { ticket_id: string; lane: 'lm' | 'perhiasan'; number: number; service_date: string; transaction_intent: string | null; cancelled: boolean };
	type Customer = { name: string | null; phone: string | null; nik_masked: string | null; nik_ticket_id: string | null; whatsapp_consent: boolean | null; visits: Visit[] };
	type Search = { kind: 'phone' | 'nik' | 'name'; value: string } | null;

	let kind = $state<'phone' | 'nik' | 'name'>('phone'), value = $state('');
	let active = $state<Search>(null), customers = $state<Customer[]>([]), truncated = $state(false);
	let busy = $state(false), loaded = $state(false), error = $state('');
	// Until the first list arrives (or fails), the form stays disabled; this also covers the server-rendered page.
	let waiting = $derived(busy || (!loaded && !error));
	// Full NIKs are fetched one at a time on request from the owner-only identity endpoint.
	let revealed = $state<Record<string, string>>({}), revealing = $state<string | null>(null), revealError = $state('');

	async function load(search: Search) {
		if (busy) return;
		busy = true; error = ''; revealed = {}; revealError = '';
		try {
			const response = await fetch('/api/customer-identity/customers', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(8000), body: JSON.stringify(search ?? {}) });
			if (!response.ok) throw new Error(String(response.status));
			const result = await response.json();
			customers = result.customers; truncated = result.truncated; active = search; loaded = true;
		} catch (cause) {
			customers = []; loaded = false;
			error = cause instanceof Error && cause.message === '400' ? 'Periksa isian: nama minimal 3 huruf, nomor HP minimal 6 angka, atau NIK 16 digit.' : 'Daftar pelanggan tidak dapat dimuat. Periksa koneksi atau sesi Anda, lalu coba lagi.';
		} finally { busy = false; }
	}
	async function toggleNik(customer: Customer) {
		const id = key(customer);
		if (revealed[id]) { delete revealed[id]; return; }
		if (revealing || !customer.nik_ticket_id) return;
		revealing = id; revealError = '';
		try {
			const response = await fetch(`/api/customer-identity?ticketId=${encodeURIComponent(customer.nik_ticket_id)}`, { cache: 'no-store' });
			if (!response.ok) throw new Error();
			const identity = await response.json();
			if (!identity.nik) throw new Error();
			revealed[id] = identity.nik;
		} catch { revealError = 'NIK tidak dapat ditampilkan. Muat ulang daftar dan coba lagi.'; }
		finally { revealing = null; }
	}
	// Customer-requested erasure (UU PDP). Rare and irreversible, so it sits inside the visit details
	// and needs a written reason plus a second, explicit confirmation.
	let erasing = $state<string | null>(null), eraseReason = $state(''), eraseBusy = $state(false), eraseMessage = $state(''), eraseError = $state('');
	function startErase(customer: Customer) { erasing = key(customer); eraseReason = 'Permintaan pelanggan'; eraseError = ''; eraseMessage = ''; }
	async function erase(customer: Customer) {
		if (eraseBusy) return;
		if (eraseReason.trim().length < 3) { eraseError = 'Isi alasan penghapusan.'; return; }
		eraseBusy = true; eraseError = '';
		try {
			const response = await fetch('/api/customer-identity/erase', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ticketId: key(customer), reason: eraseReason.trim() }) });
			if (!response.ok) throw new Error();
			const { erased } = await response.json();
			erasing = null;
			eraseMessage = `Identitas pelanggan dihapus dari ${erased} sesi. Data barang dan pemeriksaan tidak berubah.`;
			await load(active);
		} catch { eraseError = 'Penghapusan belum dapat dipastikan. Muat ulang daftar dan periksa sebelum mencoba lagi.'; }
		finally { eraseBusy = false; }
	}
	function reset() { value = ''; void load(null); }
	const key = (customer: Customer) => customer.visits[0].ticket_id;
	onMount(() => { void load(null); });
</script>

<svelte:head><title>Pelanggan — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main>
	<section class="admin-workspace">
		<h1>Pelanggan</h1>
		<p class="intro">Pelanggan dari sesi yang Anda layani, dikelompokkan berdasarkan NIK atau nomor HP yang sama. Data ini hanya dapat dilihat oleh Anda sebagai CS penanggung jawab sesi.</p>

		<form class="page-panel search" onsubmit={(event) => { event.preventDefault(); eraseMessage = ''; void load({ kind, value: value.trim() }); }}>
			<label>Cari berdasarkan<select bind:value={kind} disabled={waiting}><option value="phone">Nomor HP</option><option value="nik">NIK</option><option value="name">Nama</option></select></label>
			<label>{kind === 'nik' ? 'NIK' : kind === 'name' ? 'Nama' : 'Nomor HP'}<input bind:value required type={kind === 'phone' ? 'tel' : 'text'} inputmode={kind === 'nik' ? 'numeric' : undefined} minlength={kind === 'name' ? 3 : undefined} maxlength={kind === 'nik' ? 16 : kind === 'name' ? 200 : 32} pattern={kind === 'nik' ? '[0-9]{16}' : undefined} autocomplete="off" disabled={waiting} /></label>
			<div class="search-actions"><button disabled={waiting}>Cari pelanggan</button>{#if active}<button type="button" class="secondary" disabled={waiting} onclick={reset}>Tampilkan semua</button>{/if}</div>
			<p class="hint">Nomor HP 0812…, +62 812… dan 62812… dianggap sama.</p>
		</form>

		<div class="page-panel">
			<div class="panel-heading"><div><h2>{active ? 'Hasil pencarian' : 'Pelanggan terbaru'}</h2><p>{active ? 'Termasuk kunjungan lain dari pelanggan yang sama.' : 'Diurutkan dari kunjungan terakhir.'}</p></div><button class="secondary" disabled={waiting} onclick={() => load(active)}>Muat ulang</button></div>
			{#if eraseMessage}<p class="done" role="status">{eraseMessage}</p>{/if}
			{#if error}<p class="message" role="alert">{error}</p>
			{:else if !loaded}<p role="status">Memuat pelanggan…</p>
			{:else if customers.length === 0}<p class="empty">{active ? 'Tidak ada pelanggan yang cocok di sesi Anda.' : 'Belum ada sesi dengan identitas pelanggan. Isi nama, nomor HP, atau NIK di sesi pelayanan.'}</p>
			{:else}
				{#if revealError}<p class="message" role="alert">{revealError}</p>{/if}
				<ul class="customers">
					{#each customers as customer (key(customer))}
						<li>
							<div class="who">
								<strong>{customer.name ?? 'Nama belum dicatat'}</strong>
								<span>{customer.phone ?? 'Nomor HP belum dicatat'}</span>
								<span class="wa" class:yes={customer.whatsapp_consent === true}>WhatsApp: {customer.whatsapp_consent === true ? 'bersedia dihubungi' : customer.whatsapp_consent === false ? 'tidak bersedia' : 'belum ditanyakan'}</span>
								{#if customer.nik_masked}<span class="nik">NIK <span class="digits">{revealed[key(customer)] ?? customer.nik_masked}</span> <button type="button" class="link" disabled={revealing !== null} aria-pressed={Boolean(revealed[key(customer)])} onclick={() => toggleNik(customer)}>{revealing === key(customer) ? 'Memuat…' : revealed[key(customer)] ? 'Sembunyikan' : 'Tampilkan'}<span class="sr-only"> NIK {customer.name ?? ''}</span></button></span>{/if}
							</div>
							<div class="count"><b>{customer.visits.length}</b> kunjungan{#if customer.visits.length > 1}<span class="badge">Pelanggan kembali</span>{/if}</div>
							<details>
								<summary>Kunjungan · terakhir {customer.visits[0].service_date}</summary>
								<ol>{#each customer.visits as visit (visit.ticket_id)}<li><span class="ticket">{ticketNumber(visit)}</span><span>{visit.service_date}</span><span>{visit.transaction_intent ? intentLabels[visit.transaction_intent] : 'Keperluan belum dicatat'}{#if visit.cancelled} · <strong class="cancelled">Dibatalkan</strong>{/if}</span><a href={`/admin/antrean?sesi=${visit.ticket_id}`} aria-label={`Buka sesi ${ticketNumber(visit)} tanggal ${visit.service_date}`}>Buka sesi</a></li>{/each}</ol>
								{#if erasing === key(customer)}
									<div class="erase" role="group" aria-label={`Hapus identitas ${customer.name ?? ''}`}>
										<p><strong>Hapus identitas dari {customer.visits.length} sesi?</strong> Nama, nomor HP, NIK dan izin WhatsApp dihapus permanen. Lakukan hanya atas permintaan pelanggan; data barang, pemeriksaan dan dokumen tidak ikut terhapus.</p>
										<label>Alasan<input bind:value={eraseReason} maxlength="200" disabled={eraseBusy} /></label>
										{#if eraseError}<p class="message" role="alert">{eraseError}</p>{/if}
										<div class="erase-actions"><button type="button" class="danger" disabled={eraseBusy} onclick={() => erase(customer)}>{eraseBusy ? 'Menghapus…' : 'Hapus identitas permanen'}</button><button type="button" class="secondary" disabled={eraseBusy} onclick={() => erasing = null}>Batal</button></div>
									</div>
								{:else}<button type="button" class="link erase-start" onclick={() => startErase(customer)}>Hapus identitas atas permintaan pelanggan</button>{/if}
							</details>
						</li>
					{/each}
				</ul>
				{#if truncated}<p class="hint">Hanya 200 sesi terbaru yang cocok yang ditampilkan. Gunakan pencarian untuk pelanggan lama.</p>{/if}
			{/if}
		</div>
	</section>
</main>

<style>
	.admin-workspace { display: grid; gap: 20px; align-content: start; }
	.intro { max-width: 72ch; }
	.search { display: grid; grid-template-columns: minmax(10rem, 14rem) minmax(0, 1fr) auto; align-items: end; gap: 12px 16px; }
	.search label { display: grid; gap: 6px; font-weight: 600; }
	.search-actions { display: flex; flex-wrap: wrap; gap: 12px; }
	input, select { width: 100%; min-height: 48px; padding: 10px 12px; font: inherit; }
	button { min-height: 48px; padding: 10px 18px; border-radius: 8px; font: inherit; font-weight: 650; cursor: pointer; } button:disabled { opacity: .55; cursor: not-allowed; }
	.hint { grid-column: 1 / -1; margin: 0; color: #526070; font-size: .875rem; }
	.customers { margin: 0; padding: 0; list-style: none; }
	.customers > li { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(9rem, .6fr) minmax(0, 1.2fr); align-items: start; gap: 12px 20px; padding: 16px 0; border-top: 1px solid #eee7d9; }
	.who { display: grid; gap: 2px; min-width: 0; overflow-wrap: anywhere; } .who strong { color: #182332; font-size: 1.05rem; } .who span { color: #526070; font-size: .9rem; }
	.who .wa { font-size: .85rem; } .who .wa.yes { color: #22543a; font-weight: 600; }
	.digits { font-variant-numeric: tabular-nums; letter-spacing: .02em; color: #182332; }
	.admin-workspace.admin-workspace button.link { min-height: 32px; padding: 2px 6px; border: 0; background: none; color: #71520b; font-size: .85rem; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
	.count { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px 8px; color: #526070; font-size: .9rem; } .count b { color: #182332; font-size: 1.3rem; font-variant-numeric: tabular-nums; }
	.badge { padding: 3px 10px; border-radius: 99px; background: #f6e7b4; color: #5c4208; font-size: .75rem; font-weight: 700; }
	details summary { min-height: 44px; display: flex; align-items: center; color: #71520b; font-weight: 700; cursor: pointer; }
	details ol { margin: 4px 0 0; padding: 0; list-style: none; }
	details ol li { display: grid; grid-template-columns: 4.5rem 6.5rem minmax(0, 1fr) auto; align-items: baseline; gap: 10px; padding: 8px 0; border-top: 1px dashed #e9e1d2; color: #526070; font-size: .875rem; }
	.cancelled { color: #8e1e1e; font-weight: 700; }
	.ticket { color: #182332; font-weight: 700; font-variant-numeric: tabular-nums; }
	details a { color: #71520b; font-weight: 700; text-underline-offset: 4px; }
	summary:focus-visible, .link:focus-visible, details a:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.erase { display: grid; gap: 10px; margin-top: 10px; padding: 14px 16px; border: 1px solid #dca8a8; border-radius: 12px; background: #fff7f7; }
	.erase p { margin: 0; color: #5a1f1f; font-size: .875rem; line-height: 1.5; } .erase label { display: grid; gap: 6px; font-weight: 600; font-size: .875rem; }
	.erase-actions { display: flex; flex-wrap: wrap; gap: 10px; }
	.admin-workspace.admin-workspace button.danger { border: 1px solid #8e1e1e; background: #8e1e1e; color: #fff; } .admin-workspace.admin-workspace button.danger:hover:not(:disabled) { background: #a32626; }
	.admin-workspace.admin-workspace button.link.erase-start { margin-top: 6px; color: #8e1e1e; }
	.done { margin: 0 0 12px; padding: 12px 14px; border-radius: 10px; background: #dcefe0; color: #22543a; }
	.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
	@media (max-width: 900px) { .customers > li { grid-template-columns: minmax(0, 1fr) auto; } details { grid-column: 1 / -1; } }
	@media (max-width: 600px) { .search { grid-template-columns: 1fr; } .customers > li { grid-template-columns: minmax(0, 1fr); } details ol li { grid-template-columns: auto 1fr; } details ol li span:nth-child(3) { grid-column: 1 / -1; } }
</style>
