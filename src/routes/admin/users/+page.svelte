<script lang="ts">
	import '#lib/admin-workspace.css';
	import { getContext } from 'svelte';
	const confirmAction = getContext<(message: string) => Promise<boolean>>('safar-admin-confirm');
	import type { ActionData, PageData } from './$types';
	let { data, form }: { data: PageData; form: ActionData } = $props();
	let createDirty = $state(false);
	$effect(() => { createDirty = Boolean(form?.name || form?.email); });
</script>

<svelte:head><title>Pengguna — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main data-unsaved={createDirty}>

	<section class="admin-workspace">
		<h1>Pengguna</h1>
		<p>Buat akun CS, Finance, atau kios dan lihat pengguna yang sudah terdaftar.</p>
		<div class="page-grid"><div class="page-panel"><h2>Buat akun</h2>
		{#if form?.message}<p class="error" role="alert">{form.message}</p>{/if}
		{#if form?.success}<p class="success" role="status">Akun berhasil dibuat.</p>{/if}
		<form method="POST" oninput={() => { createDirty = true; }} onchange={() => { createDirty = true; }} onsubmit={() => { createDirty = false; }}>
			<label>Nama<input name="name" maxlength="200" required value={form?.name ?? ''} autocomplete="name" /></label>
			<label>Email<input name="email" type="email" maxlength="254" required value={form?.email ?? ''} autocomplete="email" /></label>
			<label>Peran<select name="role" required><option value="">Pilih peran</option><option value="cs" selected={form?.role === 'cs'}>CS</option><option value="finance" selected={form?.role === 'finance'}>Finance</option><option value="kiosk" selected={form?.role === 'kiosk'}>Kios</option></select></label>
			<label>Kata sandi awal<input name="password" type="password" minlength="12" maxlength="128" required autocomplete="new-password" aria-describedby="password-help" /></label>
			<p id="password-help">Minimal 12 karakter. Sampaikan kata sandi awal kepada petugas melalui cara yang aman.</p>
			<button type="submit">Buat akun</button>
		</form>
		</div><div class="page-panel user-list"><h2>Daftar pengguna</h2>
		{#if form?.kioskError}<p class="error" role="alert">{form.kioskError}</p>{/if}
		{#if form?.kioskMessage}<p class="success" role="status">{form.kioskMessage}</p>{/if}
		{#if form?.staffError}<p class="error" role="alert">{form.staffError}</p>{/if}
		{#if form?.staffMessage}<p class="success" role="status">{form.staffMessage}</p>{/if}
		{#if data.users.length === 0}<p class="empty">Belum ada pengguna pada halaman ini.</p>{:else}
		<div class="table-wrap"><table><thead><tr><th>Nama</th><th>Email</th><th>Peran</th><th>Status</th><th>Tindakan</th></tr></thead><tbody>{#each data.users as user (user.id)}<tr><td>{user.name}</td><td>{user.email}</td><td>{user.role === 'cs' ? 'CS' : user.role === 'finance' ? 'Finance' : user.role === 'kiosk' ? 'Kios' : user.role === 'admin' ? 'Admin' : (user.role ?? 'Tidak ditetapkan')}</td><td>{user.banned ? 'Nonaktif' : 'Aktif'}</td><td>{#if user.role === 'kiosk' || user.role === 'cs' || user.role === 'finance'}<form method="POST" onsubmit={async (event) => { event.preventDefault(); const target = event.currentTarget; if (await confirmAction(user.banned ? `Aktifkan kembali akun ${user.name}?` : `Nonaktifkan akun ${user.name} dan cabut semua sesi masuknya?${user.role === 'cs' ? ' Sesi pelayanan tetap pada CS ini hingga dialihkan admin. Tablet tetap terhubung sampai sesi dialihkan atau sambungan diputus.' : ''}`)) target.submit(); }}><input type="hidden" name="userId" value={user.id} /><input type="hidden" name="operation" value={user.role === 'kiosk' ? (user.banned ? 'enable-kiosk' : 'disable-kiosk') : (user.banned ? 'enable-staff' : 'disable-staff')} /><button type="submit" class="secondary" aria-label={`${user.banned ? 'Aktifkan' : 'Nonaktifkan'} akun ${user.name}`}>{user.banned ? 'Aktifkan' : 'Nonaktifkan'}</button></form>{:else}—{/if}</td></tr>{/each}</tbody></table></div>{/if}
		{#if data.page > 1 || data.hasNext}<nav aria-label="Halaman pengguna"><a aria-disabled={data.page === 1} href={data.page === 1 ? undefined : `?page=${data.page - 1}`}>Sebelumnya</a><span>Halaman {data.page}</span><a aria-disabled={!data.hasNext} href={data.hasNext ? `?page=${data.page + 1}` : undefined}>Berikutnya</a></nav>{/if}
		</div></div>
	</section>
</main>

<style>
	:global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	:global(*) { box-sizing: border-box; }
	a { color: #71520b; text-underline-offset: 4px; }
	section { max-width: 1050px; margin: auto; padding: 36px clamp(20px, 4vw, 48px); }
	h1, h2 { font-family: 'Safar Playfair', Georgia, serif; }
	h1 { margin: 0; font-size: 2rem; }
	h2 { margin: 32px 0 16px; font-size: 1.25rem; }
	p { color: #606060; line-height: 1.5; }
	form { display: grid; gap: 16px; max-width: 560px; }
	label { display: grid; gap: 6px; font-weight: 600; }
	input, select { width: 100%; min-height: 48px; padding: 10px 12px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fff; font: inherit; }
	form p { margin: 0; }
	button { min-height: 48px; justify-self: start; padding: 10px 18px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-weight: 650; cursor: pointer; }
	button:hover { background: #d9a42e; }
	.secondary { background: #fff; border: 1px solid #c9c5bb; }
	button:focus-visible, input:focus-visible, select:focus-visible, a:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.error, .success { padding: 12px; border: 1px solid #dca8a8; border-radius: 8px; color: #8e1e1e; background: #fff7f7; }
	.success { color: #28542e; border-color: #a9c5ab; background: #f4fbf4; }
	.table-wrap { overflow-x: auto; border: 1px solid #e8e4d8; border-radius: 12px; background: #fff; }
	table { width: 100%; border-collapse: collapse; text-align: left; }
	th, td { padding: 14px 16px; border-bottom: 1px solid #eeeae2; }
	th { color: #606060; font-size: .8rem; }
	tr:last-child td { border-bottom: 0; }
	nav { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-top: 16px; }
	nav a { display: inline-flex; align-items: center; min-height: 44px; padding: 10px 16px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fffdf6; color: #202b3a; font-weight: 650; text-decoration: none; }
	nav a:hover:not([aria-disabled="true"]) { background: #f5efe2; }
	a[aria-disabled="true"] { opacity: .55; cursor: not-allowed; }
	td:first-child { min-width: 9rem; } td:nth-child(2) { overflow-wrap: anywhere; }


</style>
