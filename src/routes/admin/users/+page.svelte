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
	let freeDesks = $derived(data.desks.filter((desk) => !desk.tablet));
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
		<p>Buat akun CS, Finance, kios, atau tablet pelanggan, atur meja pelayanan, dan lihat pengguna yang sudah terdaftar.</p>
		<div class="page-grid"><div class="page-panel"><h2>Buat akun</h2>
		{#if form?.message}<p class="error" role="alert">{form.message}</p>{/if}
		{#if form?.success}<p class="success" role="status">Akun berhasil dibuat.</p>{/if}
		<form method="POST" oninput={() => { createDirty = true; }} onchange={() => { createDirty = true; }} onsubmit={() => { createDirty = false; }}>
			<label>Nama<input name="name" maxlength="200" required value={form?.name ?? ''} autocomplete="name" /></label>
			<label>Email<input name="email" type="email" maxlength="254" required value={form?.email ?? ''} autocomplete="email" /></label>
			<label>Peran<select name="role" required bind:value={role}><option value="">Pilih peran</option><option value="cs">CS</option><option value="finance">Finance</option><option value="kiosk">Kios</option><option value="customer_tablet">Tablet pelanggan</option></select></label>
			{#if role === 'customer_tablet'}
				<label>Meja<select name="deskId" required><option value="">Pilih meja</option>{#each freeDesks as desk (desk.id)}<option value={desk.id}>{desk.label}</option>{/each}</select></label>
				<p>{freeDesks.length ? 'Tablet menampilkan pelayanan yang ditempatkan di meja ini. Masuk dengan akun ini satu kali di tablet saat pemasangan.' : 'Semua meja sudah memiliki tablet. Tambahkan meja terlebih dahulu.'}</p>
			{/if}
			<PasswordInput label="Kata sandi awal" name="password" minlength={12} required autocomplete="new-password" describedby="password-help" />
			<p id="password-help">Minimal 12 karakter. Sampaikan kata sandi awal kepada petugas melalui cara yang aman.</p>
			<button type="submit">Buat akun</button>
		</form>
		</div><div class="page-panel user-list"><h2>Daftar pengguna</h2>
		{#if form?.kioskError}<p class="error" role="alert">{form.kioskError}</p>{/if}
		{#if form?.kioskMessage}<p class="success" role="status">{form.kioskMessage}</p>{/if}
		{#if form?.staffError}<p class="error" role="alert">{form.staffError}</p>{/if}
		{#if form?.staffMessage}<p class="success" role="status">{form.staffMessage}</p>{/if}
		{#if data.users.length === 0}<p class="empty">Belum ada pengguna pada halaman ini.</p>{:else}
		<div class="table-wrap"><table><thead><tr><th>Nama</th><th>Email</th><th>Peran</th><th>Status</th><th>Tindakan</th></tr></thead><tbody>{#each data.users as user (user.id)}<tr><td>{user.name}</td><td>{user.email}</td><td>{roleName[user.role ?? ''] ?? user.role ?? 'Tidak ditetapkan'}</td><td>{user.banned ? 'Nonaktif' : 'Aktif'}</td><td>{#if editable(user.role)}<div class="row-actions"><button type="button" class="secondary" aria-expanded={editing === user.id} aria-controls="edit-{user.id}" aria-label={`Ubah akun ${user.name}`} onclick={() => toggleEdit(user.id)}>{editing === user.id ? 'Tutup' : 'Ubah'}</button><form method="POST" class="inline" onsubmit={async (event) => { event.preventDefault(); const target = event.currentTarget; if (await confirmAction(user.banned ? `Aktifkan kembali akun ${user.name}?` : `Nonaktifkan akun ${user.name} dan cabut semua sesi masuknya?${user.role === 'cs' ? ' Sesi pelayanan tetap pada CS ini hingga dialihkan admin. Tablet tetap terhubung sampai sesi dialihkan atau sambungan diputus.' : ''}`)) target.submit(); }}><input type="hidden" name="userId" value={user.id} /><input type="hidden" name="operation" value={user.role === 'kiosk' || user.role === 'customer_tablet' ? (user.banned ? 'enable-kiosk' : 'disable-kiosk') : (user.banned ? 'enable-staff' : 'disable-staff')} /><button type="submit" class="secondary" aria-label={`${user.banned ? 'Aktifkan' : 'Nonaktifkan'} akun ${user.name}`}>{user.banned ? 'Aktifkan' : 'Nonaktifkan'}</button></form></div>{:else}—{/if}</td></tr>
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
		{#if data.page > 1 || data.hasNext}<nav aria-label="Halaman pengguna"><a aria-disabled={data.page === 1} href={data.page === 1 ? undefined : `?page=${data.page - 1}`}>Sebelumnya</a><span>Halaman {data.page}</span><a aria-disabled={!data.hasNext} href={data.hasNext ? `?page=${data.page + 1}` : undefined}>Berikutnya</a></nav>{/if}
		</div></div>
		<div class="page-panel desks"><h2>Meja pelayanan</h2>
			<p>CS memilih meja di dashboard saat mulai bekerja. Pelayanan yang dimulai CS tampil otomatis di tablet pelanggan meja tersebut, tanpa kode. Tablet rusak dapat dilepas dari meja, lalu meja dipasangi akun tablet baru. Nama meja tampil di TV dan dibacakan saat panggilan, jadi jangan berisi nama atau data pelanggan.</p>
			{#if form?.deskError}<p class="error" role="alert">{form.deskError}</p>{/if}
			{#if form?.deskMessage}<p class="success" role="status">{form.deskMessage}</p>{/if}
			{#if data.desks.length === 0}<p class="empty">Belum ada meja.</p>{:else}
				<div class="table-wrap"><table><thead><tr><th>Meja</th><th>Tablet pelanggan</th><th>Tindakan</th></tr></thead><tbody>{#each data.desks as desk (desk.id)}<tr><td>{desk.label}</td><td>{#if desk.tablet}{desk.tablet}{#if desk.tablet_disabled}{' · Nonaktif'}{/if}{:else}Belum ada{/if}</td><td><div class="desk-actions">
					<form method="POST" class="inline"><input type="hidden" name="operation" value="rename-desk" /><input type="hidden" name="deskId" value={desk.id} /><input name="label" maxlength="40" required value={desk.label} aria-label={`Nama baru untuk ${desk.label}`} /><button class="secondary">Ubah nama</button></form>
					{#if desk.tablet}<form method="POST" class="inline" onsubmit={async (event) => { event.preventDefault(); const target = event.currentTarget; if (await confirmAction(`Lepas tablet ${desk.tablet} dari ${desk.label}? Tablet berhenti menampilkan pelayanan; akunnya tetap ada dan dapat dipasang di meja lain.`)) target.submit(); }}><input type="hidden" name="operation" value="unbind-tablet" /><input type="hidden" name="deskId" value={desk.id} /><button class="secondary">Lepas tablet</button></form>
					{:else if data.spareTablets.length}<form method="POST" class="inline"><input type="hidden" name="operation" value="bind-tablet" /><input type="hidden" name="deskId" value={desk.id} /><select name="userId" required aria-label={`Akun tablet untuk ${desk.label}`}><option value="">Pilih akun tablet</option>{#each data.spareTablets as tablet (tablet.id)}<option value={tablet.id}>{tablet.name}</option>{/each}</select><button class="secondary">Pasang tablet</button></form>{/if}
				</div></td></tr>{/each}</tbody></table></div>
			{/if}
			<form method="POST" class="desk-form"><input type="hidden" name="operation" value="create-desk" /><label>Nama meja<input name="label" maxlength="40" required placeholder="Contoh: Meja 1" value={form?.deskError ? (form?.label ?? '') : ''} /></label><button type="submit">Tambah meja</button></form>
		</div>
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
	.desks { margin-top: 24px; } .desk-form { margin-top: 16px; }
	.desk-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; min-width: 16rem; } .inline { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; max-width: none; } .inline input, .inline select { flex: 0 1 12rem; width: auto; min-width: 9rem; } .inline button { min-height: 44px; }
	.row-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
	.edit-row td { padding: 0 16px 20px; background: #fffcf5; }
	.edit { padding-top: 16px; border-top: 1px dashed #e2d9c6; }
	.edit h3 { margin: 0 0 12px; font-family: 'Safar Playfair', Georgia, serif; font-size: 1.1rem; }
	.edit h4 { margin: 0; font-size: 1rem; }
	.edit-forms { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr)); gap: 16px; margin-top: 12px; }
	.edit-forms form { align-content: start; gap: 12px; max-width: none; padding: 16px; border: 1px solid #e8e4d8; border-radius: 12px; background: #fff; }
	.edit-forms p { font-size: .875rem; }
	td:first-child { min-width: 9rem; } td:nth-child(2) { overflow-wrap: anywhere; }


</style>
