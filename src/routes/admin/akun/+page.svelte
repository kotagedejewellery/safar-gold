<script lang="ts">
	import '#lib/admin-workspace.css';
	import PasswordInput from '#lib/PasswordInput.svelte';
	let { data } = $props();
	let currentPassword = $state('');
	let newPassword = $state('');
	let confirmPassword = $state('');
	let passwordPending = $state(false);
	let passwordMessage = $state('');
	let passwordError = $state('');
	const roleName: Record<string, string> = { admin: 'Admin', cs: 'Customer Service', finance: 'Finance' };

	async function changePassword(event: SubmitEvent) {
		event.preventDefault();
		if (passwordPending) return;
		passwordMessage = '';
		passwordError = '';
		if (newPassword !== confirmPassword) { passwordError = 'Konfirmasi kata sandi baru tidak cocok.'; return; }
		passwordPending = true;
		try {
			const response = await fetch('/api/auth/change-password', {
				method: 'POST', headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ currentPassword, newPassword, revokeOtherSessions: true })
			});
			if (!response.ok) { passwordError = response.status === 429 ? 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.' : 'Kata sandi tidak dapat diubah. Periksa kata sandi saat ini dan sesi Anda.'; return; }
			currentPassword = ''; newPassword = ''; confirmPassword = '';
			passwordMessage = 'Kata sandi berhasil diubah. Sesi Anda di perangkat lain telah keluar.';
		} catch { passwordError = 'Hasil perubahan belum dapat dipastikan. Periksa koneksi dan coba masuk dengan kata sandi baru.'; }
		finally { passwordPending = false; }
	}
</script>

<svelte:head><title>Akun saya — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main data-unsaved={Boolean(currentPassword || newPassword || confirmPassword)}>
	<section class="admin-workspace">
		<h1>Akun saya</h1>
		<p>{data.user.name} · {roleName[data.user.role ?? ''] ?? data.user.role}</p>
		<div class="page-panel" id="keamanan">
			<h2>Ubah kata sandi</h2>
			<form onsubmit={changePassword}>
				<PasswordInput label="Kata sandi saat ini" autocomplete="current-password" required bind:value={currentPassword} />
				<PasswordInput label="Kata sandi baru" autocomplete="new-password" minlength={12} required bind:value={newPassword} />
				<PasswordInput label="Konfirmasi kata sandi baru" autocomplete="new-password" minlength={12} required bind:value={confirmPassword} />
				<p>Minimal 12 karakter. Perangkat lain akan keluar setelah kata sandi diubah.</p>
				{#if passwordError}<p class="error" role="alert">{passwordError}</p>{/if}
				{#if passwordMessage}<p class="success" role="status">{passwordMessage}</p>{/if}
				<button type="submit" disabled={passwordPending}>{passwordPending ? 'Menyimpan…' : 'Simpan kata sandi'}</button>
			</form>
		</div>
	</section>
</main>

<style>
	:global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	.page-panel { max-width: 560px; margin-top: 24px; }
	h2 { margin: 0 0 16px; }
	form { display: grid; gap: 14px; }
	form p { margin: 0; color: #526070; line-height: 1.5; }
	button { justify-self: start; min-height: 48px; padding: 10px 18px; border-radius: 8px; font: inherit; font-weight: 650; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	.error { border: 1px solid #dca8a8; color: #8e1e1e; background: #fff7f7; }
	.success { border: 1px solid #a9c5ab; color: #28542e; background: #f4fbf4; }
</style>
