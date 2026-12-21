<script lang="ts">
	import PasswordInput from '#lib/PasswordInput.svelte';
	import '#lib/admin-workspace.css';
	import { getContext, tick } from 'svelte';
	const confirmAction = getContext<(message: string) => Promise<boolean>>('safar-admin-confirm');
	import type { ActionData, PageData } from './$types';
	let { data, form }: { data: PageData; form: ActionData } = $props();
	const roleName: Record<string, string> = { cs: 'CS', finance: 'Finance', kiosk: 'Kios', customer_tablet: 'Tablet pelanggan', admin: 'Admin' };
	let createDirty = $state(false);
	let role = $state('');
	$effect(() => { role = form?.role ?? ''; });
	let freeDesks = $derived(data.freeDesks);
	// The create form opens from "Buat akun" and stays open while it shows an error to fix.
	let creating = $state(false);
	$effect(() => { if (form?.message) creating = true; else if (form?.success) creating = false; });
	// A tablet account needs a desk without a tablet; with none free the form cannot succeed.
	const noDesk = $derived(role === 'customer_tablet' && freeDesks.length === 0);
	let createPassword = $state(''), createConfirm = $state('');
	async function toggleCreate() {
		if (creating && createDirty && !(await confirmAction('Formulir akun baru belum disimpan. Tutup dan buang isinya?'))) return;
		if (creating) { createDirty = false; role = ''; createPassword = ''; createConfirm = ''; clearErrors('create'); }
		creating = !creating;
	}
	// The row an action just created or changed is marked briefly.
	const changedId = $derived(((form as Record<string, unknown> | null)?.changedId as string | undefined) ?? (form?.editMessage ? form.editUserId : undefined));
	const createdMessage = $derived(form?.success ? `Akun ${roleName[form.createdRole] ?? form.createdRole} ${form.createdName} (${form.createdEmail}) dibuat. ${form.createdRole === 'customer_tablet' ? 'Masuk dengan akun ini satu kali di tablet saat pemasangan.' : 'Sampaikan kata sandi awal melalui cara yang aman.'}` : '');

	// Field checks in Indonesian instead of the browser's own bubbles. Errors appear after the first save attempt
	// of a form and then follow the values as they are corrected. Keys: create, edit, reset (one edit row is open).
	const minimum = 12;
	const missing: Record<string, string> = { name: 'Isi nama.', email: 'Isi email.', role: 'Pilih peran.', deskId: 'Pilih meja.', password: 'Isi kata sandi.', confirm: 'Ulangi kata sandi.' };
	let errors = $state<Record<string, string>>({});
	let attempted = $state<Record<string, boolean>>({});
	const err = (key: string, name: string) => errors[`${key}:${name}`] ?? '';
	function messageFor(field: HTMLInputElement | HTMLSelectElement, form: HTMLFormElement) {
		if (field.validity.valueMissing) return missing[field.name] ?? 'Wajib diisi.';
		if (field.validity.typeMismatch) return 'Format email belum benar, misalnya nama@domain.com.';
		if (field instanceof HTMLInputElement && field.minLength > 0 && field.value.length < field.minLength) return `Minimal ${field.minLength} karakter, baru ${field.value.length} karakter.`;
		const password = form.elements.namedItem('password');
		if (field.name === 'confirm' && password instanceof HTMLInputElement && field.value !== password.value) return 'Konfirmasi tidak cocok dengan kata sandi.';
		return '';
	}
	function check(form: HTMLFormElement, key: string) {
		const next = { ...errors };
		let first: HTMLInputElement | HTMLSelectElement | null = null;
		for (const field of form.elements) {
			if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement) || !field.name || field.type === 'hidden') continue;
			const message = messageFor(field, form);
			next[`${key}:${field.name}`] = message;
			if (message && !first) first = field;
		}
		errors = next;
		return first;
	}
	function validate(form: HTMLFormElement, key: string) {
		attempted[key] = true;
		const first = check(form, key);
		first?.focus();
		return !first;
	}
	function recheck(event: Event, key: string) { if (attempted[key]) check(event.currentTarget as HTMLFormElement, key); }
	function clearErrors(...keys: string[]) {
		errors = Object.fromEntries(Object.entries(errors).filter(([name]) => !keys.some((key) => name.startsWith(`${key}:`))));
		for (const key of keys) attempted[key] = false;
	}
	const filters = [['', 'Semua'], ['admin', 'Admin'], ['cs', 'CS'], ['finance', 'Finance'], ['kiosk', 'Kios'], ['customer_tablet', 'Tablet pelanggan']] as const;
	let total = $derived(Object.values(data.counts).reduce((sum, count) => sum + count, 0));
	function listHref(next: { peran?: string; page?: number; q?: string }) {
		const params = new URLSearchParams();
		const q = next.q ?? data.q;
		if (q) params.set('q', q);
		const peran = next.peran ?? data.role;
		if (peran) params.set('peran', peran);
		if (next.page && next.page > 1) params.set('page', String(next.page));
		const query = params.toString();
		return query ? `?${query}` : '?';
	}
	$effect(() => { createDirty = Boolean(form?.name || form?.email); });
	// One account at a time opens its edit row; after a save the page reloads with that row open again.
	let editing = $state<string | null>(null), editDirty = $state(false);
	let resetPassword = $state(''), resetConfirm = $state('');
	$effect(() => { if (form?.editUserId) editing = form.editUserId; });
	const editable = (role: string | null | undefined) => role === 'cs' || role === 'finance' || role === 'kiosk' || role === 'customer_tablet';
	async function toggleEdit(id: string) {
		if (editing && editing !== id && editDirty && !(await confirmAction('Perubahan akun belum disimpan. Tutup dan buang perubahan?'))) return;
		if (editing === id && editDirty && !(await confirmAction('Perubahan akun belum disimpan. Tutup dan buang perubahan?'))) return;
		editing = editing === id ? null : id; editDirty = false; resetPassword = ''; resetConfirm = ''; clearErrors('edit', 'reset');
	}
	async function submitReset(event: SubmitEvent, name: string) {
		event.preventDefault();
		const target = event.currentTarget as HTMLFormElement;
		if (!validate(target, 'reset')) return;
		if (!(await confirmAction(`Atur ulang kata sandi ${name}? Semua sesi masuk akun ini dicabut dan perlu masuk kembali dengan kata sandi baru.`))) return;
		editDirty = false; await tick(); target.submit();
	}
</script>

{#snippet fieldError(key: string, name: string)}{#if err(key, name)}<p class="field-error" id="{key}-{name}-error">{err(key, name)}</p>{/if}{/snippet}

<svelte:head><title>Pengguna — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main data-unsaved={createDirty || editDirty}>

	<section class="admin-workspace">
		<h1>Pengguna</h1>
		<p>Buat dan kelola akun CS, Finance, kios, dan tablet pelanggan. Meja dan pemasangan tablet diatur di <a href="/admin/meja">Meja & tablet</a>.</p>
		<div class="toolbar">
			<form method="GET" class="search" role="search"><label class="visually-hidden" for="user-search">Cari nama atau email</label><input id="user-search" name="q" type="search" maxlength="100" placeholder="Cari nama atau email" value={data.q} />{#if data.role}<input type="hidden" name="peran" value={data.role} />{/if}<button class="secondary">Cari</button>{#if data.q}<a class="clear" href={listHref({ q: '' })}>Hapus pencarian</a>{/if}</form>
			<button type="button" class="create-toggle" class:secondary={creating} aria-expanded={creating} aria-controls="create-panel" onclick={toggleCreate}>{creating ? 'Tutup formulir' : 'Buat akun'}</button>
		</div>
		<nav class="filters" aria-label="Filter peran">{#each filters as [value, name] (value)}<a href={listHref({ peran: value })} aria-current={data.role === value ? 'page' : undefined}>{name} <span>{value ? (data.counts[value] ?? 0) : total}</span></a>{/each}</nav>
		{#if data.q}<p class="results">Hasil untuk “{data.q}”: {data.role ? (data.counts[data.role] ?? 0) : total} akun.</p>{/if}
		{#if createdMessage}<p class="success" role="status">{createdMessage}</p>{/if}
		{#if creating}<div class="page-panel create" id="create-panel"><h2>Buat akun</h2>
		{#if form?.message}<p class="error" role="alert">{form.message}</p>{/if}
		<form method="POST" class="create-form" novalidate oninput={(event) => { createDirty = true; recheck(event, 'create'); }} onchange={(event) => { createDirty = true; recheck(event, 'create'); }} onsubmit={(event) => { if (!validate(event.currentTarget, 'create')) { event.preventDefault(); return; } createDirty = false; }}>
			<div class="field"><label>Nama<input name="name" maxlength="200" required value={form?.name ?? ''} autocomplete="name" aria-invalid={Boolean(err('create', 'name')) || undefined} aria-describedby={err('create', 'name') ? 'create-name-error' : undefined} /></label>{@render fieldError('create', 'name')}</div>
			<div class="field"><label>Email<input name="email" type="email" maxlength="254" required value={form?.email ?? ''} autocomplete="email" aria-invalid={Boolean(err('create', 'email')) || undefined} aria-describedby={err('create', 'email') ? 'create-email-error' : undefined} /></label>{@render fieldError('create', 'email')}</div>
			<div class="field"><label>Peran<select name="role" required bind:value={role} aria-invalid={Boolean(err('create', 'role')) || undefined} aria-describedby={err('create', 'role') ? 'create-role-error' : undefined}><option value="">Pilih peran</option><option value="cs">CS</option><option value="finance">Finance</option><option value="kiosk">Kios</option><option value="customer_tablet">Tablet pelanggan</option></select></label>{@render fieldError('create', 'role')}</div>
			{#if role === 'customer_tablet'}
				{#if freeDesks.length}
					<div class="field"><label>Meja<select name="deskId" required aria-invalid={Boolean(err('create', 'deskId')) || undefined} aria-describedby={err('create', 'deskId') ? 'create-deskId-error' : undefined}><option value="">Pilih meja</option>{#each freeDesks as desk (desk.id)}<option value={desk.id}>{desk.label}</option>{/each}</select></label>{@render fieldError('create', 'deskId')}</div>
					<p class="wide">Tablet menampilkan pelayanan yang ditempatkan di meja ini. Masuk dengan akun ini satu kali di tablet saat pemasangan.</p>
				{:else}
					<p class="wide notice" role="status">Semua meja sudah memiliki tablet, jadi akun tablet pelanggan belum dapat dibuat. Tambahkan meja terlebih dahulu di <a href="/admin/meja">Meja & tablet</a>.</p>
				{/if}
			{/if}
			<div class="field">
				<PasswordInput label="Kata sandi awal" name="password" minlength={minimum} required autocomplete="new-password" invalid={Boolean(err('create', 'password'))} describedby="create-password-hint" bind:value={createPassword} />
				<p class="hint" class:field-error={err('create', 'password')} id="create-password-hint">{err('create', 'password') || `${createPassword.length} / minimal ${minimum} karakter`}</p>
			</div>
			<div class="field">
				<PasswordInput label="Konfirmasi kata sandi awal" name="confirm" minlength={minimum} required autocomplete="new-password" invalid={Boolean(err('create', 'confirm'))} describedby={err('create', 'confirm') ? 'create-confirm-error' : undefined} bind:value={createConfirm} />
				{@render fieldError('create', 'confirm')}{#if !err('create', 'confirm') && createConfirm && createConfirm === createPassword && createPassword.length >= minimum}<p class="match"><span aria-hidden="true">✓</span> Cocok</p>{/if}
			</div>
			<p class="wide">Sampaikan kata sandi awal kepada petugas melalui cara yang aman.</p>
			<button type="submit" disabled={noDesk}>Buat akun</button>
		</form>
		</div>{/if}
		{#if form?.kioskError}<p class="error" role="alert">{form.kioskError}</p>{/if}
		{#if form?.kioskMessage}<p class="success" role="status">{form.kioskMessage}</p>{/if}
		{#if form?.staffError}<p class="error" role="alert">{form.staffError}</p>{/if}
		{#if form?.staffMessage}<p class="success" role="status">{form.staffMessage}</p>{/if}
		{#if data.users.length === 0}<p class="empty">{#if data.q || data.role}Tidak ada pengguna yang cocok dengan pencarian atau filter ini. <a href={listHref({ q: '', peran: '' })}>Tampilkan semua pengguna</a>{:else}Belum ada pengguna pada halaman ini.{/if}</p>{:else}
		<div class="table-wrap"><table class="user-table"><thead><tr><th>Nama</th><th>Email</th><th>Peran</th><th>Status</th><th class="actions-head">Tindakan</th></tr></thead><tbody>{#each data.users as user (user.id)}<tr class:changed={user.id === changedId}><td><strong>{user.name}</strong>{#if user.email === data.user.email}{' '}<span class="you">(Anda)</span>{/if}</td><td>{user.email}</td><td>{roleName[user.role ?? ''] ?? user.role ?? 'Tidak ditetapkan'}{#if user.desk}<small class="desk">{user.desk}</small>{/if}</td><td><span class="status" class:off={user.banned}>{user.banned ? 'Nonaktif' : 'Aktif'}</span></td><td>{#if editable(user.role)}<div class="row-actions"><button type="button" class="secondary" aria-expanded={editing === user.id} aria-controls="edit-{user.id}" aria-label={`Ubah akun ${user.name}`} onclick={() => toggleEdit(user.id)}>{editing === user.id ? 'Tutup' : 'Ubah'}</button><form method="POST" class="inline" onsubmit={async (event) => { event.preventDefault(); const target = event.currentTarget; if (await confirmAction(user.banned ? `Aktifkan kembali akun ${user.name}?` : `Nonaktifkan akun ${user.name} dan cabut semua sesi masuknya?${user.role === 'cs' ? ' Sesi pelayanan tetap pada CS ini hingga dialihkan admin. Tablet tetap terhubung sampai sesi dialihkan atau sambungan diputus.' : ''}`)) target.submit(); }}><input type="hidden" name="userId" value={user.id} /><input type="hidden" name="operation" value={user.role === 'kiosk' || user.role === 'customer_tablet' ? (user.banned ? 'enable-kiosk' : 'disable-kiosk') : (user.banned ? 'enable-staff' : 'disable-staff')} /><button type="submit" class="secondary quiet" class:danger={!user.banned} aria-label={`${user.banned ? 'Aktifkan' : 'Nonaktifkan'} akun ${user.name}`}>{user.banned ? 'Aktifkan' : 'Nonaktifkan'}</button></form></div>{:else}<span class="muted">Tidak diubah di sini</span>{/if}</td></tr>
			{#if editing === user.id}<tr class="edit-row" id="edit-{user.id}"><td colspan="5"><div class="edit">
				<h3>Ubah akun {user.name} <span class="role-tag">{roleName[user.role ?? ''] ?? user.role}</span></h3>
				{#if form?.editUserId === user.id && form?.editError}<p class="error" role="alert">{form.editError}</p>{/if}
				{#if form?.editUserId === user.id && form?.editMessage}<p class="success" role="status">{form.editMessage}</p>{/if}
				<div class="edit-forms">
					<form method="POST" novalidate oninput={(event) => { editDirty = true; recheck(event, 'edit'); }} onsubmit={(event) => { if (!validate(event.currentTarget, 'edit')) { event.preventDefault(); return; } editDirty = false; }}><input type="hidden" name="operation" value="update-account" /><input type="hidden" name="userId" value={user.id} />
						<h4>Data akun</h4>
						<div class="field"><label>Nama<input name="name" maxlength="200" required autocomplete="off" value={form && 'editName' in form && form.editUserId === user.id && form.editName ? form.editName : user.name} aria-invalid={Boolean(err('edit', 'name')) || undefined} aria-describedby={err('edit', 'name') ? 'edit-name-error' : undefined} /></label>{@render fieldError('edit', 'name')}</div>
						<div class="field"><label>Email<input name="email" type="email" maxlength="254" required autocomplete="off" value={form && 'editEmail' in form && form.editUserId === user.id && form.editEmail ? form.editEmail : user.email} aria-invalid={Boolean(err('edit', 'email')) || undefined} aria-describedby={err('edit', 'email') ? 'edit-email-error' : undefined} /></label>{@render fieldError('edit', 'email')}</div>
						<p>Peran tidak dapat diubah. Untuk peran lain, buat akun baru.</p>
						<button type="submit">Simpan data akun</button>
					</form>
					<form method="POST" novalidate oninput={(event) => { editDirty = true; recheck(event, 'reset'); }} onsubmit={(event) => submitReset(event, user.name)}><input type="hidden" name="operation" value="reset-password" /><input type="hidden" name="userId" value={user.id} />
						<h4>Atur ulang kata sandi</h4>
						<div class="field">
							<PasswordInput label="Kata sandi baru" name="password" autocomplete="new-password" minlength={minimum} required invalid={Boolean(err('reset', 'password'))} bind:value={resetPassword} describedby="reset-password-hint reset-help-{user.id}" />
							<p class="hint" class:field-error={err('reset', 'password')} id="reset-password-hint">{err('reset', 'password') || `${resetPassword.length} / minimal ${minimum} karakter`}</p>
						</div>
						<div class="field">
							<PasswordInput label="Konfirmasi kata sandi baru" name="confirm" autocomplete="new-password" minlength={minimum} required invalid={Boolean(err('reset', 'confirm'))} describedby={err('reset', 'confirm') ? 'reset-confirm-error' : undefined} bind:value={resetConfirm} />
							{@render fieldError('reset', 'confirm')}{#if !err('reset', 'confirm') && resetConfirm && resetConfirm === resetPassword && resetPassword.length >= minimum}<p class="match"><span aria-hidden="true">✓</span> Cocok</p>{/if}
						</div>
						<p id="reset-help-{user.id}">Semua sesi masuk akun ini dicabut setelah disimpan; sampaikan kata sandi baru melalui cara yang aman.</p>
						<button type="submit" class="secondary">Atur ulang kata sandi</button>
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
	.field { display: grid; gap: 6px; align-content: start; }
	.hint { color: #526070; font-size: .875rem; font-variant-numeric: tabular-nums; }
	.field-error.field-error { margin: 0; color: #8e1e1e; font-size: .875rem; font-weight: 600; }
	/* Repeated classes outrank the admin workspace's field border (two classes and two :not()). */
	.field.field.field :is(input, select)[aria-invalid='true'] { border-color: #b42318; }
	.match { margin: 0; color: #22543a; font-size: .875rem; font-weight: 700; }
	.notice { padding: 12px 14px; border: 1px solid #e2c873; border-radius: 8px; background: #fdf6e3; color: #4a3a12; }
	.search .clear { align-self: center; white-space: nowrap; font-weight: 650; }
	.results { margin: -8px 0 16px; font-size: .9375rem; }
	.empty a { font-weight: 650; }
	.you { color: #526070; font-weight: 600; font-size: .875rem; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	.desk { display: block; color: #526070; font-size: .8125rem; }
	.muted { color: #6b6559; font-size: .8125rem; }
	td:last-child .muted { display: block; text-align: right; }
	.role-tag { display: inline-block; margin-left: 6px; padding: 2px 10px; border-radius: 99px; background: #f1ead8; color: #4c4a45; font-family: 'Safar Manrope', system-ui, sans-serif; font-size: .75rem; font-weight: 700; vertical-align: middle; }
	/* The row just created or changed fades from champagne; without motion the message alone names it. */
	@media (prefers-reduced-motion: no-preference) { tr.changed td { animation: changed 4s ease-out; } }
	@keyframes changed { from { background: #fbecc0; } to { background: transparent; } }
	/* "Buat akun" fills its panel: the fields wrap into as many columns as fit, with no cap on the row width. */
	.create-form { grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr)); max-width: none; align-items: start; }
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
		td:last-child .muted { text-align: left; }
		.edit-row, .edit-row td { display: block; }
	}
</style>
