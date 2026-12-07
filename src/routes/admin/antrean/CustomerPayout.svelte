<script lang="ts">
	import { sessionReadonly } from '../../../lib/session-readonly';
	const readonly = sessionReadonly();
	import { getContext, onMount } from 'svelte';
	const confirmAction = getContext<(message: string) => Promise<boolean>>('safar-admin-confirm');
	// The customer's bank account for the payout when the customer sells. Bank, number and holder are saved together.
	// Shown when the customer sells, and also while an account is still stored after the intent changed, so it can be cleared.
	let { ticketId, sells, onDirtyChange }: { ticketId: string; sells: boolean; onDirtyChange: (dirty: boolean) => void } = $props();
	let bank = $state(''), accountNumber = $state(''), accountName = $state('');
	let version = $state<number | null>(null), busy = $state(false), message = $state('');
	let saved = $state({ bank: '', accountNumber: '', accountName: '' });
	const changed = () => bank !== saved.bank || accountNumber !== saved.accountNumber || accountName !== saved.accountName;
	let stored = $derived(Boolean(saved.bank || saved.accountNumber || saved.accountName));
	let url = $derived(`/api/customer-payout?ticketId=${encodeURIComponent(ticketId)}`);
	$effect(() => { onDirtyChange(version !== null && changed()); });

	async function load(confirmDiscard = false) {
		if (busy) return;
		if (confirmDiscard && changed() && !(await confirmAction('Isian rekening belum disimpan. Muat ulang dan buang perubahan?'))) return;
		busy = true; message = '';
		try {
			const response = await fetch(url, { cache: 'no-store' });
			if (!response.ok) throw new Error();
			const data = await response.json();
			bank = data.bank ?? ''; accountNumber = data.account_number ?? ''; accountName = data.account_name ?? ''; version = data.version;
			saved = { bank, accountNumber, accountName };
		} catch { version = null; message = 'Data rekening tidak dapat dimuat. Periksa koneksi atau akses sesi, lalu coba lagi.'; }
		finally { busy = false; }
	}
	async function save() {
		if (busy || version === null) return;
		const digits = accountNumber.replace(/[\s-]/g, '');
		const empty = !bank.trim() && !digits && !accountName.trim();
		if (!empty && (bank.trim().length < 2 || !/^[0-9]{5,30}$/.test(digits) || !accountName.trim())) { message = 'Isi nama bank, nomor rekening (5–30 angka) dan nama pemilik rekening, atau kosongkan ketiganya.'; return; }
		busy = true; message = '';
		try {
			const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ bank, account_number: accountNumber, account_name: accountName, version }) });
			if (!response.ok) throw new Error();
			version = (await response.json()).version;
			bank = empty ? '' : bank.trim(); accountNumber = empty ? '' : digits; accountName = empty ? '' : accountName.trim();
			saved = { bank, accountNumber, accountName };
			message = empty ? 'Data rekening dikosongkan.' : 'Data rekening tersimpan.';
		} catch { message = 'Hasil belum dapat dipastikan, sesi sudah dibatalkan, atau data telah berubah. Muat ulang dan periksa sebelum menyimpan kembali.'; }
		finally { busy = false; }
	}
	onMount(() => { void load(); });
</script>

{#if sells || stored}
<section class="payout" aria-labelledby="payout-heading">
	<h2 id="payout-heading">Rekening pelanggan</h2>
	<p>Untuk pembayaran kepada pelanggan yang menjual. Periksa ulang dengan buku tabungan atau aplikasi bank pelanggan. Data ini hanya tersedia bagi CS penanggung jawab sesi.</p>
	{#if !sells && stored}<p class="note" role="status">Keperluan sesi ini bukan pelanggan menjual, tetapi data rekening masih tersimpan. Kosongkan ketiga isian lalu simpan bila rekening tidak diperlukan.</p>{/if}
	{#if message}<p role="status">{message}</p>{/if}
	{#if version !== null}
	<form onsubmit={(event) => { event.preventDefault(); void save(); }}>
		<fieldset disabled={busy}>
			<fieldset class="fields" disabled={readonly()}>
			<label>Nama bank<input bind:value={bank} maxlength="100" autocomplete="off" placeholder="Contoh: BCA, BRI, Mandiri" /></label>
			<label>Nomor rekening<input bind:value={accountNumber} inputmode="numeric" maxlength="40" autocomplete="off" /></label>
			<label>Nama pemilik rekening<input bind:value={accountName} maxlength="200" autocomplete="off" /></label>
			</fieldset>
			<div class="actions"><button disabled={readonly()}>Simpan rekening</button><button type="button" class="secondary" onclick={() => load(true)}>Muat ulang</button></div>
		</fieldset>
	</form>
	{:else}<button type="button" class="secondary" disabled={busy} onclick={() => load()}>{busy ? 'Memuat…' : 'Coba muat ulang'}</button>{/if}
</section>
{/if}

<style>
	.payout { margin-top: 24px; padding: 26px; border: 1px solid #e9e1d2; border-radius: 16px; background: #fffcf6; }
	h2 { margin: 0 0 6px; font-family: 'Safar Playfair', Georgia, serif; font-size: 1.4rem; }
	p { margin: 0 0 14px; color: #606060; line-height: 1.5; }
	.note { padding: 10px 14px; border-radius: 8px; background: #f8e2c2; color: #5c3a04; }
	fieldset { display: grid; gap: 12px; margin: 0; padding: 0; border: 0; min-width: 0; }
	label { display: grid; gap: 6px; font-weight: 600; }
	input { width: 100%; min-height: 48px; padding: 10px 12px; border: 1px solid #c9c5bb; border-radius: 8px; font: inherit; }
	.actions { display: flex; flex-wrap: wrap; gap: 12px; }
	button { min-height: 48px; padding: 10px 18px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-weight: 650; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	.secondary { background: #fff; border: 1px solid #c9c5bb; }
	button:focus-visible, input:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	@media (max-width: 600px) { .payout { padding: 18px; } }
</style>
