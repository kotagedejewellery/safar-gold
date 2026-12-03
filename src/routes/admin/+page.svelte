<script lang="ts">
	import QueueSummary from './QueueSummary.svelte';
	import '#lib/dashboard-controls.css';
	import { page } from '$app/state';
	import SessionTransfer from './SessionTransfer.svelte';
	import ConsentDrafts from './ConsentDrafts.svelte';
	import CSOverview from './CSOverview.svelte';
	import type { PageData } from './$types';
	let { data }: { data: PageData } = $props();
	let currentPassword = $state('');
	let newPassword = $state('');
	let confirmPassword = $state('');
	let passwordPending = $state(false);
	let passwordMessage = $state('');
	let passwordError = $state('');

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
<main class="dashboard" class:admin-dashboard={data.user.role === 'admin'} data-unsaved={Boolean(currentPassword || newPassword || confirmPassword)}>
	<section class="intro">
		<div>{#if data.user.role === 'admin'}<h1>Operasional toko</h1><p>Selamat datang, {data.user.name}. Pantau antrean dan pemeriksaan toko dalam satu tempat.</p>{:else}<h1>Selamat datang, {data.user.name}</h1><p>Kelola kegiatan operasional Safar Gold dalam satu tempat.</p>{/if}</div>
		{#if data.user.role === 'admin'}<a class="intro-action" href="/admin/antrean">Kelola antrean <span aria-hidden="true">→</span></a>{:else}<span class="role">{data.user.role === 'cs' ? 'Customer Service' : 'Finance'}</span>{/if}
	</section>
	{#if data.user.role === 'admin'}
		<QueueSummary />
		<section class="shortcuts" aria-labelledby="shortcuts-title"><h2 id="shortcuts-title">Pengelolaan</h2><div class="shortcut-links"><a href="/admin/users"><strong>Pengguna</strong><span>Kelola akun dan akses</span></a><a href="/admin/harga"><strong>Harga acuan</strong><span>Kelola harga yang ditampilkan</span></a><a href="/admin/stok"><strong>Stok manual</strong><span>Catat dan tinjau stok</span></a><a href="/admin/video"><strong>Video TV</strong><span>Kelola video layar toko</span></a></div></section>
		<div class="actions"><SessionTransfer /><ConsentDrafts /></div>
	{:else if data.user.role === 'cs'}
		<section class="role-panel"><div><h2>Pelayanan pelanggan</h2><p>Kelola antrean dan lanjutkan sesi pelayanan Anda.</p><a href="/admin/antrean">Buka antrean</a></div><div class="role-steps"><strong>Alur pelayanan</strong><p>Panggil nomor, buka sesi, lalu hubungkan tablet pelanggan di meja Anda.</p></div></section>
		<CSOverview />
	{:else}
		<section class="role-panel"><h2>Finance</h2><p>Fitur Finance sedang disiapkan.</p></section>
	{/if}
	<section class="security dashboard-tool">
		<details id="keamanan" open={page.url.hash === '#keamanan'}>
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
	.dashboard { container: dashboard / inline-size; width: 100%; max-width: none; margin: 0; padding: 32px clamp(20px, 2vw, 32px) 56px; }
	.intro { display: flex; align-items: start; justify-content: space-between; gap: 16px; margin-bottom: 28px; }
	h1 { margin: 0; color: #211d19; font: 600 2rem Georgia, serif; }
	.intro p, .role-panel p { margin: 10px 0 0; color: #625c53; line-height: 1.5; }
	.role { padding: 7px 12px; border: 1px solid #dfd5c1; border-radius: 20px; color: #73551d; background: #fbf7ed; font-size: .78rem; white-space: nowrap; }
	.actions { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: start; gap: 18px; }
	.security { margin-top: 28px; scroll-margin-top: 100px; } #keamanan { scroll-margin-top: 100px; } details { max-width: 480px; } summary { color: #71520b; font-weight: 650; cursor: pointer; }
	form { display: grid; gap: 14px; margin-top: 18px; } label { display: grid; gap: 6px; font-weight: 600; } input { width: 100%; min-height: 48px; padding: 10px 12px; border: 1px solid #c9c5bb; border-radius: 8px; font: inherit; } form p { margin: 0; color: #625c53; } form button { justify-self: start; min-height: 48px; padding: 10px 16px; background: #c89116; border: 0; border-radius: 8px; font: inherit; font-weight: 650; cursor: pointer; } .password-error { color: #8e1e1e; }
	.role-panel { display: grid; grid-template-columns: minmax(0, 1fr) minmax(220px, .7fr); gap: 30px; padding: 28px; border: 1px solid #e8e4d8; border-radius: 12px; background: white; } .role-panel h2 { margin: 0; font: 600 1.35rem Georgia, serif; } .role-panel a { display: inline-flex; align-items: center; min-height: 48px; margin-top: 24px; padding: 10px 18px; border-radius: 8px; background: #c89116; color: #1a1a1a; text-decoration: none; font-weight: 650; } .role-panel a:hover { background: #e0b547; } .role-steps { padding-left: 24px; border-left: 1px solid #e8e4d8; } .role-steps strong { font-size: .9rem; }
	input:focus-visible, button:focus-visible, summary:focus-visible, a:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	@container dashboard (max-width: 920px) { .actions { grid-template-columns: 1fr; } }
	@media (max-width: 540px) { .dashboard { padding: 24px 16px 48px; } .intro { flex-direction: column; } h1 { font-size: 1.55rem; } .role-panel { grid-template-columns: 1fr; } .role-steps { padding: 18px 0 0; border-left: 0; border-top: 1px solid #e8e4d8; } }
	.admin-dashboard { max-width: none; padding-top: 32px; }
	.admin-dashboard .intro { min-height: 0; padding: 0 0 22px; align-items: end; border-bottom: 1px solid #e9e1d2; }
	.admin-dashboard h1 { color: #202b3a; font: 700 clamp(2rem, 2.8vw, 2.8rem) system-ui, sans-serif; letter-spacing: -.025em; }
	.admin-dashboard .intro p { color: #526070; max-width: 65ch; }
	.intro-action { display: inline-flex; align-items: center; gap: 20px; min-height: 46px; padding: 11px 16px; border: 1px solid #202b3a; border-radius: 9px; background: #202b3a; color: #fff; text-decoration: none; font-weight: 650; white-space: nowrap; }
	.intro-action:hover { background: #344255; }
	.admin-dashboard .actions { margin-top: 26px; }
	.shortcuts { margin: 28px 0; } .shortcuts h2 { margin: 0 0 14px; font: 700 1.2rem system-ui, sans-serif; color: #202b3a; }
	.shortcut-links { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0; overflow: hidden; border: 1px solid #e3dccc; border-radius: 14px; background: #fffcf6; } .shortcut-links a { display: grid; gap: 7px; min-height: 96px; padding: 20px; border-right: 1px solid #e9e1d2; color: #202b3a; text-decoration: none; } .shortcut-links a:last-child { border-right: 0; } .shortcut-links a:hover { background: #f7f0df; } .shortcut-links span { color: #526070; font-size: .82rem; }
	@container dashboard (max-width: 920px) { .shortcut-links { grid-template-columns: repeat(2, minmax(0, 1fr)); } .shortcut-links a:nth-child(2) { border-right: 0; } .shortcut-links a:nth-child(-n + 2) { border-bottom: 1px solid #e9e1d2; } }
	@container dashboard (max-width: 420px) { .shortcut-links { grid-template-columns: 1fr; } }
	@media (max-width: 540px) { .admin-dashboard .intro { padding: 0 0 22px; align-items: start; gap: 18px; } .admin-dashboard h1 { font-size: 1.6rem; } }
</style>
