<script lang="ts">
	import { goto } from '$app/navigation';
	import QueueSummary from './QueueSummary.svelte';
	import PendingInspectionSummary from './PendingInspectionSummary.svelte';
	import SessionTransfer from './SessionTransfer.svelte';
	import ConsentDrafts from './ConsentDrafts.svelte';
	import type { PageData } from './$types';
	let { data }: { data: PageData } = $props();
	let pending = $state(false);
	let message = $state('');
	let currentPassword = $state('');
	let newPassword = $state('');
	let confirmPassword = $state('');
	let passwordPending = $state(false);
	let passwordMessage = $state('');
	let passwordError = $state('');

	async function signOut() {
		pending = true;
		message = '';
		try {
			const response = await fetch('/api/auth/sign-out', { method: 'POST' });
			if (!response.ok) throw new Error('Sign out failed');
			await goto('/login');
		} catch {
			message = 'Tidak dapat keluar. Periksa koneksi dan coba lagi.';
			pending = false;
		}
	}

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

<svelte:head><title>Sistem operasional — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main>
	<header><strong>Safar Gold</strong><button onclick={signOut} disabled={pending}>{pending ? 'Sedang keluar…' : 'Keluar'}</button></header>
	<section>
		<h1>Selamat datang, {data.user.name}</h1>
		<p>Anda masuk sebagai {data.user.role === 'cs' ? 'CS' : data.user.role === 'finance' ? 'Finance' : 'Admin'}.</p>
		{#if data.user.role === 'admin' || data.user.role === 'cs'}
			<a href="/admin/antrean">Kelola nomor antrean</a>
			{#if data.user.role === 'admin'}<br /><a href="/admin/users">Kelola pengguna</a><br /><a href="/admin/harga">Kelola harga acuan</a><br /><a href="/admin/stok">Kelola stok manual</a><br /><a href="/admin/video">Kelola video TV</a>{/if}
		{:else}
			<p>Fitur Finance sedang disiapkan.</p>
		{/if}
		{#if message}<p role="alert">{message}</p>{/if}
		{#if data.user.role === 'admin'}<QueueSummary />{/if}
		{#if data.user.role === 'admin'}<PendingInspectionSummary />{/if}
		{#if data.user.role === 'admin'}<SessionTransfer />{/if}
		{#if data.user.role === 'admin'}<ConsentDrafts />{/if}
		<details>
			<summary>Ubah kata sandi</summary>
			<form onsubmit={changePassword}>
				<label>Kata sandi saat ini<input type="password" autocomplete="current-password" required bind:value={currentPassword} /></label>
				<label>Kata sandi baru<input type="password" autocomplete="new-password" minlength="12" maxlength="128" required bind:value={newPassword} /></label>
				<label>Konfirmasi kata sandi baru<input type="password" autocomplete="new-password" minlength="12" maxlength="128" required bind:value={confirmPassword} /></label>
				<p>Minimal 12 karakter. Perangkat lain akan keluar setelah kata sandi diubah.</p>
				{#if passwordError}<p class="password-error" role="alert">{passwordError}</p>{/if}
				{#if passwordMessage}<p role="status">{passwordMessage}</p>{/if}
				<button type="submit" disabled={passwordPending}>{passwordPending ? 'Menyimpan…' : 'Simpan kata sandi'}</button>
			</form>
		</details>
	</section>
</main>
<style>
	:global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: system-ui, sans-serif; }
	header { display: flex; align-items: center; justify-content: space-between; padding: 20px clamp(20px, 4vw, 48px); background: #fff; border-bottom: 1px solid #e8e4d8; }
	button { padding: 10px 16px; background: #fff; border: 1px solid #c9c5bb; border-radius: 8px; font: inherit; cursor: pointer; }
	button:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	section { padding: 48px clamp(20px, 4vw, 48px); }
	h1 { font-family: Georgia, serif; font-size: clamp(1.5rem, 4vw, 2rem); }
	p { color: #606060; line-height: 1.5; }
	a { display: inline-block; margin-top: 12px; color: #71520b; font-weight: 650; text-underline-offset: 4px; }
	a:focus-visible { outline: 3px solid #9b7110; outline-offset: 3px; }
	details { margin-top: 36px; max-width: 480px; }
	summary { color: #71520b; font-weight: 650; cursor: pointer; }
	form { display: grid; gap: 14px; margin-top: 18px; }
	label { display: grid; gap: 6px; font-weight: 600; }
	input { box-sizing: border-box; width: 100%; min-height: 48px; padding: 10px 12px; border: 1px solid #c9c5bb; border-radius: 8px; font: inherit; }
	input:focus-visible, summary:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	form p { margin: 0; }
	form button { justify-self: start; min-height: 48px; background: #c89116; border: 0; font-weight: 650; }
	.password-error { color: #8e1e1e; }
</style>
