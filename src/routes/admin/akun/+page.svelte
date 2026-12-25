<script lang="ts">
	import '#lib/admin-workspace.css';
	import PasswordInput from '#lib/PasswordInput.svelte';
	import { invalidateAll } from '$app/navigation';
	import { tick } from 'svelte';
	let { data } = $props();
	let currentPassword = $state('');
	let newPassword = $state('');
	let confirmPassword = $state('');
	let passwordPending = $state(false);
	let passwordMessage = $state('');
	let passwordError = $state('');
	let sessionEnded = $state(false);
	// Field errors appear after the first save attempt and then follow the values as they are corrected.
	let attempted = $state(false);
	// The current password the server rejected; its error clears as soon as the field changes.
	let rejectedCurrent = $state<string | null>(null);
	const minimum = 12;
	const roleName: Record<string, string> = { admin: 'Admin', cs: 'Customer Service', finance: 'Finance' };
	const fieldId = { current: 'account-current-password', next: 'account-new-password', confirm: 'account-confirm-password' } as const;
	const errors = $derived({
		current: rejectedCurrent !== null && rejectedCurrent === currentPassword ? 'Kata sandi saat ini salah.' : attempted && !currentPassword ? 'Isi kata sandi saat ini.' : '',
		next: !attempted ? '' : !newPassword ? 'Isi kata sandi baru.' : newPassword.length < minimum ? `Kata sandi baru minimal ${minimum} karakter, baru ${newPassword.length} karakter.` : newPassword === currentPassword ? 'Kata sandi baru harus berbeda dari kata sandi saat ini.' : '',
		confirm: !attempted ? '' : !confirmPassword ? 'Ulangi kata sandi baru.' : confirmPassword !== newPassword ? 'Konfirmasi tidak cocok dengan kata sandi baru.' : ''
	});
	// Profile: the name saves at once; a new email also needs the current password, as it is what the account signs in with.
	let name = $state(''), email = $state(''), emailPassword = $state('');
	$effect.pre(() => { name = data.user.name; email = data.user.email; });
	let profileAttempted = $state(false), profilePending = $state(false), profileMessage = $state(''), profileError = $state(''), profileEnded = $state(false);
	let takenEmail = $state<string | null>(null), rejectedEmailPassword = $state<string | null>(null);
	const newEmail = $derived(email.trim().toLowerCase());
	const emailChanged = $derived(newEmail !== data.user.email.toLowerCase());
	const profileChanged = $derived(name.trim() !== data.user.name || emailChanged);
	const profileId = { name: 'account-name', email: 'account-email', password: 'account-email-password' } as const;
	const profileErrors = $derived({
		name: profileAttempted && !name.trim() ? 'Isi nama.' : '',
		email: takenEmail !== null && takenEmail === newEmail ? 'Email sudah dipakai akun lain.' : profileAttempted && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail) ? 'Isi email yang valid, misalnya nama@contoh.com.' : '',
		password: !emailChanged ? '' : rejectedEmailPassword !== null && rejectedEmailPassword === emailPassword ? 'Kata sandi saat ini salah.' : profileAttempted && !emailPassword ? 'Isi kata sandi saat ini untuk mengganti email.' : ''
	});

	async function saveProfile(event: SubmitEvent) {
		event.preventDefault();
		if (profilePending || !profileChanged) return;
		profileMessage = ''; profileError = ''; profileEnded = false; profileAttempted = true;
		const first = (['name', 'email', 'password'] as const).find((field) => profileErrors[field]);
		if (first) { document.getElementById(profileId[first])?.focus(); return; }
		let focus = '';
		profilePending = true;
		try {
			const response = await fetch('/api/auth/own-account', {
				method: 'POST', headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ name: name.trim(), email: newEmail, ...(emailChanged ? { password: emailPassword } : {}) })
			});
			const body = await response.json().catch(() => null) as { code?: string; emailChanged?: boolean } | null;
			if (!response.ok) {
				if (body?.code === 'INVALID_PASSWORD') { rejectedEmailPassword = emailPassword; focus = profileId.password; }
				else if (body?.code === 'EMAIL_TAKEN') { takenEmail = newEmail; focus = profileId.email; }
				else if (response.status === 401) profileEnded = true;
				else profileError = response.status === 429 ? 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.' : 'Profil tidak dapat disimpan. Periksa isian lalu coba lagi.';
				return;
			}
			emailPassword = ''; profileAttempted = false; takenEmail = null; rejectedEmailPassword = null;
			await invalidateAll();
			profileMessage = body?.emailChanged ? 'Profil disimpan. Mulai sekarang masuk dengan email baru; perangkat lain telah keluar.' : 'Profil disimpan.';
		} catch { profileError = 'Hasil perubahan belum dapat dipastikan. Periksa koneksi, lalu muat ulang halaman ini.'; }
		finally {
			profilePending = false;
			if (focus) { await tick(); document.getElementById(focus)?.focus(); }
		}
	}
	const matches = $derived(confirmPassword.length > 0 && confirmPassword === newPassword && newPassword.length >= minimum);

	async function changePassword(event: SubmitEvent) {
		event.preventDefault();
		if (passwordPending) return;
		passwordMessage = '';
		passwordError = '';
		sessionEnded = false;
		attempted = true;
		const first = (['current', 'next', 'confirm'] as const).find((field) => errors[field]);
		if (first) { document.getElementById(fieldId[first])?.focus(); return; }
		let focus = '';
		passwordPending = true;
		try {
			const response = await fetch('/api/auth/change-password', {
				method: 'POST', headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ currentPassword, newPassword, revokeOtherSessions: true })
			});
			if (!response.ok) {
				const code = await response.json().then((body) => body?.code, () => undefined);
				if (code === 'INVALID_PASSWORD') { rejectedCurrent = currentPassword; focus = fieldId.current; }
				else if (response.status === 401) sessionEnded = true;
				else passwordError = response.status === 429 ? 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.' : 'Kata sandi tidak dapat diubah. Coba lagi beberapa saat lagi.';
				return;
			}
			currentPassword = ''; newPassword = ''; confirmPassword = '';
			attempted = false; rejectedCurrent = null;
			passwordMessage = 'Kata sandi berhasil diubah. Sesi Anda di perangkat lain telah keluar.';
		} catch { passwordError = 'Hasil perubahan belum dapat dipastikan. Periksa koneksi dan coba masuk dengan kata sandi baru.'; }
		finally {
			passwordPending = false;
			// The fields were disabled while saving; focus can move only once they are enabled again.
			if (focus) { await tick(); document.getElementById(focus)?.focus(); }
		}
	}
</script>

<svelte:head><title>Akun saya — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main data-unsaved={Boolean(currentPassword || newPassword || confirmPassword || profileChanged)}>
	<section class="admin-workspace">
		<h1>Akun saya</h1>
		<p>Ubah nama, email dan kata sandi yang Anda pakai di Safar Gold.</p>
		<div class="account-grid">
			<div class="page-panel" id="keamanan">
				<h2>Ubah kata sandi</h2>
				<form novalidate onsubmit={changePassword}>
					<!-- Tells password managers which account the new password belongs to. -->
					<input type="email" autocomplete="username" value={data.user.email} readonly hidden />
					<div class="fields">
						<div class="field">
							<PasswordInput id={fieldId.current} label="Kata sandi saat ini" autocomplete="current-password" required disabled={passwordPending} invalid={Boolean(errors.current)} describedby={errors.current ? 'account-current-error' : undefined} bind:value={currentPassword} />
							{#if errors.current}<p class="field-error" id="account-current-error">{errors.current}</p>{/if}
						</div>
						<div class="field">
							<PasswordInput id={fieldId.next} label="Kata sandi baru" autocomplete="new-password" minlength={minimum} required disabled={passwordPending} invalid={Boolean(errors.next)} describedby="account-new-hint" bind:value={newPassword} />
							<p class="hint" class:field-error={errors.next} id="account-new-hint">{errors.next || `${newPassword.length} / minimal ${minimum} karakter`}</p>
						</div>
						<div class="field">
							<PasswordInput id={fieldId.confirm} label="Konfirmasi kata sandi baru" autocomplete="new-password" minlength={minimum} required disabled={passwordPending} invalid={Boolean(errors.confirm)} describedby={errors.confirm ? 'account-confirm-error' : matches ? 'account-confirm-match' : undefined} bind:value={confirmPassword} />
							{#if errors.confirm}<p class="field-error" id="account-confirm-error">{errors.confirm}</p>{:else if matches}<p class="match" id="account-confirm-match"><span aria-hidden="true">✓</span> Cocok</p>{/if}
						</div>
					</div>
					<p class="note">Setelah disimpan, perangkat lain yang masuk dengan akun ini akan keluar.</p>
					{#if sessionEnded}<p class="error" role="alert">Sesi Anda berakhir. <a href="/login">Masuk lagi</a> untuk mengubah kata sandi.</p>{/if}
					{#if passwordError}<p class="error" role="alert">{passwordError}</p>{/if}
					{#if passwordMessage}<p class="success" role="status">{passwordMessage}</p>{/if}
					<button type="submit" disabled={passwordPending}>{passwordPending ? 'Menyimpan…' : 'Simpan kata sandi'}</button>
				</form>
			</div>
			<section class="page-panel profile" id="profil" aria-labelledby="profile-title">
				<h2 id="profile-title">Profil</h2>
				<form novalidate onsubmit={saveProfile}>
					<div class="field">
						<label for={profileId.name}>Nama</label>
						<input id={profileId.name} autocomplete="name" maxlength="200" required disabled={profilePending} aria-invalid={profileErrors.name ? 'true' : undefined} aria-describedby={profileErrors.name ? 'account-name-error' : undefined} bind:value={name} />
						{#if profileErrors.name}<p class="field-error" id="account-name-error">{profileErrors.name}</p>{/if}
					</div>
					<div class="field">
						<label for={profileId.email}>Email untuk masuk</label>
						<input id={profileId.email} type="email" autocomplete="email" maxlength="254" required disabled={profilePending} aria-invalid={profileErrors.email ? 'true' : undefined} aria-describedby={profileErrors.email ? 'account-email-error' : undefined} bind:value={email} />
						{#if profileErrors.email}<p class="field-error" id="account-email-error">{profileErrors.email}</p>{/if}
					</div>
					{#if emailChanged}
						<div class="field">
							<PasswordInput id={profileId.password} label="Kata sandi saat ini" autocomplete="current-password" required disabled={profilePending} invalid={Boolean(profileErrors.password)} describedby={profileErrors.password ? 'account-email-password-error' : 'account-email-hint'} bind:value={emailPassword} />
							{#if profileErrors.password}<p class="field-error" id="account-email-password-error">{profileErrors.password}</p>{/if}
							<p class="note" id="account-email-hint">Setelah email diganti, perangkat lain yang masuk dengan akun ini akan keluar. Kata sandi tidak berubah.</p>
						</div>
					{/if}
					<p class="note">Peran: <strong>{roleName[data.user.role ?? ''] ?? data.user.role}</strong></p>
					{#if profileEnded}<p class="error" role="alert">Sesi Anda berakhir. <a href="/login">Masuk lagi</a> untuk mengubah profil.</p>{/if}
					{#if profileError}<p class="error" role="alert">{profileError}</p>{/if}
					{#if profileMessage}<p class="success" role="status">{profileMessage}</p>{/if}
					<button type="submit" disabled={profilePending || !profileChanged}>{profilePending ? 'Menyimpan…' : 'Simpan profil'}</button>
				</form>
			</section>
		</div>
	</section>
</main>

<style>
	:global(body) { margin: 0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	/* The form and the profile share the workspace width: side by side when there is room, stacked otherwise. The three
	   password fields sit in one row once the form is wide enough, so no field stretches across the screen. */
	.account-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 24px; margin-top: 24px; }
	@container admin-content (min-width: 900px) { .account-grid { grid-template-columns: minmax(0, 1.6fr) minmax(280px, 1fr); align-items: stretch; } }
	.fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr)); align-items: start; gap: 16px; }
	h2 { margin: 0 0 16px; }
	form { display: grid; gap: 16px; }
	.field { display: grid; gap: 6px; }
	form p { margin: 0; line-height: 1.5; }
	.profile label { color: #182332; font-weight: 600; }
	.profile input { width: 100%; min-height: 48px; padding: 10px 12px; font: inherit; }
	:global(.admin-workspace.admin-workspace) .profile.profile input[aria-invalid='true'] { border-color: #b42318; }
	.note strong { color: #182332; }
	.hint, .note { color: #526070; font-size: .9375rem; }
	.hint { font-variant-numeric: tabular-nums; }
	.field-error.field-error { color: #8e1e1e; font-size: .9375rem; font-weight: 600; }
	.match { color: #22543a; font-weight: 700; font-size: .9375rem; }
	button { justify-self: start; min-height: 48px; padding: 10px 18px; border-radius: 8px; font: inherit; font-weight: 650; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	.error { border: 1px solid #dca8a8; color: #8e1e1e; background: #fff7f7; }
	.error a { color: inherit; font-weight: 700; text-underline-offset: 3px; }
	.success { border: 1px solid #a9c5ab; color: #28542e; background: #f4fbf4; }
</style>
