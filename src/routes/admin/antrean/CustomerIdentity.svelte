<script lang="ts">
	import { getContext } from 'svelte';
	const confirmAction = getContext<(message: string) => Promise<boolean>>('safar-admin-confirm');
	import { onMount } from 'svelte';
	let { ticketId, onDirtyChange }: { ticketId: string; onDirtyChange: (dirty: boolean) => void } = $props();
	let name = $state(''), phone = $state(''), nik = $state('');
	let version = $state<number | null>(null), busy = $state(false), message = $state('');
	let saved = $state({ name: '', phone: '', nik: '' });
	let url = $derived(`/api/customer-identity?ticketId=${encodeURIComponent(ticketId)}`);
	$effect(() => { onDirtyChange(version !== null && (name !== saved.name || phone !== saved.phone || nik !== saved.nik)); });

	async function load(confirmDiscard = false) {
		if (busy) return;
		if (confirmDiscard && (name !== saved.name || phone !== saved.phone || nik !== saved.nik) && !(await confirmAction('Isian belum disimpan. Muat ulang data dan buang perubahan?'))) return;
		busy = true; message = '';
		try {
			const response = await fetch(url, { cache: 'no-store' });
			if (!response.ok) throw new Error();
			const data = await response.json();
			name = data.name ?? ''; phone = data.phone ?? ''; nik = data.nik ?? ''; version = data.version;
			saved = { name, phone, nik };
		} catch { version = null; name = ''; phone = ''; nik = ''; message = 'Data pelanggan tidak dapat dimuat. Periksa koneksi atau akses sesi, lalu coba lagi.'; }
		finally { busy = false; }
	}
	async function save() {
		if (busy || version === null) return;
		busy = true; message = '';
		try {
			const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, phone, nik, version }) });
			if (!response.ok) throw new Error();
			version = (await response.json()).version;
			name = name.trim(); phone = phone.trim(); saved = { name, phone, nik };
			message = 'Data pelanggan tersimpan.';
		} catch { message = 'Hasil belum dapat dipastikan atau data telah berubah. Muat ulang dan periksa sebelum menyimpan kembali.'; }
		finally { busy = false; }
	}
	onMount(() => { void load(); });
</script>

<section class="identity">
	<h3>Identitas pelanggan</h3>
	<p>Semua isian opsional. Data ini hanya tersedia bagi CS penanggung jawab sesi.</p>
	{#if message}<p role="status">{message}</p>{/if}
	{#if version !== null}
	<form onsubmit={(event) => { event.preventDefault(); void save(); }}>
		<label>Nama<input bind:value={name} maxlength="200" autocomplete="off" disabled={busy} /></label>
		<label>Nomor HP<input bind:value={phone} type="tel" maxlength="32" autocomplete="off" disabled={busy} /></label>
		<label>NIK<input bind:value={nik} inputmode="numeric" pattern="[0-9]{16}" maxlength="16" autocomplete="off" disabled={busy} aria-describedby="nik-help" /></label>
		<p id="nik-help">Jika diisi, masukkan 16 digit NIK.</p>
		<div class="actions"><button disabled={busy}>Simpan identitas</button><button type="button" class="secondary" disabled={busy} onclick={() => load(true)}>Muat ulang</button></div>
	</form>
	{:else}<button type="button" class="secondary" disabled={busy} onclick={() => load()}>{busy ? 'Memuat…' : 'Coba muat ulang'}</button>{/if}
</section>

<style>
	.identity { margin-top: 24px; padding-top: 20px; border-top: 1px solid #e8e4d8; }
	h3 { margin: 0; font-family: 'Safar Playfair', Georgia, serif; font-size: 1.25rem; }
	p { color: #606060; line-height: 1.5; }
	form, label { display: grid; gap: 12px; }
	label { gap: 6px; font-weight: 600; }
	input { width: 100%; min-height: 48px; padding: 10px 12px; border: 1px solid #c9c5bb; border-radius: 8px; font: inherit; }
	.actions { display: flex; flex-wrap: wrap; gap: 12px; }
	button { min-height: 48px; padding: 10px 18px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-weight: 650; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	.secondary { background: #fff; border: 1px solid #c9c5bb; }
	button:focus-visible, input:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
</style>
