<script lang="ts">
	import PasswordInput from '#lib/PasswordInput.svelte';
	import '#lib/admin-workspace.css';
	import { getContext, tick } from 'svelte';
	const confirmAction = getContext<(message: string) => Promise<boolean>>('safar-admin-confirm');
	import type { ActionData, PageData } from './$types';
	let { data, form }: { data: PageData; form: ActionData } = $props();
	let createDirty = $state(false);
	let role = $state('');
	$effect(() => { role = form?.role ?? ''; });
	let freeDesks = $derived(data.freeDesks);
	// The create form opens from "Buat akun" and stays open while it shows an error to fix.
	let creating = $state(false);
	$effect(() => { if (form?.message) creating = true; else if (form?.success) creating = false; });
	const filters = [['', 'Semua'], ['admin', 'Admin'], ['cs', 'CS'], ['finance', 'Finance'], ['kiosk', 'Kios'], ['customer_tablet', 'Tablet pelanggan']] as const;
	let total = $derived(Object.values(data.counts).reduce((sum, count) => sum + count, 0));
	function listHref(next: { peran?: string; page?: number }) {
		const params = new URLSearchParams();
		if (data.q) params.set('q', data.q);
		const peran = next.peran ?? data.role;
		if (peran) params.set('peran', peran);
		if (next.page && next.page > 1) params.set('page', String(next.page));
		const query = params.toString();
		return query ? `?${query}` : '?';
	}
	const roleName: Record<string, string> = { cs: 'CS', finance: 'Finance', kiosk: 'Kios', customer_tablet: 'Tablet pelanggan', admin: 'Admin' };
	$effect(() => { createDirty = Boolean(form?.name || form?.email); });
	// One account at a time opens its edit row; after a save the page reloads with that row open again.
	let editing = $state<string | null>(null), editDirty = $state(false);
	let resetPassword = $state(''), resetConfirm = $state(''), resetError = $state('');
	$effect(() => { if (form?.editUserId) editing = form.editUserId; });
	const editable = (role: string | null | undefined) => role === 'cs' || role === 'finance' || role === 'kiosk' || role === 'customer_tablet';
	async function toggleEdit(id: string) {
		if (editing && editing !== id && editDirty && !(await confirmAction('Perubahan akun belum disimpan. Tutup dan buang perubahan?'))) return;
		if (editing === id && editDirty && !(await confirmAction('Perubahan akun belum disimpan. Tutup dan buang perubahan?'))) return;
		editing = editing === id ? null : id; editDirty = false; resetPassword = ''; resetConfirm = ''; resetError = '';
	}
	async function submitReset(event: SubmitEvent, name: string) {
		event.preventDefault();
		const target = event.currentTarget as HTMLFormElement;
		resetError = '';
		if (resetPassword !== resetConfirm) { resetError = 'Konfirmasi kata sandi baru tidak cocok.'; return; }
		if (!(await confirmAction(`Atur ulang kata sandi ${name}? Semua sesi masuk akun ini dicabut dan perlu masuk kembali dengan kata sandi baru.`))) return;
		editDirty = false; await tick(); target.submit();
	}
</script>

<svelte:head><title>Pengguna — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main data-unsaved={createDirty || editDirty}>

	<section class="admin-workspace">
		<h1>Pengguna</h1>
		<p>Buat dan kelola akun CS, Finance, kios, dan tablet pelanggan. Meja dan pemasangan tablet diatur di <a href="/admin/meja">Meja & tablet</a>.</p>
		<div class="toolbar">
			<form method="GET" class="search" role="search"><label class="visually-hidden" for="user-search">Cari nama atau email</label><input id="user-search" name="q" type="search" maxlength="100" placeholder="Cari nama atau email" value={data.q} />{#if data.role}<input type="hidden" name="peran" value={data.role} />{/if}<button class="secondary">Cari</button></form>
			<button type="button" class="create-toggle" class:secondary={creating} aria-expanded={creating} aria-controls="create-panel" onclick={() => creating = !creating}>{creating ? 'Tutup formulir' : 'Buat akun'}</button>
		</div>
		<nav class="filters" aria-label="Filter peran">{#each filters as [value, name] (value)}<a href={listHref({ peran: value })} aria-current={data.role === value ? 'page' : undefined}>{name} <span>{value ? (data.counts[value] ?? 0) : total}</span></a>{/each}</nav>
		{#if form?.success}<p class="success" role="status">Akun berhasil dibuat.</p>{/if}
		{#if creating}<div class="page-panel create" id="create-panel"><h2>Buat akun</h2>
		{#if form?.message}<p class="error" role="alert">{form.message}</p>{/if}
		<form method="POST" class="create-form" oninput={() => { createDirty = true; }} onchange={() => { createDirty = true; }} onsubmit={() => { createDirty = false; }}>
			<label>Nama<input name="name" maxlength="200" required value={form?.name ?? ''} autocomplete="name" /></label>
			<label>Email<input name="email" type="email" maxlength="254" required value={form?.email ?? ''} autocomplete="email" /></label>
			<label>Peran<select name="role" required bind:value={role}><option value="">Pilih peran</option><option value="cs">CS</option><option value="finance">Finance</option><option value="kiosk">Kios</option><option value="customer_tablet">Tablet pelanggan</option></select></label>
			{#if role === 'customer_tablet'}
				<label>Meja<select name="deskId" required><option value="">Pilih meja</option>{#each freeDesks as desk (desk.id)}<option value={desk.id}>{desk.label}</option>{/each}</select></label>
				<p class="wide">{#if freeDesks.length}Tablet menampilkan pelayanan yang ditempatkan di meja ini. Masuk dengan akun ini satu kali di tablet saat pemasangan.{:else}Semua meja sudah memiliki tablet. Tambahkan meja terlebih dahulu di <a href="/admin/meja">Meja & tablet</a>.{/if}</p>
			{/if}
			<PasswordInput label="Kata sandi awal" name="password" minlength={12} required autocomplete="new-password" describedby="password-help" />
			<p id="password-help" class="wide">Minimal 12 karakter. Sampaikan kata sandi awal kepada petugas melalui cara yang aman.</p>
			<button type="submit">Buat akun</button>
		</form>
		</div>{/if}
		{#if form?.kioskError}<p class="error" role="alert">{form.kioskError}</p>{/if}
		{#if form?.kioskMessage}<p class="success" role="status">{form.kioskMessage}</p>{/if}
		{#if form?.staffError}<p class="error" role="alert">{form.staffError}</p>{/if}
		{#if form?.staffMessage}<p class="success" role="status">{form.staffMessage}</p>{/if}
		{#if data.users.length === 0}<p class="empty">{data.q || data.role ? 'Tidak ada pengguna yang cocok dengan pencarian atau filter ini.' : 'Belum ada pengguna pada halaman ini.'}</p>{:else}
		<div class="table-wrap"><table class="user-table"><thead><tr><th>Nama</th><th>Email</th><th>Peran</th><th>Status</th><th class="actions-head">Tindakan</th></tr></thead><tbody>{#each data.users as user (user.id)}<tr><td><strong>{user.name}</strong></td><td>{user.email}</td><td>{roleName[user.role ?? ''] ?? user.role ?? 'Tidak ditetapkan'}</td><td><span class="status" class:off={user.banned}>{user.banned ? 'Nonaktif' : 'Aktif'}</span></td><td>{#if editable(user.role)}<div class="row-actions"><button type="button" class="secondary" aria-expanded={editing === user.id} aria-controls="edit-{user.id}" aria-label={`Ubah akun ${user.name}`} onclick={() => toggleEdit(user.id)}>{editing === user.id ? 'Tutup' : 'Ubah'}</button><form method="POST" class="inline" onsubmit={async (event) => { event.preventDefault(); const target = event.currentTarget; if (await confirmAction(user.banned ? `Aktifkan kembali akun ${user.name}?` : `Nonaktifkan akun ${user.name} dan cabut semua sesi masuknya?${user.role === 'cs' ? ' Sesi pelayanan tetap pada CS ini hingga dialihkan admin. Tablet tetap terhubung sampai sesi dialihkan atau sambungan diputus.' : ''}`)) target.submit(); }}><input type="hidden" name="userId" value={user.id} /><input type="hidden" name="operation" value={user.role === 'kiosk' || user.role === 'customer_tablet' ? (user.banned ? 'enable-kiosk' : 'disable-kiosk') : (user.banned ? 'enable-staff' : 'disable-staff')} /><button type="submit" class="secondary quiet" class:danger={!user.banned} aria-label={`${user.banned ? 'Aktifkan' : 'Nonaktifkan'} akun ${user.name}`}>{user.banned ? 'Aktifkan' : 'Nonaktifkan'}</button></form></div>{/if}</td></tr>
			{#if editing === user.id}<tr class="edit-row" id="edit-{user.id}"><td colspan="5"><div class="edit">
				<h3>Ubah akun {user.name} · {roleName[user.role ?? ''] ?? user.role}</h3>
				{#if form?.editUserId === user.id && form?.editError}<p class="error" role="alert">{form.editError}</p>{/if}
				{#if form?.editUserId === user.id && form?.editMessage}<p class="success" role="status">{form.editMessage}</p>{/if}
				<div class="edit-forms">
					<form method="POST" oninput={() => { editDirty = true; }} onsubmit={() => { editDirty = false; }}><input type="hidden" name="operation" value="update-account" /><input type="hidden" name="userId" value={user.id} />
						<h4>Data akun</h4>
						<label>Nama<input name="name" maxlength="200" required autocomplete="off" value={form && 'editName' in form && form.editUserId === user.id && form.editName ? form.editName : user.name} /></label>
						<label>Email<input name="email" type="email" maxlength="254" required autocomplete="off" value={form && 'editEmail' in form && form.editUserId === user.id && form.editEmail ? form.editEmail : user.email} /></label>
						<p>Peran tidak dapat diubah. Untuk peran lain, buat akun baru.</p>
						<button type="submit">Simpan data akun</button>
					</form>
					<form method="POST" oninput={() => { editDirty = true; }} onsubmit={(event) => submitReset(event, user.name)}><input type="hidden" name="operation" value="reset-password" /><input type="hidden" name="userId" value={user.id} />
						<h4>Atur ulang kata sandi</h4>
						<PasswordInput label="Kata sandi baru" name="password" autocomplete="new-password" minlength={12} required bind:value={resetPassword} describedby="reset-help-{user.id}" />
						<PasswordInput label="Konfirmasi kata sandi baru" name="confirm" autocomplete="new-password" minlength={12} required bind:value={resetConfirm} />
						<p id="reset-help-{user.id}">Minimal 12 karakter. Semua sesi masuk akun ini dicabut setelah disimpan; sampaikan kata sandi baru melalui cara yang aman.</p>
						{#if resetError}<p class="error" role="alert">{resetError}</p>{/if}
						<button type="submit">Atur ulang kata sandi</button>
					</form>
				</div>
			</div></td></tr>{/if}{/each}</tbody></table></div>{/if}
		{#if data.page > 1 || data.hasNext}<nav class="pages" aria-label="Halaman pengguna"><a aria-disabled={data.page === 1} href={data.page === 1 ? undefined : listHref({ page: data.page - 1 })}>Sebelumnya</a><span>Halaman {data.page}</span><a aria-disabled={!data.hasNext} href={data.hasNext ? listHref({ page: data.page + 1 }) : undefined}>Berikutnya</a></nav>{/if}
	</section>
</main>

<style>
	:global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	:global(*) { box-sizing: border-box; }
	a { color: #71520b; text-underline-offset: 4px; }
	h2 { margin: 0 0 16px; font-size: 1.25rem; }
	p { color: #606060; line-height: 1.5; }
	form { display: grid; gap: 16px; max-width: 560px; }
	label { display: grid; gap: 6px; font-weight: 600; }
	input, select { width: 100%; min-height: 48px; padding: 10px 12px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fff; font: inherit; }
	form p { margin: 0; }
	button { min-height: 48px; justify-self: start; padding: 10px 18px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-weight: 650; cursor: pointer; }
	.secondary { background: #fff; border: 1px solid #c9c5bb; }
	.error, .success { margin: 16px 0 0; padding: 12px; border: 1px solid #dca8a8; border-radius: 8px; color: #8e1e1e; background: #fff7f7; }
	.success { color: #28542e; border-color: #a9c5ab; background: #f4fbf4; }
	.page-panel .error { margin: 0 0 16px; }
	.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
	/* Toolbar: search on the left, "Buat akun" on the right; role filters below with counts. */
	.toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-top: 24px; }
	.search { display: flex; gap: 8px; flex: 1 1 22rem; max-width: 30rem; }
	.search input { min-height: 44px; }
	.search button, .create-toggle { min-height: 44px; }
	.filters { display: flex; flex-wrap: wrap; gap: 8px; margin: 16px 0 20px; }
	.filters a { display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 8px 14px; border: 1px solid #ded6c4; border-radius: 99px; background: #fffdf6; color: #3f4b5a; font-size: .875rem; font-weight: 650; text-decoration: none; }
	.filters a:hover { background: #f5efe2; }
	.filters a[aria-current='page'] { border-color: #182332; background: #182332; color: #fffcf5; }
	.filters span { font-variant-numeric: tabular-nums; opacity: .75; }
	.create { margin-bottom: 20px; }
	.create-form { grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); max-width: 900px; align-items: start; }
	.create-form .wide, .create-form button { grid-column: 1 / -1; }
	.table-wrap { overflow-x: auto; }
	table { width: 100%; border-collapse: collapse; text-align: left; }
	.user-table td { vertical-align: middle; }
	th.actions-head { text-align: right; }
	.status { display: inline-block; padding: 3px 10px; border-radius: 99px; background: #e2efe3; color: #28542e; font-size: .8rem; font-weight: 700; white-space: nowrap; }
	.status.off { background: #ece9e2; color: #4c4a45; }
	.row-actions { display: flex; justify-content: flex-end; align-items: center; gap: 8px; white-space: nowrap; }
	.inline { display: flex; align-items: center; max-width: none; }
	.admin-workspace .row-actions button.secondary { min-height: 40px; padding: 8px 14px; font-size: .875rem; }
	.admin-workspace .row-actions button.secondary.quiet { border-color: transparent; background: transparent; color: #3f4b5a; }
	.admin-workspace .row-actions button.secondary.quiet.danger { color: #8e1e1e; }
	.admin-workspace .row-actions button.secondary.quiet:hover { border-color: #e2dccd; background: #f6f2e8; }
	.pages { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-top: 16px; }
	.pages a { display: inline-flex; align-items: center; min-height: 44px; padding: 10px 16px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fffdf6; color: #202b3a; font-weight: 650; text-decoration: none; }
	.pages a:hover:not([aria-disabled="true"]) { background: #f5efe2; }
	a[aria-disabled="true"] { opacity: .55; cursor: not-allowed; }
	.edit-row td { padding: 0 16px 20px; background: #fffcf5; }
	.edit { padding-top: 16px; border-top: 1px dashed #e2d9c6; }
	.edit h3 { margin: 0 0 12px; font-family: 'Safar Playfair', Georgia, serif; font-size: 1.1rem; }
	.edit h4 { margin: 0; font-size: 1rem; }
	.edit-forms { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr)); gap: 16px; margin-top: 12px; }
	.edit-forms form { align-content: start; gap: 12px; max-width: none; padding: 16px; border: 1px solid #e8e4d8; border-radius: 12px; background: #fff; }
	.edit-forms p { font-size: .875rem; }
	td:nth-child(2) { overflow-wrap: anywhere; }
	@media (max-width: 720px) {
		.user-table thead { display: none; }
		.user-table tr:not(.edit-row) { display: grid; grid-template-columns: 1fr auto; gap: 4px 12px; padding: 14px 16px; border-bottom: 1px solid #eeeae2; }
		.user-table tr:not(.edit-row) td { padding: 0; border: 0; }
		.user-table tr:not(.edit-row) td:nth-child(2) { grid-row: 2; color: #606060; font-size: .875rem; }
		.user-table tr:not(.edit-row) td:nth-child(3) { grid-row: 1; grid-column: 2; justify-self: end; font-size: .875rem; }
		.user-table tr:not(.edit-row) td:nth-child(4) { grid-row: 2; grid-column: 2; justify-self: end; }
		.user-table tr:not(.edit-row) td:last-child { grid-column: 1 / -1; padding-top: 6px; }
		.user-table tr:not(.edit-row) td:last-child:empty { display: none; }
		.row-actions { justify-content: flex-start; }
		.edit-row, .edit-row td { display: block; }
	}
</style>
